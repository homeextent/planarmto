import type { ActiveTool } from '../../types';
import type { FoundationEntity, Point } from './measurementTypes';
import { orientedStripFootprint } from './foundationGeometry';
import {
  buildLinearGraph,
  type LinearFoundationEntity,
} from './foundation/foundationWallGraph';

export const foundationTools = [
  ['foundation_rectangle', 'Rectangle foundation'],
  ['foundation_perimeter', 'Polygon foundation perimeter'],
  ['foundation_wall', 'Foundation wall'],
  ['foundation_pad', 'Pad footing'],
  ['foundation_slab', 'Slab'],
  ['foundation_excavation', 'Area excavation'],
  ['foundation_trench', 'Trench excavation'],
  ['foundation_backfill', 'Backfill'],
  ['foundation_granular', 'Granular base'],
] as const;

export const foundationArea = (tool: ActiveTool) =>
  [
    'foundation_pad',
    'foundation_slab',
    'foundation_excavation',
    'foundation_backfill',
    'foundation_granular',
  ].includes(tool);

export const foundationPoints = (e: FoundationEntity): Point[] =>
  'polygon' in e ? e.polygon : [e.start, e.end];

/** Render a physical 2D footprint when width is confirmed. */
export function foundationFootprint(e: FoundationEntity): Point[] | null {
  if ('polygon' in e) return e.polygon;
  if (!('widthFt' in e) || e.widthFt === null || e.widthFt <= 0) return null;
  try {
    return orientedStripFootprint(
      e.start,
      e.end,
      e.widthFt,
      e.foundation?.joinStartFt,
      e.foundation?.joinEndFt
    );
  } catch {
    return null;
  }
}

function intersectOffsetLines(
  p1: Point,
  d1: Point,
  p2: Point,
  d2: Point
): Point | null {
  const denom = d1.x * d2.y - d1.y * d2.x;
  if (Math.abs(denom) <= 1e-6) return null;
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const t = (dx * d2.y - dy * d2.x) / denom;
  if (!Number.isFinite(t)) return null;
  return { x: p1.x + t * d1.x, y: p1.y + t * d1.y };
}

/**
 * Compute mitered 4-vertex wall footprint polygons for connected `foundationWall`
 * segments so 90° rectangles, 45°/angled polygons, and L-connected individual walls
 * render with crisp closed corners and zero exterior notches.
 */
