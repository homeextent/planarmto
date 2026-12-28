/**
 * Stage 1 Shared 2D CAD Drafting Core — Snap & OST Engine.
 *
 * Workspace-agnostic placement resolver modeled on Floor (C.1E) and Exterior Elevation (ELEV-R1).
 * Priority cascade:
 *   1. Hold-S freeform override -> free (bypass optional snaps/OST/grid)
 *   2. Close-vertex lock (polygon >= 3 points within 15px of draftPoints[0])
 *   3. Sticky OSNAP (15px capture / 30px release hysteresis)
 *   4. Segment / edge projection snap (12px screen tolerance)
 *   5. OST dwell acquisition (250ms) + dual-ray perpendicular intersection / single-ray guide
 *   6. Grid snap
 *   7. Free
 */

import type { Point } from '../../engine/measurements/measurementTypes';
import {
  projectPointOntoSegment,
  snapAngle,
  snapPointToGrid,
} from '../../engine/cadMath';
import {
  ENDPOINT_CAPTURE_PX,
  ENDPOINT_RELEASE_PX,
  ObjectSnapTracking,
  TRACKING_CAPTURE_PX,
  TRACKING_RELEASE_PX,
  type TrackingAxis,
  type TrackingReference,
} from '../../engine/objectSnapTracking';
import type { ResolvedDraftModifiers } from './DraftingModifierController';

export const EDGE_CAPTURE_PX = 12;
const COINCIDENT_EPS_FT = 1e-6;

export interface DraftingGeometryProvider {
  /** Committed workspace vertices (deduplicated with stable IDs). */
  getVertices(): readonly TrackingReference[];
  /** Committed workspace line segments for edge/projection snapping. */
  getSegments(): readonly [Point, Point][];
  /** Active in-progress draft vertices (used for OST references & polygon closure). */
  getDraftPoints(): readonly Point[];
}

export type SnapKind =
  | 'close_vertex'
  | 'vertex'
  | 'edge'
  | 'ost_dual_intersection'
  | 'ost_guide'
  | 'grid'
  | 'free';

export interface TrackingGuide {
  axis: TrackingAxis;
  reference: TrackingReference;
}

export interface DraftingSnapResult {
  point: Point;
  kind: SnapKind;
  lockedVertex: TrackingReference | null;
  acquiredPrimary: TrackingReference | null;
  acquiredSecondary: TrackingReference | null;
  trackingGuides: readonly TrackingGuide[];
  isClosingVertex: boolean;
  /** Remaining dwell ms if hovering over a new OST candidate; null if no timer needed. */
  pendingDwellMs: number | null;
}

export interface ResolveSnapOptions {
  /** Pixels per canonical foot (must be > 0). */
  scalePxPerFt: number;
  /** Resolved modifiers from `DraftingModifierController`. */
  modifiers: ResolvedDraftModifiers;
  /** True when drafting a polygon that can close onto `draftPoints[0]`. */
  canClosePolygon?: boolean;
  /** Current timestamp in ms (for deterministic OST dwell testing). */
  nowMs?: number;
}

function sameRef(a: TrackingReference | null, b: TrackingReference | null): boolean {
  return (
    a !== null &&
    b !== null &&
    a.id === b.id &&
    Math.abs(a.point.x - b.point.x) <= COINCIDENT_EPS_FT &&
    Math.abs(a.point.y - b.point.y) <= COINCIDENT_EPS_FT
  );
}

function samePoint(a: Point, b: Point): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) <= COINCIDENT_EPS_FT;
}

function mergeTrackingReferences(
  vertices: readonly TrackingReference[],
  draftPoints: readonly Point[]
): TrackingReference[] {
  const merged: TrackingReference[] = [];
  const seen = new Set<string>();
  const add = (ref: TrackingReference) => {
    const key = `${Math.round(ref.point.x * 1e5)}:${Math.round(ref.point.y * 1e5)}`;
    if (seen.has(key)) return;
    seen.add(key);
    merged.push(ref);
  };
  for (const v of vertices) add(v);
  draftPoints.forEach((p, idx) => add({ id: `draft:${idx}`, point: { x: p.x, y: p.y } }));
  return merged;
}

