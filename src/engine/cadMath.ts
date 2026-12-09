import { CadNode, CadWall, RoomPolygon, Aperture, WallJustification } from '../types';

export interface Point2D {
  x: number;
  y: number;
}

/**
 * PHASE 2: Coordinate Translation
 * Converts user input (intended face/center) to underlying centerline nodes.
 * If 'interior_face', for a rectangle, we must expand the nodes outward by t/2.
 */
export function convertInputToCenterlineNodes(
  points: Point2D[],
  wallThickness: number,
  justification: WallJustification
): Point2D[] {
  if (justification === 'centerline') return points;

  // For a closed room box (4 points), we calculate the centroid to determine "outward"
  const centroid = calculatePolygonCentroid(points);
  
  const sign = justification === 'interior_face' ? 1 : -1;
  const effectiveThickness = getWallThickness({ thickness: wallThickness });
  const offset = (effectiveThickness / 2) * sign;

  return points.map((p) => {
    const dx = p.x - centroid.x;
    const dy = p.y - centroid.y;
    
    // Push away from centroid for interior_face (expanding), pull in for exterior_face (shrinking)
    // We use a small epsilon to handle axis-aligned points correctly
    const ox = Math.abs(dx) < 0.001 ? 0 : (dx > 0 ? offset : -offset);
    const oy = Math.abs(dy) < 0.001 ? 0 : (dy > 0 ? offset : -offset);

    // Bypass grid snapping for the expansion by using high precision
    // Return exact floating point coordinates to maintain precision
    return {
      x: p.x + ox,
      y: p.y + oy,
    };
  });
}

export function offsetWallSegmentByJustification(
  start: Point2D,
  end: Point2D,
  wallThickness: number,
  justification: WallJustification
): { start: Point2D; end: Point2D; offsetVector: Point2D } {
  if (justification === 'centerline') {
    return { start, end, offsetVector: { x: 0, y: 0 } };
  }
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy);
  if (len <= 1e-9) {
    return { start, end, offsetVector: { x: 0, y: 0 } };
  }
  // Right-hand perpendicular in screen/world XY (+Y down): (-dy/len, dx/len) points inward for CW traces.
  const effectiveThickness = getWallThickness({ thickness: wallThickness });
  const sign = justification === 'exterior_face' ? 1 : -1;
  const shift = (effectiveThickness / 2) * sign;
  const offsetVector = { x: (-dy / len) * shift, y: (dx / len) * shift };
  return {
    start: { x: start.x + offsetVector.x, y: start.y + offsetVector.y },
    end: { x: end.x + offsetVector.x, y: end.y + offsetVector.y },
    offsetVector,
  };
}

export function offsetOpenWallChainByJustification(
  points: Point2D[],
  wallThickness: number,
  justification: WallJustification,
  flipSide: 1 | -1 = 1
): Point2D[] {
  if (justification === 'centerline' || points.length < 2) return points;
  const effectiveThickness = getWallThickness({ thickness: wallThickness });
  const sign = justification === 'exterior_face' ? 1 : -1;
  const shift = (effectiveThickness / 2) * sign * flipSide;

  const segNormals: Point2D[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dy = points[i + 1].y - points[i].y;
    const len = Math.hypot(dx, dy);
    segNormals.push(len > 1e-9 ? { x: -dy / len, y: dx / len } : { x: 0, y: 0 });
  }

  const result: Point2D[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (i === 0) {
      const n = segNormals[0];
      result.push({ x: p.x + n.x * shift, y: p.y + n.y * shift });
    } else if (i === points.length - 1) {
      const n = segNormals[segNormals.length - 1];
      result.push({ x: p.x + n.x * shift, y: p.y + n.y * shift });
    } else {
      const n1 = segNormals[i - 1];
      const n2 = segNormals[i];
      const det = n1.x * n2.y - n1.y * n2.x;
      if (Math.abs(det) < 1e-4) {
        result.push({ x: p.x + n2.x * shift, y: p.y + n2.y * shift });
      } else {
        const dx = (shift * n2.y - shift * n1.y) / det;
        const dy = (n1.x * shift - n2.x * shift) / det;
        result.push({ x: p.x + dx, y: p.y + dy });
      }
    }
  }
  return result;
}

/**
 * Winding-independent closed polygon justification offset (convex and concave corners).
 * Exterior face always offsets inward (smaller area); interior face always offsets outward (larger area).
 */
export function convertPolygonToCenterlineNodes(
  points: Point2D[],
  wallThickness: number,
  justification: WallJustification
): Point2D[] {
  if (justification === 'centerline' || points.length < 3) return points;
  const halfT = getWallThickness({ thickness: wallThickness }) / 2;
  const candPos = getVariableOffsetPolygon(points, points.map(() => halfT));
  const candNeg = getVariableOffsetPolygon(points, points.map(() => -halfT));
  const areaPos = Math.abs(calculateSignedPolygonArea(candPos));
  const areaNeg = Math.abs(calculateSignedPolygonArea(candNeg));
  if (justification === 'exterior_face') {
    return areaPos <= areaNeg ? candPos : candNeg;
  }
  return areaPos >= areaNeg ? candPos : candNeg;
}

/**
 * PHASE 2: Inset Interior Polygon Derivation
 * Generates an inward parallel offset polygon (shrunken by t/2) from centerline cycle.
 */