export function computeFoundationWallMiterPolygons(
  entities: readonly FoundationEntity[]
): Map<string, Point[]> {
  const walls = entities.filter(
    (e): e is LinearFoundationEntity =>
      e.kind === 'foundationWall' && e.widthFt !== null && e.widthFt > 0
  );
  const result = new Map<string, Point[]>();
  if (walls.length === 0) return result;

  const graph = buildLinearGraph(walls);

  for (const edge of graph.edges) {
    const dx = edge.end.x - edge.start.x;
    const dy = edge.end.y - edge.start.y;
    const len = Math.hypot(dx, dy);
    if (len <= 1e-8) continue;

    const u: Point = { x: dx / len, y: dy / len };
    const nLeft: Point = { x: -u.y, y: u.x };
    const halfW = edge.widthFt * 0.5;

    // Default square-capped corners: [startLeft, endLeft, endRight, startRight]
    let startLeft: Point = {
      x: edge.start.x + nLeft.x * halfW,
      y: edge.start.y + nLeft.y * halfW,
    };
    let startRight: Point = {
      x: edge.start.x - nLeft.x * halfW,
      y: edge.start.y - nLeft.y * halfW,
    };
    let endLeft: Point = {
      x: edge.end.x + nLeft.x * halfW,
      y: edge.end.y + nLeft.y * halfW,
    };
    let endRight: Point = {
      x: edge.end.x - nLeft.x * halfW,
      y: edge.end.y - nLeft.y * halfW,
    };

    const miterAtNode = (nodeId: string, isStart: boolean) => {
      const node = graph.nodeById.get(nodeId);
      if (!node || node.edgeIds.length !== 2) return;
      const otherId = node.edgeIds.find((id) => id !== edge.id);
      if (!otherId) return;
      const other = graph.edgeById.get(otherId);
      if (!other) return;

      // Orient both edges outgoing from `node` so left/right pairing is consistent:
      // edge outgoing = `dThis`, other outgoing = `dOther`.
      // If `isStart` is true, `edge` already goes away from `node` (`+u`).
      // If `isStart` is false, `edge` arrives at `node`, so outgoing is `-u`.
      const dThis: Point = isStart ? u : { x: -u.x, y: -u.y };
      const oIsStart = other.startNodeId === nodeId;
      const odx = oIsStart ? other.end.x - other.start.x : other.start.x - other.end.x;
      const ody = oIsStart ? other.end.y - other.start.y : other.start.y - other.end.y;
      const olen = Math.hypot(odx, ody);
      if (olen <= 1e-8) return;
      const dOther: Point = { x: odx / olen, y: ody / olen };

      const sinTheta = Math.abs(dThis.x * dOther.y - dThis.y * dOther.x);
      if (sinTheta <= 1e-3) return; // Collinear splice: square cap is already seamless

      const oHalfW = other.widthFt * 0.5;
      const miterLimit = 2.5 * Math.max(edge.widthFt, other.widthFt);

      // Left normal of outgoing `dThis` matches `-nOtherLeft` on the shared side:
      // Specifically, for a chain A -> N -> B, `A`'s left side (`+nA`) meets `B`'s left side (`+nB`).
      // In outgoing coordinates from `N`: `dThis` has left normal `nT = (-dThis.y, dThis.x)`.
      // The matching side of `dOther` (which runs away from N instead of into N) is `-nO = (dOther.y, -dOther.x)`!
      const nT: Point = { x: -dThis.y, y: dThis.x };
      const nO: Point = { x: -dOther.y, y: dOther.x };

      const sidePlusThis: Point = {
        x: node.point.x + nT.x * halfW,
        y: node.point.y + nT.y * halfW,
      };
      const sideMinusOther: Point = {
        x: node.point.x - nO.x * oHalfW,
        y: node.point.y - nO.y * oHalfW,
      };
      const miterPlus = intersectOffsetLines(sidePlusThis, dThis, sideMinusOther, dOther);

      const sideMinusThis: Point = {
        x: node.point.x - nT.x * halfW,
        y: node.point.y - nT.y * halfW,
      };
      const sidePlusOther: Point = {
        x: node.point.x + nO.x * oHalfW,
        y: node.point.y + nO.y * oHalfW,
      };
      const miterMinus = intersectOffsetLines(sideMinusThis, dThis, sidePlusOther, dOther);

      if (
        miterPlus &&
        Math.hypot(miterPlus.x - node.point.x, miterPlus.y - node.point.y) <= miterLimit
      ) {
        if (isStart) startLeft = miterPlus;
        else endRight = miterPlus;
      }
      if (
        miterMinus &&
        Math.hypot(miterMinus.x - node.point.x, miterMinus.y - node.point.y) <= miterLimit
      ) {
        if (isStart) startRight = miterMinus;
        else endLeft = miterMinus;
      }
    };

    miterAtNode(edge.startNodeId, true);
    miterAtNode(edge.endNodeId, false);

    result.set(edge.id, [startLeft, endLeft, endRight, startRight]);
  }

  return result;
}

/** Plan overlays for wall openings, slab openings, and slab thickenings. */
export function foundationDetailOutlines(
  e: FoundationEntity
): { id: string; kind: 'opening' | 'thickening'; points: Point[] }[] {
  const f = e.foundation;
  if (!f) return [];
  if (e.kind === 'slab') {
    return [
      ...(f.slabOpenings ?? []).map((o) => ({
        id: o.id,
        kind: 'opening' as const,
        points: o.polygon,
      })),
      ...(f.slabThickenings ?? []).map((o) => ({
        id: o.id,
        kind: 'thickening' as const,
        points: o.polygon,
      })),
    ];
  }
  if (e.kind !== 'foundationWall' || e.widthFt === null || e.widthFt <= 0) return [];
  const l = Math.hypot(e.end.x - e.start.x, e.end.y - e.start.y);
  if (l <= 1e-8) return [];
  const ux = (e.end.x - e.start.x) / l;
  const uy = (e.end.y - e.start.y) / l;
  const t = e.widthFt / 2;
  return (f.wallOpenings ?? []).map((o) => {
    const a = { x: e.start.x + ux * o.offsetFt, y: e.start.y + uy * o.offsetFt };
    const b = { x: a.x + ux * o.widthFt, y: a.y + uy * o.widthFt };
    return {
      id: o.id,
      kind: 'opening' as const,
      points: [
        { x: a.x - uy * t, y: a.y + ux * t },
        { x: b.x - uy * t, y: b.y + ux * t },
        { x: b.x + uy * t, y: b.y - ux * t },
        { x: a.x + uy * t, y: a.y - ux * t },
      ],
    };
  });
}