export class DraftingSnapEngine {
  private readonly primaryTracking = new ObjectSnapTracking<TrackingReference>();
  private secondaryRef: TrackingReference | null = null;
  private secondaryAxis: TrackingAxis | null = null;
  private lockedVertex: TrackingReference | null = null;

  get acquiredPrimary(): TrackingReference | null {
    return this.primaryTracking.acquired;
  }

  get acquiredSecondary(): TrackingReference | null {
    return this.primaryTracking.overridden ? null : this.secondaryRef;
  }

  get currentLockedVertex(): TrackingReference | null {
    return this.lockedVertex;
  }

  reset(): void {
    this.primaryTracking.reset();
    this.secondaryRef = null;
    this.secondaryAxis = null;
    this.lockedVertex = null;
  }

  clearHover(): void {
    this.primaryTracking.clearHover();
    this.secondaryAxis = null;
  }

  private retainSecondary(references: readonly TrackingReference[]): void {
    if (
      this.secondaryRef &&
      !references.some((ref) => sameRef(ref, this.secondaryRef))
    ) {
      this.secondaryRef = null;
      this.secondaryAxis = null;
    }
    const primary = this.primaryTracking.acquired;
    if (primary && this.secondaryRef && sameRef(primary, this.secondaryRef)) {
      this.secondaryRef = null;
      this.secondaryAxis = null;
    }
  }

  /**
   * Update OST dwell state for a pointer location.
   * When a second distinct reference finishes dwelling, the previous primary
   * shifts into `secondaryRef` so dual-ray perpendicular intersections work seamlessly.
   */
  hover(
    raw: Point,
    provider: DraftingGeometryProvider,
    scalePxPerFt: number,
    snapsEnabled: boolean,
    nowMs: number = Date.now()
  ): number | null {
    const scale = Math.max(scalePxPerFt, 1);
    this.primaryTracking.setOverride(!snapsEnabled);
    if (!snapsEnabled) {
      this.secondaryAxis = null;
      return null;
    }
    const references = mergeTrackingReferences(
      provider.getVertices(),
      provider.getDraftPoints()
    );
    const prevPrimary = this.primaryTracking.acquired;
    const remaining = this.primaryTracking.hover(raw, scale, references, nowMs);
    const nextPrimary = this.primaryTracking.acquired;
    if (nextPrimary && prevPrimary && !sameRef(prevPrimary, nextPrimary)) {
      this.secondaryRef = prevPrimary;
      this.secondaryAxis = null;
    }
    this.retainSecondary(references);
    return remaining;
  }

