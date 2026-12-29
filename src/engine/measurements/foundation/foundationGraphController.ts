/**
 * Stage 2 Foundation Option B — 2D Wall-Graph Direct-Commit Controller.
 *
 * Replaces legacy Preview/Apply assembly staging with Floor-style direct commit:
 * - Walls auto-weld at any angle and auto-split at T-junctions / X-crossings.
 * - Per-wall attached layers (Strip Footing + Step Drop, Waterproofing,
 *   Exterior Vertical Insulation, Perimeter Drainage) stay atomically synced
 *   as wall-owned child entities so `projectTakeoffEngine.ts` (C.2) works
 *   with zero changes to `src/engine/reporting/*`.
 * - Closed wall loops support 1-click Interior Slab + Under-Slab Insulation + Granular Base.
 * - Standalone Slabs, Pad Footings, and the 4 site/earthwork Specialist tools
 *   commit directly with sensible defaults and `Included` scope.
 */

import type { FoundationEntity, Point, WallOpening } from '../measurementTypes';
import { getVariableOffsetPolygon, isPointInPolygon } from '../../cadMath';
import { validateFoundationTopology } from '../foundationTopology';
import {
  detectClosedWallLoops,
  partitionFoundationWalls,
  pointDist,
  signedPolygonArea,
  type SlabEntity,
  type WallEntity,
} from './foundationWallGraph';

export type WallPlacementReference = 'exterior' | 'centreline' | 'interior';

export interface FoundationDraftOptions {
  wallWidthFt: number;
  wallHeightFt: number;
  wallMaterial: string;
  wallReference: WallPlacementReference;
  includeStripFooting: boolean;
  stripFootingWidthFt: number;
  stripFootingDepthFt: number;
  slabDepthFt: number;
  slabMaterial: string;
  includeUnderSlabInsulation: boolean;
  underSlabInsulationMaterial: string;
  underSlabInsulationThicknessFt: number;
  includeGranularBase: boolean;
  granularMaterial: string;
  granularDepthFt: number;
  padDepthFt: number;
  padMaterial: string;
  trenchWidthFt: number;
  trenchDepthFt: number;
  excavationDepthFt: number;
  backfillDepthFt: number;
}

export const DEFAULT_FOUNDATION_DRAFT_OPTIONS: FoundationDraftOptions = {
  wallWidthFt: 8 / 12,
  wallHeightFt: 8,
  wallMaterial: 'poured concrete',
  wallReference: 'exterior',
  includeStripFooting: true,
  stripFootingWidthFt: 20 / 12,
  stripFootingDepthFt: 8 / 12,
  slabDepthFt: 4 / 12,
  slabMaterial: 'poured concrete',
  includeUnderSlabInsulation: false,
  underSlabInsulationMaterial: 'xps',
  underSlabInsulationThicknessFt: 2 / 12,
  includeGranularBase: true,
  granularMaterial: 'clear crushed stone',
  granularDepthFt: 6 / 12,
  padDepthFt: 10 / 12,
  padMaterial: 'poured concrete',
  trenchWidthFt: 3,
  trenchDepthFt: 4,
  excavationDepthFt: 4,
  backfillDepthFt: 4,
};

export interface FoundationCommitResult {
  entities: FoundationEntity[];
  selectedIds: string[];
}

export type FoundationSpecialistTool =
  | 'foundation_excavation'
  | 'foundation_trench'
  | 'foundation_backfill'
  | 'foundation_granular';

export function isFoamInsulationMaterial(material: string): boolean {
  const norm = material.trim().toLowerCase();
  return norm !== 'rigid mineral wool';
}

/**
 * Offset a single traced foundation wall segment perpendicular to its direction
 * so the committed wall centerline aligns to the chosen trace justification
 * (`exterior`, `centreline`, or `interior`).
 *
 * Uses the right-hand perpendicular `(-dy/len, dx/len)` in world XY (+Y down),
 * matching `polygonToWallSegments` and Floor `offsetWallSegmentByJustification`.
 */
export function offsetWallSegmentByReference(
  start: Point,
  end: Point,
  widthFt: number,
  reference: WallPlacementReference
): { start: Point; end: Point; offsetVector: Point } {
  if (reference === 'centreline' || widthFt <= 0) {
    return {
      start: { x: start.x, y: start.y },
      end: { x: end.x, y: end.y },
      offsetVector: { x: 0, y: 0 },
    };
  }
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy);
  if (len <= 1e-9) {
    return {
      start: { x: start.x, y: start.y },
      end: { x: end.x, y: end.y },
      offsetVector: { x: 0, y: 0 },
    };
  }
  const sign = reference === 'exterior' ? 1 : -1;
  const shift = widthFt * 0.5 * sign;
  const offsetVector: Point = { x: (-dy / len) * shift, y: (dx / len) * shift };
  return {
    start: { x: start.x + offsetVector.x, y: start.y + offsetVector.y },
    end: { x: end.x + offsetVector.x, y: end.y + offsetVector.y },
    offsetVector,
  };
}

