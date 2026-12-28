/**
 * Stage 3 Roof Overhaul — Direct-Commit Controller.
 *
 * Pure helpers that validate and commit rectangular assemblies, orthogonal polygon hip
 * assemblies, standalone roof planes, roof openings, and manual soffit/insulation surfaces
 * directly through protected Roof measurement engines (`roofGenerator.ts`,
 * `polygonRoof/index.ts`, `polygonRoof/adapter.ts`, `roofMeasurements.ts`) without any
 * staged `Preview -> Apply` modal or portal.
 */

import type { Point, RoofEntity } from '../../engine/measurements/measurementTypes';
import { generateRectangularRoof, type RoofConfig } from '../../engine/measurements/roofGenerator';
import { generateConfirmedRoof, type PolygonRoofPoint } from '../../engine/measurements/polygonRoof';
import { buildPolygonRoofCandidate } from '../../engine/measurements/polygonRoof/adapter';
import {
  applySoffitDerivation,
  sides,
  soffitDerivationSource,
  type Depths,
  type DerivationSpec,
} from '../../engine/measurements/roofDerivation';
import { polygonDraftError, validateCommittedRoofTopology, validateRoofTopology } from '../../engine/measurements/roofMeasurements';
import { resizeRectangle } from '../../engine/precisionDrafting';

export const DEFAULT_RESIDENTIAL_OVERHANG_FT = 16 / 12;

export interface RoofDraftOptions {
  assemblyMode: 'rectangle' | 'polygon';
  assemblyType: RoofConfig['type'];
  assemblyPitch: number;
  ridge: RoofConfig['ridge'];
  direction: RoofConfig['direction'];
  planePitch: number | null;
  areaMode: 'rectangle' | 'polygon';
}

export const DEFAULT_ROOF_DRAFT_OPTIONS: RoofDraftOptions = {
  assemblyMode: 'rectangle',
  assemblyType: 'hip',
  assemblyPitch: 6,
  ridge: 'horizontal',
  direction: 90,
  planePitch: null,
  areaMode: 'rectangle',
};

export type RoofCommitResult =
  | { ok: true; nextEntities: RoofEntity[]; created: RoofEntity[] }
  | { ok: false; error: string };

function sanitizeErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/: [\da-f-]{36}( \/ [\da-f-]{36})?/gi, '');
}