  resolve(
    raw: Point,
    provider: DraftingGeometryProvider,
    options: ResolveSnapOptions
  ): DraftingSnapResult {
    const scale = Math.max(options.scalePxPerFt, 1);
    const { modifiers } = options;
    const draftPoints = provider.getDraftPoints();
    const anchor = draftPoints.length > 0 ? draftPoints[draftPoints.length - 1] : null;
    const closeTarget =
      options.canClosePolygon && draftPoints.length >= 3 ? draftPoints[0] : null;

    // Sync Hold-S bypass with underlying ObjectSnapTracking
    this.primaryTracking.setOverride(!modifiers.snapsEnabled);

    // Compute directional constraint (Ortho 90° or optional angle snap)
    let constrained: Point = { x: raw.x, y: raw.y };
    let travel: { axis: TrackingAxis; start: Point } | undefined;

    if (anchor) {
      const dx = raw.x - anchor.x;
      const dy = raw.y - anchor.y;
      if (modifiers.effectiveOrtho) {
        if (Math.abs(dx) >= Math.abs(dy)) {
          constrained = { x: raw.x, y: anchor.y };
          travel = { axis: 'x', start: anchor };
        } else {
          constrained = { x: anchor.x, y: raw.y };
          travel = { axis: 'y', start: anchor };
        }
      } else if (modifiers.snapsEnabled && modifiers.angleSnapIncrement > 0) {
        constrained = snapAngle(anchor, raw, modifiers.angleSnapIncrement, false);
        if (
          Math.abs(constrained.y - anchor.y) <= 1e-4 &&
          Math.abs(constrained.x - anchor.x) > 1e-4
        ) {
          constrained = { x: constrained.x, y: anchor.y };
          travel = { axis: 'x', start: anchor };
        } else if (
          Math.abs(constrained.x - anchor.x) <= 1e-4 &&
          Math.abs(constrained.y - anchor.y) > 1e-4
        ) {
          constrained = { x: anchor.x, y: constrained.y };
          travel = { axis: 'y', start: anchor };
        }
      } else if (modifiers.snapsEnabled) {
        const axisTolWorld = 18 / scale;
        const nearH =
          Math.abs(dx) > 1e-4 &&
          Math.abs(dy) <= Math.max(axisTolWorld, Math.abs(dx) * 0.2);
        const nearV =
          Math.abs(dy) > 1e-4 &&
          Math.abs(dx) <= Math.max(axisTolWorld, Math.abs(dy) * 0.2);
        if (nearH && (!nearV || Math.abs(dx) >= Math.abs(dy))) {
          travel = { axis: 'x', start: anchor };
        } else if (nearV) {
          travel = { axis: 'y', start: anchor };
        }
      }
    }

    // 1. Hold-S freeform override: bypass all optional snaps, OST, and grid
    if (!modifiers.snapsEnabled) {
      this.lockedVertex = null;
      return {
        point: constrained,
        kind: 'free',
        lockedVertex: null,
        acquiredPrimary: null,
        acquiredSecondary: null,
        trackingGuides: [],
        isClosingVertex: false,
        pendingDwellMs: null,
      };
    }

    const references = mergeTrackingReferences(provider.getVertices(), draftPoints);
    const pendingDwellMs = this.hover(
      raw,
      provider,
      scale,
      modifiers.snapsEnabled,
      options.nowMs
    );
    this.primaryTracking.retainEligible(references);
    this.retainSecondary(references);

    // 2. Priority 1: Close-vertex lock for active polygons (>= 3 points)
    if (closeTarget) {
      const closePx = Math.hypot(raw.x - closeTarget.x, raw.y - closeTarget.y) * scale;
      if (closePx <= ENDPOINT_CAPTURE_PX) {
        const closeRef =
          references.find((r) => samePoint(r.point, closeTarget)) ?? {
            id: 'draft:0',
            point: { x: closeTarget.x, y: closeTarget.y },
          };
        this.lockedVertex = closeRef;
        this.primaryTracking.releaseGuide();
        this.secondaryAxis = null;
        return {
          point: { x: closeTarget.x, y: closeTarget.y },
          kind: 'close_vertex',
          lockedVertex: closeRef,
          acquiredPrimary: this.primaryTracking.acquired,
          acquiredSecondary: this.secondaryRef,
          trackingGuides: [],
          isClosingVertex: true,
          pendingDwellMs,
        };
      }
    }

    // 3. Priority 2: Sticky OSNAP (15px capture / 30px release hysteresis)
    if (this.lockedVertex) {
      const stillValid = references.some((r) => sameRef(r, this.lockedVertex));
      const lockPx =
        Math.hypot(
          raw.x - this.lockedVertex.point.x,
          raw.y - this.lockedVertex.point.y
        ) * scale;
      if (stillValid && lockPx <= ENDPOINT_RELEASE_PX) {
        this.primaryTracking.releaseGuide();
        this.secondaryAxis = null;
        const isClose = Boolean(
          closeTarget && samePoint(this.lockedVertex.point, closeTarget)
        );
        return {
          point: { x: this.lockedVertex.point.x, y: this.lockedVertex.point.y },
          kind: isClose ? 'close_vertex' : 'vertex',
          lockedVertex: this.lockedVertex,
          acquiredPrimary: this.primaryTracking.acquired,
          acquiredSecondary: this.secondaryRef,
          trackingGuides: [],
          isClosingVertex: isClose,
          pendingDwellMs,
        };
      }
      this.lockedVertex = null;
    }

    let nearestRef: TrackingReference | null = null;
    let nearestPx = ENDPOINT_CAPTURE_PX;
    for (const ref of references) {
      const px = Math.hypot(raw.x - ref.point.x, raw.y - ref.point.y) * scale;
      if (px < nearestPx || (px === nearestPx && (!nearestRef || ref.id < nearestRef.id))) {
        nearestPx = px;
        nearestRef = ref;
      }
    }
    if (nearestRef) {
      this.lockedVertex = nearestRef;
      this.primaryTracking.releaseGuide();
      this.secondaryAxis = null;
      const isClose = Boolean(closeTarget && samePoint(nearestRef.point, closeTarget));
      return {
        point: { x: nearestRef.point.x, y: nearestRef.point.y },
        kind: isClose ? 'close_vertex' : 'vertex',
        lockedVertex: nearestRef,
        acquiredPrimary: this.primaryTracking.acquired,
        acquiredSecondary: this.secondaryRef,
        trackingGuides: [],
        isClosingVertex: isClose,
        pendingDwellMs,
      };
    }

    // 4. Priority 3: Segment / edge snap (12px screen tolerance)
    const edgeCaptureWorld = EDGE_CAPTURE_PX / scale;
    const probePoint = modifiers.effectiveOrtho ? constrained : raw;
    let bestEdgePoint: Point | null = null;
    let bestEdgeDist = edgeCaptureWorld;
    for (const [a, b] of provider.getSegments()) {
      const proj = projectPointOntoSegment(probePoint, a, b);
      if (proj.distance <= bestEdgeDist) {
        bestEdgeDist = proj.distance;
        bestEdgePoint = proj.point;
      }
    }
    if (bestEdgePoint) {
      this.primaryTracking.releaseGuide();
      this.secondaryAxis = null;
      return {
        point: bestEdgePoint,
        kind: 'edge',
        lockedVertex: null,
        acquiredPrimary: this.primaryTracking.acquired,
        acquiredSecondary: this.secondaryRef,
        trackingGuides: [],
        isClosingVertex: false,
        pendingDwellMs,
      };
    }

    // 5. Priority 4: OST Dual-Ray Perpendicular Intersection & Single-Ray Guide
    const primary = this.primaryTracking.acquired;
    const secondary = this.secondaryRef;

    if (primary && secondary) {
      const dual = this.resolveDualRayIntersection(raw, scale, primary, secondary, travel);
      if (dual) {
        return {
          point: dual.point,
          kind: 'ost_dual_intersection',
          lockedVertex: null,
          acquiredPrimary: primary,
          acquiredSecondary: secondary,
          trackingGuides: dual.guides,
          isClosingVertex: false,
          pendingDwellMs,
        };
      }
    }

    const primaryProj = this.primaryTracking.project(raw, scale, travel);
    if (primaryProj) {
      const isAnchorIntersection = Boolean(travel);
      return {
        point: primaryProj.point,
        kind: isAnchorIntersection ? 'ost_dual_intersection' : 'ost_guide',
        lockedVertex: null,
        acquiredPrimary: primary,
        acquiredSecondary: secondary,
        trackingGuides: [{ axis: primaryProj.axis, reference: primaryProj.reference }],
        isClosingVertex: false,
        pendingDwellMs,
      };
    }

    if (secondary) {
      const secProj = this.projectSingleReference(raw, scale, secondary, travel);
      if (secProj) {
        const isAnchorIntersection = Boolean(travel);
        return {
          point: secProj.point,
          kind: isAnchorIntersection ? 'ost_dual_intersection' : 'ost_guide',
          lockedVertex: null,
          acquiredPrimary: primary,
          acquiredSecondary: secondary,
          trackingGuides: [{ axis: secProj.axis, reference: secondary }],
          isClosingVertex: false,
          pendingDwellMs,
        };
      }
    }

    // 6. Priority 5: Grid snap
    if (modifiers.gridSnapEnabled) {
      const snapped = snapPointToGrid(constrained, modifiers.gridSnapSize);
      const gridPoint: Point =
        anchor && modifiers.effectiveOrtho && travel
          ? travel.axis === 'x'
            ? { x: snapped.x, y: anchor.y }
            : { x: anchor.x, y: snapped.y }
          : snapped;
      return {
        point: gridPoint,
        kind: 'grid',
        lockedVertex: null,
        acquiredPrimary: primary,
        acquiredSecondary: secondary,
        trackingGuides: [],
        isClosingVertex: false,
        pendingDwellMs,
      };
    }

    // 7. Priority 6: Free
    return {
      point: constrained,
      kind: 'free',
      lockedVertex: null,
      acquiredPrimary: primary,
      acquiredSecondary: secondary,
      trackingGuides: [],
      isClosingVertex: false,
      pendingDwellMs,
    };
  }

