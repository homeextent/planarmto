import {
  DEFAULT_FLOOR_PLATFORM,
  type CadNode,
  type CadWall,
  type FloorPlatformSpec,
  type FloorplanState,
  type RoomPolygon,
} from '../../types';
import {
  calculatePolygonPerimeter,
  calculateSignedPolygonArea,
  classifyWalls,
  distance,
  getVariableOffsetPolygon,
  getWallThickness,
  type Point2D,
} from '../cadMath';

export interface FloorExteriorShell {
  id: string;
  label: string;
  status: 'empty' | 'open' | 'closed';
  wallIds: string[];
  componentWallIds: string[];
  nodeIds: string[];
  componentNodeIds: string[];
  roomIds: string[];
  centerlinePolygon: Point2D[];
  exteriorFacePolygon: Point2D[];
  /** Exact mitered exterior face length (ft) per exterior wall ID along exteriorFacePolygon. */
  wallExteriorFaceLengths: Record<string, number>;
  grossFootprintAreaSf: number;
  exteriorPerimeterLf: number;
  centerlinePerimeterLf: number;
  openWallCount: number;
}

function createEmptyShell(): FloorExteriorShell {
  return {
    id: 'shell:empty',
    label: 'Floor Assembly',
    status: 'empty',
    wallIds: [],
    componentWallIds: [],
    nodeIds: [],
    componentNodeIds: [],
    roomIds: [],
    centerlinePolygon: [],
    exteriorFacePolygon: [],
    wallExteriorFaceLengths: {},
    grossFootprintAreaSf: 0,
    exteriorPerimeterLf: 0,
    centerlinePerimeterLf: 0,
    openWallCount: 0,
  };
}

function buildComponentShell(
  compWalls: CadWall[],
  compNodeIds: string[],
  compRooms: RoomPolygon[],
  nodeMap: Map<string, CadNode>,
  fallbackIndex: number
): FloorExteriorShell {
  const sortedNodeIds = [...compNodeIds].sort();
  const baseId = `shell:${sortedNodeIds[0] ?? `comp_${fallbackIndex}`}`;
  const roomIds = compRooms.map((r) => r.id);
  const label = `Floor Assembly ${fallbackIndex + 1}`;
  const componentWallIds = compWalls.map((w) => w.id);

  const classifications = classifyWalls(compWalls, compRooms);
  const exteriorWalls = compWalls.filter((w) => classifications.get(w.id)?.classification === 'exterior');

  if (exteriorWalls.length < 3) {
    return {
      id: baseId,
      label,
      status: 'open',
      wallIds: [],
      componentWallIds,
      nodeIds: [],
      componentNodeIds: compNodeIds,
      roomIds,
      centerlinePolygon: [],
      exteriorFacePolygon: [],
      wallExteriorFaceLengths: {},
      grossFootprintAreaSf: 0,
      exteriorPerimeterLf: 0,
      centerlinePerimeterLf: 0,
      openWallCount: compWalls.length,
    };
  }

  // Build undirected adjacency list over exterior walls in this connected component
  const adj = new Map<string, Array<{ neighborId: string; wall: CadWall }>>();
  exteriorWalls.forEach((wall) => {
    if (!nodeMap.has(wall.startNodeId) || !nodeMap.has(wall.endNodeId)) return;
    if (!adj.has(wall.startNodeId)) adj.set(wall.startNodeId, []);
    if (!adj.has(wall.endNodeId)) adj.set(wall.endNodeId, []);
    adj.get(wall.startNodeId)!.push({ neighborId: wall.endNodeId, wall });
    adj.get(wall.endNodeId)!.push({ neighborId: wall.startNodeId, wall });
  });

  // Walk simple exterior cycles via planar leftmost/outermost turning (largest absolute area wins within component)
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
      id: baseId,
      label,
      status: 'open',
      wallIds: [],
      componentWallIds,
      nodeIds: [],
      componentNodeIds: compNodeIds,
      roomIds,
      centerlinePolygon: [],
      exteriorFacePolygon: [],
      wallExteriorFaceLengths: {},
      grossFootprintAreaSf: 0,
      exteriorPerimeterLf: 0,
      centerlinePerimeterLf: 0,
      openWallCount: exteriorWalls.length,
    };
  }

  const wallMap = new Map<string, CadWall>();
  compWalls.forEach((w) => wallMap.set(w.id, w));
  const halfThicknesses = bestCycle.wallIds.map((id) => {
    const w = wallMap.get(id);
    return w ? getWallThickness(w) / 2 : 0.2708333333333333;
  });

  // Positive outward offset: ensure polygon orientation produces larger area on exterior face.
  // When reversing [p0, p1, ..., p_{n-1}], edge i of the reversed polygon corresponds to
  // bestCycle.wallIds[n - 2 - i] for i < n - 1 and bestCycle.wallIds[n - 1] for i === n - 1.
  const signedArea = calculateSignedPolygonArea(bestCycle.points);
  const reversed = signedArea < 0;
  const orientedPoints = reversed ? [...bestCycle.points].reverse() : bestCycle.points;
  const orientedWallIds = reversed
    ? [...bestCycle.wallIds.slice(0, -1).reverse(), bestCycle.wallIds[bestCycle.wallIds.length - 1]]
    : bestCycle.wallIds;
  const orientedHalfT = reversed
    ? [...halfThicknesses.slice(0, -1).reverse(), halfThicknesses[halfThicknesses.length - 1]]
    : halfThicknesses;
  const candidateA = getVariableOffsetPolygon(orientedPoints, orientedHalfT);
  const candidateB = getVariableOffsetPolygon(orientedPoints, orientedHalfT.map((t) => -t));
  const areaA = Math.abs(calculateSignedPolygonArea(candidateA));
  const areaB = Math.abs(calculateSignedPolygonArea(candidateB));
  const exteriorFacePolygon = areaA >= areaB ? candidateA : candidateB;

  const wallExteriorFaceLengths: Record<string, number> = {};
  if (exteriorFacePolygon.length === orientedWallIds.length) {
    for (let i = 0; i < orientedWallIds.length; i++) {
      const p1 = exteriorFacePolygon[i];
      const p2 = exteriorFacePolygon[(i + 1) % exteriorFacePolygon.length];
      const wid = orientedWallIds[i];
      wallExteriorFaceLengths[wid] = (wallExteriorFaceLengths[wid] ?? 0) + distance(p1, p2);
    }
  }

  const shellWallSet = new Set(bestCycle.wallIds);
  const openWallCount = exteriorWalls.filter((w) => !shellWallSet.has(w.id)).length;
  const cycleSortedNodes = [...bestCycle.nodeIds].sort();

  return {
    id: `shell:${cycleSortedNodes[0]}`,
    label,
    status: 'closed',
    wallIds: bestCycle.wallIds,
    componentWallIds,
    nodeIds: bestCycle.nodeIds,
    componentNodeIds: compNodeIds,
    roomIds,
    centerlinePolygon: bestCycle.points,
    exteriorFacePolygon,
    wallExteriorFaceLengths,
    grossFootprintAreaSf: Math.abs(calculateSignedPolygonArea(exteriorFacePolygon)),
    exteriorPerimeterLf: calculatePolygonPerimeter(exteriorFacePolygon),
    centerlinePerimeterLf: calculatePolygonPerimeter(bestCycle.points),
    openWallCount,
  };
}