/**
 * Convert a closed polygon outline (exterior or interior face reference) into
 * centerline wall segments. For `centreline`, returns consecutive polygon edges.
 */
export function polygonToWallSegments(
  vertices: readonly Point[],
  widthFt: number,
  reference: WallPlacementReference
): Array<{ start: Point; end: Point }> {
  if (vertices.length < 3) return [];
  // Normalize to CCW for consistent inward/outward offsetting
  const pts =
    signedPolygonArea(vertices) < 0 ? [...vertices].reverse() : [...vertices];

  let centerline: Point[] = pts;
  if (reference !== 'centreline' && widthFt > 0) {
    const sign = reference === 'exterior' ? 1 : -1;
    const offsets = pts.map(() => (widthFt * 0.5) * sign);
    try {
      const shifted = getVariableOffsetPolygon(pts, offsets);
      if (shifted.length === pts.length) centerline = shifted;
    } catch {
      centerline = pts;
    }
  }

  const segments: Array<{ start: Point; end: Point }> = [];
  for (let i = 0; i < centerline.length; i++) {
    const a = centerline[i];
    const b = centerline[(i + 1) % centerline.length];
    if (pointDist(a, b) > 1e-4) {
      segments.push({ start: { x: a.x, y: a.y }, end: { x: b.x, y: b.y } });
    }
  }
  return segments;
}

/**
 * Find all wall-owned attached children for a given parent wall ID.
 */
export function getAttachedWallChildren(
  entities: readonly FoundationEntity[],
  wallId: string
): FoundationEntity[] {
  return entities.filter((e) => e.foundation?.attachedToWallId === wallId);
}

/**
 * Keep wall-owned child entities synced when a wall's geometry changes or when
 * a wall is split at a T-junction / X-crossing.
 */
function syncAttachedChildrenAfterWallSplit(
  nonWallEntities: readonly FoundationEntity[],
  walls: readonly WallEntity[],
  splitMap: Map<string, string[]>,
  createId: () => string
): FoundationEntity[] {
  const wallById = new Map(walls.map((w) => [w.id, w]));
  const nextNonWalls: FoundationEntity[] = [];

  for (const child of nonWallEntities) {
    const parentId = child.foundation?.attachedToWallId;
    if (!parentId) {
      nextNonWalls.push(child);
      continue;
    }

    const splitInto = splitMap.get(parentId);
    if (splitInto && splitInto.length > 0) {
      splitInto.forEach((subWallId, idx) => {
        const subWall = wallById.get(subWallId);
        if (!subWall) return;
        const newId = idx === 0 ? child.id : createId();
        if ('start' in child) {
          nextNonWalls.push({
            ...child,
            id: newId,
            physicalId: newId,
            assemblyId: subWall.assemblyId,
            start: { ...subWall.start },
            end: { ...subWall.end },
            foundation: child.foundation
              ? { ...child.foundation, attachedToWallId: subWall.id }
              : undefined,
          });
        }
      });
      continue;
    }

    // Parent wall wasn't split; ensure parent still exists and sync endpoints
    const parent = wallById.get(parentId);
    if (!parent) continue;
    if ('start' in child) {
      nextNonWalls.push({
        ...child,
        start: { ...parent.start },
        end: { ...parent.end },
      });
    } else {
      nextNonWalls.push(child);
    }
  }

  return nextNonWalls;
}

function makeAttachedStripFooting(
  wall: WallEntity,
  widthFt: number,
  depthFt: number,
  material: string,
  stepDropFt: number | undefined,
  id: string
): FoundationEntity {
  return {
    id,
    physicalId: id,
    assemblyId: wall.assemblyId,
    source: { reference: 'Wall-attached strip footing' },
    kind: 'stripFooting',
    start: { ...wall.start },
    end: { ...wall.end },
    widthFt,
    heightFt: depthFt,
    elevationFt: null,
    scopeApplicability: { status: 'included' },
    foundation: {
      version: 1,
      wallGraphVersion: 2,
      attachedToWallId: wall.id,
      material,
      centrelineConfirmed: true,
      ...(stepDropFt !== undefined && stepDropFt > 0 ? { stepDropFt } : {}),
    },
  };
}

/**
 * Commit one or more foundation wall segments (single wall, chained wall,
 * rectangle perimeter, or arbitrary polygon perimeter), auto-welding &
 * splitting at T-junctions / X-crossings, and optionally attaching strip footings.
 */
