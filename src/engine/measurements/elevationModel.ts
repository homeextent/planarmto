import type {
  ExteriorCladdingMaterial,
  ExteriorEnvelopeLayerOverride,
  ExteriorSheathingMaterial,
  ExteriorWrbMode,
} from '../../types';
import type { Point } from './measurementTypes';

/**
 * Numerical tolerances in canonical feet / square feet (ELEV-B-C04).
 * Aligned with PlanarMTO full Float64 internal precision conventions.
 */
export const ELEVATION_EPS_COORD_FT = 1e-6;
export const ELEVATION_EPS_AREA_SF = 1e-4;
export const ELEVATION_MIN_AREA_SF = 1e-2;
export const ELEVATION_MIN_LENGTH_FT = 1e-3;

export interface ElevationAssemblyDefaultEnvelope {
  sheathing?: ExteriorSheathingMaterial;
  sheathingProduct?: string;
  wrb?: ExteriorWrbMode;
  wrbProduct?: string;
}

export const DEFAULT_ELEVATION_ASSEMBLY_ENVELOPE: ElevationAssemblyDefaultEnvelope = {
  sheathing: 'none',
  wrb: 'none',
};

export const FULL_ENVELOPE_ELEVATION_DEFAULTS: ElevationAssemblyDefaultEnvelope = {
  sheathing: 'osb_7_16',
  wrb: 'separate_housewrap',
};

/**
 * ELEV-R1-A / ELEV-R1-B elevation assembly identity contract (ELEV-B-C03, ELEV-B-C06).
 * Display names are never persistent physical identities; surfaces, regions,
 * openings, and linear features associate via stable `id`.
 */
export interface ElevationAssemblyRecord {
  id: string;
  name: string;
  note?: string;
  /** Assembly-level shared substrate defaults (sheathing & WRB). Defaults to Cladding Only. */
  defaultEnvelope?: ElevationAssemblyDefaultEnvelope;
}

export type ElevationDivisionOrientation = 'horizontal' | 'vertical' | 'angled';

export interface ElevationDivisionRecord {
  id: string;
  /** Region ID partitioned by this straight cut. */
  targetRegionId: string;
  orientation: ElevationDivisionOrientation;
  /** Straight cut line endpoints in canonical world feet. */
  start: Point;
  end: Point;
  /** Deterministic child region IDs: [positiveSideRegionId, negativeSideRegionId]. */
  childRegionIds: [string, string];
}

export interface ElevationMaterialRegion {
  id: string;
  physicalId: string;
  label?: string;
  polygon: Point[];
  /** Independent regional cladding specification (reusing Floor ExteriorCladdingMaterial). */
  cladding: ExteriorCladdingMaterial;
  claddingProduct?: string;
  /** Optional explicit regional substrate overrides (omitted layers inherit from assembly defaultEnvelope). */
  envelopeOverride?: ExteriorEnvelopeLayerOverride;
  excluded?: boolean;
  exclusionReason?: string;
}

export interface ElevationSurfaceEntity {
  kind: 'elevationSurface';
  id: string;
  physicalId: string;
  assemblyId: string;
  label?: string;
  /** Original traced outer host elevation boundary (canonical feet). */
  polygon: Point[];
  /** Coherent material regions partitioning `polygon`. */
  regions: ElevationMaterialRegion[];
  /** Ordered straight-line divisions deterministically producing `regions` from `polygon`. */
  divisions?: ElevationDivisionRecord[];
  excluded?: boolean;
  exclusionReason?: string;
}

export type ElevationOpeningType =
  | 'window'
  | 'door'
  | 'garage_door'
  | 'gable_vent'
  | 'other';

export type ElevationOpeningTrimProfile = 'perimeter' | 'head_and_jambs';

export interface ElevationOpeningDeductions {
  cladding: 'included' | 'excluded';
  sheathing: 'included' | 'excluded';
  wrb: 'included' | 'excluded';
}

export const DEFAULT_ELEVATION_OPENING_DEDUCTIONS: ElevationOpeningDeductions = {
  cladding: 'included',
  sheathing: 'included',
  wrb: 'included',
};

export interface ElevationOpeningExteriorTrim {
  applicability: 'excluded' | 'included';
  profile: ElevationOpeningTrimProfile;
  material?: string;
}

export interface ElevationOpeningEntity {
  kind: 'elevationOpening';
  id: string;
  physicalId: string;
  assemblyId: string;
  /** Explicit host elevation boundary owning this opening (ELEV-B-C02). */
  hostSurfaceId: string;
  openingType: ElevationOpeningType;
  label?: string;
  polygon: Point[];
  deductions: ElevationOpeningDeductions;
  /** Opt-in geometry-derived opening trim (ELEV-B-C07, ELEV-B-C12). Never auto-emitted. */
  exteriorTrim?: ElevationOpeningExteriorTrim;
}

export type ElevationLinearCategory =
  | 'trim_band'
  | 'corner_trim'
  | 'j_channel'
  | 'flashing'
  | 'water_table'
  | 'opening_trim'
  | 'custom_linear';

export const ELEVATION_LINEAR_CATEGORY_LABELS: Record<ElevationLinearCategory, string> = {
  trim_band: 'Trim Band / Belly Band',
  corner_trim: 'Corner Trim Board',
  j_channel: 'J-Channel / Starter Strip',
  flashing: 'Flashing / Drip Cap',
  water_table: 'Water Table / Sill Trim',
  opening_trim: 'Opening Exterior Trim',
  custom_linear: 'Custom Linear Feature',
};

export const ELEVATION_OPENING_TYPE_LABELS: Record<ElevationOpeningType, string> = {
  window: 'Window',
  door: 'Exterior Door',
  garage_door: 'Garage Door',
  gable_vent: 'Gable Vent',
  other: 'Other Opening',
};

export interface ElevationLinearEntity {
  kind: 'elevationLinear';
  id: string;
  physicalId: string;
  assemblyId: string;
  category: ElevationLinearCategory;
  label?: string;
  points: Point[];
  material?: string;
  excluded?: boolean;
  exclusionReason?: string;
  /**
   * Optional explicit host surface association, established at creation when the
   * traced run lies entirely within/on a host boundary (ELEV-B-C08). Never inferred later.
   */
  hostSurfaceId?: string;
}

export type ElevationEntity =
  | ElevationSurfaceEntity
  | ElevationOpeningEntity
  | ElevationLinearEntity;

// ---------------------------------------------------------------------------
// Qualified Bounded 2D Planar Geometry Math (ELEV-B-C04)
// ---------------------------------------------------------------------------

export function signedPolygonArea(polygon: readonly Point[]): number {
  let sum = 0;
  const n = polygon.length;
  for (let i = 0; i < n; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export function polygonArea(polygon: readonly Point[]): number {
  return Math.abs(signedPolygonArea(polygon));
}

export function polygonPerimeter(polygon: readonly Point[]): number {
  let total = 0;
  const n = polygon.length;
  for (let i = 0; i < n; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % n];
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}

export function polylineLength(points: readonly Point[]): number {
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    total += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
  }
  return total;
}

export function polygonBounds(points: readonly Point[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  };
}

export function polygonCentroid(polygon: readonly Point[]): Point {
  const n = polygon.length;
  if (n === 0) return { x: 0, y: 0 };
  const area2 = signedPolygonArea(polygon) * 2;
  if (Math.abs(area2) <= 1e-12) {
    const sx = polygon.reduce((acc, p) => acc + p.x, 0) / n;
    const sy = polygon.reduce((acc, p) => acc + p.y, 0) / n;
    return { x: sx, y: sy };
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % n];
    const cross = a.x * b.y - b.x * a.y;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  return { x: cx / (3 * area2), y: cy / (3 * area2) };
}

export function pointsCoincident(a: Point, b: Point, eps = ELEVATION_EPS_COORD_FT): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) <= eps;
}

