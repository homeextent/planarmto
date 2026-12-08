import type { ActiveTool, ExteriorCladdingMaterial, SelectionState } from '../types';
import type { Point } from '../engine/measurements/measurementTypes';
import { snapAngle } from '../engine/cadMath';
import {
  ENDPOINT_CAPTURE_PX,
  ENDPOINT_RELEASE_PX,
  ObjectSnapTracking,
  type TrackingAxis,
  type TrackingReference,
} from '../engine/objectSnapTracking';
import {
  DEFAULT_ELEVATION_ASSEMBLY_ENVELOPE,
  DEFAULT_ELEVATION_OPENING_DEDUCTIONS,
  ELEVATION_LINEAR_CATEGORY_LABELS,
  ELEVATION_MIN_AREA_SF,
  ELEVATION_MIN_LENGTH_FT,
  ELEVATION_OPENING_TYPE_LABELS,
  cleanPolygonVertices,
  divideElevationSurfaceRegion,
  isPolygonContainedIn,
  isSimplePolygon,
  pointInOrOnPolygon,
  polygonArea,
  polygonCentroid,
  polylineLength,
  resolveElevationMovingEntityIds,
  type ElevationAssemblyRecord,
  type ElevationEntity,
  type ElevationLinearCategory,
  type ElevationLinearEntity,
  type ElevationOpeningEntity,
  type ElevationSurfaceEntity,
} from '../engine/measurements/elevationModel';

export const ELEVATION_LINEAR_CATEGORY_COLORS: Record<ElevationLinearCategory, string> = {
  trim_band: '#fb7185',
  corner_trim: '#fb923c',
  j_channel: '#a3e635',
  flashing: '#22d3ee',
  water_table: '#c084fc',
  opening_trim: '#facc15',
  custom_linear: '#e879f9',
};
import { EXTERIOR_CLADDING_LABELS } from '../engine/measurements/floor/exteriorEnvelope';
import type { ElevationDraftOptions } from './ElevationToolbar';

export function isElevationDrawingTool(tool: ActiveTool): boolean {
  return (
    tool === 'elevation_surface_rect' ||
    tool === 'elevation_surface_polygon' ||
    tool === 'elevation_divide_surface' ||
    tool === 'elevation_opening_rect' ||
    tool === 'elevation_opening_polygon' ||
    tool === 'elevation_linear'
  );
}

export function getElevationCladdingStyle(
  cladding: ExteriorCladdingMaterial,
  excluded?: boolean
): { fill: string; stroke: string } {
  if (excluded || cladding === 'none') {
    return { fill: 'rgba(100, 116, 139, 0.14)', stroke: '#94a3b8' };
  }
  switch (cladding) {
    case 'vinyl_siding':
      return { fill: 'rgba(56, 189, 248, 0.22)', stroke: '#38bdf8' };
    case 'vinyl_board_batten':
      return { fill: 'rgba(139, 92, 246, 0.22)', stroke: '#a78bfa' };
    case 'brick_veneer':
      return { fill: 'rgba(244, 63, 94, 0.24)', stroke: '#fb7185' };
    case 'fiber_cement':
      return { fill: 'rgba(16, 185, 129, 0.22)', stroke: '#34d399' };
    case 'stucco':
      return { fill: 'rgba(245, 158, 11, 0.22)', stroke: '#fbbf24' };
  }
}

export function collectElevationSnapVertices(entities: readonly ElevationEntity[]): Point[] {
  const pts: Point[] = [];
  for (const e of entities) {
    if (e.kind === 'elevationSurface') {
      pts.push(...e.polygon);
      for (const r of e.regions) pts.push(...r.polygon);
    } else if (e.kind === 'elevationOpening') {
      pts.push(...e.polygon);
    } else if (e.kind === 'elevationLinear') {
      pts.push(...e.points);
    }
  }
  return pts;
}

export function collectElevationTrackingReferences(
  entities: readonly ElevationEntity[],
  draftPoints: readonly Point[]
): TrackingReference[] {
  const refs: TrackingReference[] = [];
  const seen = new Set<string>();
  const add = (id: string, point: Point) => {
    const key = `${Math.round(point.x * 1e5)}:${Math.round(point.y * 1e5)}`;
    if (seen.has(key)) return;
    seen.add(key);
    refs.push({ id, point: { x: point.x, y: point.y } });
  };
  for (const e of entities) {
    if (e.kind === 'elevationSurface') {
      e.polygon.forEach((p, i) => add(`${e.id}:h:${i}`, p));
      e.regions.forEach((r) => r.polygon.forEach((p, i) => add(`${r.id}:r:${i}`, p)));
    } else if (e.kind === 'elevationOpening') {
      e.polygon.forEach((p, i) => add(`${e.id}:o:${i}`, p));
    } else if (e.kind === 'elevationLinear') {
      e.points.forEach((p, i) => add(`${e.id}:l:${i}`, p));
    }
  }
  draftPoints.forEach((p, i) => add(`draft:${i}`, p));
  return refs;
}

export function collectElevationEdges(entities: readonly ElevationEntity[]): Array<[Point, Point]> {
  const edges: Array<[Point, Point]> = [];
  for (const e of entities) {
    if (e.kind === 'elevationSurface') {
      for (let i = 0; i < e.polygon.length; i++) {
        edges.push([e.polygon[i], e.polygon[(i + 1) % e.polygon.length]]);
      }
      for (const div of e.divisions ?? []) {
        edges.push([div.start, div.end]);
      }
    } else if (e.kind === 'elevationOpening') {
      for (let i = 0; i < e.polygon.length; i++) {
        edges.push([e.polygon[i], e.polygon[(i + 1) % e.polygon.length]]);
      }
    } else if (e.kind === 'elevationLinear') {
      for (let i = 0; i < e.points.length - 1; i++) {
        edges.push([e.points[i], e.points[i + 1]]);
      }
    }
  }
  return edges;
}

