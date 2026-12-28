/**
 * Roof Option B — Click-an-Edge Hip <-> Gable End Flip Engine.
 *
 * Pure deterministic topology surgery for generated uniform-pitch orthogonal
 * roof assemblies (rectangles, squares, half-hips, full gables, and L/T/U
 * orthogonal polygons). Reconciles planes, edges, physical overhangs, derived
 * soffit strips, and derived thermal insulation footprints in one atomic step.
 */
import type { Point, RoofEntity } from './measurementTypes';
import { reconcileDerivedSurfacesForTopologyChange } from './roofDerivation';
import {
  measureRoof,
  roofPolygonContained,
  simplePolygon,
  validateCommittedRoofTopology,
  verticalChange,
} from './roofMeasurements';

type Plane = Extract<RoofEntity, { kind: 'roofPlane' }>;
type Edge = Extract<RoofEntity, { kind: 'roofEdge' }>;
type Opening = Extract<RoofEntity, { kind: 'roofOpening' }>;

const EPS = 1e-6;
const samePt = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) <= EPS;
const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const isHorizontal = (a: Point, b: Point) => Math.abs(a.y - b.y) <= EPS && Math.abs(a.x - b.x) > EPS;
const isVertical = (a: Point, b: Point) => Math.abs(a.x - b.x) <= EPS && Math.abs(a.y - b.y) > EPS;
const isAxisAligned = (a: Point, b: Point) => isHorizontal(a, b) || isVertical(a, b);
const collinear = (a: Point, b: Point, c: Point) =>
  Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) <= EPS * Math.max(1, dist(a, c));

const matchesEndpoints = (edge: Edge, a: Point, b: Point) =>
  (samePt(edge.start, a) && samePt(edge.end, b)) || (samePt(edge.start, b) && samePt(edge.end, a));

const isCardinalSlope = (deg: number | null): deg is 0 | 90 | 180 | 270 =>
  deg === 0 || deg === 90 || deg === 180 || deg === 270;