export function formatPolygonRoofDiagnostic(message: string): string {
  if (/^(Add at least four|The closing segment|Close the perimeter|This vertex|The closing dimension)/.test(message)) {
    return message;
  }
  if (/pitch/i.test(message)) {
    return 'Enter a positive roof pitch up to 48:12.';
  }
  if (/non-orthogonal/i.test(message)) {
    return 'Each perimeter segment must run horizontally or vertically on the drawing axes. Use manual Roof planes for rotated roofs.';
  }
  if (/vertex count/i.test(message)) {
    return 'Use 4 to 32 perimeter corners after straight runs are combined.';
  }
  if (/crossing|touching|clearance|short boundary|backtracking|repeated/i.test(message)) {
    return 'Review the perimeter for crossing or touching lines, short edges or narrow gaps.';
  }
  if (/local normalization loses input precision/i.test(message)) {
    return 'This trace cannot be measured at its current precision. Turn on Grid Snap and retrace from a snapped corner, or use manual Roof planes.';
  }
  if (/collide|precision|coordinate scale/i.test(message)) {
    return 'The outline cannot be represented accurately at this location. Review the drawing scale or trace manual Roof planes.';
  }
  if (/near-distinct|ambiguous/i.test(message)) {
    return 'This outline has closely spaced roof intersections. Check its dimensions or use manual Roof planes.';
  }
  if (/overlap|conflict/i.test(message)) {
    return 'This assembly conflicts with existing Roof construction. Review the perimeter or existing roof.';
  }
  return 'This outline could not produce a valid roof assembly. Review the perimeter and pitch, or use manual Roof planes.';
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

function applyResidentialAssemblyDefaults(
  existingEntities: readonly RoofEntity[],
  createdEntities: readonly RoofEntity[],
  nextId: () => string
): { nextEntities: RoofEntity[]; created: RoofEntity[] } {
  const defaulted: RoofEntity[] = createdEntities.map((entity) => {
    if (entity.kind !== 'roofEdge') return entity;
    if (entity.edgeType === 'eave') {
      return {
        ...entity,
        applicability: { fascia: 'included', gutter: 'included', soffit: 'included' },
      };
    }
    if (
      entity.edgeType === 'hip' ||
      entity.edgeType === 'ridge' ||
      entity.edgeType === 'valley' ||
      entity.edgeType === 'rake'
    ) {
      return {
        ...entity,
        applicability: { fascia: 'excluded', gutter: 'excluded', soffit: 'excluded' },
      };
    }
    return entity;
  });

  const combined: RoofEntity[] = [...existingEntities, ...defaulted];
  const planeIds = defaulted
    .filter((e): e is Extract<RoofEntity, { kind: 'roofPlane' }> => e.kind === 'roofPlane')
    .map((e) => e.id);

  // Attempt automatic 16" uniform physical overhang + derived finished horizontal soffit
  // on supported classified assemblies (Hip, Gable, Orthogonal Polygon Hip).
  // Thermal insulation remains intentionally unspecified/unapplied by default.
  try {
    const source = soffitDerivationSource(combined, planeIds);
    const groupId = 'roof-soffit:' + nextId();
    const boundaryEdgeIds =
      source.version === 1
        ? sides.flatMap((side) => source.boundary[side].edgeIds)
        : source.segments.map((seg) => seg.edgeId);

    const spec: DerivationSpec =
      source.version === 1
        ? {
            version: 1,
            groupId,
            purpose: 'soffit',
            basis: 'horizontal',
            planeIds,
            edgeIds: boundaryEdgeIds,
            depths: {
              north: DEFAULT_RESIDENTIAL_OVERHANG_FT,
              east: DEFAULT_RESIDENTIAL_OVERHANG_FT,
              south: DEFAULT_RESIDENTIAL_OVERHANG_FT,
              west: DEFAULT_RESIDENTIAL_OVERHANG_FT,
            } as Depths,
            exclusions: [],
            cornersConfirmed: true,
            boundaryConfirmed: false,
          }
        : {
            version: 2,
            groupId,
            purpose: 'soffit',
            basis: 'horizontal',
            planeIds,
            edgeIds: boundaryEdgeIds,
            edgeDepths: source.segments.map((seg) => ({
              edgeId: seg.edgeId,
              depthFt: DEFAULT_RESIDENTIAL_OVERHANG_FT,
            })),
            cornersConfirmed: true,
          };

    const withSoffit = applySoffitDerivation(combined, spec, nextId);
    const existingIds = new Set(existingEntities.map((e) => e.id));
    return {
      nextEntities: withSoffit,
      created: withSoffit.filter((e) => !existingIds.has(e.id)),
    };
  } catch {
    return { nextEntities: combined, created: defaulted };
  }
}

/**
 * Directly generate and validate a rectangular roof assembly (Hip, Gable, Shed, or Flat).
 */
export function commitRectangularRoofAssembly(
  existingEntities: readonly RoofEntity[],
  start: Point,
  end: Point,
  options: Pick<RoofDraftOptions, 'assemblyType' | 'assemblyPitch' | 'ridge' | 'direction'>,
  allocateId: () => string
): RoofCommitResult {
  try {
    const pitch = options.assemblyType === 'flat' ? 0 : options.assemblyPitch;
    const config: RoofConfig = {
      type: options.assemblyType,
      pitch,
      ridge: options.ridge,
      direction: options.direction,
    };
    const nextId = makeUniqueAllocator(existingEntities, allocateId);
    const rawCreated = generateRectangularRoof(start, end, config, nextId);
    const { nextEntities, created } = applyResidentialAssemblyDefaults(
      existingEntities,
      rawCreated,
      nextId
    );
    validateRoofTopology(nextEntities);
    return { ok: true, nextEntities, created };
  } catch (error) {
    return { ok: false, error: sanitizeErrorMessage(error) };
  }
}

/**
 * Directly generate and validate an orthogonal polygon hip roof assembly.
 */
export function commitPolygonRoofAssembly(
  workspaceId: string,
  existingEntities: readonly RoofEntity[],
  vertices: readonly Point[],
  pitchRise: number,
  allocateId: () => string
): RoofCommitResult {
  try {
    if (vertices.length < 4) {
      return { ok: false, error: 'Add at least four perimeter corners.' };
    }
    if (!Number.isFinite(pitchRise) || pitchRise <= 0 || pitchRise > 48) {
      return { ok: false, error: 'Enter a positive roof pitch up to 48:12.' };
    }
    const ring: PolygonRoofPoint[] = vertices.map((p) => [p.x, p.y] as const);
    const generated = generateConfirmedRoof(ring, pitchRise);
    if (generated.ok === false) {
      return { ok: false, error: formatPolygonRoofDiagnostic(generated.diagnostic.message) };
    }
    const nextId = makeUniqueAllocator(existingEntities, allocateId);
    const candidate = buildPolygonRoofCandidate(generated.geometry, {
      workspaceId,
      existingEntities,
      allocateId: nextId,
    });
    const { nextEntities, created } = applyResidentialAssemblyDefaults(
      existingEntities,
      candidate.entities,
      nextId
    );
    validateRoofTopology(nextEntities);
    return { ok: true, nextEntities, created };
  } catch (error) {
    return { ok: false, error: formatPolygonRoofDiagnostic(error instanceof Error ? error.message : String(error)) };
  }
}

/**
 * Directly commit a standalone Roof Plane (pitch defaults to `null` / Unspecified unless explicitly chosen).
 */
export function commitRoofPlane(
  existingEntities: readonly RoofEntity[],
  polygon: readonly Point[],
  pitchRise: number | null,
  allocateId: () => string
): RoofCommitResult {
  try {
    const pts = polygon.map((p) => ({ x: p.x, y: p.y }));
    const draftErr = polygonDraftError(pts);
    if (draftErr) return { ok: false, error: draftErr };
    if (pitchRise !== null && (!Number.isFinite(pitchRise) || pitchRise < 0 || pitchRise > 48)) {
      return { ok: false, error: 'Enter a valid nonnegative roof pitch (maximum 48:12).' };
    }
    const nextId = makeUniqueAllocator(existingEntities, allocateId);
    const id = nextId();
    const plane: RoofEntity = {
      id,
      physicalId: id,
      assemblyId: id,
      source: { reference: 'Roof workspace drawing' },
      kind: 'roofPlane',
      polygon: pts,
      pitchRise,
      slopeDegrees: null,
      elevationFt: null,
    };
    const nextEntities = [...existingEntities, plane];
    validateRoofTopology(nextEntities);
    return { ok: true, nextEntities, created: [plane] };
  } catch (error) {
    return { ok: false, error: sanitizeErrorMessage(error) };
  }
}

/**
 * Directly commit a Roof Opening on a selected parent Roof Plane.
 */
export function commitRoofOpening(
  existingEntities: readonly RoofEntity[],
  parentPlaneId: string | null | undefined,
  polygon: readonly Point[],
  allocateId: () => string
): RoofCommitResult {
  try {
    const pts = polygon.map((p) => ({ x: p.x, y: p.y }));
    const draftErr = polygonDraftError(pts);
    if (draftErr) return { ok: false, error: draftErr };

    const parent = parentPlaneId
      ? existingEntities.find((e) => e.id === parentPlaneId && e.kind === 'roofPlane')
      : undefined;
    if (!parent) {
      return { ok: false, error: 'Select the parent roof plane before drafting an opening.' };
    }

    const nextId = makeUniqueAllocator(existingEntities, allocateId);
    const id = nextId();
    const opening: RoofEntity = {
      id,
      physicalId: id,
      assemblyId: id,
      source: { reference: 'Roof workspace drawing' },
      kind: 'roofOpening',
      polygon: pts,
      planeId: parent.id,
      deduction: 'included',
    };
    const nextEntities = [...existingEntities, opening];
    validateRoofTopology(nextEntities);
    return { ok: true, nextEntities, created: [opening] };
  } catch (error) {
    return { ok: false, error: sanitizeErrorMessage(error) };
  }
}

/**
 * Directly commit a manual Roof Surface (soffit or insulation) defaulted to
 * `surfaceBasis: 'horizontal'` and `pitchRise: 0` so manual soffits quantify
 * immediately while keeping optional insulation material/thickness unquantified.
 */
export function commitRoofSurface(
  existingEntities: readonly RoofEntity[],
  purpose: 'soffit' | 'insulation',
  polygon: readonly Point[],
  allocateId: () => string
): RoofCommitResult {
  try {
    const pts = polygon.map((p) => ({ x: p.x, y: p.y }));
    const draftErr = polygonDraftError(pts);
    if (draftErr) return { ok: false, error: draftErr };

    const nextId = makeUniqueAllocator(existingEntities, allocateId);
    const id = nextId();
    const surface: RoofEntity = {
      id,
      physicalId: id,
      assemblyId: id,
      source: { reference: 'Roof workspace drawing' },
      kind: 'roofSurface',
      purpose,
      surfaceBasis: 'horizontal',
      polygon: pts,
      pitchRise: 0,
    };
    const nextEntities = [...existingEntities, surface];
    validateRoofTopology(nextEntities);
    return { ok: true, nextEntities, created: [surface] };
  } catch (error) {
    return { ok: false, error: sanitizeErrorMessage(error) };
  }
}

/**
 * 1-click residential overhang & derived soffit for a standalone rectangular roof plane.
 * Auto-classifies any missing/unclassified exterior edges as eaves with fascia/gutter/soffit
 * included (preserving any already-classified edges), then applies uniform overhang derivation
 * in one atomic undoable transaction.
 */
export function applyStandalonePlaneOverhang(
  existingEntities: readonly RoofEntity[],
  planeId: string,
  depthFt: number = DEFAULT_RESIDENTIAL_OVERHANG_FT,
  allocateId: () => string = () => ''
): RoofCommitResult {
  try {
    const plane = existingEntities.find(
      (e): e is Extract<RoofEntity, { kind: 'roofPlane' }> =>
        e.kind === 'roofPlane' && e.id === planeId
    );
    if (!plane || plane.roofGroupId) {
      return { ok: false, error: 'Select a standalone rectangular roof plane.' };
    }
    if (plane.polygon.length !== 4) {
      return { ok: false, error: 'Quick overhang applies to rectangular standalone planes. Use manual Soffit area for irregular shapes.' };
    }
    const w = Math.abs(plane.polygon[2].x - plane.polygon[0].x);
    const h = Math.abs(plane.polygon[2].y - plane.polygon[0].y);
    resizeRectangle(plane.polygon, w, h);

    if (!Number.isFinite(depthFt) || depthFt < 0) {
      return { ok: false, error: 'Enter a valid nonnegative overhang depth.' };
    }

    const nextId = makeUniqueAllocator(existingEntities, allocateId);
    const eps = 1e-4;
    const samePt = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) <= eps;
    const matchesSeg = (e: Extract<RoofEntity, { kind: 'roofEdge' }>, a: Point, b: Point) =>
      (samePt(e.start, a) && samePt(e.end, b)) || (samePt(e.start, b) && samePt(e.end, a));

    let working: RoofEntity[] = [...existingEntities];
    const planeEdges = working.filter(
      (e): e is Extract<RoofEntity, { kind: 'roofEdge' }> =>
        e.kind === 'roofEdge' && e.planeIds.includes(plane.id)
    );

    for (let i = 0; i < plane.polygon.length; i++) {
      const start = plane.polygon[i];
      const end = plane.polygon[(i + 1) % plane.polygon.length];
      const existing = planeEdges.find((e) => matchesSeg(e, start, end));
      if (existing) {
        working = working.map((e) => {
          if (e.id !== existing.id || e.kind !== 'roofEdge') return e;
          if (e.edgeType === 'unclassified') {
            return {
              ...e,
              edgeType: 'eave',
              applicability: { fascia: 'included', gutter: 'included', soffit: 'included' },
            };
          }
          if ((e.applicability?.soffit ?? 'unspecified') === 'unspecified') {
            return {
              ...e,
              applicability: { ...e.applicability, soffit: 'included' },
            };
          }
          return e;
        });
      } else {
        const id = nextId();
        working.push({
          id,
          physicalId: id,
          assemblyId: id,
          source: { reference: 'Standalone plane quick overhang' },
          kind: 'roofEdge',
          start: { ...start },
          end: { ...end },
          planeIds: [plane.id],
          edgeType: 'eave',
          applicability: { fascia: 'included', gutter: 'included', soffit: 'included' },
        });
      }
    }

    const source = soffitDerivationSource(working, [plane.id]);
    if (source.version !== 1) {
      return { ok: false, error: 'Standalone quick overhang requires a rectangular plane boundary.' };
    }
    const existingGroup = working.find(
      (e): e is Extract<RoofEntity, { kind: 'roofSurface' }> =>
        e.kind === 'roofSurface' &&
        e.purpose === 'soffit' &&
        Boolean(e.derivation) &&
        e.derivation!.planeIds.length === 1 &&
        e.derivation!.planeIds[0] === plane.id
    );
    const groupId = existingGroup?.derivation?.groupId ?? 'roof-soffit:' + nextId();
    const edgeIds = sides.flatMap((side) => source.boundary[side].edgeIds);
    const spec: DerivationSpec = {
      version: 1,
      groupId,
      purpose: 'soffit',
      basis: 'horizontal',
      planeIds: [plane.id],
      edgeIds,
      depths: {
        north: depthFt,
        east: depthFt,
        south: depthFt,
        west: depthFt,
      } as Depths,
      exclusions: [],
      cornersConfirmed: true,
      boundaryConfirmed: false,
    };

    const nextEntities = applySoffitDerivation(working, spec, nextId);
    validateCommittedRoofTopology(nextEntities);
    const existingIds = new Set(existingEntities.map((e) => e.id));
    return {
      ok: true,
      nextEntities,
      created: nextEntities.filter((e) => !existingIds.has(e.id)),
    };
  } catch (error) {
    return { ok: false, error: sanitizeErrorMessage(error) };
  }
}