function cross2(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

export function pointOnSegment(p: Point, a: Point, b: Point, eps = ELEVATION_EPS_COORD_FT): boolean {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len <= eps) return pointsCoincident(p, a, eps);
  const distToLine = Math.abs(cross2(a, b, p)) / len;
  if (distToLine > eps) return false;
  const dot = (p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y);
  return dot >= -eps * len && dot <= len * len + eps * len;
}

export function pointInOrOnPolygon(p: Point, polygon: readonly Point[], eps = ELEVATION_EPS_COORD_FT): boolean {
  const n = polygon.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i++) {
    if (pointOnSegment(p, polygon[i], polygon[(i + 1) % n], eps)) return true;
  }
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const pi = polygon[i];
    const pj = polygon[j];
    const intersects =
      pi.y > p.y !== pj.y > p.y &&
      p.x < ((pj.x - pi.x) * (p.y - pi.y)) / (pj.y - pi.y) + pi.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

function segmentsProperlyOrImproperlyIntersect(
  a1: Point,
  a2: Point,
  b1: Point,
  b2: Point,
  eps = ELEVATION_EPS_COORD_FT
): boolean {
  const d1 = cross2(b1, b2, a1);
  const d2 = cross2(b1, b2, a2);
  const d3 = cross2(a1, a2, b1);
  const d4 = cross2(a1, a2, b2);

  if (((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) &&
      ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))) {
    return true;
  }
  if (Math.abs(d1) <= eps && pointOnSegment(a1, b1, b2, eps)) return true;
  if (Math.abs(d2) <= eps && pointOnSegment(a2, b1, b2, eps)) return true;
  if (Math.abs(d3) <= eps && pointOnSegment(b1, a1, a2, eps)) return true;
  if (Math.abs(d4) <= eps && pointOnSegment(b2, a1, a2, eps)) return true;
  return false;
}

/** Checks that a polygon has >= 3 distinct vertices, positive area, and no self-intersections. */
export function isSimplePolygon(polygon: readonly Point[]): boolean {
  const n = polygon.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i++) {
    const p = polygon[i];
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
    for (let j = i + 1; j < n; j++) {
      if (pointsCoincident(p, polygon[j])) return false;
    }
  }
  if (polygonArea(polygon) < ELEVATION_MIN_AREA_SF) return false;
  for (let i = 0; i < n; i++) {
    const a1 = polygon[i];
    const a2 = polygon[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      // Adjacent edges share a vertex
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      const b1 = polygon[j];
      const b2 = polygon[(j + 1) % n];
      if (segmentsProperlyOrImproperlyIntersect(a1, a2, b1, b2)) return false;
    }
  }
  return true;
}

/** Remove duplicate consecutive vertices and collinear redundant vertices along edges. */
export function cleanPolygonVertices(polygon: readonly Point[], eps = ELEVATION_EPS_COORD_FT): Point[] {
  const deduped: Point[] = [];
  for (const p of polygon) {
    if (deduped.length === 0 || !pointsCoincident(deduped[deduped.length - 1], p, eps)) {
      deduped.push({ x: p.x, y: p.y });
    }
  }
  if (deduped.length > 1 && pointsCoincident(deduped[0], deduped[deduped.length - 1], eps)) {
    deduped.pop();
  }
  if (deduped.length < 3) return deduped;

  const cleaned: Point[] = [];
  const n = deduped.length;
  for (let i = 0; i < n; i++) {
    const prev = deduped[(i - 1 + n) % n];
    const curr = deduped[i];
    const next = deduped[(i + 1) % n];
    const len = Math.hypot(next.x - prev.x, next.y - prev.y);
    if (len > eps && Math.abs(cross2(prev, curr, next)) / len <= eps) {
      // Collinear intermediate vertex
      continue;
    }
    cleaned.push(curr);
  }
  return cleaned.length >= 3 ? cleaned : deduped;
}

function ensureCCW(polygon: readonly Point[]): Point[] {
  const cleaned = cleanPolygonVertices(polygon);
  if (signedPolygonArea(cleaned) < 0) {
    return [...cleaned].reverse();
  }
  return cleaned;
}

function pointInTriangleStrictOrEdge(p: Point, a: Point, b: Point, c: Point): boolean {
  const c1 = cross2(a, b, p);
  const c2 = cross2(b, c, p);
  const c3 = cross2(c, a, p);
  const eps = 1e-9;
  return c1 >= -eps && c2 >= -eps && c3 >= -eps;
}

/**
 * Ear-clipping triangulation for arbitrary simple (convex or concave) polygons (ELEV-B-C04).
 * Returns disjoint CCW triangles whose areas sum exactly to polygonArea(polygon).
 */
export function triangulateSimplePolygon(polygon: readonly Point[]): [Point, Point, Point][] {
  const verts = ensureCCW(polygon);
  if (verts.length < 3) return [];
  if (verts.length === 3) return [[verts[0], verts[1], verts[2]]];

  const remaining = verts.map((p) => ({ ...p }));
  const triangles: [Point, Point, Point][] = [];
  let guard = 0;
  const maxIterations = remaining.length * remaining.length + 16;

  while (remaining.length > 3 && guard < maxIterations) {
    guard++;
    let earFound = false;
    const m = remaining.length;
    for (let i = 0; i < m; i++) {
      const prev = remaining[(i - 1 + m) % m];
      const curr = remaining[i];
      const next = remaining[(i + 1) % m];
      if (cross2(prev, curr, next) <= 1e-10) continue; // reflex or collinear

      let containsOther = false;
      for (let j = 0; j < m; j++) {
        if (j === (i - 1 + m) % m || j === i || j === (i + 1) % m) continue;
        if (pointInTriangleStrictOrEdge(remaining[j], prev, curr, next)) {
          containsOther = true;
          break;
        }
      }
      if (!containsOther) {
        triangles.push([prev, curr, next]);
        remaining.splice(i, 1);
        earFound = true;
        break;
      }
    }
    if (!earFound) break;
  }

  if (remaining.length === 3) {
    triangles.push([remaining[0], remaining[1], remaining[2]]);
  }
  return triangles;
}

/** Exact Sutherland-Hodgman clipping ONLY for convex-by-convex polygons (triangles). */
function clipConvexPolygonByHalfPlane(
  subject: readonly Point[],
  edgeStart: Point,
  edgeEnd: Point
): Point[] {
  if (subject.length === 0) return [];
  const output: Point[] = [];
  const inside = (p: Point) => cross2(edgeStart, edgeEnd, p) >= -1e-10;
  const intersect = (s: Point, e: Point): Point => {
    const dx1 = e.x - s.x;
    const dy1 = e.y - s.y;
    const dx2 = edgeEnd.x - edgeStart.x;
    const dy2 = edgeEnd.y - edgeStart.y;
    const denom = dx1 * dy2 - dy1 * dx2;
    if (Math.abs(denom) <= 1e-14) return { x: e.x, y: e.y };
    const t = ((edgeStart.x - s.x) * dy2 - (edgeStart.y - s.y) * dx2) / denom;
    return { x: s.x + t * dx1, y: s.y + t * dy1 };
  };

  let s = subject[subject.length - 1];
  for (const e of subject) {
    const eIn = inside(e);
    const sIn = inside(s);
    if (eIn) {
      if (!sIn) output.push(intersect(s, e));
      output.push(e);
    } else if (sIn) {
      output.push(intersect(s, e));
    }
    s = e;
  }
  return output;
}

function triangleIntersectionArea(
  t1: readonly [Point, Point, Point],
  t2: readonly [Point, Point, Point]
): number {
  let poly: Point[] = [t1[0], t1[1], t1[2]];
  for (let i = 0; i < 3; i++) {
    poly = clipConvexPolygonByHalfPlane(poly, t2[i], t2[(i + 1) % 3]);
    if (poly.length < 3) return 0;
  }
  return polygonArea(poly);
}

/**
 * Exact intersection area between any two simple (convex OR concave) polygons (ELEV-B-C04).
 * Uses ear-clipping triangulation + exact convex triangle-triangle clipping.
 */