export function commitFoundationWalls(
  existing: readonly FoundationEntity[],
  segments: ReadonlyArray<{ start: Point; end: Point }>,
  options: FoundationDraftOptions,
  createId: () => string,
  sourceReference: string = 'Foundation wall trace'
): FoundationCommitResult {
  const existingWalls = existing.filter(
    (e): e is WallEntity => e.kind === 'foundationWall'
  );
  const existingNonWalls = existing.filter((e) => e.kind !== 'foundationWall');

  const assemblyGroupId = createId();
  const newWalls: WallEntity[] = [];

  for (const seg of segments) {
    if (pointDist(seg.start, seg.end) <= 1e-3) continue;
    const id = createId();
    newWalls.push({
      id,
      physicalId: id,
      assemblyId: assemblyGroupId,
      source: { reference: sourceReference },
      kind: 'foundationWall',
      start: { x: seg.start.x, y: seg.start.y },
      end: { x: seg.end.x, y: seg.end.y },
      widthFt: options.wallWidthFt,
      heightFt: options.wallHeightFt,
      elevationFt: null,
      scopeApplicability: { status: 'included' },
      foundation: {
        version: 1,
        wallGraphVersion: 2,
        material: options.wallMaterial,
        centrelineConfirmed: true,
      },
    });
  }

  if (newWalls.length === 0) {
    return { entities: [...existing], selectedIds: [] };
  }

  const { walls: partitionedWalls, splitMap } = partitionFoundationWalls(
    [...existingWalls, ...newWalls],
    createId
  );

  // Sync previously attached children for any existing walls that got split
  const syncedNonWalls = syncAttachedChildrenAfterWallSplit(
    existingNonWalls,
    partitionedWalls,
    splitMap,
    createId
  );

  // Resolve final IDs of all newly created walls (accounting for any splits of new walls)
  const createdWallIds = new Set<string>();
  for (const nw of newWalls) {
    const subIds = splitMap.get(nw.id);
    if (subIds) {
      subIds.forEach((sid) => createdWallIds.add(sid));
    } else if (partitionedWalls.some((pw) => pw.id === nw.id)) {
      createdWallIds.add(nw.id);
    }
  }

  // Attach default strip footings to newly created walls if enabled
  const addedFootings: FoundationEntity[] = [];
  if (options.includeStripFooting) {
    for (const pw of partitionedWalls) {
      if (!createdWallIds.has(pw.id)) continue;
      addedFootings.push(
        makeAttachedStripFooting(
          pw,
          options.stripFootingWidthFt,
          options.stripFootingDepthFt,
          options.wallMaterial,
          undefined,
          createId()
        )
      );
    }
  }

  return {
    entities: [...partitionedWalls, ...syncedNonWalls, ...addedFootings],
    selectedIds: [...createdWallIds],
  };
}

/**
 * Update selected foundation wall(s) — thickness, height (supports stepped walls),
 * material, or wall openings — and keep attached waterproofing/insulation heights synced.
 */
export function updateFoundationWalls(
  existing: readonly FoundationEntity[],
  wallIds: readonly string[],
  patch: {
    widthFt?: number | null;
    heightFt?: number | null;
    material?: string;
    wallOpenings?: WallOpening[];
  }
): FoundationEntity[] {
  const idSet = new Set(wallIds);
  const updatedWalls = new Map<string, WallEntity>();

  const next = existing.map((e) => {
    if (e.kind !== 'foundationWall' || !idSet.has(e.id)) return e;
    const nextWall: WallEntity = {
      ...e,
      kind: 'foundationWall',
      ...(patch.widthFt !== undefined ? { widthFt: patch.widthFt } : {}),
      ...(patch.heightFt !== undefined ? { heightFt: patch.heightFt } : {}),
      foundation: {
        version: 1,
        wallGraphVersion: 2,
        centrelineConfirmed: true,
        ...(e.foundation ?? { material: 'poured concrete' }),
        ...(patch.material !== undefined ? { material: patch.material } : {}),
        ...(patch.wallOpenings !== undefined
          ? {
              wallOpenings:
                patch.wallOpenings.length > 0 ? patch.wallOpenings : undefined,
            }
          : {}),
      },
    };
    updatedWalls.set(nextWall.id, nextWall);
    return nextWall;
  });

  // If wall height changed, sync attached waterproofing / vertical insulation lines that follow full wall height
  if (patch.heightFt === undefined) return next;

  return next.map((e) => {
    const parentId = e.foundation?.attachedToWallId;
    if (
      !parentId ||
      !updatedWalls.has(parentId) ||
      e.kind !== 'foundationLine' ||
      e.purpose === 'drainage'
    ) {
      return e;
    }
    const parent = updatedWalls.get(parentId)!;
    return {
      ...e,
      heightFt: parent.heightFt ?? undefined,
    };
  });
}

/**
 * Toggle or update attached Strip Footing (including optional Footing Step Drop)
 * for one or more selected foundation walls.
 */