function cleanPolygon(raw: readonly Point[]): Point[] {
  const pts: Point[] = [];
  for (const p of raw) {
    if (!pts.length || !samePt(pts[pts.length - 1], p)) {
      pts.push({ x: p.x, y: p.y });
    }
  }
  while (pts.length > 1 && samePt(pts[0], pts[pts.length - 1])) {
    pts.pop();
  }
  let changed = true;
  while (changed && pts.length > 3) {
    changed = false;
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[(i + pts.length - 1) % pts.length];
      const curr = pts[i];
      const next = pts[(i + 1) % pts.length];
      if (collinear(prev, curr, next)) {
        pts.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return pts;
}

function updatedPlaneElevation(plane: Plane, nextPolygon: Point[]): number | null {
  if (plane.elevationFt === null) return null;
  const dz = verticalChange(plane.polygon[0], nextPolygon[0], plane.pitchRise, plane.slopeDegrees);
  return dz === null ? plane.elevationFt : plane.elevationFt + dz;
}

function insertPointOnEdge(polygon: readonly Point[], a: Point, b: Point, mid: Point): Point[] | null {
  const n = polygon.length;
  for (let i = 0; i < n; i++) {
    const u = polygon[i];
    const v = polygon[(i + 1) % n];
    if ((samePt(u, a) && samePt(v, b)) || (samePt(u, b) && samePt(v, a))) {
      const out = polygon.map((p) => ({ x: p.x, y: p.y }));
      out.splice(i + 1, 0, { x: mid.x, y: mid.y });
      return cleanPolygon(out);
    }
  }
  return null;
}

function replaceVertex(polygon: readonly Point[], target: Point, replacement: Point): Point[] | null {
  const idx = polygon.findIndex((p) => samePt(p, target));
  if (idx < 0) return null;
  const out = polygon.map((p, i) => (i === idx ? { x: replacement.x, y: replacement.y } : { x: p.x, y: p.y }));
  return cleanPolygon(out);
}

function outwardSlopeDegrees(inwardNormal: Point): 0 | 90 | 180 | 270 {
  const ox = -inwardNormal.x;
  const oy = -inwardNormal.y;
  if (Math.abs(ox) >= Math.abs(oy)) return ox > 0 ? 0 : 180;
  return oy > 0 ? 90 : 270;
}

function makeUniqueAllocator(existingEntities: readonly RoofEntity[], allocateId: () => string): () => string {
  const reserved = new Set<string>();
  for (const entity of existingEntities) {
    reserved.add(entity.id);
    reserved.add(entity.physicalId);
    reserved.add(entity.assemblyId);
    if ((entity.kind === 'roofPlane' || entity.kind === 'roofEdge') && entity.roofGroupId) {
      reserved.add(entity.roofGroupId);
    }
    if (entity.kind === 'roofSurface' && entity.derivation) {
      reserved.add(entity.derivation.groupId);
    }
  }
  return () => {
    for (let attempt = 0; attempt <= reserved.size + 4; attempt++) {
      const id = allocateId();
      if (!reserved.has(id) && !reserved.has('roof-group:' + id)) {
        reserved.add(id);
        reserved.add('roof-group:' + id);
        return id;
      }
    }
    throw Error('Roof identity allocation collision.');
  };
}

export type RoofEndFlipCandidate =
  | {
      eligible: true;
      direction: 'hip_to_gable';
      roofGroupId: string;
      highlightEdgeIds: string[];
      eaveEdge: Edge;
      endPlane: Plane;
      hipEdgeA: Edge;
      hipEdgeB: Edge;
      planeA: Plane;
      planeB: Plane;
      cornerA: Point;
      cornerB: Point;
      apexM: Point;
      midpointC: Point;
      existingRidge: Edge | null;
    }
  | {
      eligible: true;
      direction: 'gable_to_hip';
      roofGroupId: string;
      highlightEdgeIds: string[];
      rakeEdgeA: Edge;
      rakeEdgeB: Edge;
      planeA: Plane;
      planeB: Plane;
      ridgeEdge: Edge;
      cornerA: Point;
      cornerB: Point;
      peakC: Point;
      ridgeFarR: Point;
      apexM: Point;
      inwardNormal: Point;
    }
  | {
      eligible: false;
      reason: string;
    };

/**
 * Inspect whether an exterior `roofEdge` of a generated uniform-pitch orthogonal
 * assembly can be flipped between a Hip end and a Gable end.
 */
export function inspectRoofEndFlip(
  entities: readonly RoofEntity[],
  edgeId: string,
): RoofEndFlipCandidate {
  const target = entities.find((e): e is Edge => e.kind === 'roofEdge' && e.id === edgeId);
  if (!target) return { eligible: false, reason: 'Select an exterior roof edge to flip.' };
  if (!target.roofGroupId) {
    return { eligible: false, reason: 'Hip/Gable flip applies only to generated roof assemblies.' };
  }
  if (target.planeIds.length !== 1) {
    return { eligible: false, reason: 'Select an exterior eave or gable rake edge.' };
  }
  if (!isAxisAligned(target.start, target.end)) {
    return { eligible: false, reason: 'Hip/Gable flip requires an orthogonal axis-aligned exterior edge.' };
  }

  const roofGroupId = target.roofGroupId;
  const planes = entities.filter(
    (e): e is Plane => e.kind === 'roofPlane' && e.roofGroupId === roofGroupId,
  );
  const edges = entities.filter(
    (e): e is Edge => e.kind === 'roofEdge' && e.roofGroupId === roofGroupId,
  );
  const openings = entities.filter((e): e is Opening => e.kind === 'roofOpening');
  const planeById = new Map(planes.map((p) => [p.id, p]));

  if (target.edgeType === 'eave') {
    const endPlane = planeById.get(target.planeIds[0]);
    if (!endPlane || endPlane.polygon.length !== 3) {
      return {
        eligible: false,
        reason: 'Only triangular hip end planes can be flipped to a gable end.',
      };
    }
    if (endPlane.pitchRise === null || endPlane.pitchRise <= 0 || !isCardinalSlope(endPlane.slopeDegrees)) {
      return { eligible: false, reason: 'Hip/Gable flip requires a uniform positive pitch.' };
    }
    if (openings.some((o) => o.planeId === endPlane.id)) {
      return {
        eligible: false,
        reason: 'Remove roof openings on this hip end plane before converting it to a gable.',
      };
    }

    const cornerA = target.start;
    const cornerB = target.end;
    const apexM = endPlane.polygon.find((p) => !samePt(p, cornerA) && !samePt(p, cornerB));
    if (!apexM) {
      return { eligible: false, reason: 'Hip end triangle vertices do not match the selected eave.' };
    }

    const midpointC: Point = {
      x: (cornerA.x + cornerB.x) / 2,
      y: (cornerA.y + cornerB.y) / 2,
    };
    const halfSpan = dist(cornerA, cornerB) / 2;
    const expectedDx = apexM.x - midpointC.x;
    const expectedDy = apexM.y - midpointC.y;
    const horiz = isHorizontal(cornerA, cornerB);
    // Apex must lie strictly perpendicular to the eave at distance halfSpan (45-degree hips)
    if (horiz) {
      if (Math.abs(expectedDx) > EPS || Math.abs(Math.abs(expectedDy) - halfSpan) > EPS) {
        return { eligible: false, reason: 'This eave is not a symmetric equal-pitch hip end.' };
      }
    } else {
      if (Math.abs(expectedDy) > EPS || Math.abs(Math.abs(expectedDx) - halfSpan) > EPS) {
        return { eligible: false, reason: 'This eave is not a symmetric equal-pitch hip end.' };
      }
    }

    const hipEdgeA = edges.find(
      (e) =>
        e.edgeType === 'hip' &&
        e.planeIds.length === 2 &&
        e.planeIds.includes(endPlane.id) &&
        matchesEndpoints(e, cornerA, apexM),
    );
    const hipEdgeB = edges.find(
      (e) =>
        e.edgeType === 'hip' &&
        e.planeIds.length === 2 &&
        e.planeIds.includes(endPlane.id) &&
        matchesEndpoints(e, cornerB, apexM),
    );
    if (!hipEdgeA || !hipEdgeB) {
      return { eligible: false, reason: 'Both adjacent hip seams must be present to flip to a gable.' };
    }

    const planeAId = hipEdgeA.planeIds.find((id) => id !== endPlane.id)!;
    const planeBId = hipEdgeB.planeIds.find((id) => id !== endPlane.id)!;
    const planeA = planeById.get(planeAId);
    const planeB = planeById.get(planeBId);
    if (!planeA || !planeB || planeA.id === planeB.id) {
      return { eligible: false, reason: 'Adjacent side planes for this hip end could not be resolved.' };
    }
    if (
      planeA.pitchRise !== endPlane.pitchRise ||
      planeB.pitchRise !== endPlane.pitchRise ||
      !isCardinalSlope(planeA.slopeDegrees) ||
      !isCardinalSlope(planeB.slopeDegrees) ||
      Math.abs(planeA.slopeDegrees - planeB.slopeDegrees) !== 180 ||
      (Math.abs(planeA.slopeDegrees - endPlane.slopeDegrees) % 180) !== 90
    ) {
      return {
        eligible: false,
        reason: 'Adjacent side planes must have equal pitch and opposing slopes perpendicular to the hip end.',
      };
    }

    const existingRidge =
      edges.find(
        (e) =>
          e.edgeType === 'ridge' &&
          e.planeIds.length === 2 &&
          e.planeIds.includes(planeA.id) &&
          e.planeIds.includes(planeB.id) &&
          (samePt(e.start, apexM) || samePt(e.end, apexM)) &&
          collinear(midpointC, apexM, samePt(e.start, apexM) ? e.end : e.start),
      ) ?? null;

    return {
      eligible: true,
      direction: 'hip_to_gable',
      roofGroupId,
      highlightEdgeIds: [target.id],
      eaveEdge: target,
      endPlane,
      hipEdgeA,
      hipEdgeB,
      planeA,
      planeB,
      cornerA,
      cornerB,
      apexM,
      midpointC,
      existingRidge,
    };
  }

  if (target.edgeType === 'rake') {
    const planeA = planeById.get(target.planeIds[0]);
    if (!planeA || planeA.pitchRise === null || planeA.pitchRise <= 0 || !isCardinalSlope(planeA.slopeDegrees)) {
      return { eligible: false, reason: 'Hip/Gable flip requires a uniform positive pitch.' };
    }

    const horiz = isHorizontal(target.start, target.end);
    // Find collinear paired rake edge sharing the gable peak vertex C
    const pairedCandidates = edges.filter(
      (e) =>
        e.id !== target.id &&
        e.edgeType === 'rake' &&
        e.planeIds.length === 1 &&
        e.planeIds[0] !== planeA.id &&
        (horiz ? isHorizontal(e.start, e.end) : isVertical(e.start, e.end)) &&
        collinear(target.start, target.end, e.start) &&
        collinear(target.start, target.end, e.end) &&
        (samePt(e.start, target.start) ||
          samePt(e.start, target.end) ||
          samePt(e.end, target.start) ||
          samePt(e.end, target.end)),
    );
    if (pairedCandidates.length !== 1) {
      return {
        eligible: false,
        reason: 'This rake edge does not belong to a paired symmetric gable end.',
      };
    }

    const rakeEdgeB = pairedCandidates[0];
    const planeB = planeById.get(rakeEdgeB.planeIds[0]);
    if (
      !planeB ||
      planeB.pitchRise !== planeA.pitchRise ||
      !isCardinalSlope(planeB.slopeDegrees) ||
      Math.abs(planeA.slopeDegrees - planeB.slopeDegrees) !== 180
    ) {
      return {
        eligible: false,
        reason: 'Paired gable side planes must have equal pitch and opposing slopes.',
      };
    }

    const peakC =
      samePt(target.start, rakeEdgeB.start) || samePt(target.start, rakeEdgeB.end)
        ? target.start
        : target.end;
    const cornerA = samePt(target.start, peakC) ? target.end : target.start;
    const cornerB = samePt(rakeEdgeB.start, peakC) ? rakeEdgeB.end : rakeEdgeB.start;
    const halfSpan = dist(cornerA, peakC);
    if (Math.abs(halfSpan - dist(cornerB, peakC)) > EPS) {
      return { eligible: false, reason: 'Asymmetric gable ends cannot be flipped to an equal-pitch hip.' };
    }

    const ridgeEdge = edges.find(
      (e) =>
        e.edgeType === 'ridge' &&
        e.planeIds.length === 2 &&
        e.planeIds.includes(planeA.id) &&
        e.planeIds.includes(planeB.id) &&
        (samePt(e.start, peakC) || samePt(e.end, peakC)),
    );
    if (!ridgeEdge) {
      return { eligible: false, reason: 'No perpendicular ridge terminates at this gable peak.' };
    }

    const ridgeFarR = samePt(ridgeEdge.start, peakC) ? ridgeEdge.end : ridgeEdge.start;
    const ridgeLen = dist(peakC, ridgeFarR);
    if (horiz ? Math.abs(ridgeFarR.x - peakC.x) > EPS : Math.abs(ridgeFarR.y - peakC.y) > EPS) {
      return { eligible: false, reason: 'Ridge must meet the gable end perpendicularly.' };
    }
    if (ridgeLen < halfSpan - EPS) {
      return {
        eligible: false,
        reason: 'Ridge is too short to form an equal-pitch hip end at this gable.',
      };
    }

    const inwardNormal: Point = {
      x: (ridgeFarR.x - peakC.x) / ridgeLen,
      y: (ridgeFarR.y - peakC.y) / ridgeLen,
    };
    const apexM: Point =
      Math.abs(ridgeLen - halfSpan) <= EPS
        ? { x: ridgeFarR.x, y: ridgeFarR.y }
        : {
            x: peakC.x + inwardNormal.x * halfSpan,
            y: peakC.y + inwardNormal.y * halfSpan,
          };

    // Ensure setback triangles lie strictly within planeA and planeB (protects L/T/U reflex corners)
    const triA: Point[] = [cornerA, peakC, apexM];
    const triB: Point[] = [peakC, cornerB, apexM];
    if (
      !simplePolygon(triA) ||
      !simplePolygon(triB) ||
      !roofPolygonContained(triA, planeA.polygon) ||
      !roofPolygonContained(triB, planeB.polygon)
    ) {
      return {
        eligible: false,
        reason: 'A hip setback at this gable would intersect an adjacent valley or roof corner.',
      };
    }

    const nextPolyA = replaceVertex(planeA.polygon, peakC, apexM);
    const nextPolyB = replaceVertex(planeB.polygon, peakC, apexM);
    if (!nextPolyA || !nextPolyB || !simplePolygon(nextPolyA) || !simplePolygon(nextPolyB)) {
      return { eligible: false, reason: 'Could not trim adjacent gable planes for a hip end.' };
    }

    // Opening guard: ensure no opening on planeA or planeB is clipped by the hip setback
    for (const o of openings) {
      if (o.planeId === planeA.id && !roofPolygonContained(o.polygon, nextPolyA)) {
        return {
          eligible: false,
          reason: 'Move or remove roof openings near this gable end before converting it to a hip.',
        };
      }
      if (o.planeId === planeB.id && !roofPolygonContained(o.polygon, nextPolyB)) {
        return {
          eligible: false,
          reason: 'Move or remove roof openings near this gable end before converting it to a hip.',
        };
      }
    }

    return {
      eligible: true,
      direction: 'gable_to_hip',
      roofGroupId,
      highlightEdgeIds: [target.id, rakeEdgeB.id],
      rakeEdgeA: target,
      rakeEdgeB,
      planeA,
      planeB,
      ridgeEdge,
      cornerA,
      cornerB,
      peakC,
      ridgeFarR,
      apexM,
      inwardNormal,
    };
  }

  return { eligible: false, reason: 'Select an exterior eave or gable rake edge.' };
}

/**
 * Atomically flip an eligible exterior Hip end to a Gable end (or vice versa),
 * reconciling all dependent planes, edges, physical overhangs, derived soffit
 * strips, and derived thermal insulation footprints in one validated candidate.
 */
export function flipRoofAssemblyEnd(
  entities: readonly RoofEntity[],
  edgeId: string,
  allocateId: () => string,
): RoofEntity[] {
  const inspection = inspectRoofEndFlip(entities, edgeId);
  if (inspection.eligible === false) {
    throw Error(inspection.reason);
  }

  const nextId = makeUniqueAllocator(entities, allocateId);
  const oldAssemblyPlaneIds = entities
    .filter((e): e is Plane => e.kind === 'roofPlane' && e.roofGroupId === inspection.roofGroupId)
    .map((p) => p.id);

  if (inspection.direction === 'hip_to_gable') {
    const {
      roofGroupId,
      eaveEdge,
      endPlane,
      hipEdgeA,
      hipEdgeB,
      planeA,
      planeB,
      cornerA,
      cornerB,
      apexM,
      midpointC,
      existingRidge,
    } = inspection;

    const nextPolyA = insertPointOnEdge(planeA.polygon, cornerA, apexM, midpointC);
    const nextPolyB = insertPointOnEdge(planeB.polygon, cornerB, apexM, midpointC);
    if (!nextPolyA || !nextPolyB || !simplePolygon(nextPolyA) || !simplePolygon(nextPolyB)) {
      throw Error('Could not expand adjacent roof planes to form a gable end.');
    }

    const removedIds = new Set([endPlane.id, eaveEdge.id, hipEdgeA.id, hipEdgeB.id]);
    const rakeAId = nextId();
    const rakeBId = nextId();
    const inheritedOverhang = eaveEdge.physicalOverhang
      ? { version: 1 as const, depthFt: eaveEdge.physicalOverhang.depthFt }
      : undefined;
    const rakeApplicability = {
      fascia: 'included' as const,
      gutter: 'excluded' as const,
      soffit: 'included' as const,
    };

    const rakeEdgeA: Edge = {
      id: rakeAId,
      physicalId: rakeAId,
      assemblyId: rakeAId,
      roofGroupId,
      source: { reference: 'Flipped gable rake', note: 'Converted from hip end eave' },
      kind: 'roofEdge',
      start: { ...cornerA },
      end: { ...midpointC },
      planeIds: [planeA.id],
      edgeType: 'rake',
      applicability: { ...rakeApplicability },
      ...(inheritedOverhang ? { physicalOverhang: { ...inheritedOverhang } } : {}),
    };
    const rakeEdgeB: Edge = {
      id: rakeBId,
      physicalId: rakeBId,
      assemblyId: rakeBId,
      roofGroupId,
      source: { reference: 'Flipped gable rake', note: 'Converted from hip end eave' },
      kind: 'roofEdge',
      start: { ...midpointC },
      end: { ...cornerB },
      planeIds: [planeB.id],
      edgeType: 'rake',
      applicability: { ...rakeApplicability },
      ...(inheritedOverhang ? { physicalOverhang: { ...inheritedOverhang } } : {}),
    };

    const updatedGeometry: RoofEntity[] = [];
    for (const entity of entities) {
      if (removedIds.has(entity.id)) continue;
      if (entity.id === planeA.id && entity.kind === 'roofPlane') {
        updatedGeometry.push({
          ...entity,
          polygon: nextPolyA,
          elevationFt: updatedPlaneElevation(planeA, nextPolyA),
        });
        continue;
      }
      if (entity.id === planeB.id && entity.kind === 'roofPlane') {
        updatedGeometry.push({
          ...entity,
          polygon: nextPolyB,
          elevationFt: updatedPlaneElevation(planeB, nextPolyB),
        });
        continue;
      }
      if (existingRidge && entity.id === existingRidge.id && entity.kind === 'roofEdge') {
        const nextStart = samePt(entity.start, apexM) ? { ...midpointC } : entity.start;
        const nextEnd = samePt(entity.end, apexM) ? { ...midpointC } : entity.end;
        updatedGeometry.push({ ...entity, start: nextStart, end: nextEnd });
        continue;
      }
      updatedGeometry.push(entity);
    }

    if (!existingRidge) {
      const ridgeId = nextId();
      const newRidge: Edge = {
        id: ridgeId,
        physicalId: ridgeId,
        assemblyId: ridgeId,
        roofGroupId,
        source: { reference: 'Flipped gable ridge', note: 'Extended to gable end' },
        kind: 'roofEdge',
        start: { ...apexM },
        end: { ...midpointC },
        planeIds: [planeA.id, planeB.id],
        edgeType: 'ridge',
        applicability: { fascia: 'excluded', gutter: 'excluded', soffit: 'excluded' },
      };
      updatedGeometry.push(newRidge);
    }
    updatedGeometry.push(rakeEdgeA, rakeEdgeB);

    const newAssemblyPlaneIds = oldAssemblyPlaneIds.filter((id) => id !== endPlane.id);
    const reconciled = reconcileDerivedSurfacesForTopologyChange(
      entities,
      updatedGeometry,
      {
        oldPlaneIds: oldAssemblyPlaneIds,
        newPlaneIds: newAssemblyPlaneIds,
        replacedEdgeIds: [eaveEdge.id],
        replacementEdgeIds: [rakeAId, rakeBId],
      },
      nextId,
    );

    validateCommittedRoofTopology(reconciled);
    measureRoof('preview', reconciled);
    return reconciled;
  }

  // Gable -> Hip
  const {
    roofGroupId,
    rakeEdgeA,
    rakeEdgeB,
    planeA,
    planeB,
    ridgeEdge,
    cornerA,
    cornerB,
    peakC,
    ridgeFarR,
    apexM,
    inwardNormal,
  } = inspection;

  const nextPolyA = replaceVertex(planeA.polygon, peakC, apexM)!;
  const nextPolyB = replaceVertex(planeB.polygon, peakC, apexM)!;
  const ridgeCollapsed = samePt(apexM, ridgeFarR);
  const removedIds = new Set([rakeEdgeA.id, rakeEdgeB.id, ...(ridgeCollapsed ? [ridgeEdge.id] : [])]);

  const endPlaneId = nextId();
  const eaveId = nextId();
  const hipAId = nextId();
  const hipBId = nextId();

  const endPlane: Plane = {
    id: endPlaneId,
    physicalId: endPlaneId,
    assemblyId: endPlaneId,
    roofGroupId,
    source: { reference: 'Flipped hip end plane', note: 'Converted from gable end' },
    kind: 'roofPlane',
    polygon: [{ ...cornerA }, { ...cornerB }, { ...apexM }],
    pitchRise: planeA.pitchRise,
    slopeDegrees: outwardSlopeDegrees(inwardNormal),
    elevationFt: 0,
  };

  const inheritedOverhang =
    rakeEdgeA.physicalOverhang &&
    rakeEdgeB.physicalOverhang &&
    Math.abs(rakeEdgeA.physicalOverhang.depthFt - rakeEdgeB.physicalOverhang.depthFt) <= EPS
      ? { version: 1 as const, depthFt: rakeEdgeA.physicalOverhang.depthFt }
      : rakeEdgeA.physicalOverhang
        ? { version: 1 as const, depthFt: rakeEdgeA.physicalOverhang.depthFt }
        : undefined;

  const eaveEdge: Edge = {
    id: eaveId,
    physicalId: eaveId,
    assemblyId: eaveId,
    roofGroupId,
    source: { reference: 'Flipped hip eave', note: 'Converted from gable rake' },
    kind: 'roofEdge',
    start: { ...cornerA },
    end: { ...cornerB },
    planeIds: [endPlaneId],
    edgeType: 'eave',
    applicability: { fascia: 'included', gutter: 'included', soffit: 'included' },
    ...(inheritedOverhang ? { physicalOverhang: inheritedOverhang } : {}),
  };

  const hipEdgeA: Edge = {
    id: hipAId,
    physicalId: hipAId,
    assemblyId: hipAId,
    roofGroupId,
    source: { reference: 'Flipped hip seam', note: 'Converted from gable end' },
    kind: 'roofEdge',
    start: { ...cornerA },
    end: { ...apexM },
    planeIds: [planeA.id, endPlaneId],
    edgeType: 'hip',
    applicability: { fascia: 'excluded', gutter: 'excluded', soffit: 'excluded' },
  };

  const hipEdgeB: Edge = {
    id: hipBId,
    physicalId: hipBId,
    assemblyId: hipBId,
    roofGroupId,
    source: { reference: 'Flipped hip seam', note: 'Converted from gable end' },
    kind: 'roofEdge',
    start: { ...cornerB },
    end: { ...apexM },
    planeIds: [planeB.id, endPlaneId],
    edgeType: 'hip',
    applicability: { fascia: 'excluded', gutter: 'excluded', soffit: 'excluded' },
  };

  const updatedGeometry: RoofEntity[] = [];
  for (const entity of entities) {
    if (removedIds.has(entity.id)) continue;
    if (entity.id === planeA.id && entity.kind === 'roofPlane') {
      updatedGeometry.push({
        ...entity,
        polygon: nextPolyA,
        elevationFt: updatedPlaneElevation(planeA, nextPolyA),
      });
      continue;
    }
    if (entity.id === planeB.id && entity.kind === 'roofPlane') {
      updatedGeometry.push({
        ...entity,
        polygon: nextPolyB,
        elevationFt: updatedPlaneElevation(planeB, nextPolyB),
      });
      continue;
    }
    if (!ridgeCollapsed && entity.id === ridgeEdge.id && entity.kind === 'roofEdge') {
      const nextStart = samePt(entity.start, peakC) ? { ...apexM } : entity.start;
      const nextEnd = samePt(entity.end, peakC) ? { ...apexM } : entity.end;
      updatedGeometry.push({ ...entity, start: nextStart, end: nextEnd });
      continue;
    }
    updatedGeometry.push(entity);
  }
  updatedGeometry.push(endPlane, eaveEdge, hipEdgeA, hipEdgeB);

  const newAssemblyPlaneIds = [...oldAssemblyPlaneIds, endPlaneId];
  const reconciled = reconcileDerivedSurfacesForTopologyChange(
    entities,
    updatedGeometry,
    {
      oldPlaneIds: oldAssemblyPlaneIds,
      newPlaneIds: newAssemblyPlaneIds,
      replacedEdgeIds: [rakeEdgeA.id, rakeEdgeB.id],
      replacementEdgeIds: [eaveId],
    },
    nextId,
  );

  validateCommittedRoofTopology(reconciled);
  measureRoof('preview', reconciled);
  return reconciled;
}
