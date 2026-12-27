/**
 * Stage 2 Foundation Option B — 2D Wall-Graph Topology Engine.
 *
 * Replaces the legacy R5.12 rigid orthogonal-perimeter model with a Floor-style
 * 2D wall-graph supporting arbitrary angles (90°, 45°, 135°, freeform),
 * automatic endpoint welding (1e-4 ft), T-junction wall splitting, and
 * minimal closed-loop interior slab detection.
 */

import type { FoundationEntity, Point } from '../measurementTypes';
import { getVariableOffsetPolygon } from '../../cadMath';

export const WELD_EPS_FT = 1e-4;
export const INTERSECT_EPS_FT = 1e-6;
export const MIN_SEGMENT_FT = 1e-3;

export type LinearFoundationEntity = Extract<
  FoundationEntity,
  { kind: 'foundationWall' | 'stripFooting' }
>;

export interface GraphNode {
  id: string;
  point: Point;
  edgeIds: string[];
}

export interface GraphEdge {
  id: string;
  startNodeId: string;
  endNodeId: string;
  start: Point;
  end: Point;
  lengthFt: number;
  widthFt: number;
  heightFt: number;
  angleRad: number;
  entity: LinearFoundationEntity;
}

export interface FoundationWallGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  nodeById: Map<string, GraphNode>;
  edgeById: Map<string, GraphEdge>;
}

export interface DetectedWallLoop {
  id: string;
  wallIds: string[];
  centerlinePolygon: Point[];
  interiorPolygon: Point[];
  interiorAreaSF: number;
  grossAreaSF: number;
}