function computeSafeMiterOffset(
  prevPt: Point2D,
  currPt: Point2D,
  nextPt: Point2D,
  offset1: number,
  offset2: number
): Point2D {
  const v1 = { x: currPt.x - prevPt.x, y: currPt.y - prevPt.y };
  const v2 = { x: nextPt.x - currPt.x, y: nextPt.y - currPt.y };

  const l1 = Math.hypot(v1.x, v1.y);
  const l2 = Math.hypot(v2.x, v2.y);

  if (l1 < 1e-9 && l2 < 1e-9) {
    return { x: currPt.x, y: currPt.y };
  }
  if (l1 < 1e-9) {
    const n2 = { x: -v2.y / l2, y: v2.x / l2 };
    return { x: currPt.x + n2.x * offset2, y: currPt.y + n2.y * offset2 };
  }
  if (l2 < 1e-9) {
    const n1 = { x: -v1.y / l1, y: v1.x / l1 };
    return { x: currPt.x + n1.x * offset1, y: currPt.y + n1.y * offset1 };
  }

  // Inward normals (for CCW polygon)
  const n1 = { x: -v1.y / l1, y: v1.x / l1 };
  const n2 = { x: -v2.y / l2, y: v2.x / l2 };

  const det = n1.x * n2.y - n1.y * n2.x;
  const avgOffset = (offset1 + offset2) / 2;

  const bisectorFallback = (): Point2D => {
    const bx = n1.x + n2.x;
    const by = n1.y + n2.y;
    const bl = Math.hypot(bx, by);
    if (bl > 1e-6) {
      return { x: currPt.x + (bx / bl) * avgOffset, y: currPt.y + (by / bl) * avgOffset };
    }
    return { x: currPt.x + n1.x * avgOffset, y: currPt.y + n1.y * avgOffset };
  };

  // Near-collinear threshold (~1.15 deg): prevents runaway miter spikes on slightly rounded split nodes
  if (Math.abs(det) < 0.02) {
    return bisectorFallback();
  }

  const dx = (offset1 * n2.y - offset2 * n1.y) / det;
  const dy = (n1.x * offset2 - n2.x * offset1) / det;
  const miterLen = Math.hypot(dx, dy);
  const maxMiter = Math.max(Math.abs(offset1), Math.abs(offset2)) * 4.0;

  if (!Number.isFinite(miterLen) || (maxMiter > 1e-9 && miterLen > maxMiter)) {
    return bisectorFallback();
  }

  return { x: currPt.x + dx, y: currPt.y + dy };
}

export function getNetInteriorPolygon(
  cyclePoints: Point2D[],
  wallThicknesses: number | number[]
): Point2D[] {
  if (cyclePoints.length < 3) return cyclePoints;

  const result: Point2D[] = [];
  const n = cyclePoints.length;

  for (let i = 0; i < n; i++) {
    const prevIdx = (i - 1 + n) % n;
    const currIdx = i;

    const t1 = Array.isArray(wallThicknesses) ? wallThicknesses[prevIdx] : wallThicknesses;
    const t2 = Array.isArray(wallThicknesses) ? wallThicknesses[currIdx] : wallThicknesses;

    result.push(
      computeSafeMiterOffset(
        cyclePoints[prevIdx],
        cyclePoints[currIdx],
        cyclePoints[(i + 1) % n],
        t1 / 2,
        t2 / 2
      )
    );
  }

  return result;
}

/**
 * PHASE 4: Variable Offset Polygon
 * Offsets each edge of a polygon by a specific distance.
 * Positive offset moves inward (for CCW polygon).
 */
export function getVariableOffsetPolygon(
  cyclePoints: Point2D[],
  edgeOffsets: number[]
): Point2D[] {
  if (cyclePoints.length < 3) return cyclePoints;

  const result: Point2D[] = [];
  const n = cyclePoints.length;

  for (let i = 0; i < n; i++) {
    const prevIdx = (i - 1 + n) % n;
    const currIdx = i;

    result.push(
      computeSafeMiterOffset(
        cyclePoints[prevIdx],
        cyclePoints[currIdx],
        cyclePoints[(i + 1) % n],
        edgeOffsets[prevIdx],
        edgeOffsets[currIdx]
      )
    );
  }

  return result;
}

/**
 * PHASE 2: Wall Thickness Helper
 * Ensures unified thickness derivation for both centerline expansion and interior inset.
 * Standardizes 3.5" core vs 4.5" total assembly thickness.
 */
export function getWallThickness(wall: { thickness: number }): number {
  // If the thickness is exactly 3.5" (0.29167 ft), we treat it as a standard 2x4 wall 
  // that needs assembly thickness (4.5" = 0.375 ft) for interior face logic.
  // Otherwise we use the provided thickness.
  const CORE_2X4 = 3.5 / 12;
  const ASSEMBLY_2X4 = 4.5 / 12;
  
  if (Math.abs(wall.thickness - CORE_2X4) < 0.001) {
    return ASSEMBLY_2X4;
  }
  return wall.thickness;
}

export function getCoreThickness(wall: { thickness: number }): number {
  const CORE_2X4 = 3.5 / 12;
  const ASSEMBLY_2X4 = 4.5 / 12;
  const CORE_2X6 = 5.5 / 12;
  const ASSEMBLY_2X6 = 6.5 / 12;

  const t = wall.thickness;
  if (Math.abs(t - ASSEMBLY_2X4) < 0.001 || Math.abs(t - CORE_2X4) < 0.001) return CORE_2X4;
  if (Math.abs(t - ASSEMBLY_2X6) < 0.001 || Math.abs(t - CORE_2X6) < 0.001) return CORE_2X6;
  return t;
}

export function distance(p1: Point2D, p2: Point2D): number {
  return Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y) * 10000) / 10000;
}

export function snapToGrid(val: number, gridSize: number): number {
  if (gridSize <= 0) return val;
  return Math.round(val / gridSize) * gridSize;
}

export function snapPointToGrid(p: Point2D, gridSize: number): Point2D {
  return {
    x: snapToGrid(p.x, gridSize),
    y: snapToGrid(p.y, gridSize),
  };
}

