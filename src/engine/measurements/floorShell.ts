import type { CadNode, CadWall, RoomPolygon } from '../../types';
import {
  calculatePolygonPerimeter,
  calculateSignedPolygonArea,
  classifyWalls,
  getVariableOffsetPolygon,
  getWallThickness,
  type Point2D,
} from '../cadMath';

export interface FloorExteriorShell {
  status: 'empty' | 'open' | 'closed';
  wallIds: string[];
  nodeIds: string[];
  centerlinePolygon: Point2D[];
  exteriorFacePolygon: Point2D[];
  grossFootprintAreaSf: number;
  exteriorPerimeterLf: number;
  centerlinePerimeterLf: number;
  openWallCount: number;
}

/**
 * Deterministically derives the closed exterior wall shell from Floor wall topology.
 * Used for Floor Platform reference geometry and future separately gated ROOF-DER-03
 * (Uppermost Floor Exterior Shell + Soffit Depth) without touching Roof C.1S-B1.
 */
export function detectFloorExteriorShell(
  nodes: CadNode[],
  walls: CadWall[],
  rooms: RoomPolygon[]
): FloorExteriorShell {
  if (walls.length === 0) {
    return {
      status: 'empty',
      wallIds: [],
      nodeIds: [],
      centerlinePolygon: [],
      exteriorFacePolygon: [],
      grossFootprintAreaSf: 0,
      exteriorPerimeterLf: 0,
      centerlinePerimeterLf: 0,
      openWallCount: 0,
    };
  }

  const nodeMap = new Map<string, CadNode>();
  nodes.forEach((n) => nodeMap.set(n.id, n));

  const classifications = classifyWalls(walls, rooms);
  const exteriorWalls = walls.filter((w) => classifications.get(w.id)?.classification === 'exterior');

  if (exteriorWalls.length < 3) {
    return {
      status: 'open',
      wallIds: [],
      nodeIds: [],
      centerlinePolygon: [],
      exteriorFacePolygon: [],
      grossFootprintAreaSf: 0,
      exteriorPerimeterLf: 0,
      centerlinePerimeterLf: 0,
      openWallCount: walls.length,
    };
  }

  // Build undirected adjacency list over exterior walls
  const adj = new Map<string, Array<{ neighborId: string; wall: CadWall }>>();
  exteriorWalls.forEach((wall) => {
    if (!nodeMap.has(wall.startNodeId) || !nodeMap.has(wall.endNodeId)) return;
    if (!adj.has(wall.startNodeId)) adj.set(wall.startNodeId, []);
    if (!adj.has(wall.endNodeId)) adj.set(wall.endNodeId, []);
    adj.get(wall.startNodeId)!.push({ neighborId: wall.endNodeId, wall });
    adj.get(wall.endNodeId)!.push({ neighborId: wall.startNodeId, wall });
  });

  // Walk simple exterior cycles via planar leftmost/outermost turning (largest absolute area wins)
  const usedHalfEdges = new Set<string>();
  let bestCycle: { nodeIds: string[]; wallIds: string[]; points: Point2D[]; area: number } | null = null;

  for (const wall of exteriorWalls) {
    for (const [u, v] of [
      [wall.startNodeId, wall.endNodeId],
      [wall.endNodeId, wall.startNodeId],
    ]) {
      const startKey = `${u}->${v}`;
      if (usedHalfEdges.has(startKey)) continue;

      const cycleNodes: string[] = [u];
      const cycleWalls: string[] = [wall.id];
      const localHalfEdges = new Set<string>([startKey]);
      let prev = u;
      let curr = v;
      let closed = false;
      let guard = 0;

      while (guard++ < exteriorWalls.length + 2) {
        if (curr === u) {
          closed = true;
          break;
        }
        cycleNodes.push(curr);
        const currPt = nodeMap.get(curr);
        const prevPt = nodeMap.get(prev);
        const edges = adj.get(curr);
        if (!currPt || !prevPt || !edges || edges.length < 2) break;

        const inAngle = Math.atan2(prevPt.y - currPt.y, prevPt.x - currPt.x);
        let bestNext: { neighborId: string; wall: CadWall; turn: number } | null = null;
        for (const edge of edges) {
          if (edge.neighborId === prev) continue;
          const nextPt = nodeMap.get(edge.neighborId);
          if (!nextPt) continue;
          const outAngle = Math.atan2(nextPt.y - currPt.y, nextPt.x - currPt.x);
          let turn = outAngle - inAngle;
          while (turn <= 0) turn += Math.PI * 2;
          if (!bestNext || turn < bestNext.turn) {
            bestNext = { neighborId: edge.neighborId, wall: edge.wall, turn };
          }
        }
        if (!bestNext) break;
        const nextKey = `${curr}->${bestNext.neighborId}`;
        if (localHalfEdges.has(nextKey)) break;
        localHalfEdges.add(nextKey);
        cycleWalls.push(bestNext.wall.id);
        prev = curr;
        curr = bestNext.neighborId;
      }

      if (closed && cycleNodes.length >= 3) {
        localHalfEdges.forEach((k) => usedHalfEdges.add(k));
        const pts = cycleNodes.map((id) => {
          const n = nodeMap.get(id)!;
          return { x: n.x, y: n.y };
        });
        const area = Math.abs(calculateSignedPolygonArea(pts));
        if (area > 1e-6 && (!bestCycle || area > bestCycle.area)) {
          bestCycle = { nodeIds: cycleNodes, wallIds: cycleWalls, points: pts, area };
        }
      }
    }
  }

  if (!bestCycle) {
    return {
      status: 'open',
      wallIds: [],
      nodeIds: [],
      centerlinePolygon: [],
      exteriorFacePolygon: [],
      grossFootprintAreaSf: 0,
      exteriorPerimeterLf: 0,
      centerlinePerimeterLf: 0,
      openWallCount: exteriorWalls.length,
    };
  }

  const wallMap = new Map<string, CadWall>();
  walls.forEach((w) => wallMap.set(w.id, w));
  const halfThicknesses = bestCycle.wallIds.map((id) => {
    const w = wallMap.get(id);
    return w ? getWallThickness(w) / 2 : 0.2708333333333333;
  });

  // Positive outward offset: ensure polygon orientation produces larger area on exterior face
  const signedArea = calculateSignedPolygonArea(bestCycle.points);
  const orientedPoints = signedArea < 0 ? [...bestCycle.points].reverse() : bestCycle.points;
  const orientedHalfT = signedArea < 0 ? [...halfThicknesses].reverse() : halfThicknesses;
  const candidateA = getVariableOffsetPolygon(orientedPoints, orientedHalfT);
  const candidateB = getVariableOffsetPolygon(orientedPoints, orientedHalfT.map((t) => -t));
  const areaA = Math.abs(calculateSignedPolygonArea(candidateA));
  const areaB = Math.abs(calculateSignedPolygonArea(candidateB));
  const exteriorFacePolygon = areaA >= areaB ? candidateA : candidateB;

  const shellWallSet = new Set(bestCycle.wallIds);
  const openWallCount = exteriorWalls.filter((w) => !shellWallSet.has(w.id)).length;

  return {
    status: 'closed',
    wallIds: bestCycle.wallIds,
    nodeIds: bestCycle.nodeIds,
    centerlinePolygon: bestCycle.points,
    exteriorFacePolygon,
    grossFootprintAreaSf: Math.abs(calculateSignedPolygonArea(exteriorFacePolygon)),
    exteriorPerimeterLf: calculatePolygonPerimeter(exteriorFacePolygon),
    centerlinePerimeterLf: calculatePolygonPerimeter(bestCycle.points),
    openWallCount,
  };
}