export function pointDist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function signedPolygonArea(pts: readonly Point[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

export function polygonAreaAbs(pts: readonly Point[]): number {
  return Math.abs(signedPolygonArea(pts));
}

/**
 * Build a 2D node-edge graph from linear foundation entities (`foundationWall` or `stripFooting`),
 * automatically welding endpoints within `WELD_EPS_FT`.
 */
export function buildLinearGraph(
  entities: readonly LinearFoundationEntity[],
  weldEpsFt: number = WELD_EPS_FT
): FoundationWallGraph {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const nodeById = new Map<string, GraphNode>();
  const edgeById = new Map<string, GraphEdge>();

  const findOrCreateNode = (pt: Point): GraphNode => {
    for (const node of nodes) {
      if (pointDist(node.point, pt) <= weldEpsFt) {
        return node;
      }
    }
    const node: GraphNode = {
      id: `n_${nodes.length}`,
      point: { x: pt.x, y: pt.y },
      edgeIds: [],
    };
    nodes.push(node);
    nodeById.set(node.id, node);
    return node;
  };

  for (const entity of entities) {
    const lengthFt = pointDist(entity.start, entity.end);
    if (!Number.isFinite(lengthFt) || lengthFt <= MIN_SEGMENT_FT) continue;
    const startNode = findOrCreateNode(entity.start);
    const endNode = findOrCreateNode(entity.end);
    if (startNode.id === endNode.id) continue;

    const edge: GraphEdge = {
      id: entity.id,
      startNodeId: startNode.id,
      endNodeId: endNode.id,
      start: startNode.point,
      end: endNode.point,
      lengthFt: pointDist(startNode.point, endNode.point),
      widthFt: entity.widthFt ?? 0,
      heightFt: entity.heightFt ?? 0,
      angleRad: Math.atan2(
        endNode.point.y - startNode.point.y,
        endNode.point.x - startNode.point.x
      ),
      entity,
    };
    edges.push(edge);
    edgeById.set(edge.id, edge);
    startNode.edgeIds.push(edge.id);
    endNode.edgeIds.push(edge.id);
  }

  return { nodes, edges, nodeById, edgeById };
}

/**
 * Project point `p` onto segment `a -> b`. Returns parameter `t` in `[0, 1]` and distance.
 */
function projectOntoSegment(
  p: Point,
  a: Point,
  b: Point
): { t: number; point: Point; dist: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-12) {
    return { t: 0, point: { ...a }, dist: pointDist(p, a) };
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  const proj = { x: a.x + t * dx, y: a.y + t * dy };
  return { t, point: proj, dist: pointDist(p, proj) };
}

/**
 * Compute proper segment-segment intersection point (strictly inside at least one segment).
 */
export function segmentIntersection(
  a1: Point,
  a2: Point,
  b1: Point,
  b2: Point,
  eps: number = INTERSECT_EPS_FT
): { point: Point; tA: number; tB: number } | null {
  const dax = a2.x - a1.x;
  const day = a2.y - a1.y;
  const dbx = b2.x - b1.x;
  const dby = b2.y - b1.y;
  const denom = dax * dby - day * dbx;
  if (Math.abs(denom) <= 1e-10) return null;

  const dx = b1.x - a1.x;
  const dy = b1.y - a1.y;
  const tA = (dx * dby - dy * dbx) / denom;
  const tB = (dx * day - dy * dax) / denom;
  if (tA < -eps || tA > 1 + eps || tB < -eps || tB > 1 + eps) return null;

  return {
    point: { x: a1.x + tA * dax, y: a1.y + tA * day },
    tA: Math.max(0, Math.min(1, tA)),
    tB: Math.max(0, Math.min(1, tB)),
  };
}

export type WallEntity = Extract<
  FoundationEntity,
  { kind: 'foundationWall' | 'stripFooting' }
> & { kind: 'foundationWall' };
export type StripFootingEntity = Extract<
  FoundationEntity,
  { kind: 'foundationWall' | 'stripFooting' }
> & { kind: 'stripFooting' };
export type SlabEntity = Extract<
  FoundationEntity,
  { kind: 'padFooting' | 'slab' | 'foundationRegion' }
> & { kind: 'slab' };
export type PadFootingEntity = Extract<
  FoundationEntity,
  { kind: 'padFooting' | 'slab' | 'foundationRegion' }
> & { kind: 'padFooting' };
export type RegionFoundationEntity = Extract<
  FoundationEntity,
  { kind: 'padFooting' | 'slab' | 'foundationRegion' }
> & { kind: 'foundationRegion' };

export interface WallSplitResult {
  walls: WallEntity[];
  /** Maps any split original wall ID to the list of replacement sub-wall IDs. */
  splitMap: Map<string, string[]>;
}

/**
 * Partition wall segments wherever endpoints land on another wall's interior
 * (T-junction) or two walls cross (X-crossing), preserving wall specs and
 * remapping openings cleanly.
 */
export function partitionFoundationWalls(
  allWalls: readonly WallEntity[],
  createId: () => string,
  weldEpsFt: number = WELD_EPS_FT
): WallSplitResult {
  const splitParams = new Map<string, Point[]>();
  for (const w of allWalls) splitParams.set(w.id, []);

  // 1. Collect interior split points from T-junctions (endpoints landing on another wall)
  for (const a of allWalls) {
    const lenA = pointDist(a.start, a.end);
    if (lenA <= MIN_SEGMENT_FT) continue;
    for (const b of allWalls) {
      if (a.id === b.id) continue;
      for (const pt of [b.start, b.end]) {
        const proj = projectOntoSegment(pt, a.start, a.end);
        if (
          proj.dist <= weldEpsFt &&
          pointDist(proj.point, a.start) > weldEpsFt &&
          pointDist(proj.point, a.end) > weldEpsFt
        ) {
          splitParams.get(a.id)!.push(proj.point);
        }
      }
      // 2. Collect interior X-crossings
      const hit = segmentIntersection(a.start, a.end, b.start, b.end);
      if (hit) {
        if (
          pointDist(hit.point, a.start) > weldEpsFt &&
          pointDist(hit.point, a.end) > weldEpsFt
        ) {
          splitParams.get(a.id)!.push(hit.point);
        }
      }
    }
  }

  const resultWalls: WallEntity[] = [];
  const splitMap = new Map<string, string[]>();

  for (const wall of allWalls) {
    const pts = splitParams.get(wall.id) ?? [];
    if (pts.length === 0) {
      resultWalls.push(wall);
      continue;
    }
    const len = pointDist(wall.start, wall.end);
    const ux = (wall.end.x - wall.start.x) / len;
    const uy = (wall.end.y - wall.start.y) / len;

    // Sort and deduplicate split points along wall axis
    const sorted = pts
      .map((p) => ({
        p,
        dist: (p.x - wall.start.x) * ux + (p.y - wall.start.y) * uy,
      }))
      .filter((item) => item.dist > weldEpsFt && item.dist < len - weldEpsFt)
      .sort((a, b) => a.dist - b.dist);

    const unique: Array<{ p: Point; dist: number }> = [];
    for (const item of sorted) {
      if (
        unique.length === 0 ||
        item.dist - unique[unique.length - 1].dist > weldEpsFt
      ) {
        unique.push(item);
      }
    }

    if (unique.length === 0) {
      resultWalls.push(wall);
      continue;
    }

    const chain: Array<{ p: Point; dist: number }> = [
      { p: wall.start, dist: 0 },
      ...unique,
      { p: wall.end, dist: len },
    ];
    const createdIds: string[] = [];

    for (let i = 0; i < chain.length - 1; i++) {
      const segStart = chain[i];
      const segEnd = chain[i + 1];
      const segLen = segEnd.dist - segStart.dist;
      if (segLen <= MIN_SEGMENT_FT) continue;

      const subId = i === 0 ? wall.id : createId();
      createdIds.push(subId);

      // Remap wall openings that fit cleanly inside this sub-segment
      const existingOpenings = wall.foundation?.wallOpenings ?? [];
      const remappedOpenings = existingOpenings
        .filter(
          (o) =>
            o.offsetFt > segStart.dist + 1e-6 &&
            o.offsetFt + o.widthFt < segEnd.dist - 1e-6
        )
        .map((o) => ({
          ...o,
          id: i === 0 ? o.id : createId(),
          offsetFt: o.offsetFt - segStart.dist,
        }));

      resultWalls.push({
        ...wall,
        id: subId,
        physicalId: subId,
        assemblyId: wall.assemblyId,
        start: { x: segStart.p.x, y: segStart.p.y },
        end: { x: segEnd.p.x, y: segEnd.p.y },
        foundation: wall.foundation
          ? {
              ...wall.foundation,
              ...(remappedOpenings.length > 0
                ? { wallOpenings: remappedOpenings }
                : { wallOpenings: undefined }),
            }
          : undefined,
      });
    }

    splitMap.set(wall.id, createdIds);
  }

  // Deduplicate exact coincident wall segments (keep first)
  const deduped: WallEntity[] = [];
  for (const w of resultWalls) {
    const duplicate = deduped.some(
      (o) =>
        (pointDist(o.start, w.start) <= weldEpsFt &&
          pointDist(o.end, w.end) <= weldEpsFt) ||
        (pointDist(o.start, w.end) <= weldEpsFt &&
          pointDist(o.end, w.start) <= weldEpsFt)
    );
    if (!duplicate) deduped.push(w);
  }

  return { walls: deduped, splitMap };
}

/**
 * Detect minimal closed interior wall loops using planar half-edge traversal
 * (same topological algorithm as Floor room detection in `cadMath.ts`), and
 * compute each loop's net interior slab polygon inset by each wall's `widthFt / 2`.
 */
export function detectClosedWallLoops(
  walls: readonly WallEntity[]
): DetectedWallLoop[] {
  const graph = buildLinearGraph(walls);
  if (graph.edges.length < 3) return [];

  // Build directed half-edges sorted by outgoing angle at each node
  interface HalfEdge {
    id: string;
    from: string;
    to: string;
    edgeId: string;
    angle: number;
  }

  const outgoing = new Map<string, HalfEdge[]>();
  const allHalfEdges: HalfEdge[] = [];
  for (const node of graph.nodes) outgoing.set(node.id, []);

  for (const edge of graph.edges) {
    const a = graph.nodeById.get(edge.startNodeId)!;
    const b = graph.nodeById.get(edge.endNodeId)!;
    const heFwd: HalfEdge = {
      id: `${edge.id}:fwd`,
      from: a.id,
      to: b.id,
      edgeId: edge.id,
      angle: Math.atan2(b.point.y - a.point.y, b.point.x - a.point.x),
    };
    const heRev: HalfEdge = {
      id: `${edge.id}:rev`,
      from: b.id,
      to: a.id,
      edgeId: edge.id,
      angle: Math.atan2(a.point.y - b.point.y, a.point.x - b.point.x),
    };
    outgoing.get(a.id)!.push(heFwd);
    outgoing.get(b.id)!.push(heRev);
    allHalfEdges.push(heFwd, heRev);
  }

  for (const list of outgoing.values()) {
    list.sort((x, y) => x.angle - y.angle);
  }

  const visited = new Set<string>();
  const loops: DetectedWallLoop[] = [];
  const seenSignatures = new Set<string>();

  for (const startHe of allHalfEdges) {
    if (visited.has(startHe.id)) continue;

    const cycleNodeIds: string[] = [];
    const cycleWallIds: string[] = [];
    const cycleHalfEdges: HalfEdge[] = [];
    let current: HalfEdge | undefined = startHe;
    let valid = true;

    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      cycleHalfEdges.push(current);
      cycleNodeIds.push(current.from);
      cycleWallIds.push(current.edgeId);

      const candidates = outgoing.get(current.to) ?? [];
      if (candidates.length === 0) {
        valid = false;
        break;
      }

      // Find the twin (reverse) half-edge at `current.to` and step to the previous CCW edge
      const twinIdx = candidates.findIndex(
        (c) => c.edgeId === current!.edgeId && c.to === current!.from
      );
      if (twinIdx === -1) {
        valid = false;
        break;
      }
      const nextIdx = (twinIdx - 1 + candidates.length) % candidates.length;
      const nextHe = candidates[nextIdx];
      if (nextHe.id === startHe.id) {
        break;
      }
      if (cycleHalfEdges.length > allHalfEdges.length) {
        valid = false;
        break;
      }
      current = nextHe;
    }

    if (!valid || cycleNodeIds.length < 3) continue;
    // Reject dangling bridges where the same wall appears in both directions
    if (new Set(cycleWallIds).size !== cycleWallIds.length) continue;

    const centerlinePolygon = cycleNodeIds.map((nid) => ({
      ...graph.nodeById.get(nid)!.point,
    }));

    // Positive signed area = minimal interior face (negative = outer unbounded face)
    const signed = signedPolygonArea(centerlinePolygon);
    if (signed <= 0.25) continue;

    const signature = [...cycleWallIds].sort().join('|');
    if (seenSignatures.has(signature)) continue;
    seenSignatures.add(signature);

    // Compute inward offset by each bounding wall's half-thickness
    const halfWidths = cycleWallIds.map((wid) => {
      const edge = graph.edgeById.get(wid);
      return (edge?.widthFt ?? 0) * 0.5;
    });

    let interiorPolygon = centerlinePolygon;
    try {
      const inset = getVariableOffsetPolygon(centerlinePolygon, halfWidths);
      if (inset.length >= 3 && polygonAreaAbs(inset) > 0.1) {
        interiorPolygon = inset;
      }
    } catch {
      interiorPolygon = centerlinePolygon;
    }

    loops.push({
      id: `loop_${loops.length + 1}`,
      wallIds: cycleWallIds,
      centerlinePolygon,
      interiorPolygon,
      interiorAreaSF: polygonAreaAbs(interiorPolygon),
      grossAreaSF: Math.abs(signed),
    });
  }

  return loops;
}