export function toggleWallStripFooting(
  existing: readonly FoundationEntity[],
  wallIds: readonly string[],
  config: {
    enabled: boolean;
    widthFt: number;
    depthFt: number;
    material?: string;
    stepDropFt?: number | null;
  },
  createId: () => string
): FoundationEntity[] {
  const idSet = new Set(wallIds);
  const wallsById = new Map(
    existing
      .filter((e): e is WallEntity => e.kind === 'foundationWall' && idSet.has(e.id))
      .map((w) => [w.id, w])
  );

  // Remove existing attached strip footings for targeted walls
  const filtered = existing.filter(
    (e) =>
      !(
        e.kind === 'stripFooting' &&
        e.foundation?.attachedToWallId &&
        idSet.has(e.foundation.attachedToWallId)
      )
  );

  if (!config.enabled) return filtered;

  const added: FoundationEntity[] = [];
  const stepDrop =
    typeof config.stepDropFt === 'number' && config.stepDropFt > 0
      ? config.stepDropFt
      : undefined;

  for (const wall of wallsById.values()) {
    added.push(
      makeAttachedStripFooting(
        wall,
        config.widthFt,
        config.depthFt,
        config.material ?? wall.foundation?.material ?? 'poured concrete',
        stepDrop,
        createId()
      )
    );
  }

  return [...filtered, ...added];
}

/**
 * Toggle or update attached Exterior Waterproofing or Vertical Insulation
 * for one or more selected foundation walls.
 */
export function toggleWallExteriorLayer(
  existing: readonly FoundationEntity[],
  wallIds: readonly string[],
  purpose: 'waterproofing' | 'verticalInsulation',
  config: {
    enabled: boolean;
    material: string;
    thicknessFt?: number;
    heightFt?: number;
  },
  createId: () => string
): FoundationEntity[] {
  const idSet = new Set(wallIds);
  const linePurpose = purpose === 'waterproofing' ? 'waterproofing' : 'insulation';
  const wallsById = new Map(
    existing
      .filter((e): e is WallEntity => e.kind === 'foundationWall' && idSet.has(e.id))
      .map((w) => [w.id, w])
  );

  const filtered = existing.filter(
    (e) =>
      !(
        e.kind === 'foundationLine' &&
        e.purpose === linePurpose &&
        e.foundation?.attachedToWallId &&
        idSet.has(e.foundation.attachedToWallId)
      )
  );

  if (!config.enabled) return filtered;

  const added: FoundationEntity[] = [];
  for (const wall of wallsById.values()) {
    const id = createId();
    const heightFt = config.heightFt ?? wall.heightFt ?? undefined;
    const isFoam =
      linePurpose === 'insulation' && isFoamInsulationMaterial(config.material);
    added.push({
      id,
      physicalId: id,
      assemblyId: wall.assemblyId,
      source: {
        reference:
          purpose === 'waterproofing'
            ? 'Wall-attached waterproofing'
            : 'Wall-attached exterior insulation',
      },
      kind: 'foundationLine',
      purpose: linePurpose,
      start: { ...wall.start },
      end: { ...wall.end },
      ...(heightFt !== undefined && heightFt > 0 ? { heightFt } : {}),
      scopeApplicability: { status: 'included' },
      foundation: {
        version: 1,
        wallGraphVersion: 2,
        attachedToWallId: wall.id,
        material: config.material,
        coverage: {
          layerId: `wall-${linePurpose}-${wall.id}`,
          confirmed: true,
          openingTreatment: 'none',
          ...(isFoam ? { foam: true as const } : {}),
          ...(linePurpose === 'insulation' &&
          config.thicknessFt &&
          config.thicknessFt > 0
            ? { thicknessFt: config.thicknessFt }
            : {}),
        },
      },
    });
  }

  return [...filtered, ...added];
}

/**
 * Toggle or update attached Perimeter Weeping Tile / Drainage for selected wall(s).
 */
export function toggleWallDrainage(
  existing: readonly FoundationEntity[],
  wallIds: readonly string[],
  config: {
    enabled: boolean;
    material: string;
    diameterFt?: number | null;
    pipeMaterial?: string;
    perforation?: 'perforated' | 'solid';
  },
  createId: () => string
): FoundationEntity[] {
  const idSet = new Set(wallIds);
  const wallsById = new Map(
    existing
      .filter((e): e is WallEntity => e.kind === 'foundationWall' && idSet.has(e.id))
      .map((w) => [w.id, w])
  );

  const filtered = existing.filter(
    (e) =>
      !(
        e.kind === 'foundationLine' &&
        e.purpose === 'drainage' &&
        e.foundation?.attachedToWallId &&
        idSet.has(e.foundation.attachedToWallId)
      )
  );

  if (!config.enabled) return filtered;

  const added: FoundationEntity[] = [];
  for (const wall of wallsById.values()) {
    const id = createId();
    added.push({
      id,
      physicalId: id,
      assemblyId: wall.assemblyId,
      source: { reference: 'Wall-attached perimeter drainage' },
      kind: 'foundationLine',
      purpose: 'drainage',
      start: { ...wall.start },
      end: { ...wall.end },
      scopeApplicability: { status: 'included' },
      foundation: {
        version: 1,
        wallGraphVersion: 2,
        attachedToWallId: wall.id,
        material: config.material,
        coverage: {
          layerId: `wall-drainage-${wall.id}`,
          confirmed: true,
        },
        drainageSpec: {
          ...(config.diameterFt !== undefined ? { diameterFt: config.diameterFt } : {}),
          ...(config.pipeMaterial ? { pipeMaterial: config.pipeMaterial } : {}),
          ...(config.perforation ? { perforation: config.perforation } : {}),
        },
      },
    });
  }

  return [...filtered, ...added];
}