function shellSortOrigin(shell: FloorExteriorShell): { x: number; y: number } {
  const pts = shell.exteriorFacePolygon.length > 0 ? shell.exteriorFacePolygon : shell.centerlinePolygon;
  if (pts.length === 0) return { x: Number.POSITIVE_INFINITY, y: Number.POSITIVE_INFINITY };
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
  }
  return { x: minX, y: minY };
}

/**
 * Deterministically partitions the Floor wall graph into undirected connected components
 * and extracts an independent FloorExteriorShell for each disconnected assembly.
 *
 * - Rooms subdivided inside one closed perimeter via interior partition walls share nodes
 *   and remain ONE unified Floor Assembly.
 * - Physically separate room boxes or polygon perimeters form INDEPENDENT Floor Assemblies.
 */
export function detectFloorExteriorShells(
  nodes: CadNode[],
  walls: CadWall[],
  rooms: RoomPolygon[]
): FloorExteriorShell[] {
  if (walls.length === 0) return [];

  const nodeMap = new Map<string, CadNode>();
  nodes.forEach((n) => nodeMap.set(n.id, n));

  // Build full undirected adjacency over ALL walls (exterior + interior partitions) to find connected components
  const nodeToWalls = new Map<string, CadWall[]>();
  for (const wall of walls) {
    if (!nodeMap.has(wall.startNodeId) || !nodeMap.has(wall.endNodeId)) continue;
    if (!nodeToWalls.has(wall.startNodeId)) nodeToWalls.set(wall.startNodeId, []);
    if (!nodeToWalls.has(wall.endNodeId)) nodeToWalls.set(wall.endNodeId, []);
    nodeToWalls.get(wall.startNodeId)!.push(wall);
    nodeToWalls.get(wall.endNodeId)!.push(wall);
  }

  const visitedWallIds = new Set<string>();
  const rawShells: FloorExteriorShell[] = [];

  for (const seedWall of walls) {
    if (visitedWallIds.has(seedWall.id)) continue;
    if (!nodeMap.has(seedWall.startNodeId) || !nodeMap.has(seedWall.endNodeId)) continue;

    const compWalls: CadWall[] = [];
    const compNodeSet = new Set<string>();
    const queueNodes: string[] = [seedWall.startNodeId, seedWall.endNodeId];
    compNodeSet.add(seedWall.startNodeId);
    compNodeSet.add(seedWall.endNodeId);

    while (queueNodes.length > 0) {
      const nid = queueNodes.shift()!;
      const incident = nodeToWalls.get(nid) || [];
      for (const w of incident) {
        if (!visitedWallIds.has(w.id)) {
          visitedWallIds.add(w.id);
          compWalls.push(w);
        }
        for (const endId of [w.startNodeId, w.endNodeId]) {
          if (!compNodeSet.has(endId)) {
            compNodeSet.add(endId);
            queueNodes.push(endId);
          }
        }
      }
    }

    const compWallIdSet = new Set(compWalls.map((w) => w.id));
    const compRooms = rooms.filter((r) => (r.wallIds || []).some((wid) => compWallIdSet.has(wid)));
    rawShells.push(
      buildComponentShell(compWalls, Array.from(compNodeSet), compRooms, nodeMap, rawShells.length)
    );
  }

  // Deterministic ordering: closed shells first, sorted top-to-bottom then left-to-right by bounding-box origin
  const sorted = rawShells.sort((a, b) => {
    if (a.status !== b.status) {
      if (a.status === 'closed') return -1;
      if (b.status === 'closed') return 1;
    }
    const oa = shellSortOrigin(a);
    const ob = shellSortOrigin(b);
    if (Math.abs(oa.y - ob.y) > 1e-3) return oa.y - ob.y;
    if (Math.abs(oa.x - ob.x) > 1e-3) return oa.x - ob.x;
    return a.id.localeCompare(b.id);
  });

  // Assign clean sequential structural labels (Floor Assembly 1, Floor Assembly 2, ...) after deterministic sort
  let closedIdx = 0;
  let openIdx = 0;
  return sorted.map((s) => ({
    ...s,
    label: s.status === 'closed' ? `Floor Assembly ${++closedIdx}` : `Open Wall Group ${++openIdx}`,
  }));
}