export function computePolygonIntersectionArea(
  polyA: readonly Point[],
  polyB: readonly Point[]
): number {
  const bA = polygonBounds(polyA);
  const bB = polygonBounds(polyB);
  if (
    bA.maxX < bB.minX - ELEVATION_EPS_COORD_FT ||
    bB.maxX < bA.minX - ELEVATION_EPS_COORD_FT ||
    bA.maxY < bB.minY - ELEVATION_EPS_COORD_FT ||
    bB.maxY < bA.minY - ELEVATION_EPS_COORD_FT
  ) {
    return 0;
  }
  const trisA = triangulateSimplePolygon(polyA);
  const trisB = triangulateSimplePolygon(polyB);
  let total = 0;
  for (const ta of trisA) {
    for (const tb of trisB) {
      total += triangleIntersectionArea(ta, tb);
    }
  }
  return total;
}

/**
 * Exact polygon containment check supporting concave outer polygons and
 * boundary-touching inner polygons (e.g., doors flush at grade, ELEV-B-C02).
 */
export function isPolygonContainedIn(
  inner: readonly Point[],
  outer: readonly Point[],
  areaEps = ELEVATION_EPS_AREA_SF
): boolean {
  const innerArea = polygonArea(inner);
  if (innerArea < ELEVATION_MIN_AREA_SF) return false;
  const interArea = computePolygonIntersectionArea(inner, outer);
  if (innerArea - interArea > areaEps) return false;
  // Also ensure every inner vertex lies inside or on the outer boundary
  for (const v of inner) {
    if (!pointInOrOnPolygon(v, outer, ELEVATION_EPS_COORD_FT * 10)) {
      return false;
    }
  }
  return true;
}

export type SplitPolygonResult =
  | {
      ok: true;
      /** [positiveSidePolygon, negativeSidePolygon] relative to (lineStart -> lineEnd) normal. */
      polygons: [Point[], Point[]];
      crossingStart: Point;
      crossingEnd: Point;
      orientation: ElevationDivisionOrientation;
    }
  | {
      ok: false;
      reason: string;
    };

export function classifyDivisionOrientation(start: Point, end: Point): ElevationDivisionOrientation {
  const dx = Math.abs(end.x - start.x);
  const dy = Math.abs(end.y - start.y);
  if (dy <= ELEVATION_EPS_COORD_FT * 100 && dx > ELEVATION_MIN_LENGTH_FT) return 'horizontal';
  if (dx <= ELEVATION_EPS_COORD_FT * 100 && dy > ELEVATION_MIN_LENGTH_FT) return 'vertical';
  return 'angled';
}

/**
 * Bounded straight-line bisection of a simple polygon (ELEV-B-C01, ELEV-B-C04).
 * Strictly accepts cuts that cross the polygon boundary at exactly 2 distinct points
 * producing 2 valid simple child polygons whose areas sum to the parent within ELEVATION_EPS_AREA_SF.
 * Explicitly rejects multi-chord concave splits, edge-only collinear cuts, and degenerate slivers.
 */
export function splitSimplePolygonByLine(
  polygon: readonly Point[],
  lineStart: Point,
  lineEnd: Point
): SplitPolygonResult {
  const len = Math.hypot(lineEnd.x - lineStart.x, lineEnd.y - lineStart.y);
  if (len < ELEVATION_MIN_LENGTH_FT) {
    return { ok: false, reason: 'Division line is too short.' };
  }
  if (!isSimplePolygon(polygon)) {
    return { ok: false, reason: 'Target region is not a valid simple polygon.' };
  }

  const verts = ensureCCW(polygon);
  const n = verts.length;
  const dx = (lineEnd.x - lineStart.x) / len;
  const dy = (lineEnd.y - lineStart.y) / len;

  // Signed perpendicular distance from directed cut line (lineStart -> lineEnd)
  const signedDist = (p: Point) => (p.x - lineStart.x) * dy - (p.y - lineStart.y) * dx;
  // Parameter along cut line
  const lineParam = (p: Point) => (p.x - lineStart.x) * dx + (p.y - lineStart.y) * dy;

  const eps = ELEVATION_EPS_COORD_FT * 10;
  const dists = verts.map(signedDist);

  const hasPos = dists.some((d) => d > eps);
  const hasNeg = dists.some((d) => d < -eps);
  if (!hasPos || !hasNeg) {
    return {
      ok: false,
      reason: 'Division line does not pass through the interior of the target region.',
    };
  }

  // Build augmented vertex ring inserting exact crossing points where edges cross 0
  interface AugVertex {
    point: Point;
    side: -1 | 0 | 1;
    tLine: number;
  }
  const ring: AugVertex[] = [];
  const pushAug = (pt: Point, side: -1 | 0 | 1) => {
    if (ring.length > 0 && pointsCoincident(ring[ring.length - 1].point, pt, eps)) {
      if (side === 0) ring[ring.length - 1].side = 0;
      return;
    }
    ring.push({ point: pt, side, tLine: lineParam(pt) });
  };

  for (let i = 0; i < n; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % n];
    const da = dists[i];
    const db = dists[(i + 1) % n];
    const sideA: -1 | 0 | 1 = Math.abs(da) <= eps ? 0 : da > 0 ? 1 : -1;
    pushAug(a, sideA);

    if ((da > eps && db < -eps) || (da < -eps && db > eps)) {
      const frac = da / (da - db);
      const hit: Point = {
        x: a.x + frac * (b.x - a.x),
        y: a.y + frac * (b.y - a.y),
      };
      pushAug(hit, 0);
    }
  }
  if (ring.length > 1 && pointsCoincident(ring[0].point, ring[ring.length - 1].point, eps)) {
    if (ring[ring.length - 1].side === 0) ring[0].side = 0;
    ring.pop();
  }

  // Find actual boundary transitions (side===0 vertices that sit between + and - regions or chord endpoints)
  const zeroIndices: number[] = [];
  for (let i = 0; i < ring.length; i++) {
    if (ring[i].side === 0) zeroIndices.push(i);
  }

  // Collapse runs of consecutive zero vertices (collinear edge overlap) — reject if collinear with an edge
  if (zeroIndices.length !== 2) {
    return {
      ok: false,
      reason:
        zeroIndices.length > 2
          ? 'Unsupported division: cut line crosses this concave region more than twice or overlaps a boundary edge.'
          : 'Division line does not cleanly bisect the target region.',
    };
  }

  const [idxA, idxB] = zeroIndices;
  // Walk ring from idxA -> idxB and from idxB -> idxA
  const loop1: Point[] = [];
  for (let i = idxA; ; i = (i + 1) % ring.length) {
    loop1.push(ring[i].point);
    if (i === idxB) break;
  }
  const loop2: Point[] = [];
  for (let i = idxB; ; i = (i + 1) % ring.length) {
    loop2.push(ring[i].point);
    if (i === idxA) break;
  }

  // Verify the chord midpoint lies inside the parent polygon (guards against exterior-only concave cuts)
  const chordMid: Point = {
    x: (ring[idxA].point.x + ring[idxB].point.x) / 2,
    y: (ring[idxA].point.y + ring[idxB].point.y) / 2,
  };
  if (!pointInOrOnPolygon(chordMid, verts, eps)) {
    return {
      ok: false,
      reason: 'Unsupported division: cut chord passes outside this concave region.',
    };
  }

  const poly1 = cleanPolygonVertices(loop1);
  const poly2 = cleanPolygonVertices(loop2);
  if (!isSimplePolygon(poly1) || !isSimplePolygon(poly2)) {
    return {
      ok: false,
      reason: 'Division produced a degenerate or invalid child region.',
    };
  }

  const parentArea = polygonArea(verts);
  const area1 = polygonArea(poly1);
  const area2 = polygonArea(poly2);
  if (area1 < ELEVATION_MIN_AREA_SF || area2 < ELEVATION_MIN_AREA_SF) {
    return { ok: false, reason: 'Division produces a region smaller than minimum valid area.' };
  }
  if (Math.abs(area1 + area2 - parentArea) > ELEVATION_EPS_AREA_SF) {
    return {
      ok: false,
      reason: 'Division does not conserve target region area (unsupported concave cut).',
    };
  }

  // Deterministically order [positiveSidePolygon, negativeSidePolygon] by signed distance of centroid
  const d1 = signedDist(polygonCentroid(poly1));
  const d2 = signedDist(polygonCentroid(poly2));
  const ordered: [Point[], Point[]] = d1 >= d2 ? [poly1, poly2] : [poly2, poly1];

  // Order crossing points along cut direction
  const [cStart, cEnd] =
    ring[idxA].tLine <= ring[idxB].tLine
      ? [ring[idxA].point, ring[idxB].point]
      : [ring[idxB].point, ring[idxA].point];

  return {
    ok: true,
    polygons: ordered,
    crossingStart: cStart,
    crossingEnd: cEnd,
    orientation: classifyDivisionOrientation(cStart, cEnd),
  };
}