export function snapAngle(
  start: Point2D,
  current: Point2D,
  incrementDeg = 15,
  ortho = false
): Point2D {
  const dx = current.x - start.x;
  const dy = current.y - start.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return current;

  if (ortho) {
    // 0, 90, 180, 270 degrees
    if (Math.abs(dx) >= Math.abs(dy)) {
      return { x: current.x, y: start.y };
    } else {
      return { x: start.x, y: current.y };
    }
  }

  const rad = Math.atan2(dy, dx);
  const deg = (rad * 180) / Math.PI;
  const snappedDeg = Math.round(deg / incrementDeg) * incrementDeg;
  const snappedRad = (snappedDeg * Math.PI) / 180;

  return {
    x: start.x + len * Math.cos(snappedRad),
    y: start.y + len * Math.sin(snappedRad),
  };
}

// Project point P onto line segment AB, returning nearest point and t parameter [0, 1]
export function projectPointOntoSegment(
  p: Point2D,
  a: Point2D,
  b: Point2D
): { point: Point2D; t: number; distance: number } {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abLenSq = abx * abx + aby * aby;

  if (abLenSq < 1e-8) {
    return { point: { ...a }, t: 0, distance: distance(p, a) };
  }

  const apx = p.x - a.x;
  const apy = p.y - a.y;
  let t = (apx * abx + apy * aby) / abLenSq;
  t = Math.max(0, Math.min(1, t));

  const proj = {
    x: a.x + t * abx,
    y: a.y + t * aby,
  };

  return {
    point: proj,
    t,
    distance: distance(p, proj),
  };
}

// Calculate signed polygon area (Shoelace formula).
// Positive for CCW, negative for CW.
export function calculateSignedPolygonArea(pts: Point2D[]): number {
  if (pts.length < 3) return 0;
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    area += pts[i].x * pts[j].y;
    area -= pts[j].x * pts[i].y;
  }
  return Math.round((area / 2) * 10000) / 10000;
}

export function calculatePolygonPerimeter(pts: Point2D[]): number {
  if (pts.length < 2) return 0;
  let perim = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    perim += distance(pts[i], pts[j]);
  }
  return Math.round(perim * 10000) / 10000;
}

export function calculatePolygonCentroid(pts: Point2D[]): Point2D {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length < 3) {
    let sx = 0;
    let sy = 0;
    pts.forEach((p) => {
      sx += p.x;
      sy += p.y;
    });
    return { x: sx / pts.length, y: sy / pts.length };
  }

  let signedArea = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    const a = pts[i].x * pts[j].y - pts[j].x * pts[i].y;
    signedArea += a;
    cx += (pts[i].x + pts[j].x) * a;
    cy += (pts[i].y + pts[j].y) * a;
  }

  signedArea *= 0.5;
  if (Math.abs(signedArea) < 1e-6) {
    let sx = 0;
    let sy = 0;
    pts.forEach((p) => {
      sx += p.x;
      sy += p.y;
    });
    return { x: sx / pts.length, y: sy / pts.length };
  }

  cx /= 6 * signedArea;
  cy /= 6 * signedArea;
  return { x: cx, y: cy };
}