export interface ElevationSnapResult {
  point: Point;
  type: 'vertex' | 'edge' | 'tracking' | 'grid' | 'free';
  lockedVertex: TrackingReference | null;
  acquired: TrackingReference | null;
  trackingAxis: TrackingAxis | null;
  trackingReference: TrackingReference | null;
  isClosingVertex: boolean;
}

function projectPointOntoSegment(p: Point, a: Point, b: Point): { point: Point; dist: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-12) return { point: a, dist: Math.hypot(p.x - a.x, p.y - a.y) };
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  const proj = { x: a.x + t * dx, y: a.y + t * dy };
  return { point: proj, dist: Math.hypot(p.x - proj.x, p.y - proj.y) };
}

/**
 * Unified Elevation OSNAP + OST placement resolver (UWS-DRF-03, UWS-DRF-04).
 * Priority: direct sticky vertex (15px capture / 30px breakout) > edge snap > OST tracking guide > grid > free.
 * Hold-S override (`tracking.overridden`) bypasses all optional vertex, edge, tracking, and grid snaps.
 */
export function resolveElevationPlacementPoint(
  raw: Point,
  entities: readonly ElevationEntity[],
  draftPoints: readonly Point[],
  scalePxPerFt: number,
  tracking: ObjectSnapTracking<TrackingReference>,
  lockedVertexRef: { current: TrackingReference | null },
  options: {
    tool: ActiveTool;
    gridSnap: boolean;
    gridSnapSize: number;
    ortho: boolean;
    angleSnapIncrement?: number;
  }
): ElevationSnapResult {
  const scale = Math.max(scalePxPerFt, 1);
  const anchor = draftPoints.length > 0 ? draftPoints[draftPoints.length - 1] : null;
  const canClosePolygon =
    (options.tool === 'elevation_surface_polygon' || options.tool === 'elevation_opening_polygon') &&
    draftPoints.length >= 3;
  const closeTarget = canClosePolygon ? draftPoints[0] : null;

  const isRectTool =
    options.tool === 'elevation_surface_rect' ||
    options.tool === 'elevation_opening_rect';
  let constrained = { x: raw.x, y: raw.y };
  let travel: { axis: TrackingAxis; start: Point } | undefined;
  if (anchor && !isRectTool) {
    const dx = raw.x - anchor.x;
    const dy = raw.y - anchor.y;
    if (options.ortho) {
      if (Math.abs(dx) >= Math.abs(dy)) {
        constrained = { x: raw.x, y: anchor.y };
        travel = { axis: 'x', start: anchor };
      } else {
        constrained = { x: anchor.x, y: raw.y };
        travel = { axis: 'y', start: anchor };
      }
    } else if (!tracking.overridden) {
      if (options.angleSnapIncrement && options.angleSnapIncrement > 0) {
        constrained = snapAngle(anchor, raw, options.angleSnapIncrement, false);
        if (Math.abs(constrained.y - anchor.y) <= 1e-4 && Math.abs(constrained.x - anchor.x) > 1e-4) {
          constrained.y = anchor.y;
          travel = { axis: 'x', start: anchor };
        } else if (Math.abs(constrained.x - anchor.x) <= 1e-4 && Math.abs(constrained.y - anchor.y) > 1e-4) {
          constrained.x = anchor.x;
          travel = { axis: 'y', start: anchor };
        }
      } else {
        const axisTolWorld = 18 / scale;
        const nearH = Math.abs(dx) > 1e-4 && Math.abs(dy) <= Math.max(axisTolWorld, Math.abs(dx) * 0.2);
        const nearV = Math.abs(dy) > 1e-4 && Math.abs(dx) <= Math.max(axisTolWorld, Math.abs(dy) * 0.2);
        if (nearH && (!nearV || Math.abs(dx) >= Math.abs(dy))) {
          travel = { axis: 'x', start: anchor };
        } else if (nearV) {
          travel = { axis: 'y', start: anchor };
        }
      }
    }
  }

  // Temporary hold-S override bypasses all optional snaps & tracking
  if (tracking.overridden) {
    lockedVertexRef.current = null;
    return {
      point: constrained,
      type: 'free',
      lockedVertex: null,
      acquired: null,
      trackingAxis: null,
      trackingReference: null,
      isClosingVertex: false,
    };
  }

  const references = collectElevationTrackingReferences(entities, draftPoints);
  tracking.retainEligible(references);

  // 1. Sticky vertex OSNAP (15px capture / 30px breakout hysteresis)
  const existingLock = lockedVertexRef.current;
  if (existingLock) {
    const stillValid = references.some(
      (r) =>
        r.id === existingLock.id &&
        r.point.x === existingLock.point.x &&
        r.point.y === existingLock.point.y
    );
    const lockDistPx = Math.hypot(raw.x - existingLock.point.x, raw.y - existingLock.point.y) * scale;
    if (stillValid && lockDistPx <= ENDPOINT_RELEASE_PX) {
      tracking.releaseGuide();
      const isClose =
        !!closeTarget &&
        Math.hypot(existingLock.point.x - closeTarget.x, existingLock.point.y - closeTarget.y) <= 1e-6;
      return {
        point: { x: existingLock.point.x, y: existingLock.point.y },
        type: 'vertex',
        lockedVertex: existingLock,
        acquired: tracking.acquired,
        trackingAxis: null,
        trackingReference: null,
        isClosingVertex: isClose,
      };
    }
    lockedVertexRef.current = null;
  }

  let nearestRef: TrackingReference | null = null;
  let nearestPx = ENDPOINT_CAPTURE_PX;
  for (const ref of references) {
    const px = Math.hypot(raw.x - ref.point.x, raw.y - ref.point.y) * scale;
    if (px <= nearestPx) {
      nearestPx = px;
      nearestRef = ref;
    }
  }
  if (nearestRef) {
    lockedVertexRef.current = nearestRef;
    tracking.releaseGuide();
    const isClose =
      !!closeTarget &&
      Math.hypot(nearestRef.point.x - closeTarget.x, nearestRef.point.y - closeTarget.y) <= 1e-6;
    return {
      point: { x: nearestRef.point.x, y: nearestRef.point.y },
      type: 'vertex',
      lockedVertex: nearestRef,
      acquired: tracking.acquired,
      trackingAxis: null,
      trackingReference: null,
      isClosingVertex: isClose,
    };
  }

  // 2. Direct edge snap onto existing elevation edges (12px screen tolerance)
  const edgeCaptureWorld = 12 / scale;
  const edges = collectElevationEdges(entities);
  let bestEdgePoint: Point | null = null;
  let bestEdgeDist = edgeCaptureWorld;
  for (const [a, b] of edges) {
    const res = projectPointOntoSegment(raw, a, b);
    if (res.dist <= bestEdgeDist) {
      bestEdgeDist = res.dist;
      bestEdgePoint = res.point;
    }
  }
  if (bestEdgePoint) {
    tracking.releaseGuide();
    return {
      point: bestEdgePoint,
      type: 'edge',
      lockedVertex: null,
      acquired: tracking.acquired,
      trackingAxis: null,
      trackingReference: null,
      isClosingVertex: false,
    };
  }

  // 3. OST alignment tracking guide (12px capture / 18px release; never closes polygon on its own)
  const guide =
    tracking.project(constrained, scale, travel) ??
    (travel && !options.ortho ? tracking.project(constrained, scale) : null);
  if (guide) {
    return {
      point: { x: guide.point.x, y: guide.point.y },
      type: 'tracking',
      lockedVertex: null,
      acquired: tracking.acquired,
      trackingAxis: guide.axis,
      trackingReference: guide.reference,
      isClosingVertex: false,
    };
  }

  // 4. Grid snap
  if (options.gridSnap && options.gridSnapSize > 0) {
    const gridPt = {
      x: Math.round(constrained.x / options.gridSnapSize) * options.gridSnapSize,
      y: Math.round(constrained.y / options.gridSnapSize) * options.gridSnapSize,
    };
    if (options.ortho && anchor) {
      if (Math.abs(raw.x - anchor.x) >= Math.abs(raw.y - anchor.y)) {
        gridPt.y = anchor.y;
      } else {
        gridPt.x = anchor.x;
      }
    }
    return {
      point: gridPt,
      type: 'grid',
      lockedVertex: null,
      acquired: tracking.acquired,
      trackingAxis: null,
      trackingReference: null,
      isClosingVertex: false,
    };
  }

  // 5. Free fallback
  return {
    point: constrained,
    type: 'free',
    lockedVertex: null,
    acquired: tracking.acquired,
    trackingAxis: null,
    trackingReference: null,
    isClosingVertex: false,
  };
}

function pointToSegmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-12) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function hitTestElevationEntities(
  worldPoint: Point,
  entities: readonly ElevationEntity[],
  toleranceWorld: number
): SelectionState | null {
  // 1. Openings (top-most)
  for (let i = entities.length - 1; i >= 0; i--) {
    const e = entities[i];
    if (e.kind === 'elevationOpening' && pointInOrOnPolygon(worldPoint, e.polygon, toleranceWorld * 0.25)) {
      return { type: 'elevation', id: e.id };
    }
  }
  // 2. Linear features
  for (let i = entities.length - 1; i >= 0; i--) {
    const e = entities[i];
    if (e.kind === 'elevationLinear') {
      for (let j = 0; j < e.points.length - 1; j++) {
        if (pointToSegmentDistance(worldPoint, e.points[j], e.points[j + 1]) <= toleranceWorld) {
          return { type: 'elevation', id: e.id };
        }
      }
    }
  }
  // 3. Surface regions / Host surfaces
  for (let i = entities.length - 1; i >= 0; i--) {
    const e = entities[i];
    if (e.kind === 'elevationSurface') {
      for (let rIdx = e.regions.length - 1; rIdx >= 0; rIdx--) {
        if (pointInOrOnPolygon(worldPoint, e.regions[rIdx].polygon)) {
          return { type: 'elevation', id: e.id, regionId: e.regions[rIdx].id };
        }
      }
      if (pointInOrOnPolygon(worldPoint, e.polygon)) {
        return { type: 'elevation', id: e.id, regionId: e.regions[0]?.id };
      }
    }
  }
  return null;
}

function makeUid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function nextElevationAssemblyName(assemblies: readonly ElevationAssemblyRecord[]): string {
  const existing = new Set(assemblies.map((a) => a.name.trim().toLowerCase()));
  let n = assemblies.length + 1;
  while (existing.has(`elevation ${n}`)) n++;
  return `Elevation ${n}`;
}

export function ensureTargetElevationAssembly(
  assemblies: readonly ElevationAssemblyRecord[],
  preferredAssemblyId: string
): { assemblies: ElevationAssemblyRecord[]; assemblyId: string } {
  if (preferredAssemblyId && assemblies.some((a) => a.id === preferredAssemblyId)) {
    return { assemblies: [...assemblies], assemblyId: preferredAssemblyId };
  }
  const id = makeUid('elev_asm');
  const created: ElevationAssemblyRecord = {
    id,
    name: nextElevationAssemblyName(assemblies),
    defaultEnvelope: { ...DEFAULT_ELEVATION_ASSEMBLY_ENVELOPE },
  };
  return { assemblies: [...assemblies, created], assemblyId: id };
}

export function buildElevationRectPolygon(a: Point, b: Point): Point[] {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  return [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ];
}