/**
 * Deterministic division replay (ELEV-B-C09, ELEV-B-C10):
 * Replays ordered `divisions` starting from `hostPolygon` and root region ID,
 * returning exact expected polygon per region ID.
 */
export function replayElevationDivisions(
  hostPolygon: readonly Point[],
  rootRegionId: string,
  divisions: readonly ElevationDivisionRecord[]
): { ok: true; polygonsByRegionId: Map<string, Point[]> } | { ok: false; reason: string } {
  const map = new Map<string, Point[]>();
  map.set(rootRegionId, cleanPolygonVertices(hostPolygon));

  for (const div of divisions) {
    const targetPoly = map.get(div.targetRegionId);
    if (!targetPoly) {
      return {
        ok: false,
        reason: `Division "${div.id}" references unknown target region "${div.targetRegionId}".`,
      };
    }
    const split = splitSimplePolygonByLine(targetPoly, div.start, div.end);
    if (split.ok === false) {
      return { ok: false, reason: `Division "${div.id}" failed: ${split.reason}` };
    }
    map.delete(div.targetRegionId);
    map.set(div.childRegionIds[0], split.polygons[0]);
    map.set(div.childRegionIds[1], split.polygons[1]);
  }

  return { ok: true, polygonsByRegionId: map };
}

/**
 * Applies a new straight division to a host surface, preserving all unaffected
 * region identities & material specifications (ELEV-B-C09).
 * The positive-side child keeps `targetRegionId` & its material spec; the negative-side
 * child receives `newRegionId` & `newRegionPhysicalId` (defaulting cladding to target's cladding
 * or an explicit override).
 */
export function divideElevationSurfaceRegion(
  surface: ElevationSurfaceEntity,
  targetRegionId: string,
  lineStart: Point,
  lineEnd: Point,
  ids: { divisionId: string; newRegionId: string; newRegionPhysicalId: string },
  newRegionCladding?: ExteriorCladdingMaterial
): { ok: true; surface: ElevationSurfaceEntity } | { ok: false; reason: string } {
  const targetRegion = surface.regions.find((r) => r.id === targetRegionId);
  if (!targetRegion) {
    return { ok: false, reason: 'Selected material region was not found on this surface.' };
  }
  const split = splitSimplePolygonByLine(targetRegion.polygon, lineStart, lineEnd);
  if (split.ok === false) return { ok: false, reason: split.reason };

  const newDivision: ElevationDivisionRecord = {
    id: ids.divisionId,
    targetRegionId,
    orientation: split.orientation,
    start: split.crossingStart,
    end: split.crossingEnd,
    childRegionIds: [targetRegionId, ids.newRegionId],
  };

  const newRegion: ElevationMaterialRegion = {
    id: ids.newRegionId,
    physicalId: ids.newRegionPhysicalId,
    label: targetRegion.label ? `${targetRegion.label} (Part 2)` : undefined,
    polygon: split.polygons[1],
    cladding: newRegionCladding ?? targetRegion.cladding,
    ...(newRegionCladding === undefined && targetRegion.claddingProduct
      ? { claddingProduct: targetRegion.claddingProduct }
      : {}),
    ...(targetRegion.envelopeOverride
      ? { envelopeOverride: structuredClone(targetRegion.envelopeOverride) }
      : {}),
  };

  const nextRegions = surface.regions.map((r) =>
    r.id === targetRegionId ? { ...r, polygon: split.polygons[0] } : r
  );
  nextRegions.push(newRegion);

  return {
    ok: true,
    surface: {
      ...surface,
      regions: nextRegions,
      divisions: [...(surface.divisions ?? []), newDivision],
    },
  };
}

/**
 * Moves an existing division line on a host surface and deterministically re-partitions
 * dependent regions while preserving ALL region identities and material specs (ELEV-B-C09, ELEV-B-C10).
 */
export function moveElevationSurfaceDivision(
  surface: ElevationSurfaceEntity,
  divisionId: string,
  newStart: Point,
  newEnd: Point
): { ok: true; surface: ElevationSurfaceEntity } | { ok: false; reason: string } {
  const divisions = surface.divisions ?? [];
  const idx = divisions.findIndex((d) => d.id === divisionId);
  if (idx < 0) return { ok: false, reason: 'Division not found on this surface.' };

  const rootRegionId = divisions[0].targetRegionId;
  const updatedDivisions = divisions.map((d, i) =>
    i === idx
      ? {
          ...d,
          start: newStart,
          end: newEnd,
          orientation: classifyDivisionOrientation(newStart, newEnd),
        }
      : d
  );

  // Replay and update exact crossing endpoints for the moved division (and any downstream divisions)
  const map = new Map<string, Point[]>();
  map.set(rootRegionId, cleanPolygonVertices(surface.polygon));
  const finalDivisions: ElevationDivisionRecord[] = [];

  for (const div of updatedDivisions) {
    const targetPoly = map.get(div.targetRegionId);
    if (!targetPoly) {
      return { ok: false, reason: `Division "${div.id}" lost its target region.` };
    }
    const split = splitSimplePolygonByLine(targetPoly, div.start, div.end);
    if (split.ok === false) {
      return { ok: false, reason: split.reason };
    }
    map.delete(div.targetRegionId);
    map.set(div.childRegionIds[0], split.polygons[0]);
    map.set(div.childRegionIds[1], split.polygons[1]);
    finalDivisions.push({
      ...div,
      start: split.crossingStart,
      end: split.crossingEnd,
      orientation: split.orientation,
    });
  }

  const nextRegions = surface.regions.map((r) => {
    const poly = map.get(r.id);
    if (!poly) return r;
    return { ...r, polygon: poly };
  });

  return {
    ok: true,
    surface: {
      ...surface,
      regions: nextRegions,
      divisions: finalDivisions,
    },
  };
}

/**
 * A division is removable (mergeable) only when no later division subdivides either
 * of its child regions, so removal cannot orphan dependent division records (ELEV-B-C08).
 */
export function isElevationDivisionRemovable(
  surface: ElevationSurfaceEntity,
  divisionId: string
): boolean {
  const divisions = surface.divisions ?? [];
  const idx = divisions.findIndex((d) => d.id === divisionId);
  if (idx < 0) return false;
  const children = new Set(divisions[idx].childRegionIds);
  return !divisions.slice(idx + 1).some((d) => children.has(d.targetRegionId));
}

/**
 * Removes a leaf division and merges its two child regions back into the parent region.
 * The parent (positive-side) region keeps its identity and material specification; the
 * secondary child region is removed. All unaffected regions retain identity, specs and
 * polygons (ELEV-B-C09, ELEV-B-C10). Hosted openings are unaffected (host-owned).
 */