// Point in polygon test
export function isPointInPolygon(point: Point2D, polygon: Point2D[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// Line segment intersection
export function lineIntersection(
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  p4: Point2D
): Point2D | null {
  const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
  if (Math.abs(d) < 1e-8) return null; // parallel

  const u =
    ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
  const v =
    ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;

  if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
    return {
      x: p1.x + u * (p2.x - p1.x),
      y: p1.y + u * (p2.y - p1.y),
    };
  }
  return null;
}

/* =========================================================================
   PLANAR STRAIGHT LINE GRAPH (PSLG) ROOM FACE CYCLE DETECTION
   ========================================================================= */

interface DirectedHalfEdge {
  id: string; // "u->v"
  fromNodeId: string;
  toNodeId: string;
  wallId: string;
  angle: number; // atan2 angle from fromNode to toNode
  twin?: DirectedHalfEdge;
  next?: DirectedHalfEdge;
  visited?: boolean;
}

export function detectRoomFaces(
  nodes: CadNode[],
  walls: CadWall[],
  existingRooms: RoomPolygon[] = [],
  defaultWallHeight = 9.0
): RoomPolygon[] {
  if (walls.length < 3 || nodes.length < 3) {
    return [];
  }

  const nodeMap = new Map<string, CadNode>();
  nodes.forEach((n) => nodeMap.set(n.id, n));

  // Build outgoing directed half-edges from each node
  const outgoing = new Map<string, DirectedHalfEdge[]>();
  nodes.forEach((n) => outgoing.set(n.id, []));

  const allHalfEdges: DirectedHalfEdge[] = [];

  walls.forEach((wall) => {
    const n1 = nodeMap.get(wall.startNodeId);
    const n2 = nodeMap.get(wall.endNodeId);
    if (!n1 || !n2 || wall.startNodeId === wall.endNodeId) return;

    // Edge 1: start -> end
    const angle1 = Math.atan2(n2.y - n1.y, n2.x - n1.x);
    const e1: DirectedHalfEdge = {
      id: `${wall.startNodeId}->${wall.endNodeId}`,
      fromNodeId: wall.startNodeId,
      toNodeId: wall.endNodeId,
      wallId: wall.id,
      angle: angle1,
      visited: false,
    };

    // Edge 2: end -> start
    const angle2 = Math.atan2(n1.y - n2.y, n1.x - n2.x);
    const e2: DirectedHalfEdge = {
      id: `${wall.endNodeId}->${wall.startNodeId}`,
      fromNodeId: wall.endNodeId,
      toNodeId: wall.startNodeId,
      wallId: wall.id,
      angle: angle2,
      visited: false,
    };

    e1.twin = e2;
    e2.twin = e1;

    outgoing.get(wall.startNodeId)?.push(e1);
    outgoing.get(wall.endNodeId)?.push(e2);
    allHalfEdges.push(e1, e2);
  });

  // Sort outgoing edges around each node in counter-clockwise order (ascending angle)
  outgoing.forEach((edges) => {
    edges.sort((a, b) => a.angle - b.angle);
  });

  // Wire up the .next pointer for each directed half-edge
  // In a planar embedding, the next edge in the face cycle after edge (u -> v)
  // is the edge immediately CLOCKWISE from the incoming vector (i.e. counter-clockwise before twin)
  allHalfEdges.forEach((edge) => {
    const destEdges = outgoing.get(edge.toNodeId);
    if (!destEdges || destEdges.length === 0) return;

    const twin = edge.twin;
    if (!twin) return;

    const twinIndex = destEdges.indexOf(twin);
    if (twinIndex === -1) return;

    // The next edge in the left-hand face is the one right before twin in CCW order (with wrap-around)
    const nextIndex = (twinIndex - 1 + destEdges.length) % destEdges.length;
    edge.next = destEdges[nextIndex];
  });

  // Traverse all face cycles
  const detectedCycles: Array<{
    nodeIds: string[];
    wallIds: string[];
    points: Point2D[];
    signedArea: number;
  }> = [];

  allHalfEdges.forEach((edge) => {
    if (edge.visited) return;

    const cycleEdges: DirectedHalfEdge[] = [];
    let curr: DirectedHalfEdge | undefined = edge;

    while (curr && !curr.visited) {
      curr.visited = true;
      cycleEdges.push(curr);
      curr = curr.next;
      if (curr === edge) break;
    }

    if (curr === edge && cycleEdges.length >= 3) {
      const nodeIds = cycleEdges.map((e) => e.fromNodeId);
      const wallIds = cycleEdges.map((e) => e.wallId);
      const points: Point2D[] = nodeIds
        .map((nid) => nodeMap.get(nid))
        .filter((n): n is CadNode => !!n)
        .map((n) => ({ x: n.x, y: n.y }));

      const signedArea = calculateSignedPolygonArea(points);
      // Positive signed area = Counter-Clockwise cycle = interior bounded face
      if (signedArea > 1.0) {
        detectedCycles.push({
          nodeIds,
          wallIds,
          points,
          signedArea,
        });
      }
    }
  });

  const isNeutralAutoName = (n?: string) =>
    !n || /^Space \d+$|^Room \d+$|^Unassigned Space$/.test(n.trim());

  const claimedExistingIds = new Set<string>();
  const resultRooms: RoomPolygon[] = detectedCycles.map((cycle, idx) => {
    const area = Math.abs(cycle.signedArea);
    const perimeter = calculatePolygonPerimeter(cycle.points);
    const centroid = calculatePolygonCentroid(cycle.points);

    // Check if an unclaimed existing room matches closely (by centroid distance < 3 ft)
    let existing = existingRooms.find(
      (r) => !claimedExistingIds.has(r.id) && distance(r.centroid, centroid) < 3.0
    );

    // If no centroid match, look for overlapping parents (e.g., after interior partition split)
    let inheritedCeilingHeight = defaultWallHeight;
    let overlappingParents: RoomPolygon[] = [];
    if (existing) {
      claimedExistingIds.add(existing.id);
      inheritedCeilingHeight = existing.ceilingHeight;
    } else {
      overlappingParents = existingRooms.filter(parent =>
        isPointInPolygon(parent.centroid, cycle.points) ||
        cycle.points.some(pt => isPointInPolygon(pt, parent.points)) ||
        isPointInPolygon(centroid, parent.points)
      );

      if (overlappingParents.length > 0) {
        inheritedCeilingHeight = Math.max(...overlappingParents.map(p => p.ceilingHeight), defaultWallHeight);
        // Preserve a user-customized name on the first unclaimed overlapping child polygon
        const customParent = overlappingParents.find(
          (p) => !claimedExistingIds.has(p.id) && !isNeutralAutoName(p.name)
        );
        if (customParent) {
          existing = customParent;
          claimedExistingIds.add(customParent.id);
        }
      }
    }

    // Check if it's a foundation room or bounded by any interior partition wall
    let isFoundationRoom = false;
    let hasInteriorBoundary = false;
    cycle.wallIds.forEach(wid => {
      const w = walls.find(wall => wall.id === wid);
      if (w?.wallType === 'foundation_wall') isFoundationRoom = true;
      if (w && w.wallType !== 'exterior_2x6' && w.wallType !== 'foundation_wall') {
        hasInteriorBoundary = true;
      }
    });

    let name = existing?.name;
    let floorFinish = existing?.floorFinish;

    if (!existing || isNeutralAutoName(existing.name)) {
      if (isFoundationRoom) {
        name = 'Basement / Foundation Space';
        floorFinish = floorFinish ?? 'polished_concrete';
      } else {
        // Neutral space naming: undivided exterior shells default to Space N; subdivided interiors default to Room N
        name = hasInteriorBoundary ? `Room ${idx + 1}` : `Space ${idx + 1}`;
        floorFinish = floorFinish ?? 'hardwood';
      }
    }

    const ceilingHeight = inheritedCeilingHeight;

    return {
      id: existing?.id || `room_${idx + 1}_${Date.now() % 10000}`,
      name: name!,
      nodeIds: cycle.nodeIds,
      points: cycle.points,
      wallIds: cycle.wallIds,
      area: Math.round(area * 100) / 100,
      perimeter: Math.round(perimeter * 100) / 100,
      centroid,
      floorFinish: floorFinish!,
      ceilingHeight,
      includeCeilingDrywall: existing?.includeCeilingDrywall ?? !isFoundationRoom,
      includeResilientChannel: existing?.includeResilientChannel ?? false,
    };
  });

  // After detecting rooms and inheriting heights, sync all walls to match room ceiling heights
  // If a wall is shared between rooms with different heights, it should take the max height
  resultRooms.forEach(room => {
    room.wallIds.forEach(wid => {
      const wall = walls.find(w => w.id === wid);
      if (wall) {
        wall.height = Math.max(wall.height || 0, room.ceilingHeight);
      }
    });
  });

  return resultRooms;
}

// Classify walls dynamically based on room adjacency
export function classifyWalls(
  walls: CadWall[],
  rooms: RoomPolygon[]
): Map<string, { classification: 'exterior' | 'shared_interior' | 'partition'; adjacentRoomsCount: number }> {
  const map = new Map<
    string,
    { classification: 'exterior' | 'shared_interior' | 'partition'; adjacentRoomsCount: number }
  >();

  // Count how many rooms contain each wall
  walls.forEach((wall) => {
    let count = 0;
    rooms.forEach((room) => {
      if (room.wallIds.includes(wall.id)) {
        count++;
      }
    });

    let classification: 'exterior' | 'shared_interior' | 'partition' = 'partition';
    if (count === 1) {
      classification = 'exterior';
    } else if (count >= 2) {
      classification = 'shared_interior';
    } else {
      classification = 'partition';
    }

    if (wall.isExteriorManualOverride) {
      classification = 'exterior';
    }

    map.set(wall.id, { classification, adjacentRoomsCount: count });
  });

  return map;
}

// Compute wall geometry (length, angle, unit vectors, normal vectors)
export function getWallGeometry(
  wall: CadWall,
  nodeMap: Map<string, CadNode>
): {
  start: Point2D;
  end: Point2D;
  length: number;
  angleRad: number;
  angleDeg: number;
  dir: Point2D;
  normal: Point2D;
} | null {
  const n1 = nodeMap.get(wall.startNodeId);
  const n2 = nodeMap.get(wall.endNodeId);
  if (!n1 || !n2) return null;

  const dx = n2.x - n1.x;
  const dy = n2.y - n1.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return null;

  const dir = { x: dx / len, y: dy / len };
  const normal = { x: -dir.y, y: dir.x };
  const angleRad = Math.atan2(dy, dx);
  const angleDeg = (angleRad * 180) / Math.PI;

  return {
    start: { x: n1.x, y: n1.y },
    end: { x: n2.x, y: n2.y },
    length: len,
    angleRad,
    angleDeg,
    dir,
    normal,
  };
}

// Get Aperture absolute placement points along wall
export function getApertureGeometry(
  aperture: Aperture,
  wall: CadWall,
  nodeMap: Map<string, CadNode>
): {
  center: Point2D;
  start: Point2D;
  end: Point2D;
  dir: Point2D;
  normal: Point2D;
  width: number;
} | null {
  const geom = getWallGeometry(wall, nodeMap);
  if (!geom) return null;

  const halfWidth = aperture.width / 2;
  const maxStartOffset = Math.max(0, geom.length - aperture.width);
  const startOffset = Math.max(0, Math.min(maxStartOffset, aperture.offset));
  const centerOffset = startOffset + halfWidth;

  const centerX = geom.start.x + geom.dir.x * centerOffset;
  const centerY = geom.start.y + geom.dir.y * centerOffset;

  const startX = geom.start.x + geom.dir.x * startOffset;
  const startY = geom.start.y + geom.dir.y * startOffset;

  const endX = startX + geom.dir.x * aperture.width;
  const endY = startY + geom.dir.y * aperture.width;

  return {
    center: { x: centerX, y: centerY },
    start: { x: startX, y: startY },
    end: { x: endX, y: endY },
    dir: geom.dir,
    normal: geom.normal,
    width: aperture.width,
  };
}

/**
 * Calculates the shortest translation delta to snap any moving node onto a stationary node or wall.
 */
export function calculateMultiCornerSnap(
  movingNodes: Point2D[],
  stationaryNodes: CadNode[],
  stationaryWalls: CadWall[],
  allNodesMap: Map<string, CadNode> | CadNode[],
  snapRadius: number
): { delta: Point2D; snappedNodeIndex: number; snapTarget: Point2D; snapType: 'node' | 'wall' | 'none' } {
  const nodeMap = Array.isArray(allNodesMap)
    ? new Map(allNodesMap.map((n) => [n.id, n]))
    : allNodesMap;

  let minDistance = snapRadius;
  let bestDelta = { x: 0, y: 0 };
  let snappedNodeIndex = -1;
  let snapTarget = { x: 0, y: 0 };
  let snapType: 'node' | 'wall' | 'none' = 'none';

  movingNodes.forEach((movingPt, idx) => {
    // 1. Check node-to-node snapping
    stationaryNodes.forEach((statNode) => {
      const d = distance(movingPt, statNode);
      if (d < minDistance) {
        minDistance = d;
        bestDelta = { x: statNode.x - movingPt.x, y: statNode.y - movingPt.y };
        snappedNodeIndex = idx;
        snapTarget = { x: statNode.x, y: statNode.y };
        snapType = 'node';
      }
    });

    // 2. Check node-to-wall snapping
    stationaryWalls.forEach((wall) => {
      const n1 = nodeMap.get(wall.startNodeId);
      const n2 = nodeMap.get(wall.endNodeId);
      if (!n1 || !n2) return;

      const proj = projectPointOntoSegment(movingPt, n1, n2);
      if (proj.distance < minDistance) {
        minDistance = proj.distance;
        bestDelta = { x: proj.point.x - movingPt.x, y: proj.point.y - movingPt.y };
        snappedNodeIndex = idx;
        snapTarget = proj.point;
        snapType = 'wall';
      }
    });
  });

  return { delta: bestDelta, snappedNodeIndex, snapTarget, snapType };
}

/**
 * PHASE 1: Coincident Node Merging
 * Scans all nodes and merges those within a small threshold into a master node.
 * Remaps wall and room references accordingly.
 */
export function mergeCoincidentNodes(
  nodes: CadNode[],
  walls: CadWall[],
  rooms: RoomPolygon[],
  threshold = 0.01 // ~1/8 inch
): { nodes: CadNode[]; walls: CadWall[]; rooms: RoomPolygon[] } {
  const nodeMap = new Map<string, string>(); // oldNodeId -> masterNodeId
  const finalNodes: CadNode[] = [];

  nodes.forEach((node) => {
    const master = finalNodes.find((fn) => distance(node, fn) < threshold);
    if (master) {
      nodeMap.set(node.id, master.id);
    } else {
      finalNodes.push(node);
      nodeMap.set(node.id, node.id);
    }
  });

  const updatedWalls = walls.map((wall) => ({
    ...wall,
    startNodeId: nodeMap.get(wall.startNodeId) || wall.startNodeId,
    endNodeId: nodeMap.get(wall.endNodeId) || wall.endNodeId,
  })).filter(w => w.startNodeId !== w.endNodeId); // Remove any zero-length walls created by merging

  const updatedRooms = rooms.map((room) => ({
    ...room,
    nodeIds: room.nodeIds.map((nid) => nodeMap.get(nid) || nid),
  }));

  return { nodes: finalNodes, walls: updatedWalls, rooms: updatedRooms };
}

/**
 * Deduplicates coincident walls by merging them into shared segments.
 * Coincident walls share the same start and end nodes (order may be reversed).
 */
export function deduplicateWalls(
  walls: CadWall[],
  rooms: RoomPolygon[],
  apertures: Aperture[] = [],
  nodes: CadNode[] = []
): { walls: CadWall[]; rooms: RoomPolygon[]; apertures: Aperture[] } {
  const finalWalls: CadWall[] = [];
  const wallMap = new Map<string, { masterId: string; isFlipped: boolean }>();

  walls.forEach((wall) => {
    // Check if a wall with same nodes already exists
    const duplicate = finalWalls.find(
      (fw) =>
        (fw.startNodeId === wall.startNodeId && fw.endNodeId === wall.endNodeId) ||
        (fw.startNodeId === wall.endNodeId && fw.endNodeId === wall.startNodeId)
    );

    if (duplicate) {
      const isFlipped = duplicate.startNodeId !== wall.startNodeId;
      wallMap.set(wall.id, { masterId: duplicate.id, isFlipped });
    } else {
      finalWalls.push(wall);
    }
  });

  // Update room wall references
  const finalRooms = rooms.map((room) => ({
    ...room,
    wallIds: Array.from(new Set(room.wallIds.map((wid) => wallMap.get(wid)?.masterId || wid))),
  }));

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  // Update aperture wall references and handle coordinate flips for reversed walls
  const finalApertures = apertures.map((ap) => {
    const mapping = wallMap.get(ap.wallId);
    if (!mapping) return ap;

    if (!mapping.isFlipped) {
      return { ...ap, wallId: mapping.masterId };
    }

    // Wall is reversed, flip aperture offset
    const masterWall = finalWalls.find((w) => w.id === mapping.masterId);
    if (!masterWall) return { ...ap, wallId: mapping.masterId };

    const n1 = nodeMap.get(masterWall.startNodeId);
    const n2 = nodeMap.get(masterWall.endNodeId);
    if (n1 && n2) {
      const wallLen = distance(n1, n2);
      return {
        ...ap,
        wallId: mapping.masterId,
        offset: Math.round(Math.max(0, wallLen - ap.offset - ap.width) * 100) / 100,
      };
    }

    return { ...ap, wallId: mapping.masterId };
  });

  return { walls: finalWalls, rooms: finalRooms, apertures: finalApertures };
}

/**
 * Partitions intersecting walls at crossing points and T-junctions.
 * Ensures the planar graph maintains valid PSLG topology for face detection.
 */
export function partitionCrossingWalls(
  nodes: CadNode[],
  walls: CadWall[],
  apertures: Aperture[] = []
): { nodes: CadNode[]; walls: CadWall[]; apertures: Aperture[] } {
  let nextNodes = [...nodes];
  let nextWalls = [...walls];
  let nextApertures = [...apertures];

  let changed = true;
  let iterations = 0;
  const maxIterations = 60;

  while (changed && iterations < maxIterations) {
    changed = false;
    iterations++;
    const nodeMap = new Map<string, CadNode>();
    nextNodes.forEach((n) => nodeMap.set(n.id, n));

    // 1. Check for intersecting wall pairs (crossings)
    outerCrossing:
    for (let i = 0; i < nextWalls.length; i++) {
      for (let j = i + 1; j < nextWalls.length; j++) {
        const w1 = nextWalls[i];
        const w2 = nextWalls[j];

        if (
          w1.startNodeId === w2.startNodeId ||
          w1.startNodeId === w2.endNodeId ||
          w1.endNodeId === w2.startNodeId ||
          w1.endNodeId === w2.endNodeId
        ) {
          continue;
        }

        const p1 = nodeMap.get(w1.startNodeId);
        const p2 = nodeMap.get(w1.endNodeId);
        const p3 = nodeMap.get(w2.startNodeId);
        const p4 = nodeMap.get(w2.endNodeId);
        if (!p1 || !p2 || !p3 || !p4) continue;

        const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
        if (Math.abs(d) < 1e-6) continue;

        const u = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
        const v = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;

        if (u > 0.01 && u < 0.99 && v > 0.01 && v < 0.99) {
          const crossPt: Point2D = {
            x: Math.round((p1.x + u * (p2.x - p1.x)) * 100) / 100,
            y: Math.round((p1.y + u * (p2.y - p1.y)) * 100) / 100,
          };

          let crossNode = nextNodes.find((n) => distance(n, crossPt) < 0.05);
          if (!crossNode) {
            crossNode = {
              id: `node_cross_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
              x: crossPt.x,
              y: crossPt.y,
            };
            nextNodes.push(crossNode);
            nodeMap.set(crossNode.id, crossNode);
          }

          const crossNodeId = crossNode.id;
          const w1a: CadWall = { ...w1, id: `${w1.id}_a_${iterations}`, endNodeId: crossNodeId };
          const w1b: CadWall = { ...w1, id: `${w1.id}_b_${iterations}`, startNodeId: crossNodeId };
          const w2a: CadWall = { ...w2, id: `${w2.id}_a_${iterations}`, endNodeId: crossNodeId };
          const w2b: CadWall = { ...w2, id: `${w2.id}_b_${iterations}`, startNodeId: crossNodeId };

          const dist1 = distance(p1, crossPt);
          const dist2 = distance(p3, crossPt);

          nextApertures = nextApertures.map((ap) => {
            if (ap.wallId === w1.id) {
              if (ap.offset + ap.width / 2 < dist1) {
                return { ...ap, wallId: w1a.id };
              } else {
                return { ...ap, wallId: w1b.id, offset: Math.max(0, Math.round((ap.offset - dist1) * 100) / 100) };
              }
            }
            if (ap.wallId === w2.id) {
              if (ap.offset + ap.width / 2 < dist2) {
                return { ...ap, wallId: w2a.id };
              } else {
                return { ...ap, wallId: w2b.id, offset: Math.max(0, Math.round((ap.offset - dist2) * 100) / 100) };
              }
            }
            return ap;
          });

          nextWalls = nextWalls.filter((_, idx) => idx !== i && idx !== j).concat([w1a, w1b, w2a, w2b]);
          changed = true;
          break outerCrossing;
        }
      }
    }

    if (changed) continue;

    // 2. Check for nodes lying on wall segments (T-junctions)
    outerTJunction:
    for (let i = 0; i < nextWalls.length; i++) {
      const w = nextWalls[i];
      const p1 = nodeMap.get(w.startNodeId);
      const p2 = nodeMap.get(w.endNodeId);
      if (!p1 || !p2) continue;

      for (let j = 0; j < nextNodes.length; j++) {
        const n = nextNodes[j];
        if (n.id === w.startNodeId || n.id === w.endNodeId) continue;
        const proj = projectPointOntoSegment(n, p1, p2);
        if (proj.distance < 0.08 && proj.t > 0.02 && proj.t < 0.98) {
          const wA: CadWall = { ...w, id: `${w.id}_t1_${iterations}`, endNodeId: n.id };
          const wB: CadWall = { ...w, id: `${w.id}_t2_${iterations}`, startNodeId: n.id };

          const splitDist = distance(p1, n);
          nextApertures = nextApertures.map((ap) => {
            if (ap.wallId === w.id) {
              if (ap.offset + ap.width / 2 < splitDist) {
                return { ...ap, wallId: wA.id };
              } else {
                return { ...ap, wallId: wB.id, offset: Math.max(0, Math.round((ap.offset - splitDist) * 100) / 100) };
              }
            }
            return ap;
          });

          nextWalls = nextWalls.filter((_, idx) => idx !== i).concat([wA, wB]);
          changed = true;
          break outerTJunction;
        }
      }
    }
  }

  return { nodes: nextNodes, walls: nextWalls, apertures: nextApertures };
}

/**
 * Computes how much of a deck polygon perimeter is adjacent to (and thus "ledgered" against)
 * exterior building walls. Each deck edge is tested; if its midpoint lies within `snapThresholdFt`
 * of an exterior wall segment and the two are parallel (angle diff < 5°), that edge length
 * is counted as ledger board. Returns the total ledger LF.
 */
export function computeDeckLedger(
  deckPoints: Array<Point2D>,
  walls: CadWall[],
  nodeMap: Map<string, CadNode>,
  snapThresholdFt = 0.75
): number {
  let ledgerLf = 0;

  for (let i = 0; i < deckPoints.length; i++) {
    const p1 = deckPoints[i];
    const p2 = deckPoints[(i + 1) % deckPoints.length];
    const edgeMid: Point2D = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    const edgeLen = Math.sqrt((p2.x - p1.x) ** 2 + (p2.y - p1.y) ** 2);
    if (edgeLen < 0.01) continue;
    const edgeDirX = (p2.x - p1.x) / edgeLen;
    const edgeDirY = (p2.y - p1.y) / edgeLen;

    for (const wall of walls) {
      const wn1 = nodeMap.get(wall.startNodeId);
      const wn2 = nodeMap.get(wall.endNodeId);
      if (!wn1 || !wn2) continue;
      const proj = projectPointOntoSegment(edgeMid, wn1, wn2);
      if (proj.distance > snapThresholdFt) continue;

      // Parallel check: dot product of unit direction vectors close to ±1
      const wallLen = Math.sqrt((wn2.x - wn1.x) ** 2 + (wn2.y - wn1.y) ** 2);
      if (wallLen < 0.01) continue;
      const wallDirX = (wn2.x - wn1.x) / wallLen;
      const wallDirY = (wn2.y - wn1.y) / wallLen;
      const dot = Math.abs(edgeDirX * wallDirX + edgeDirY * wallDirY);
      if (dot < 0.985) continue; // > ~10° divergence → not parallel

      ledgerLf += edgeLen;
      break; // matched a wall for this edge
    }
  }

  return Math.round(ledgerLf * 100) / 100;
}

/**
 * Walks contiguous collinear exterior wall segments across interior T-junction nodes
 * so clicking any segment of a split exterior facade selects the full continuous run.
 */
export function getCollinearExteriorWallRun(
  seedWallId: string,
  walls: CadWall[],
  nodes: CadNode[],
  rooms: RoomPolygon[]
): string[] {
  const seed = walls.find((w) => w.id === seedWallId);
  if (!seed) return [seedWallId];

  const classifications = classifyWalls(walls, rooms);
  const isExt = (w: CadWall) =>
    w.wallType === 'exterior_2x6' ||
    Boolean(w.isExteriorManualOverride) ||
    classifications.get(w.id)?.classification === 'exterior';

  if (!isExt(seed)) return [seedWallId];

  const nodeMap = new Map<string, CadNode>();
  nodes.forEach((n) => nodeMap.set(n.id, n));
  const seedGeom = getWallGeometry(seed, nodeMap);
  if (!seedGeom || seedGeom.length <= 1e-9) return [seedWallId];

  const visited = new Set<string>([seed.id]);
  const queue: CadWall[] = [seed];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currGeom = getWallGeometry(curr, nodeMap);
    if (!currGeom) continue;

    for (const nodeId of [curr.startNodeId, curr.endNodeId]) {
      const incident = walls.filter(
        (w) => w.id !== curr.id && (w.startNodeId === nodeId || w.endNodeId === nodeId)
      );
      const extIncident = incident.filter(isExt);
      // Only traverse across a shared T-junction where there is exactly 1 other exterior wall
      // and all remaining incident walls at this node are interior partitions.
      if (extIncident.length !== 1) continue;
      const nextWall = extIncident[0];
      if (visited.has(nextWall.id)) continue;
      const nextGeom = getWallGeometry(nextWall, nodeMap);
      if (!nextGeom || nextGeom.length <= 1e-9) continue;
      const dot = Math.abs(currGeom.dir.x * nextGeom.dir.x + currGeom.dir.y * nextGeom.dir.y);
      if (dot > 0.99) {
        visited.add(nextWall.id);
        queue.push(nextWall);
      }
    }
  }

  return Array.from(visited);
}

function wallsShareConstructionSpec(a: CadWall, b: CadWall): boolean {
  const envStr = (w: CadWall) => {
    const e = w.exteriorEnvelope;
    return [
      e?.sheathing ?? '',
      (e?.sheathingProduct ?? '').trim(),
      e?.wrb ?? '',
      (e?.wrbProduct ?? '').trim(),
      e?.cladding ?? '',
      (e?.claddingProduct ?? '').trim(),
    ].join('|');
  };
  return (
    a.wallType === b.wallType &&
    Math.abs(a.height - b.height) < 1e-6 &&
    Math.abs(a.thickness - b.thickness) < 1e-6 &&
    (a.finishExterior || 'none') === (b.finishExterior || 'none') &&
    envStr(a) === envStr(b) &&
    (a.insulationType || 'none') === (b.insulationType || 'none') &&
    (a.studLengthOverride || '') === (b.studLengthOverride || '') &&
    Boolean(a.soundInsulated) === Boolean(b.soundInsulated) &&
    (a.customStudSpacing ?? 16) === (b.customStudSpacing ?? 16)
  );
}

/**
 * Auto-heals collinear split wall segments when an interior partition is deleted,
 * removing degree-2 inline nodes and remapping all hosted apertures to their exact
 * world positions along the healed wall.
 */
export function healCollinearWallsAtNodes(
  nodes: CadNode[],
  walls: CadWall[],
  apertures: Aperture[],
  candidateNodeIds: string[]
): { nodes: CadNode[]; walls: CadWall[]; apertures: Aperture[] } {
  let nextNodes = [...nodes];
  let nextWalls = [...walls];
  let nextApertures = [...apertures];

  for (const midNodeId of candidateNodeIds) {
    const incident = nextWalls.filter(
      (w) => w.startNodeId === midNodeId || w.endNodeId === midNodeId
    );
    if (incident.length !== 2) continue;

    const [w1, w2] = incident;
    if (!wallsShareConstructionSpec(w1, w2)) continue;

    const nodeMap = new Map<string, CadNode>();
    nextNodes.forEach((n) => nodeMap.set(n.id, n));
    const g1 = getWallGeometry(w1, nodeMap);
    const g2 = getWallGeometry(w2, nodeMap);
    if (!g1 || !g2 || g1.length <= 1e-9 || g2.length <= 1e-9) continue;

    const dot = Math.abs(g1.dir.x * g2.dir.x + g1.dir.y * g2.dir.y);
    if (dot <= 0.99) continue;

    const outerAId = w1.startNodeId === midNodeId ? w1.endNodeId : w1.startNodeId;
    const outerBId = w2.startNodeId === midNodeId ? w2.endNodeId : w2.startNodeId;
    if (outerAId === outerBId) continue;

    const len1 = g1.length;
    const len2 = g2.length;
    const w1Reversed = w1.startNodeId === midNodeId; // true if w1 goes mid -> outerA
    const w2Reversed = w2.endNodeId === midNodeId;   // true if w2 goes outerB -> mid

    // Merge into w1 spanning outerA -> outerB
    const healedWall: CadWall = {
      ...w1,
      startNodeId: outerAId,
      endNodeId: outerBId,
    };

    // Remap apertures on w1 and w2 using canonical start-jamb offset so every opening stays locked at its exact world coordinates
    nextApertures = nextApertures.map((ap) => {
      if (ap.wallId === w1.id) {
        const clamped = Math.max(0, Math.min(Math.max(0, len1 - ap.width), ap.offset));
        const newOffset = w1Reversed ? Math.max(0, len1 - clamped - ap.width) : clamped;
        return { ...ap, wallId: healedWall.id, offset: newOffset };
      }
      if (ap.wallId === w2.id) {
        const clamped = Math.max(0, Math.min(Math.max(0, len2 - ap.width), ap.offset));
        const distFromMid = w2Reversed ? Math.max(0, len2 - clamped - ap.width) : clamped;
        return { ...ap, wallId: healedWall.id, offset: len1 + distFromMid };
      }
      return ap;
    });

    nextWalls = nextWalls
      .filter((w) => w.id !== w2.id)
      .map((w) => (w.id === w1.id ? healedWall : w));
    nextNodes = nextNodes.filter((n) => n.id !== midNodeId);
  }

  return { nodes: nextNodes, walls: nextWalls, apertures: nextApertures };
}