/**
 * Commit an interior (1-click closed-loop) or standalone rectangular/polygon slab
 * with optional linked Under-Slab Rigid Insulation and Granular Base.
 */
export function commitFoundationSlab(
  existing: readonly FoundationEntity[],
  polygon: readonly Point[],
  options: FoundationDraftOptions,
  createId: () => string,
  sourceReference: string = 'Foundation slab'
): FoundationCommitResult {
  const slabId = createId();
  const assemblyId = slabId;
  const pts = polygon.map((p) => ({ x: p.x, y: p.y }));

  const slab: FoundationEntity = {
    id: slabId,
    physicalId: slabId,
    assemblyId,
    source: { reference: sourceReference },
    kind: 'slab',
    purpose: 'concrete',
    polygon: pts,
    depthFt: options.slabDepthFt,
    elevationFt: null,
    scopeApplicability: { status: 'included' },
    foundation: {
      version: 1,
      wallGraphVersion: 2,
      material: options.slabMaterial,
    },
  };

  const added: FoundationEntity[] = [slab];

  if (options.includeUnderSlabInsulation) {
    const insId = createId();
    const isFoam = isFoamInsulationMaterial(options.underSlabInsulationMaterial);
    added.push({
      id: insId,
      physicalId: insId,
      assemblyId,
      source: { reference: 'Under-slab rigid insulation' },
      kind: 'foundationRegion',
      purpose: 'insulation',
      polygon: pts.map((p) => ({ ...p })),
      depthFt: options.underSlabInsulationThicknessFt,
      elevationFt: null,
      scopeApplicability: { status: 'included' },
      foundation: {
        version: 1,
        wallGraphVersion: 2,
        attachedToWallId: slabId,
        material: options.underSlabInsulationMaterial,
        coverage: {
          layerId: `slab-insulation-${slabId}`,
          confirmed: true,
          ...(isFoam ? { foam: true as const } : {}),
          thicknessFt: options.underSlabInsulationThicknessFt,
        },
      },
    });
  }

  if (options.includeGranularBase) {
    const granId = createId();
    const granularMaterial =
      options.granularMaterial?.trim() || 'clear crushed stone';
    const granularDepthFt =
      Number.isFinite(options.granularDepthFt) && options.granularDepthFt > 0
        ? options.granularDepthFt
        : 0.5;
    added.push({
      id: granId,
      physicalId: granId,
      assemblyId,
      source: { reference: 'Under-slab granular base' },
      kind: 'foundationRegion',
      purpose: 'granular',
      polygon: pts.map((p) => ({ ...p })),
      depthFt: granularDepthFt,
      elevationFt: null,
      scopeApplicability: { status: 'included' },
      foundation: {
        version: 1,
        wallGraphVersion: 2,
        attachedToWallId: slabId,
        material: granularMaterial,
        granularLayerId: `slab-granular-${slabId}`,
      },
    });
  }

  return {
    entities: [...existing, ...added],
    selectedIds: [slabId],
  };
}

/**
 * Toggle or update linked Under-Slab Insulation or Granular Base on a slab.
 */
export function toggleSlabUnderLayer(
  existing: readonly FoundationEntity[],
  slabId: string,
  purpose: 'insulation' | 'granular',
  config: {
    enabled: boolean;
    material: string;
    depthFt: number;
  },
  createId: () => string
): FoundationEntity[] {
  const slab = existing.find(
    (e): e is SlabEntity => e.kind === 'slab' && e.id === slabId
  );
  if (!slab) return [...existing];

  const filtered = existing.filter(
    (e) =>
      !(
        e.kind === 'foundationRegion' &&
        e.purpose === purpose &&
        e.foundation?.attachedToWallId === slabId
      )
  );

  if (!config.enabled) return filtered;

  const id = createId();
  const safeMaterial =
    config.material?.trim() ||
    (purpose === 'granular' ? 'clear crushed stone' : 'xps');
  const safeDepthFt =
    Number.isFinite(config.depthFt) && config.depthFt > 0
      ? config.depthFt
      : purpose === 'granular'
        ? 0.5
        : 2 / 12;
  const isFoam =
    purpose === 'insulation' && isFoamInsulationMaterial(safeMaterial);

  const layer: FoundationEntity = {
    id,
    physicalId: id,
    assemblyId: slab.assemblyId,
    source: {
      reference:
        purpose === 'insulation'
          ? 'Under-slab rigid insulation'
          : 'Under-slab granular base',
    },
    kind: 'foundationRegion',
    purpose,
    polygon: slab.polygon.map((p) => ({ ...p })),
    depthFt: safeDepthFt,
    elevationFt: null,
    scopeApplicability: { status: 'included' },
    foundation: {
      version: 1,
      wallGraphVersion: 2,
      attachedToWallId: slabId,
      material: safeMaterial,
      ...(purpose === 'insulation'
        ? {
            coverage: {
              layerId: `slab-insulation-${slabId}`,
              confirmed: true,
              ...(isFoam ? { foam: true as const } : {}),
              thicknessFt: safeDepthFt,
            },
          }
        : { granularLayerId: `slab-granular-${slabId}` }),
    },
  };

  return [...filtered, layer];
}