export function removeElevationSurfaceDivision(
  surface: ElevationSurfaceEntity,
  divisionId: string
): { ok: true; surface: ElevationSurfaceEntity } | { ok: false; reason: string } {
  const divisions = surface.divisions ?? [];
  const target = divisions.find((d) => d.id === divisionId);
  if (!target) return { ok: false, reason: 'Division not found on this surface.' };
  if (!isElevationDivisionRemovable(surface, divisionId)) {
    return {
      ok: false,
      reason: 'Remove later divisions within these regions first, then remove this division.',
    };
  }

  const parentRegionId = target.targetRegionId;
  const removedRegionId = target.childRegionIds.find((id) => id !== parentRegionId) ?? target.childRegionIds[1];
  const remaining = divisions.filter((d) => d.id !== divisionId);

  let polygonsByRegionId: Map<string, Point[]>;
  if (remaining.length === 0) {
    polygonsByRegionId = new Map([[parentRegionId, cleanPolygonVertices(surface.polygon)]]);
  } else {
    const replay = replayElevationDivisions(surface.polygon, remaining[0].targetRegionId, remaining);
    if (replay.ok === false) return { ok: false, reason: replay.reason };
    polygonsByRegionId = replay.polygonsByRegionId;
  }

  const nextRegions = surface.regions
    .filter((r) => r.id !== removedRegionId)
    .map((r) => {
      const poly = polygonsByRegionId.get(r.id);
      return poly ? { ...r, polygon: poly } : r;
    });

  return {
    ok: true,
    surface: { ...surface, regions: nextRegions, divisions: remaining },
  };
}

/**
 * Resolves the complete atomic deletion set for selected elevation entities, including
 * openings and linear features explicitly hosted on deleted surfaces (ELEV-B-C08).
 */
export function resolveElevationDeletion(
  entities: readonly ElevationEntity[],
  selectedIds: readonly string[]
): {
  removeIds: Set<string>;
  surfaceCount: number;
  dependentOpeningCount: number;
  dependentLinearCount: number;
  requiresReview: boolean;
} {
  const selected = new Set(selectedIds);
  const removeIds = new Set<string>();
  let surfaceCount = 0;
  let multiRegion = false;
  const deletedSurfaceIds = new Set<string>();
  for (const e of entities) {
    if (!selected.has(e.id)) continue;
    removeIds.add(e.id);
    if (e.kind === 'elevationSurface') {
      surfaceCount++;
      deletedSurfaceIds.add(e.id);
      if (e.regions.length > 1) multiRegion = true;
    }
  }
  let dependentOpeningCount = 0;
  let dependentLinearCount = 0;
  for (const e of entities) {
    if (removeIds.has(e.id)) continue;
    if (e.kind === 'elevationOpening' && deletedSurfaceIds.has(e.hostSurfaceId)) {
      removeIds.add(e.id);
      dependentOpeningCount++;
    } else if (
      e.kind === 'elevationLinear' &&
      e.hostSurfaceId !== undefined &&
      deletedSurfaceIds.has(e.hostSurfaceId)
    ) {
      removeIds.add(e.id);
      dependentLinearCount++;
    }
  }
  return {
    removeIds,
    surfaceCount,
    dependentOpeningCount,
    dependentLinearCount,
    requiresReview: multiRegion || dependentOpeningCount + dependentLinearCount > 0 || selectedIds.length > 1,
  };
}

/**
 * Removes any ElevationAssemblyRecord that no longer owns any elevation entity
 * (surfaces, openings, or linear features) after a deletion or reassignment.
 */
export function pruneEmptyElevationAssemblies(
  assemblies: readonly ElevationAssemblyRecord[],
  entities: readonly ElevationEntity[]
): ElevationAssemblyRecord[] {
  const referencedIds = new Set(entities.map((e) => e.assemblyId));
  return assemblies.filter((a) => referencedIds.has(a.id));
}

/** Rectangle-based window (fully enclosed) or crossing (touching) marquee selection. */
export function selectElevationEntitiesInMarquee(
  entities: readonly ElevationEntity[],
  start: Point,
  end: Point
): string[] {
  const crossing = start.x > end.x;
  const minX = Math.min(start.x, end.x);
  const maxX = Math.max(start.x, end.x);
  const minY = Math.min(start.y, end.y);
  const maxY = Math.max(start.y, end.y);
  if (maxX - minX < ELEVATION_MIN_LENGTH_FT || maxY - minY < ELEVATION_MIN_LENGTH_FT) return [];
  const rect: Point[] = [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ];
  const inside = (p: Point) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY;
  const segmentTouches = (a: Point, b: Point) => {
    if (inside(a) || inside(b)) return true;
    for (let i = 0; i < 4; i++) {
      if (segmentsProperlyOrImproperlyIntersect(a, b, rect[i], rect[(i + 1) % 4])) return true;
    }
    return false;
  };

  const ids: string[] = [];
  for (const e of entities) {
    const pts = e.kind === 'elevationLinear' ? e.points : e.polygon;
    if (!crossing) {
      if (pts.every(inside)) ids.push(e.id);
      continue;
    }
    if (e.kind === 'elevationLinear') {
      let hit = false;
      for (let i = 0; i < pts.length - 1 && !hit; i++) hit = segmentTouches(pts[i], pts[i + 1]);
      if (hit) ids.push(e.id);
    } else {
      const touches =
        pts.some(inside) ||
        rect.some((c) => pointInOrOnPolygon(c, pts)) ||
        pts.some((p, i) => segmentTouches(p, pts[(i + 1) % pts.length]));
      if (touches) ids.push(e.id);
    }
  }
  return ids;
}

export interface ElevationMovingSet {
  /** All entity IDs that translate (selected entities + dependents hosted on moving surfaces). */
  movedIds: Set<string>;
  /** Host surface IDs that are moving. */
  movingSurfaceIds: Set<string>;
  /** Openings & linear features moving automatically because their hostSurfaceId is moving. */
  hostMovedDependentIds: Set<string>;
}

/**
 * Resolves the exact set of Elevation entities that translate for a given selection
 * without ever double-translating hosted openings or linear features when their
 * parent host surface is also selected (ELEV-R1-C).
 */
export function resolveElevationMovingEntityIds(
  entities: readonly ElevationEntity[],
  selectedIds: readonly string[]
): ElevationMovingSet {
  const selectedSet = new Set(selectedIds);
  const movingSurfaceIds = new Set<string>();
  const movedIds = new Set<string>();

  for (const e of entities) {
    if (!selectedSet.has(e.id)) continue;
    movedIds.add(e.id);
    if (e.kind === 'elevationSurface') {
      movingSurfaceIds.add(e.id);
    }
  }

  const hostMovedDependentIds = new Set<string>();
  if (movingSurfaceIds.size > 0) {
    for (const e of entities) {
      if (e.kind === 'elevationOpening' && movingSurfaceIds.has(e.hostSurfaceId)) {
        hostMovedDependentIds.add(e.id);
        movedIds.add(e.id);
      } else if (
        e.kind === 'elevationLinear' &&
        e.hostSurfaceId !== undefined &&
        movingSurfaceIds.has(e.hostSurfaceId)
      ) {
        hostMovedDependentIds.add(e.id);
        movedIds.add(e.id);
      }
    }
  }

  return { movedIds, movingSurfaceIds, hostMovedDependentIds };
}

export type TranslateElevationResult =
  | {
      ok: true;
      entities: ElevationEntity[];
      movedIds: Set<string>;
    }
  | {
      ok: false;
      reason: string;
      previewEntities: ElevationEntity[];
      movedIds: Set<string>;
    };

function translatePt(p: Point, dx: number, dy: number): Point {
  return { x: p.x + dx, y: p.y + dy };
}