export function commitElevationSurface(
  polygon: readonly Point[],
  assemblies: readonly ElevationAssemblyRecord[],
  entities: readonly ElevationEntity[],
  draftOptions: ElevationDraftOptions
):
  | {
      ok: true;
      assemblies: ElevationAssemblyRecord[];
      entities: ElevationEntity[];
      selection: SelectionState;
    }
  | { ok: false; reason: string } {
  const cleaned = cleanPolygonVertices(polygon);
  if (!isSimplePolygon(cleaned) || polygonArea(cleaned) < ELEVATION_MIN_AREA_SF) {
    return { ok: false, reason: 'Surface must be a valid closed non-self-intersecting polygon.' };
  }
  const ensured = ensureTargetElevationAssembly(assemblies, draftOptions.activeAssemblyId);
  const surfId = makeUid('elev_surf');
  const regId = makeUid('elev_reg');
  const surfaceCount = entities.filter((e) => e.kind === 'elevationSurface').length;
  const surface: ElevationSurfaceEntity = {
    kind: 'elevationSurface',
    id: surfId,
    physicalId: `phys_${surfId}`,
    assemblyId: ensured.assemblyId,
    label: `Elevation Surface ${surfaceCount + 1}`,
    polygon: cleaned,
    regions: [
      {
        id: regId,
        physicalId: `phys_${regId}`,
        label: 'Primary Region',
        polygon: cleaned,
        cladding: draftOptions.cladding,
      },
    ],
    divisions: [],
  };
  return {
    ok: true,
    assemblies: ensured.assemblies,
    entities: [...entities, surface],
    selection: { type: 'elevation', id: surfId, regionId: regId },
  };
}

export function commitElevationOpening(
  polygon: readonly Point[],
  assemblies: readonly ElevationAssemblyRecord[],
  entities: readonly ElevationEntity[],
  draftOptions: ElevationDraftOptions
):
  | {
      ok: true;
      assemblies: ElevationAssemblyRecord[];
      entities: ElevationEntity[];
      selection: SelectionState;
    }
  | { ok: false; reason: string } {
  const cleaned = cleanPolygonVertices(polygon);
  if (!isSimplePolygon(cleaned) || polygonArea(cleaned) < ELEVATION_MIN_AREA_SF) {
    return { ok: false, reason: 'Opening must be a valid closed non-self-intersecting polygon.' };
  }

  // Host on the elevation surface containing this opening (or containing its centroid; ELEV-B-C02)
  const surfaces = entities.filter(
    (e): e is ElevationSurfaceEntity => e.kind === 'elevationSurface'
  );
  const centroid = polygonCentroid(cleaned);
  const host =
    surfaces.find((s) => isPolygonContainedIn(cleaned, s.polygon)) ??
    surfaces.find((s) => pointInOrOnPolygon(centroid, s.polygon));

  if (!host) {
    return {
      ok: false,
      reason: 'Opening cutout must be placed inside an existing host elevation surface.',
    };
  }

  const openingCount = entities.filter((e) => e.kind === 'elevationOpening').length;
  const opId = makeUid('elev_op');
  const opening: ElevationOpeningEntity = {
    kind: 'elevationOpening',
    id: opId,
    physicalId: `phys_${opId}`,
    assemblyId: host.assemblyId,
    hostSurfaceId: host.id,
    openingType: draftOptions.openingType,
    label: `${ELEVATION_OPENING_TYPE_LABELS[draftOptions.openingType]} ${openingCount + 1}`,
    polygon: cleaned,
    deductions: { ...DEFAULT_ELEVATION_OPENING_DEDUCTIONS },
  };
  return {
    ok: true,
    assemblies: [...assemblies],
    entities: [...entities, opening],
    selection: { type: 'elevation', id: opId },
  };
}

export function commitElevationLinear(
  points: readonly Point[],
  assemblies: readonly ElevationAssemblyRecord[],
  entities: readonly ElevationEntity[],
  draftOptions: ElevationDraftOptions
):
  | {
      ok: true;
      assemblies: ElevationAssemblyRecord[];
      entities: ElevationEntity[];
      selection: SelectionState;
    }
  | { ok: false; reason: string } {
  if (points.length < 2 || polylineLength(points) < ELEVATION_MIN_LENGTH_FT) {
    return { ok: false, reason: 'Linear feature requires at least 2 points with positive length.' };
  }
  // Explicit host association at creation when the run lies entirely within/on one host boundary (ELEV-B-C08)
  const host = entities.find(
    (e): e is ElevationSurfaceEntity =>
      e.kind === 'elevationSurface' && points.every((p) => pointInOrOnPolygon(p, e.polygon))
  );
  const ensured = host
    ? { assemblies: [...assemblies], assemblyId: host.assemblyId }
    : assemblies.length > 0
    ? {
        assemblies: [...assemblies],
        assemblyId:
          draftOptions.activeAssemblyId &&
          assemblies.some((a) => a.id === draftOptions.activeAssemblyId)
            ? draftOptions.activeAssemblyId
            : assemblies[0].id,
      }
    : ensureTargetElevationAssembly(assemblies, draftOptions.activeAssemblyId);
  const linearCount = entities.filter((e) => e.kind === 'elevationLinear').length;
  const id = makeUid('elev_lin');
  const entity: ElevationLinearEntity = {
    kind: 'elevationLinear',
    id,
    physicalId: `phys_${id}`,
    assemblyId: ensured.assemblyId,
    category: draftOptions.linearCategory,
    label: `${ELEVATION_LINEAR_CATEGORY_LABELS[draftOptions.linearCategory]} ${linearCount + 1}`,
    points: points.map((p) => ({ x: p.x, y: p.y })),
    ...(draftOptions.linearMaterial.trim()
      ? { material: draftOptions.linearMaterial.trim() }
      : {}),
    ...(host ? { hostSurfaceId: host.id } : {}),
  };
  return {
    ok: true,
    assemblies: ensured.assemblies,
    entities: [...entities, entity],
    selection: { type: 'elevation', id },
  };
}