/**
 * Commit a standalone rectangular or polygon Pad Footing.
 */
export function commitFoundationPadFooting(
  existing: readonly FoundationEntity[],
  polygon: readonly Point[],
  options: FoundationDraftOptions,
  createId: () => string
): FoundationCommitResult {
  const id = createId();
  const pad: FoundationEntity = {
    id,
    physicalId: id,
    assemblyId: id,
    source: { reference: 'Foundation pad footing' },
    kind: 'padFooting',
    purpose: 'concrete',
    polygon: polygon.map((p) => ({ x: p.x, y: p.y })),
    depthFt: options.padDepthFt,
    elevationFt: null,
    scopeApplicability: { status: 'included' },
    foundation: {
      version: 1,
      wallGraphVersion: 2,
      material: options.padMaterial,
    },
  };
  return {
    entities: [...existing, pad],
    selectedIds: [id],
  };
}

/**
 * Commit one of the 4 trimmed site/earthwork Specialist Drawing Tools:
 * - `foundation_excavation` (Area excavation)
 * - `foundation_trench` (Trench excavation)
 * - `foundation_backfill` (Backfill)
 * - `foundation_granular` (Standalone granular base)
 */
export function commitFoundationSpecialist(
  existing: readonly FoundationEntity[],
  tool: FoundationSpecialistTool,
  geometry: { start?: Point; end?: Point; polygon?: readonly Point[] },
  options: FoundationDraftOptions,
  createId: () => string
): FoundationCommitResult {
  const id = createId();
  if (tool === 'foundation_trench') {
    if (!geometry.start || !geometry.end) {
      return { entities: [...existing], selectedIds: [] };
    }
    const trench: FoundationEntity = {
      id,
      physicalId: id,
      assemblyId: id,
      source: { reference: 'Trench excavation' },
      kind: 'foundationTrench',
      start: { ...geometry.start },
      end: { ...geometry.end },
      widthFt: options.trenchWidthFt,
      heightFt: options.trenchDepthFt,
      elevationFt: null,
      scopeApplicability: { status: 'included' },
      foundation: {
        version: 1,
        wallGraphVersion: 2,
        material: 'excavation',
        centrelineConfirmed: true,
      },
    };
    return { entities: [...existing, trench], selectedIds: [id] };
  }

  if (!geometry.polygon || geometry.polygon.length < 3) {
    return { entities: [...existing], selectedIds: [] };
  }

  const purpose =
    tool === 'foundation_excavation'
      ? 'excavation'
      : tool === 'foundation_backfill'
        ? 'backfill'
        : 'granular';

  const depthFt =
    purpose === 'excavation'
      ? Number.isFinite(options.excavationDepthFt) && options.excavationDepthFt > 0
        ? options.excavationDepthFt
        : 4
      : purpose === 'backfill'
        ? Number.isFinite(options.backfillDepthFt) && options.backfillDepthFt > 0
          ? options.backfillDepthFt
          : 4
        : Number.isFinite(options.granularDepthFt) && options.granularDepthFt > 0
          ? options.granularDepthFt
          : 0.5;

  const material =
    purpose === 'excavation'
      ? 'excavation'
      : purpose === 'backfill'
        ? 'approved native backfill'
        : options.granularMaterial?.trim() || 'clear crushed stone';

  const region: FoundationEntity = {
    id,
    physicalId: id,
    assemblyId: id,
    source: {
      reference:
        purpose === 'excavation'
          ? 'Area excavation'
          : purpose === 'backfill'
            ? 'Backfill'
            : 'Granular base',
    },
    kind: 'foundationRegion',
    purpose,
    polygon: geometry.polygon.map((p) => ({ x: p.x, y: p.y })),
    depthFt,
    elevationFt: null,
    scopeApplicability: { status: 'included' },
    foundation: {
      version: 1,
      wallGraphVersion: 2,
      material,
      ...(purpose === 'granular' ? { granularLayerId: `granular-${id}` } : {}),
    },
  };

  return { entities: [...existing, region], selectedIds: [id] };
}

/**
 * Update arbitrary standalone foundation entities (slabs, pads, specialists).
 */