  private resolveDualRayIntersection(
    raw: Point,
    scale: number,
    a: TrackingReference,
    b: TrackingReference,
    travel?: { axis: TrackingAxis; start: Point }
  ): { point: Point; guides: TrackingGuide[] } | null {
    const candidates: Array<{ point: Point; guides: TrackingGuide[] }> = [];
    if (Math.abs(a.point.x - b.point.x) > COINCIDENT_EPS_FT && Math.abs(a.point.y - b.point.y) > COINCIDENT_EPS_FT) {
      candidates.push(
        {
          point: { x: a.point.x, y: b.point.y },
          guides: [
            { axis: 'x', reference: a },
            { axis: 'y', reference: b },
          ],
        },
        {
          point: { x: b.point.x, y: a.point.y },
          guides: [
            { axis: 'x', reference: b },
            { axis: 'y', reference: a },
          ],
        }
      );
    }

    let best: { point: Point; guides: TrackingGuide[]; distPx: number } | null = null;
    for (const c of candidates) {
      if (travel) {
        const fixedAxis: TrackingAxis = travel.axis === 'x' ? 'y' : 'x';
        if (Math.abs(c.point[fixedAxis] - travel.start[fixedAxis]) > COINCIDENT_EPS_FT) {
          continue;
        }
      }
      const dxPx = Math.abs(raw.x - c.point.x) * scale;
      const dyPx = Math.abs(raw.y - c.point.y) * scale;
      if (dxPx <= TRACKING_CAPTURE_PX && dyPx <= TRACKING_CAPTURE_PX) {
        const distPx = Math.hypot(dxPx, dyPx);
        if (!best || distPx < best.distPx) {
          best = { ...c, distPx };
        }
      }
    }
    return best ? { point: best.point, guides: best.guides } : null;
  }

  private projectSingleReference(
    raw: Point,
    scale: number,
    reference: TrackingReference,
    travel?: { axis: TrackingAxis; start: Point }
  ): { axis: TrackingAxis; point: Point } | null {
    const distance = (axis: TrackingAxis) =>
      Math.abs(raw[axis] - reference.point[axis]) * scale;
    const eligible = (axis: TrackingAxis) =>
      !travel ||
      (travel.axis === axis && travel.start[axis] !== reference.point[axis]);

    let axis = this.secondaryAxis;
    if (!axis || !eligible(axis) || distance(axis) > TRACKING_RELEASE_PX) {
      const dx = eligible('x') ? distance('x') : Infinity;
      const dy = eligible('y') ? distance('y') : Infinity;
      axis = dx <= dy ? 'x' : 'y';
      if (distance(axis) > TRACKING_CAPTURE_PX || !eligible(axis)) axis = null;
    }
    this.secondaryAxis = axis;
    if (!axis) return null;
    return {
      axis,
      point: { ...(travel?.start ?? raw), [axis]: reference.point[axis] },
    };
  }
}