function polylineTouchesOrIntersectsPolygon(
  points: readonly Point[],
  polygon: readonly Point[]
): boolean {
  if (points.length === 0 || polygon.length < 3) return false;
  for (const p of points) {
    if (pointInOrOnPolygon(p, polygon)) return true;
  }
  const n = polygon.length;
  for (let i = 0; i < points.length - 1; i++) {
    const a1 = points[i];
    const a2 = points[i + 1];
    for (let j = 0; j < n; j++) {
      if (segmentsProperlyOrImproperlyIntersect(a1, a2, polygon[j], polygon[(j + 1) % n])) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Atomically translates selected Elevation entities by `(dx, dy)` in canonical feet (ELEV-R1-C):
 * - Host surfaces move together with all regions, divisions, hosted openings, and hosted linear features
 *   while preserving all IDs, physicalIds, areas, division replay coherence, and material specs.
 * - Independent openings enforce strict original-host containment (ELEV-B-C02) and unconditional
 *   same-host geometric overlap blocking (> ELEVATION_EPS_AREA_SF, ELEV-B-C05).
 * - Independent linear features preserve explicit `assemblyId` and reconcile optional `hostSurfaceId`
 *   cleanly against same-assembly host surfaces (ELEV-B-C08, ELEV-B-C06).
 * - Multi-item drags never double-translate hosted dependents when their host surface is also selected.
 */
export function translateElevationEntities(
  entities: readonly ElevationEntity[],
  selectedIds: readonly string[],
  dx: number,
  dy: number
): TranslateElevationResult {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    return {
      ok: false,
      reason: 'Invalid move offset.',
      previewEntities: [...entities],
      movedIds: new Set<string>(),
    };
  }

  const { movedIds, movingSurfaceIds, hostMovedDependentIds } = resolveElevationMovingEntityIds(
    entities,
    selectedIds
  );

  if (movedIds.size === 0) {
    return { ok: true, entities: [...entities], movedIds };
  }

  // Pass 1: Rigidly translate every entity in movedIds exactly once (full Float64 precision).
  const translated: ElevationEntity[] = entities.map((e) => {
    if (!movedIds.has(e.id)) return e;
    if (e.kind === 'elevationSurface') {
      return {
        ...e,
        polygon: e.polygon.map((p) => translatePt(p, dx, dy)),
        regions: e.regions.map((r) => ({
          ...r,
          polygon: r.polygon.map((p) => translatePt(p, dx, dy)),
        })),
        ...(e.divisions
          ? {
              divisions: e.divisions.map((d) => ({
                ...d,
                start: translatePt(d.start, dx, dy),
                end: translatePt(d.end, dx, dy),
              })),
            }
          : {}),
      };
    }
    if (e.kind === 'elevationOpening') {
      return {
        ...e,
        polygon: e.polygon.map((p) => translatePt(p, dx, dy)),
      };
    }
    return {
      ...e,
      points: e.points.map((p) => translatePt(p, dx, dy)),
    };
  });

  // Collect post-move host surfaces for containment & linear host reconciliation
  const surfacesById = new Map<string, ElevationSurfaceEntity>();
  const postMoveSurfaces: ElevationSurfaceEntity[] = [];
  for (const e of translated) {
    if (e.kind === 'elevationSurface') {
      surfacesById.set(e.id, e);
      postMoveSurfaces.push(e);
    }
  }

  // Pass 2: Reconcile optional hostSurfaceId for independently moved linear features (same assembly only)
  const reconciled: ElevationEntity[] = translated.map((e) => {
    if (
      e.kind !== 'elevationLinear' ||
      !movedIds.has(e.id) ||
      hostMovedDependentIds.has(e.id)
    ) {
      return e;
    }
    // Prefer existing hostSurfaceId if still wholly within/on that same-assembly host
    const currentHost = e.hostSurfaceId ? surfacesById.get(e.hostSurfaceId) : undefined;
    if (
      currentHost &&
      currentHost.assemblyId === e.assemblyId &&
      e.points.every((p) => pointInOrOnPolygon(p, currentHost.polygon))
    ) {
      return e;
    }
    const matchingHost = postMoveSurfaces.find(
      (s) =>
        s.assemblyId === e.assemblyId &&
        e.points.every((p) => pointInOrOnPolygon(p, s.polygon))
    );
    if (matchingHost) {
      return { ...e, hostSurfaceId: matchingHost.id };
    }
    if (e.hostSurfaceId !== undefined) {
      const { hostSurfaceId: _detached, ...rest } = e;
      return rest;
    }
    return e;
  });

  // Pass 3: Validate independently moved openings (strict original-host containment + unconditional same-host overlap)
  const openingsByHost = new Map<string, ElevationOpeningEntity[]>();
  for (const e of reconciled) {
    if (e.kind === 'elevationOpening') {
      const list = openingsByHost.get(e.hostSurfaceId) ?? [];
      list.push(e);
      openingsByHost.set(e.hostSurfaceId, list);
    }
  }

  for (const e of reconciled) {
    if (
      e.kind !== 'elevationOpening' ||
      !movedIds.has(e.id) ||
      hostMovedDependentIds.has(e.id) ||
      movingSurfaceIds.has(e.hostSurfaceId)
    ) {
      continue;
    }
    const host = surfacesById.get(e.hostSurfaceId);
    if (!host || !isPolygonContainedIn(e.polygon, host.polygon)) {
      return {
        ok: false,
        reason: 'Opening must remain inside its host elevation surface.',
        previewEntities: reconciled,
        movedIds,
      };
    }
    const siblings = openingsByHost.get(e.hostSurfaceId) ?? [];
    for (const other of siblings) {
      if (other.id === e.id) continue;
      if (computePolygonIntersectionArea(e.polygon, other.polygon) > ELEVATION_EPS_AREA_SF) {
        return {
          ok: false,
          reason: 'Moved opening overlaps an existing opening on the same host surface.',
          previewEntities: reconciled,
          movedIds,
        };
      }
    }
  }

  // Pass 3b: Block independently moved linear features dropped onto a different elevation assembly (ELEV-B-C06)
  for (const e of reconciled) {
    if (
      e.kind !== 'elevationLinear' ||
      !movedIds.has(e.id) ||
      hostMovedDependentIds.has(e.id)
    ) {
      continue;
    }
    const foreignSurface = postMoveSurfaces.find(
      (s) => s.assemblyId !== e.assemblyId && polylineTouchesOrIntersectsPolygon(e.points, s.polygon)
    );
    if (foreignSurface) {
      return {
        ok: false,
        reason: 'Linear feature cannot be dropped onto a different elevation assembly.',
        previewEntities: reconciled,
        movedIds,
      };
    }
  }

  return { ok: true, entities: reconciled, movedIds };
}

/**
 * Qualifies whether an opening polygon is an axis-aligned rectangle for head-and-jamb trim (ELEV-B-C12).
 * Irregular polygons never infer head-and-jamb relationships.
 */
export function qualifyOpeningRectangle(polygon: readonly Point[]):
  | {
      qualified: true;
      widthFt: number;
      heightFt: number;
      headAndJambsFt: number;
      perimeterFt: number;
    }
  | {
      qualified: false;
      perimeterFt: number;
    } {
  const cleaned = cleanPolygonVertices(polygon);
  const perim = polygonPerimeter(cleaned);
  if (cleaned.length !== 4 || !isSimplePolygon(cleaned)) {
    return { qualified: false, perimeterFt: perim };
  }
  const eps = ELEVATION_EPS_COORD_FT * 100;
  let horizontalCount = 0;
  let verticalCount = 0;
  for (let i = 0; i < 4; i++) {
    const a = cleaned[i];
    const b = cleaned[(i + 1) % 4];
    const dx = Math.abs(b.x - a.x);
    const dy = Math.abs(b.y - a.y);
    if (dy <= eps && dx > ELEVATION_MIN_LENGTH_FT) horizontalCount++;
    else if (dx <= eps && dy > ELEVATION_MIN_LENGTH_FT) verticalCount++;
    else return { qualified: false, perimeterFt: perim };
  }
  if (horizontalCount !== 2 || verticalCount !== 2) {
    return { qualified: false, perimeterFt: perim };
  }
  const b = polygonBounds(cleaned);
  return {
    qualified: true,
    widthFt: b.width,
    heightFt: b.height,
    headAndJambsFt: b.width + 2 * b.height,
    perimeterFt: perim,
  };
}

/** Computes exact collinear overlap length between two 2D line segments (ELEV-B-C12). */
export function computeSegmentCollinearOverlapFt(
  a1: Point,
  a2: Point,
  b1: Point,
  b2: Point,
  eps = ELEVATION_EPS_COORD_FT * 100
): number {
  const lenA = Math.hypot(a2.x - a1.x, a2.y - a1.y);
  const lenB = Math.hypot(b2.x - b1.x, b2.y - b1.y);
  if (lenA < ELEVATION_MIN_LENGTH_FT || lenB < ELEVATION_MIN_LENGTH_FT) return 0;

  const ux = (a2.x - a1.x) / lenA;
  const uy = (a2.y - a1.y) / lenA;

  // Check both endpoints of B lie on the infinite line through A
  const d1 = Math.abs((b1.x - a1.x) * uy - (b1.y - a1.y) * ux);
  const d2 = Math.abs((b2.x - a1.x) * uy - (b2.y - a1.y) * ux);
  if (d1 > eps || d2 > eps) return 0;

  // Project onto A's axis
  const p1 = (b1.x - a1.x) * ux + (b1.y - a1.y) * uy;
  const p2 = (b2.x - a1.x) * ux + (b2.y - a1.y) * uy;
  const minB = Math.min(p1, p2);
  const maxB = Math.max(p1, p2);

  const overlapStart = Math.max(0, minB);
  const overlapEnd = Math.min(lenA, maxB);
  return Math.max(0, overlapEnd - overlapStart);
}

/** Computes bounding box of all geometry belonging to an assembly (or entity) for Locate / Zoom (ELEV-B-C06). */
export function computeElevationGeometryBounds(
  entities: readonly ElevationEntity[],
  filter?: { assemblyId?: string; entityId?: string }
): { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number } | null {
  const pts: Point[] = [];
  for (const e of entities) {
    if (filter?.assemblyId && e.assemblyId !== filter.assemblyId) continue;
    if (filter?.entityId && e.id !== filter.entityId) continue;
    if (e.kind === 'elevationSurface') {
      pts.push(...e.polygon);
    } else if (e.kind === 'elevationOpening') {
      pts.push(...e.polygon);
    } else if (e.kind === 'elevationLinear') {
      pts.push(...e.points);
    }
  }
  if (pts.length === 0) return null;
  return polygonBounds(pts);
}

// ---------------------------------------------------------------------------
// Schema v3 Structural Validators (ELEV-B-C01 – ELEV-B-C10)
// ---------------------------------------------------------------------------

const VALID_SHEATHING = new Set<string>([
  'osb_7_16',
  'osb_1_2',
  'plywood_1_2',
  'plywood_5_8',
  'integrated_wrb_sheathing',
  'integrated_wrb_insulated_sheathing',
  'none',
]);

const VALID_WRB = new Set<string>(['separate_housewrap', 'integrated', 'none']);

const VALID_CLADDING = new Set<string>([
  'vinyl_siding',
  'vinyl_board_batten',
  'brick_veneer',
  'fiber_cement',
  'stucco',
  'none',
]);

const VALID_OPENING_TYPES = new Set<string>([
  'window',
  'door',
  'garage_door',
  'gable_vent',
  'other',
]);

const VALID_LINEAR_CATEGORIES = new Set<string>([
  'trim_band',
  'corner_trim',
  'j_channel',
  'flashing',
  'water_table',
  'opening_trim',
  'custom_linear',
]);

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isNonEmptyString = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0;

const isPoint = (v: unknown): v is Point =>
  isRecord(v) &&
  typeof v.x === 'number' &&
  Number.isFinite(v.x) &&
  typeof v.y === 'number' &&
  Number.isFinite(v.y);

function requireElevationValue(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error('Invalid elevation record: ' + message);
  }
}

function validateEnvelopeOverride(ov: unknown, context: string): void {
  requireElevationValue(isRecord(ov), `${context} envelope override must be an object`);
  if (ov.sheathing !== undefined) {
    requireElevationValue(
      typeof ov.sheathing === 'string' && VALID_SHEATHING.has(ov.sheathing),
      `${context} invalid sheathing`
    );
  }
  if (ov.wrb !== undefined) {
    requireElevationValue(
      typeof ov.wrb === 'string' && VALID_WRB.has(ov.wrb),
      `${context} invalid wrb`
    );
  }
  if (ov.cladding !== undefined) {
    requireElevationValue(
      typeof ov.cladding === 'string' && VALID_CLADDING.has(ov.cladding),
      `${context} invalid cladding`
    );
  }
  for (const key of ['sheathingProduct', 'wrbProduct', 'claddingProduct'] as const) {
    if (ov[key] !== undefined) {
      requireElevationValue(typeof ov[key] === 'string', `${context} invalid ${key}`);
    }
  }
}

export function validateElevationAssemblies(
  value: unknown
): asserts value is ElevationAssemblyRecord[] {
  requireElevationValue(Array.isArray(value), 'assemblies list missing');
  const seenIds = new Set<string>();
  for (const item of value) {
    requireElevationValue(isRecord(item), 'assembly must be an object');
    requireElevationValue(isNonEmptyString(item.id), 'assembly ID missing');
    requireElevationValue(!seenIds.has(item.id), 'duplicate assembly ID');
    seenIds.add(item.id);
    requireElevationValue(isNonEmptyString(item.name), 'assembly name missing');
    if (item.note !== undefined) {
      requireElevationValue(typeof item.note === 'string', 'assembly note must be a string');
    }
    if (item.defaultEnvelope !== undefined) {
      requireElevationValue(isRecord(item.defaultEnvelope), 'assembly defaultEnvelope must be an object');
      const env = item.defaultEnvelope;
      if (env.sheathing !== undefined) {
        requireElevationValue(
          typeof env.sheathing === 'string' && VALID_SHEATHING.has(env.sheathing),
          'assembly invalid default sheathing'
        );
      }
      if (env.wrb !== undefined) {
        requireElevationValue(
          typeof env.wrb === 'string' && VALID_WRB.has(env.wrb),
          'assembly invalid default wrb'
        );
      }
      if (env.sheathingProduct !== undefined) {
        requireElevationValue(typeof env.sheathingProduct === 'string', 'assembly invalid sheathingProduct');
      }
      if (env.wrbProduct !== undefined) {
        requireElevationValue(typeof env.wrbProduct === 'string', 'assembly invalid wrbProduct');
      }
    }
  }
}

export function validateElevationEntities(
  value: unknown,
  assemblies: readonly ElevationAssemblyRecord[]
): asserts value is ElevationEntity[] {
  requireElevationValue(Array.isArray(value), 'elevation entities list missing');
  const assemblyIds = new Set(assemblies.map((a) => a.id));
  const seenEntityIds = new Set<string>();
  const seenRegionIds = new Set<string>();
  const surfacesById = new Map<string, ElevationSurfaceEntity>();

  for (const raw of value) {
    requireElevationValue(isRecord(raw), 'entity must be an object');
    requireElevationValue(isNonEmptyString(raw.id), 'entity ID missing');
    requireElevationValue(!seenEntityIds.has(raw.id), 'duplicate elevation entity ID');
    seenEntityIds.add(raw.id);
    requireElevationValue(isNonEmptyString(raw.physicalId), 'entity physicalId missing');
    requireElevationValue(
      isNonEmptyString(raw.assemblyId) && assemblyIds.has(raw.assemblyId),
      `entity "${raw.id}" references unknown assemblyId`
    );
    if (raw.label !== undefined) {
      requireElevationValue(typeof raw.label === 'string', 'entity label must be a string');
    }

    if (raw.kind === 'elevationSurface') {
      requireElevationValue(
        Array.isArray(raw.polygon) && raw.polygon.every(isPoint) && isSimplePolygon(raw.polygon),
        `surface "${raw.id}" requires a valid simple polygon`
      );
      if (raw.excluded !== undefined) {
        requireElevationValue(typeof raw.excluded === 'boolean', 'invalid surface excluded flag');
      }
      if (raw.exclusionReason !== undefined) {
        requireElevationValue(typeof raw.exclusionReason === 'string', 'invalid surface exclusionReason');
      }
      requireElevationValue(
        Array.isArray(raw.regions) && raw.regions.length > 0,
        `surface "${raw.id}" requires at least one material region`
      );
      const localRegionIds = new Set<string>();
      for (const reg of raw.regions) {
        requireElevationValue(isRecord(reg), 'region must be an object');
        requireElevationValue(isNonEmptyString(reg.id), 'region ID missing');
        requireElevationValue(!seenRegionIds.has(reg.id), 'duplicate elevation region ID');
        seenRegionIds.add(reg.id);
        localRegionIds.add(reg.id);
        requireElevationValue(isNonEmptyString(reg.physicalId), 'region physicalId missing');
        if (reg.label !== undefined) {
          requireElevationValue(typeof reg.label === 'string', 'invalid region label');
        }
        requireElevationValue(
          Array.isArray(reg.polygon) && reg.polygon.every(isPoint) && isSimplePolygon(reg.polygon),
          `region "${reg.id}" requires a valid simple polygon`
        );
        requireElevationValue(
          typeof reg.cladding === 'string' && VALID_CLADDING.has(reg.cladding),
          `region "${reg.id}" invalid cladding`
        );
        if (reg.claddingProduct !== undefined) {
          requireElevationValue(typeof reg.claddingProduct === 'string', 'invalid region claddingProduct');
        }
        if (reg.envelopeOverride !== undefined) {
          validateEnvelopeOverride(reg.envelopeOverride, `region "${reg.id}"`);
        }
        if (reg.excluded !== undefined) {
          requireElevationValue(typeof reg.excluded === 'boolean', 'invalid region excluded flag');
        }
        if (reg.exclusionReason !== undefined) {
          requireElevationValue(typeof reg.exclusionReason === 'string', 'invalid region exclusionReason');
        }
      }
      if (raw.divisions !== undefined) {
        requireElevationValue(Array.isArray(raw.divisions), 'divisions must be an array');
        const seenDivIds = new Set<string>();
        for (const div of raw.divisions) {
          requireElevationValue(isRecord(div), 'division must be an object');
          requireElevationValue(isNonEmptyString(div.id), 'division ID missing');
          requireElevationValue(!seenDivIds.has(div.id), 'duplicate division ID');
          seenDivIds.add(div.id);
          requireElevationValue(isNonEmptyString(div.targetRegionId), 'division targetRegionId missing');
          requireElevationValue(
            ['horizontal', 'vertical', 'angled'].includes(div.orientation as string),
            'invalid division orientation'
          );
          requireElevationValue(isPoint(div.start) && isPoint(div.end), 'invalid division endpoints');
          requireElevationValue(
            Math.hypot(div.end.x - div.start.x, div.end.y - div.start.y) >= ELEVATION_MIN_LENGTH_FT,
            'division line too short'
          );
          requireElevationValue(
            Array.isArray(div.childRegionIds) &&
              div.childRegionIds.length === 2 &&
              isNonEmptyString(div.childRegionIds[0]) &&
              isNonEmptyString(div.childRegionIds[1]) &&
              div.childRegionIds[0] !== div.childRegionIds[1],
            'invalid division childRegionIds'
          );
        }
        // Verify deterministic division-to-region coherence when divisions exist (ELEV-B-C10)
        if (raw.divisions.length > 0) {
          const divs = raw.divisions as ElevationDivisionRecord[];
          const replay = replayElevationDivisions(
            raw.polygon as Point[],
            divs[0].targetRegionId,
            divs
          );
          if (replay.ok === false) {
            throw new Error('Invalid elevation record: ' + replay.reason);
          }
          requireElevationValue(
            replay.polygonsByRegionId.size === localRegionIds.size &&
              [...localRegionIds].every((rid) => replay.polygonsByRegionId.has(rid)),
            `surface "${raw.id}" divisions do not match persisted region identities`
          );
        }
      }
      surfacesById.set(raw.id, raw as unknown as ElevationSurfaceEntity);
    } else if (raw.kind === 'elevationOpening') {
      requireElevationValue(isNonEmptyString(raw.hostSurfaceId), 'opening hostSurfaceId missing');
      requireElevationValue(
        typeof raw.openingType === 'string' && VALID_OPENING_TYPES.has(raw.openingType),
        'invalid openingType'
      );
      requireElevationValue(
        Array.isArray(raw.polygon) && raw.polygon.every(isPoint) && isSimplePolygon(raw.polygon),
        `opening "${raw.id}" requires a valid simple polygon`
      );
      requireElevationValue(isRecord(raw.deductions), 'opening deductions missing');
      for (const layer of ['cladding', 'sheathing', 'wrb'] as const) {
        requireElevationValue(
          raw.deductions[layer] === 'included' || raw.deductions[layer] === 'excluded',
          `opening "${raw.id}" invalid ${layer} deduction`
        );
      }
      if (raw.exteriorTrim !== undefined) {
        requireElevationValue(isRecord(raw.exteriorTrim), 'invalid opening exteriorTrim');
        requireElevationValue(
          raw.exteriorTrim.applicability === 'included' ||
            raw.exteriorTrim.applicability === 'excluded',
          'invalid opening exteriorTrim applicability'
        );
        requireElevationValue(
          raw.exteriorTrim.profile === 'perimeter' ||
            raw.exteriorTrim.profile === 'head_and_jambs',
          'invalid opening exteriorTrim profile'
        );
        if (raw.exteriorTrim.material !== undefined) {
          requireElevationValue(
            typeof raw.exteriorTrim.material === 'string',
            'invalid opening exteriorTrim material'
          );
        }
      }
    } else if (raw.kind === 'elevationLinear') {
      requireElevationValue(
        typeof raw.category === 'string' && VALID_LINEAR_CATEGORIES.has(raw.category),
        'invalid linear category'
      );
      requireElevationValue(
        Array.isArray(raw.points) &&
          raw.points.length >= 2 &&
          raw.points.every(isPoint) &&
          polylineLength(raw.points) >= ELEVATION_MIN_LENGTH_FT,
        `linear feature "${raw.id}" requires >= 2 valid points with positive length`
      );
      if (raw.material !== undefined) {
        requireElevationValue(typeof raw.material === 'string', 'invalid linear material');
      }
      if (raw.excluded !== undefined) {
        requireElevationValue(typeof raw.excluded === 'boolean', 'invalid linear excluded flag');
      }
      if (raw.exclusionReason !== undefined) {
        requireElevationValue(typeof raw.exclusionReason === 'string', 'invalid linear exclusionReason');
      }
    } else {
      throw new Error(`Invalid elevation record: unsupported entity kind "${String(raw.kind)}"`);
    }
  }

  // Second pass: verify opening/linear hostSurfaceId references and reject cross-assembly hosts (ELEV-B-C02, ELEV-B-C06, ELEV-B-C08)
  for (const raw of value) {
    if (raw.kind === 'elevationLinear' && raw.hostSurfaceId !== undefined) {
      requireElevationValue(isNonEmptyString(raw.hostSurfaceId), 'invalid linear hostSurfaceId');
      const host = surfacesById.get(raw.hostSurfaceId);
      requireElevationValue(
        host !== undefined,
        `linear feature "${raw.id}" references missing hostSurfaceId "${raw.hostSurfaceId}"`
      );
      requireElevationValue(
        host.assemblyId === raw.assemblyId,
        `linear feature "${raw.id}" cannot reference host surface "${raw.hostSurfaceId}" in a different assembly`
      );
    }
    if (raw.kind === 'elevationOpening') {
      const host = surfacesById.get(raw.hostSurfaceId);
      requireElevationValue(
        host !== undefined,
        `opening "${raw.id}" references missing hostSurfaceId "${raw.hostSurfaceId}"`
      );
      requireElevationValue(
        host.assemblyId === raw.assemblyId,
        `opening "${raw.id}" cannot reference host surface "${raw.hostSurfaceId}" in a different assembly`
      );
    }
  }
}