export function updateFoundationEntities(
  existing: readonly FoundationEntity[],
  entityIds: readonly string[],
  updater: (entity: FoundationEntity) => FoundationEntity
): FoundationEntity[] {
  const idSet = new Set(entityIds);
  return existing.map((e) => (idSet.has(e.id) ? updater(e) : e));
}

/**
 * Atomically delete selected foundation entities along with any attached child
 * layers (`attachedToWallId`).
 */
export function deleteFoundationSelection(
  existing: readonly FoundationEntity[],
  selectedIds: readonly string[]
): FoundationEntity[] {
  const toDelete = new Set(selectedIds);
  // Cascade delete attached children (footings, waterproofing, insulation, drainage, slab under-layers)
  let changed = true;
  while (changed) {
    changed = false;
    for (const e of existing) {
      if (toDelete.has(e.id)) continue;
      const parentId = e.foundation?.attachedToWallId;
      if (parentId && toDelete.has(parentId)) {
        toDelete.add(e.id);
        changed = true;
      }
    }
  }
  return existing.filter((e) => !toDelete.has(e.id));
}

export interface FoundationMoveResolution {
  /** Deduplicated canonical parent IDs after resolving attached children up to their parents. */
  canonicalIds: string[];
  /** Complete atomic set of entity IDs that must move together (parents + all attached children). */
  movedIds: Set<string>;
}

/**
 * Resolve the atomic set of foundation entities to translate together for a rigid
 * `Select & Move` drag (`CAD-EDIT-R1`):
 * - Any clicked/selected attached child (`attachedToWallId`) resolves UP to its parent
 *   wall or slab so attached footings, exterior layers, drainage, and slab under-layers
 *   never detach from their host geometry.
 * - Transitive children (`attachedToWallId`) and any legacy linked derivation groups
 *   (`stripSource`, `envelopeSource`, `drainageSource`) are expanded atomically.
 */
export function resolveFoundationMovingIds(
  entities: readonly FoundationEntity[],
  selectedIds: readonly string[]
): FoundationMoveResolution {
  const byId = new Map(entities.map((e) => [e.id, e]));
  const canonicalIds: string[] = [];
  const canonicalSet = new Set<string>();

  const resolveParentId = (startId: string): string | null => {
    let currId: string | undefined = startId;
    const seen = new Set<string>();
    while (currId && byId.has(currId) && !seen.has(currId)) {
      seen.add(currId);
      const entity = byId.get(currId)!;
      const parentId = entity.foundation?.attachedToWallId;
      if (parentId && byId.has(parentId)) {
        currId = parentId;
      } else {
        return currId;
      }
    }
    return currId && byId.has(currId) ? currId : null;
  };

  for (const id of selectedIds) {
    const resolved = resolveParentId(id);
    if (resolved && !canonicalSet.has(resolved)) {
      canonicalSet.add(resolved);
      canonicalIds.push(resolved);
    }
  }

  const movedIds = new Set<string>(canonicalIds);
  let changed = true;
  while (changed) {
    changed = false;
    // Collect active legacy derivation group IDs from currently moving entities
    const linkedGroups = new Set<string>();
    for (const id of movedIds) {
      const f = byId.get(id)?.foundation;
      if (f?.stripSource?.groupId) linkedGroups.add(f.stripSource.groupId);
      if (f?.envelopeSource?.groupId) linkedGroups.add(f.envelopeSource.groupId);
      if (f?.drainageSource?.groupId) linkedGroups.add(f.drainageSource.groupId);
    }

    for (const e of entities) {
      const f = e.foundation;
      if (movedIds.has(e.id)) {
        // If a legacy derived item is moving, ensure its source wall(s)/slab(s) move too
        const sourceRefs: string[] = [
          ...(f?.stripSource ? [f.stripSource.wallId, ...(f.stripSource.wallIds ?? [])] : []),
          ...(f?.envelopeSource
            ? [
                f.envelopeSource.sourceId,
                ...(f.envelopeSource.sourceIds ?? []),
                ...(f.envelopeSource.perimeterWallIds ?? []),
              ]
            : []),
          ...(f?.drainageSource?.wallIds ?? []),
        ];
        for (const refId of sourceRefs) {
          if (byId.has(refId) && !movedIds.has(refId)) {
            movedIds.add(refId);
            changed = true;
          }
        }
        continue;
      }

      const parentId = f?.attachedToWallId;
      if (parentId && movedIds.has(parentId)) {
        movedIds.add(e.id);
        changed = true;
        continue;
      }

      const strip = f?.stripSource;
      if (
        strip &&
        (linkedGroups.has(strip.groupId) ||
          movedIds.has(strip.wallId) ||
          strip.wallIds?.some((wid) => movedIds.has(wid)))
      ) {
        movedIds.add(e.id);
        changed = true;
        continue;
      }

      const env = f?.envelopeSource;
      if (
        env &&
        (linkedGroups.has(env.groupId) ||
          movedIds.has(env.sourceId) ||
          env.sourceIds?.some((sid) => movedIds.has(sid)) ||
          env.perimeterWallIds?.some((wid) => movedIds.has(wid)))
      ) {
        movedIds.add(e.id);
        changed = true;
        continue;
      }

      const drain = f?.drainageSource;
      if (
        drain &&
        (linkedGroups.has(drain.groupId) || drain.wallIds.some((wid) => movedIds.has(wid)))
      ) {
        movedIds.add(e.id);
        changed = true;
      }
    }
  }

  return { canonicalIds, movedIds };
}