/**
 * Resolves the authoritative FloorPlatformSpec for an individual connected Floor Assembly.
 * Matches state.floorPlatformAssemblies via anchorNodeIds overlap so interior partition wall
 * splits never orphan an assembly's platform specification.
 */
export function resolveShellPlatformSpec(
  shell: FloorExteriorShell,
  state: FloorplanState
): FloorPlatformSpec {
  const assemblies = state.floorPlatformAssemblies;
  if (assemblies && assemblies.length > 0) {
    const compNodes = new Set(shell.componentNodeIds.length > 0 ? shell.componentNodeIds : shell.nodeIds);
    const match = assemblies.find(
      (entry) => entry.id === shell.id || entry.anchorNodeIds.some((nid) => compNodes.has(nid))
    );
    if (match) return match.platform;
  }
  return state.floorPlatform ?? DEFAULT_FLOOR_PLATFORM;
}

/**
 * Resolves the display name of an individual connected Floor Assembly.
 * Preserves any user-assigned custom assembly name across interior partition splits,
 * falling back to its neutral structural label (e.g. "Floor Assembly 1").
 */
export function resolveShellAssemblyName(
  shell: FloorExteriorShell,
  state: FloorplanState
): string {
  const assemblies = state.floorPlatformAssemblies;
  if (assemblies && assemblies.length > 0) {
    const compNodes = new Set(shell.componentNodeIds.length > 0 ? shell.componentNodeIds : shell.nodeIds);
    const match = assemblies.find(
      (entry) => entry.id === shell.id || entry.anchorNodeIds.some((nid) => compNodes.has(nid))
    );
    const custom = match?.name?.trim();
    if (custom) return custom;
  }
  return shell.label;
}

/**
 * Backward-compatible single-shell accessor returning the primary closed shell (or open/empty summary).
 */
export function detectFloorExteriorShell(
  nodes: CadNode[],
  walls: CadWall[],
  rooms: RoomPolygon[]
): FloorExteriorShell {
  const shells = detectFloorExteriorShells(nodes, walls, rooms);
  if (shells.length === 0) return createEmptyShell();
  return shells.find((s) => s.status === 'closed') ?? shells[0];
}
