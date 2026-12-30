/**
 * Stage 1 Shared 2D CAD Drafting Core — Rigid-Translation Drag Snap Resolver.
 *
 * Workspace-agnostic `(dx, dy)` delta resolver for rigid `Select & Move` drags
 * across Foundation Option B, Roof C.1S-B1, and future typed workspaces (e.g., Site C.1D).
 *
 * Priority cascade (mirroring `ELEV-R1-C` / `resolveElevationDragDelta`):
 *   1. Hold-S (`snapOverridden`) -> free (preserving Ortho axis lock if held)
 *   2. Vertex snap (15px screen tolerance, any dragged vertex to any stationary vertex)
 *   3. Edge snap (12px screen tolerance, any dragged vertex to any stationary edge)
 *   4. Grid snap fallback
 *   5. Free fallback
 */

import type { Point } from '../../engine/measurements/measurementTypes';
import { projectPointOntoSegment } from '../../engine/cadMath';
import { ENDPOINT_CAPTURE_PX } from '../../engine/objectSnapTracking';
import { EDGE_CAPTURE_PX } from './DraftingSnapEngine';

export interface RigidDragDeltaOptions {
  ortho: boolean;
  snapOverridden: boolean;
  gridSnap: boolean;
  gridSnapSize: number;
}

export interface RigidDragDeltaResult {
  dx: number;
  dy: number;
  snapType: 'vertex' | 'edge' | 'grid' | 'free';
  snapPoint: Point | null;
}

function dedupePoints(pts: readonly Point[]): Point[] {
  const out: Point[] = [];
  const seen = new Set<string>();
  for (const p of pts) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const key = `${Math.round(p.x * 1e5)}:${Math.round(p.y * 1e5)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}

export function resolveRigidDragDelta(
  rawDx: number,
  rawDy: number,
  draggedVertices: readonly Point[],
  stationaryVertices: readonly Point[],
  stationaryEdges: readonly [Point, Point][],
  scalePxPerFt: number,
  options: RigidDragDeltaOptions
): RigidDragDeltaResult {
  const scale = Math.max(scalePxPerFt, 1);
  const lockX = options.ortho && Math.abs(rawDx) < Math.abs(rawDy);
  const lockY = options.ortho && Math.abs(rawDx) >= Math.abs(rawDy);
  const baseDx = lockX ? 0 : rawDx;
  const baseDy = lockY ? 0 : rawDy;

  if (options.snapOverridden) {
    return { dx: baseDx, dy: baseDy, snapType: 'free', snapPoint: null };
  }

  const dragged = dedupePoints(draggedVertices);
  const stationary = dedupePoints(stationaryVertices);

  // 1. Vertex snap (15px screen tolerance)
  const vertexTolWorld = ENDPOINT_CAPTURE_PX / scale;
  let bestVertDist = vertexTolWorld;
  let bestVertMatch: { dx: number; dy: number; target: Point } | null = null;
  for (const dv of dragged) {
    const tvx = dv.x + baseDx;
    const tvy = dv.y + baseDy;
    for (const sv of stationary) {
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
  const edgeTolWorld = EDGE_CAPTURE_PX / scale;
  let bestEdgeDist = edgeTolWorld;
  let bestEdgeMatch: { dx: number; dy: number; target: Point } | null = null;
  for (const dv of dragged) {
    const tv: Point = { x: dv.x + baseDx, y: dv.y + baseDy };
    for (const [a, b] of stationaryEdges) {
      const proj = projectPointOntoSegment(tv, a, b);
      if (proj.distance <= bestEdgeDist) {
        if (lockX && Math.abs(proj.point.x - dv.x) > 1e-4) continue;
        if (lockY && Math.abs(proj.point.y - dv.y) > 1e-4) continue;
        bestEdgeDist = proj.distance;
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