/**
 * Returns true if the dragged walls form a closed loop enclosing a stationary
 * (unselected) concrete slab, so the UI can show a non-blocking tip without
 * blocking or mutating the rigid move.
 */
export function hasUnselectedEnclosedSlab(
  entities: readonly FoundationEntity[],
  movedIds: ReadonlySet<string>
): boolean {
  const movedWalls = entities.filter(
    (e): e is WallEntity => e.kind === 'foundationWall' && movedIds.has(e.id)
  );
  if (movedWalls.length < 3) return false;
  const stationarySlabs = entities.filter(
    (e): e is SlabEntity => e.kind === 'slab' && !movedIds.has(e.id)
  );
  if (stationarySlabs.length === 0) return false;

  const loops = detectClosedWallLoops(movedWalls);
  if (loops.length === 0) return false;

  for (const slab of stationarySlabs) {
    if (slab.polygon.length < 3) continue;
    const cx = slab.polygon.reduce((sum, p) => sum + p.x, 0) / slab.polygon.length;
    const cy = slab.polygon.reduce((sum, p) => sum + p.y, 0) / slab.polygon.length;
    const centroid = { x: cx, y: cy };
    if (loops.some((loop) => isPointInPolygon(centroid, loop.centerlinePolygon))) {
      return true;
    }
  }
  return false;
}

export type FoundationTranslateResult =
  | {
      ok: true;
      entities: FoundationEntity[];
      movedIds: Set<string>;
      canonicalIds: string[];
      movedUnlinkedLoopOverSlab: boolean;
    }
  | {
      ok: false;
      reason: string;
      previewEntities: FoundationEntity[];
      movedIds: Set<string>;
      canonicalIds: string[];
    };

/**
 * Atomically translate selected Foundation entities (plus all attached wall/slab
 * child layers and world-space detail polygons) by `(dx, dy)` in canonical feet.
 * Validates the candidate via `validateFoundationTopology` before succeeding.
 */
export function translateFoundationEntities(
  entities: readonly FoundationEntity[],
  selectedIds: readonly string[],
  dx: number,
  dy: number
): FoundationTranslateResult {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    return {
      ok: false,
      reason: 'Invalid translation offset.',
      previewEntities: [...entities],
      movedIds: new Set(),
      canonicalIds: [],
    };
  }

  const { canonicalIds, movedIds } = resolveFoundationMovingIds(entities, selectedIds);
  if (movedIds.size === 0) {
    return {
      ok: false,
      reason: 'Select foundation geometry to move.',
      previewEntities: [...entities],
      movedIds,
      canonicalIds,
    };
  }

  const shiftPoint = (p: Point): Point => ({ x: p.x + dx, y: p.y + dy });

  const next: FoundationEntity[] = entities.map((e) => {
    if (!movedIds.has(e.id)) return e;
    const f = e.foundation;
    const nextFoundation = f
      ? {
          ...f,
          ...(f.perimeterReference
            ? {
                perimeterReference: {
                  ...f.perimeterReference,
                  points: f.perimeterReference.points.map(shiftPoint),
                },
              }
            : {}),
          ...(f.slabOpenings
            ? {
                slabOpenings: f.slabOpenings.map((o) => ({
                  ...o,
                  polygon: o.polygon.map(shiftPoint),
                })),
              }
            : {}),
          ...(f.slabThickenings
            ? {
                slabThickenings: f.slabThickenings.map((t) => ({
                  ...t,
                  polygon: t.polygon.map(shiftPoint),
                })),
              }
            : {}),
        }
      : undefined;

    if ('polygon' in e) {
      return {
        ...e,
        polygon: e.polygon.map(shiftPoint),
        ...(nextFoundation ? { foundation: nextFoundation } : {}),
      };
    }
    return {
      ...e,
      start: shiftPoint(e.start),
      end: shiftPoint(e.end),
      ...(nextFoundation ? { foundation: nextFoundation } : {}),
    };
  });

  try {
    validateFoundationTopology(next);
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : String(err),
      previewEntities: next,
      movedIds,
      canonicalIds,
    };
  }

  return {
    ok: true,
    entities: next,
    movedIds,
    canonicalIds,
    movedUnlinkedLoopOverSlab: hasUnselectedEnclosedSlab(entities, movedIds),
  };
}