export function commitElevationDivideLine(
  lineStart: Point,
  lineEnd: Point,
  assemblies: readonly ElevationAssemblyRecord[],
  entities: readonly ElevationEntity[],
  draftOptions: ElevationDraftOptions,
  preferredSelection: SelectionState
):
  | {
      ok: true;
      assemblies: ElevationAssemblyRecord[];
      entities: ElevationEntity[];
      selection: SelectionState;
    }
  | { ok: false; reason: string } {
  const mid: Point = { x: (lineStart.x + lineEnd.x) / 2, y: (lineStart.y + lineEnd.y) / 2 };
  const surfaces = entities.filter(
    (e): e is ElevationSurfaceEntity => e.kind === 'elevationSurface'
  );

  // Prefer the region whose polygon contains the cut midpoint (or selected surface/region)
  let targetSurface: ElevationSurfaceEntity | undefined;
  let targetRegionId: string | undefined;

  if (preferredSelection.type === 'elevation' && preferredSelection.id) {
    const selSurf = surfaces.find((s) => s.id === preferredSelection.id);
    if (selSurf) {
      const hitReg =
        selSurf.regions.find((r) => pointInOrOnPolygon(mid, r.polygon)) ??
        selSurf.regions.find((r) => r.id === preferredSelection.regionId) ??
        selSurf.regions[0];
      if (hitReg) {
        targetSurface = selSurf;
        targetRegionId = hitReg.id;
      }
    }
  }

  if (!targetSurface) {
    for (const s of surfaces) {
      const hitReg = s.regions.find((r) => pointInOrOnPolygon(mid, r.polygon));
      if (hitReg) {
        targetSurface = s;
        targetRegionId = hitReg.id;
        break;
      }
    }
  }

  if (!targetSurface || !targetRegionId) {
    return {
      ok: false,
      reason: 'Draw the division line across an existing elevation surface or material region.',
    };
  }

  const divId = makeUid('elev_div');
  const newRegId = makeUid('elev_reg');
  const split = divideElevationSurfaceRegion(
    targetSurface,
    targetRegionId,
    lineStart,
    lineEnd,
    {
      divisionId: divId,
      newRegionId: newRegId,
      newRegionPhysicalId: `phys_${newRegId}`,
    },
    draftOptions.cladding
  );
  if (split.ok === false) return { ok: false, reason: split.reason };

  const nextEntities = entities.map((e) =>
    e.id === targetSurface!.id ? split.surface : e
  );
  return {
    ok: true,
    assemblies: [...assemblies],
    entities: nextEntities,
    selection: { type: 'elevation', id: targetSurface.id, regionId: newRegId },
  };
}

export function isElevationEntitySelected(selection: SelectionState, id: string): boolean {
  if (selection.type !== 'elevation') return false;
  return selection.id === id || !!selection.ids?.includes(id);
}

export function getSelectedElevationIds(selection: SelectionState): string[] {
  if (selection.type !== 'elevation') return [];
  if (selection.ids && selection.ids.length > 0) return [...selection.ids];
  if (selection.id) return [selection.id];
  return [];
}

/**
 * Toggles an Elevation entity ID in/out of the active selection for Shift+click
 * multi-selection (ELEV-R1-C), preserving single-item regionId when selecting a single surface.
 */
export function toggleElevationSelectionId(
  current: SelectionState,
  hit: SelectionState
): SelectionState {
  if (hit.type !== 'elevation' || !hit.id) return current;
  const existing = getSelectedElevationIds(current);
  const idx = existing.indexOf(hit.id);
  const next =
    idx >= 0 ? existing.filter((id) => id !== hit.id) : [...existing, hit.id];
  if (next.length === 0) return { type: 'none' };
  if (next.length === 1) {
    return next[0] === hit.id
      ? { type: 'elevation', id: hit.id, ...(hit.regionId ? { regionId: hit.regionId } : {}) }
      : { type: 'elevation', id: next[0] };
  }
  return { type: 'elevation', ids: next };
}

export interface ElevationDragDeltaResult {
  dx: number;
  dy: number;
  snapType: 'vertex' | 'edge' | 'grid' | 'free';
  snapPoint: Point | null;
}

/**
 * Resolves the snapped world translation delta `(dx, dy)` during an Elevation
 * `Select & Move` drag (ELEV-R1-C).
 * Priority: vertex snap (15px, any dragged vertex to any stationary vertex) >
 * edge snap (12px, any dragged vertex to any stationary edge) > grid snap > free.
 * Respects Shift/Ortho axis locking and Hold-S (`snapOverridden`) free bypass.
 */
export function resolveElevationDragDelta(
  rawDx: number,
  rawDy: number,
  entities: readonly ElevationEntity[],
  selectedIds: readonly string[],
  scalePxPerFt: number,
  options: {
    ortho: boolean;
    snapOverridden: boolean;
    gridSnap: boolean;
    gridSnapSize: number;
  }
): ElevationDragDeltaResult {
  const scale = Math.max(scalePxPerFt, 1);
  const lockX = options.ortho && Math.abs(rawDx) < Math.abs(rawDy);
  const lockY = options.ortho && Math.abs(rawDx) >= Math.abs(rawDy);
  const baseDx = lockX ? 0 : rawDx;
  const baseDy = lockY ? 0 : rawDy;

  if (options.snapOverridden) {
    return { dx: baseDx, dy: baseDy, snapType: 'free', snapPoint: null };
  }

  const { movedIds } = resolveElevationMovingEntityIds(entities, selectedIds);
  const movingEntities: ElevationEntity[] = [];
  const stationaryEntities: ElevationEntity[] = [];
  for (const e of entities) {
    if (movedIds.has(e.id)) movingEntities.push(e);
    else stationaryEntities.push(e);
  }

  // Deduplicate dragged & stationary vertices so large multi-select drags stay fast
  const dedupePoints = (pts: readonly Point[]): Point[] => {
    const out: Point[] = [];
    const seen = new Set<string>();
    for (const p of pts) {
      const key = `${Math.round(p.x * 1e5)}:${Math.round(p.y * 1e5)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(p);
    }
    return out;
  };

  const draggedVerts = dedupePoints(collectElevationSnapVertices(movingEntities));
  const stationaryVerts = dedupePoints(collectElevationSnapVertices(stationaryEntities));

  // 1. Vertex snap (15px screen tolerance)
  const vertexTolWorld = ENDPOINT_CAPTURE_PX / scale;
  let bestVertDist = vertexTolWorld;
  let bestVertMatch: { dx: number; dy: number; target: Point } | null = null;
  for (const dv of draggedVerts) {
    const tvx = dv.x + baseDx;
    const tvy = dv.y + baseDy;
    for (const sv of stationaryVerts) {
      const dist = Math.hypot(sv.x - tvx, sv.y - tvy);
      if (dist <= bestVertDist) {
        if (lockX && Math.abs(sv.x - dv.x) > 1e-6) continue;
        if (lockY && Math.abs(sv.y - dv.y) > 1e-6) continue;
        bestVertDist = dist;
        bestVertMatch = {
          dx: lockX ? 0 : sv.x - dv.x,
          dy: lockY ? 0 : sv.y - dv.y,
          target: sv,
        };
      }
    }
  }
  if (bestVertMatch) {
    return {
      dx: bestVertMatch.dx,
      dy: bestVertMatch.dy,
      snapType: 'vertex',
      snapPoint: bestVertMatch.target,
    };
  }

  // 2. Edge snap (12px screen tolerance)
  const edgeTolWorld = 12 / scale;
  const stationaryEdges = collectElevationEdges(stationaryEntities);
  let bestEdgeDist = edgeTolWorld;
  let bestEdgeMatch: { dx: number; dy: number; target: Point } | null = null;
  for (const dv of draggedVerts) {
    const tv: Point = { x: dv.x + baseDx, y: dv.y + baseDy };
    for (const [a, b] of stationaryEdges) {
      const proj = projectPointOntoSegment(tv, a, b);
      if (proj.dist <= bestEdgeDist) {
        if (lockX && Math.abs(proj.point.x - dv.x) > 1e-4) continue;
        if (lockY && Math.abs(proj.point.y - dv.y) > 1e-4) continue;
        bestEdgeDist = proj.dist;
        bestEdgeMatch = {
          dx: lockX ? 0 : proj.point.x - dv.x,
          dy: lockY ? 0 : proj.point.y - dv.y,
          target: proj.point,
        };
      }
    }
  }
  if (bestEdgeMatch) {
    return {
      dx: bestEdgeMatch.dx,
      dy: bestEdgeMatch.dy,
      snapType: 'edge',
      snapPoint: bestEdgeMatch.target,
    };
  }

  // 3. Grid snap fallback
  if (options.gridSnap && options.gridSnapSize > 0) {
    const g = options.gridSnapSize;
    return {
      dx: lockX ? 0 : Math.round(baseDx / g) * g,
      dy: lockY ? 0 : Math.round(baseDy / g) * g,
      snapType: 'grid',
      snapPoint: null,
    };
  }

  // 4. Free fallback
  return { dx: baseDx, dy: baseDy, snapType: 'free', snapPoint: null };
}

export interface ElevationMovePreview {
  entities: readonly ElevationEntity[];
  movedIds: ReadonlySet<string>;
  dx: number;
  dy: number;
  valid: boolean;
  snapType: 'vertex' | 'edge' | 'grid' | 'free';
  snapPoint: Point | null;
  cursor: Point;
}

export function renderElevationWorkspaceOverlay(
  ctx: CanvasRenderingContext2D,
  worldToScreen: (wx: number, wy: number) => { x: number; y: number },
  entities: readonly ElevationEntity[],
  selection: SelectionState,
  hoveredEntityId: string | null,
  draft: {
    tool: ActiveTool;
    points: readonly Point[];
    cursor: Point | null;
    snap: ElevationSnapResult | null;
    closeHovered?: boolean;
  },
  metric: boolean,
  marquee: { start: Point; end: Point } | null = null,
  movePreview: ElevationMovePreview | null = null
): void {
  const fmtArea = (sf: number) =>
    metric ? `${(sf * 0.09290304).toFixed(1)} m²` : `${sf.toFixed(1)} SF`;
  const fmtLen = (ft: number) =>
    metric ? `${(ft * 0.3048).toFixed(2)} m` : `${ft.toFixed(2)} LF`;

  // 0. Ghost origin outlines for entities currently being dragged
  if (movePreview && movePreview.movedIds.size > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 4]);
    for (const orig of entities) {
      if (!movePreview.movedIds.has(orig.id)) continue;
      if (orig.kind === 'elevationLinear') {
        const pts = orig.points.map((p) => worldToScreen(p.x, p.y));
        if (pts.length < 2) continue;
        ctx.beginPath();
        pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
      } else {
        const pts = orig.polygon.map((p) => worldToScreen(p.x, p.y));
        if (pts.length < 3) continue;
        ctx.beginPath();
        pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  const renderEntities = movePreview ? movePreview.entities : entities;

  // 1. Surfaces & Material Regions
  for (const e of renderEntities) {
    if (e.kind !== 'elevationSurface') continue;
    const isSurfSelected = isElevationEntitySelected(selection, e.id);
    const isSurfHovered = hoveredEntityId === e.id;

    for (const reg of e.regions) {
      const style = getElevationCladdingStyle(reg.cladding, e.excluded || reg.excluded);
      const isRegSelected = isSurfSelected && selection.regionId === reg.id;
      const pts = reg.polygon.map((p) => worldToScreen(p.x, p.y));
      if (pts.length < 3) continue;

      ctx.save();
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = style.fill;
      ctx.fill();
      ctx.strokeStyle = isRegSelected ? '#ffffff' : isSurfHovered ? '#38bdf8' : style.stroke;
      ctx.lineWidth = isRegSelected ? 2.5 : 1.5;
      if (e.excluded || reg.excluded) ctx.setLineDash([6, 4]);
      ctx.stroke();

      // Region label & area at centroid
      const c = worldToScreen(polygonCentroid(reg.polygon).x, polygonCentroid(reg.polygon).y);
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const title = reg.label || EXTERIOR_CLADDING_LABELS[reg.cladding];
      const subtitle = fmtArea(polygonArea(reg.polygon));
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillStyle = '#f8fafc';
      ctx.strokeText(title, c.x, c.y - 7);
      ctx.fillText(title, c.x, c.y - 7);
      ctx.font = '500 10px ui-monospace, monospace';
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeText(subtitle, c.x, c.y + 7);
      ctx.fillText(subtitle, c.x, c.y + 7);
      ctx.restore();
    }

    // Outer host boundary crisp outline
    const hostPts = e.polygon.map((p) => worldToScreen(p.x, p.y));
    ctx.save();
    ctx.beginPath();
    hostPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = isSurfSelected ? '#38bdf8' : isSurfHovered ? '#7dd3fc' : '#e2e8f0';
    ctx.lineWidth = isSurfSelected ? 3 : 2;
    ctx.stroke();
    ctx.restore();

    // Division lines
    for (const div of e.divisions ?? []) {
      const a = worldToScreen(div.start.x, div.start.y);
      const b = worldToScreen(div.end.x, div.end.y);
      ctx.save();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 2. Openings
  for (const e of renderEntities) {
    if (e.kind !== 'elevationOpening') continue;
    const isSel = isElevationEntitySelected(selection, e.id);
    const isHov = hoveredEntityId === e.id;
    const pts = e.polygon.map((p) => worldToScreen(p.x, p.y));
    if (pts.length < 3) continue;

    ctx.save();
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fill();
    ctx.strokeStyle = isSel ? '#ffffff' : isHov ? '#fde68a' : '#fbbf24';
    ctx.lineWidth = isSel ? 2.5 : 2;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    const c = worldToScreen(polygonCentroid(e.polygon).x, polygonCentroid(e.polygon).y);
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.95)';
    ctx.fillStyle = '#fde68a';
    const lbl = `${e.label || ELEVATION_OPENING_TYPE_LABELS[e.openingType]} (${fmtArea(
      polygonArea(e.polygon)
    )})`;
    ctx.strokeText(lbl, c.x, c.y);
    ctx.fillText(lbl, c.x, c.y);
    ctx.restore();
  }

  // 3. Linear Features (high-contrast halo + category-coded stroke + vertex markers + offset badge)
  for (const e of renderEntities) {
    if (e.kind !== 'elevationLinear' || e.points.length < 2) continue;
    const isSel = isElevationEntitySelected(selection, e.id);
    const isHov = hoveredEntityId === e.id;
    const pts = e.points.map((p) => worldToScreen(p.x, p.y));
    const catColor = ELEVATION_LINEAR_CATEGORY_COLORS[e.category];
    const strokeColor = isSel ? '#ffffff' : isHov ? '#f8fafc' : catColor;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 7px dark slate contrast halo beneath stroke
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 7;
    ctx.setLineDash([]);
    ctx.stroke();

    // 4.5px (5.5px selected) category-coded rounded-cap stroke
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = isSel ? 5.5 : 4.5;
    if (e.excluded) ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 3.5px endpoint/vertex markers
    for (const pt of pts) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = isSel ? '#ffffff' : catColor;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.95)';
      ctx.stroke();
    }

    // Offset length badge at midpoint of longest segment so label avoids wall corners
    let bestSegIdx = 0;
    let bestSegLen = -1;
    for (let i = 0; i < pts.length - 1; i++) {
      const segLen = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      if (segLen > bestSegLen) {
        bestSegLen = segLen;
        bestSegIdx = i;
      }
    }
    const segA = pts[bestSegIdx];
    const segB = pts[bestSegIdx + 1];
    const midX = (segA.x + segB.x) / 2;
    const midY = (segA.y + segB.y) / 2;
    const segDist = Math.max(bestSegLen, 1);
    const nx = -(segB.y - segA.y) / segDist;
    const ny = (segB.x - segA.x) / segDist;
    // Prefer upward/leftward offset when roughly horizontal/vertical
    const flip = ny > 0.25 ? -1 : 1;
    const badgeX = midX + nx * 16 * flip;
    const badgeY = midY + ny * 16 * flip;

    const text = fmtLen(polylineLength(e.points));
    ctx.font = '600 10px ui-monospace, monospace';
    const textW = ctx.measureText(text).width;
    const padX = 5;
    const badgeW = textW + padX * 2;
    const badgeH = 16;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = isSel ? '#ffffff' : catColor;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(badgeX - badgeW / 2, badgeY - badgeH / 2, badgeW, badgeH, 4);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isSel ? '#ffffff' : catColor;
    ctx.fillText(text, badgeX, badgeY + 0.5);
    ctx.restore();
  }

  // 4. Active Draft Preview
  if (isElevationDrawingTool(draft.tool) && draft.points.length > 0 && draft.cursor) {
    ctx.save();
    const isRect =
      draft.tool === 'elevation_surface_rect' || draft.tool === 'elevation_opening_rect';
    const isDivide = draft.tool === 'elevation_divide_surface';
    const isLinear = draft.tool === 'elevation_linear';

    if (isRect) {
      const rectPoly = buildElevationRectPolygon(draft.points[0], draft.cursor).map((p) =>
        worldToScreen(p.x, p.y)
      );
      ctx.beginPath();
      rectPoly.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle =
        draft.tool === 'elevation_opening_rect'
          ? 'rgba(251, 191, 36, 0.18)'
          : 'rgba(52, 211, 153, 0.18)';
      ctx.fill();
      ctx.strokeStyle = draft.tool === 'elevation_opening_rect' ? '#fbbf24' : '#34d399';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
    } else {
      const isPolyTool =
        draft.tool === 'elevation_surface_polygon' || draft.tool === 'elevation_opening_polygon';
      const activeTarget =
        isPolyTool && draft.points.length >= 3 && (draft.closeHovered || draft.snap?.isClosingVertex)
          ? draft.points[0]
          : draft.cursor;
      const previewPts = [...draft.points, activeTarget].map((p) => worldToScreen(p.x, p.y));
      ctx.beginPath();
      previewPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle =
        draft.closeHovered || draft.snap?.isClosingVertex
          ? '#4ade80'
          : isDivide
          ? '#22d3ee'
          : isLinear
          ? '#fb7185'
          : '#34d399';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.stroke();

      for (const p of draft.points) {
        const q = worldToScreen(p.x, p.y);
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(q.x, q.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 5. OST acquired marker, alignment tracking guide, sticky vertex LOCKED badge, edge snap & close-polygon ring
  if (isElevationDrawingTool(draft.tool)) {
    const snap = draft.snap;
    const isPolyTool =
      draft.tool === 'elevation_surface_polygon' || draft.tool === 'elevation_opening_polygon';

    // Close-polygon target ring on vertex 0 once >= 3 vertices exist
    if (isPolyTool && draft.points.length >= 3) {
      const v0 = worldToScreen(draft.points[0].x, draft.points[0].y);
      const closing = !!snap?.isClosingVertex;
      ctx.save();
      ctx.beginPath();
      ctx.arc(v0.x, v0.y, closing ? 11 : 7, 0, Math.PI * 2);
      ctx.strokeStyle = closing ? '#4ade80' : '#f8fafc';
      ctx.lineWidth = closing ? 2.5 : 1.75;
      ctx.stroke();
      if (closing) {
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fillRect(v0.x + 12, v0.y - 18, 38, 14);
        ctx.fillStyle = '#4ade80';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('CLOSE', v0.x + 15, v0.y - 11);
      }
      ctx.restore();
    }

    // Acquired OST reference marker
    if (snap?.acquired) {
      const acq = worldToScreen(snap.acquired.point.x, snap.acquired.point.y);
      ctx.save();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.arc(acq.x, acq.y, 6, 0, Math.PI * 2);
      ctx.moveTo(acq.x - 9, acq.y);
      ctx.lineTo(acq.x + 9, acq.y);
      ctx.moveTo(acq.x, acq.y - 9);
      ctx.lineTo(acq.x, acq.y + 9);
      ctx.stroke();
      ctx.restore();
    }

    // Active OST dashed alignment tracking guide
    if (snap?.type === 'tracking' && snap.trackingReference) {
      const refScreen = worldToScreen(snap.trackingReference.point.x, snap.trackingReference.point.y);
      const curScreen = worldToScreen(snap.point.x, snap.point.y);
      ctx.save();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(refScreen.x, refScreen.y);
      ctx.lineTo(curScreen.x, curScreen.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(curScreen.x, curScreen.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#22d3ee';
      ctx.fill();
      ctx.restore();
    }

    // Sticky vertex OSNAP: concentric green target rings + "LOCKED" badge
    if (snap?.type === 'vertex' && snap.lockedVertex) {
      const q = worldToScreen(snap.lockedVertex.point.x, snap.lockedVertex.point.y);
      ctx.save();
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(q.x, q.y, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(q.x, q.y, 6, 0, Math.PI * 2);
      ctx.stroke();
      if (!snap.isClosingVertex) {
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fillRect(q.x + 11, q.y - 18, 44, 14);
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 1;
        ctx.strokeRect(q.x + 11, q.y - 18, 44, 14);
        ctx.fillStyle = '#4ade80';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('LOCKED', q.x + 14, q.y - 11);
      }
      ctx.restore();
    }

    // Edge snap diamond indicator
    if (snap?.type === 'edge') {
      const q = worldToScreen(snap.point.x, snap.point.y);
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.moveTo(q.x, q.y - 6);
      ctx.lineTo(q.x + 6, q.y);
      ctx.lineTo(q.x, q.y + 6);
      ctx.lineTo(q.x - 6, q.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // 6. Directional marquee (left→right window = solid blue; right→left crossing = dashed green)
  if (marquee) {
    const a = worldToScreen(marquee.start.x, marquee.start.y);
    const b = worldToScreen(marquee.end.x, marquee.end.y);
    const crossing = marquee.start.x > marquee.end.x;
    ctx.save();
    ctx.strokeStyle = crossing ? '#4ade80' : '#38bdf8';
    ctx.fillStyle = crossing ? 'rgba(74,222,128,.10)' : 'rgba(56,189,248,.10)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash(crossing ? [5, 4] : []);
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.restore();
  }

  // 7. Live Move Preview validation highlight, snap indicator, and ΔX/ΔY readout badge
  if (movePreview && movePreview.movedIds.size > 0) {
    if (!movePreview.valid) {
      ctx.save();
      ctx.strokeStyle = '#f87171';
      ctx.fillStyle = 'rgba(248, 113, 113, 0.22)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      for (const e of movePreview.entities) {
        if (!movePreview.movedIds.has(e.id)) continue;
        if (e.kind === 'elevationLinear') {
          const pts = e.points.map((p) => worldToScreen(p.x, p.y));
          if (pts.length < 2) continue;
          ctx.beginPath();
          pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.stroke();
        } else {
          const pts = e.polygon.map((p) => worldToScreen(p.x, p.y));
          if (pts.length < 3) continue;
          ctx.beginPath();
          pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    if (movePreview.snapPoint) {
      const q = worldToScreen(movePreview.snapPoint.x, movePreview.snapPoint.y);
      ctx.save();
      if (movePreview.snapType === 'vertex') {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 7, 0, Math.PI * 2);
        ctx.stroke();
      } else if (movePreview.snapType === 'edge') {
        ctx.strokeStyle = '#38bdf8';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        ctx.moveTo(q.x, q.y - 6);
        ctx.lineTo(q.x + 6, q.y);
        ctx.lineTo(q.x, q.y + 6);
        ctx.lineTo(q.x - 6, q.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    const cur = worldToScreen(movePreview.cursor.x, movePreview.cursor.y);
    const fmtDelta = (valFt: number) => {
      const sign = valFt >= 0 ? '+' : '-';
      const abs = Math.abs(valFt);
      return metric ? `${sign}${(abs * 0.3048).toFixed(2)} m` : `${sign}${abs.toFixed(2)} ft`;
    };
    const deltaLabel = `ΔX ${fmtDelta(movePreview.dx)}  ΔY ${fmtDelta(movePreview.dy)}`;
    ctx.save();
    ctx.font = '600 10px ui-monospace, monospace';
    const tw = ctx.measureText(deltaLabel).width;
    const bw = tw + 12;
    const bh = 18;
    const bx = cur.x + 14;
    const by = cur.y - 26;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.strokeStyle = movePreview.valid ? '#38bdf8' : '#f87171';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = movePreview.valid ? '#e0f2fe' : '#fecaca';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(deltaLabel, bx + 6, by + bh / 2 + 0.5);
    ctx.restore();
  }
}
