/**
 * SITE-C1D-A & SITE-C1D-B — Direct-Commit Site Workspace Controller.
 *
 * Pure immutable operations for creating, updating, deleting, rigidly translating,
 * and directly reshaping (`siteRegion` vertices / `siteLine` endpoints) Site Phase 1
 * & Phase 2 entities with strict Deck parent-child edge synchronization and full
 * `validateSiteTopology` validation.
 */

import type { ActiveTool } from '../../../types';
import type {
  Point,
  SiteCountPreset,
  SiteCurbPreset,
  SiteDeckEdgePreset,
  SiteDeckPreset,
  SiteDrainagePreset,
  SiteEntity,
  SiteExcavationPreset,
  SiteFencePreset,
  SiteFillPreset,
  SiteHardscapePreset,
  SiteLandscapePreset,
  SiteRetainingWallPreset,
  SiteSubBaseMaterial,
  SiteTrenchDepthMode,
  SiteTrenchPreset,
} from '../measurementTypes';
import { orientedStripFootprint } from '../foundationGeometry';
import {
  SITE_COUNT_PURPOSE_LABELS,
  SITE_CURB_PRESET_LABELS,
  SITE_DECK_EDGE_LABELS,
  SITE_DECK_PRESET_LABELS,
  SITE_DRAINAGE_PRESET_LABELS,
  SITE_EXCAVATION_PRESET_LABELS,
  SITE_FENCE_PRESET_LABELS,
  SITE_FILL_PRESET_LABELS,
  SITE_HARDSCAPE_PRESET_LABELS,
  SITE_LANDSCAPE_PRESET_LABELS,
  SITE_RETAINING_WALL_PRESET_LABELS,
  SITE_TRENCH_PRESET_LABELS,
  validateSiteTopology,
  type SiteCountPurpose,
  type SiteDeckEdgePurpose,
} from './siteMeasurements';

export type SiteRegionTool =
  | 'site_excavation'
  | 'site_fill'
  | 'site_hardscape'
  | 'site_landscape'
  | 'site_deck';

export type SiteLinearTool =
  | 'site_trench'
  | 'site_retaining_wall'
  | 'site_fence'
  | 'site_curb'
  | 'site_drainage';

export type SiteDeckEdgeClickMode = 'cycle' | SiteDeckEdgePurpose;

export interface SiteDraftOptions {
  // Area Excavation
  excavationPreset: SiteExcavationPreset;
  excavationBulkDepthFt: number | null;
  excavationTopsoilStripDepthFt: number | null;
  // Trench Excavation
  trenchPreset: SiteTrenchPreset;
  trenchWidthFt: number | null;
  trenchDepthMode: SiteTrenchDepthMode;
  trenchDepthFt: number | null;
  trenchStartDepthFt: number | null;
  trenchEndDepthFt: number | null;
  // Backfill & Granular Fill
  fillPreset: SiteFillPreset;
  fillDepthFt: number | null;
  // Hardscape & Paving
  hardscapePreset: SiteHardscapePreset;
  hardscapeIncludeConcreteVolume: boolean;
  hardscapeConcreteThicknessFt: number | null;
  hardscapeGravelDepthFt: number | null;
  hardscapeIncludeSubBase: boolean;
  hardscapeSubBaseMaterial: SiteSubBaseMaterial;
  hardscapeSubBaseDepthFt: number | null;
  // Grading & Landscape
  landscapePreset: SiteLandscapePreset;
  landscapeIncludeTopsoil: boolean;
  landscapeTopsoilDepthFt: number | null;
  // Phase 2: Linear Structures
  retainingWallPreset: SiteRetainingWallPreset;
  retainingWallHeightFt: number | null;
  fencePreset: SiteFencePreset;
  fenceHeightFt: number | null;
  curbPreset: SiteCurbPreset;
  drainagePreset: SiteDrainagePreset;
  // Phase 2: Point Features
  countPurpose: SiteCountPurpose;
  countQuantity: number;
  // Phase 2: Decks & Perimeter Edges
  deckPreset: SiteDeckPreset;
  deckEdgeClickMode: SiteDeckEdgeClickMode;
}

export const DEFAULT_SITE_DRAFT_OPTIONS: SiteDraftOptions = {
  excavationPreset: 'bulk_basement',
  excavationBulkDepthFt: 6,
  excavationTopsoilStripDepthFt: 6 / 12, // 6" shallow section
  trenchPreset: 'water',
  trenchWidthFt: 3,
  trenchDepthMode: 'uniform',
  trenchDepthFt: 4,
  trenchStartDepthFt: 4,
  trenchEndDepthFt: 6,
  fillPreset: 'native_backfill',
  fillDepthFt: 4,
  hardscapePreset: 'asphalt_driveway',
  hardscapeIncludeConcreteVolume: false,
  hardscapeConcreteThicknessFt: 4 / 12, // 4" shallow section
  hardscapeGravelDepthFt: 6 / 12, // 6" shallow section
  hardscapeIncludeSubBase: false,
  hardscapeSubBaseMaterial: 'granular_a',
  hardscapeSubBaseDepthFt: 6 / 12, // 6" shallow section
  landscapePreset: 'sod_seeded_lawn',
  landscapeIncludeTopsoil: false,
  landscapeTopsoilDepthFt: 4 / 12, // 4" shallow section
  // Phase 2 defaults
  retainingWallPreset: 'concrete_retaining_wall',
  retainingWallHeightFt: 4,
  fencePreset: 'wood_privacy',
  fenceHeightFt: 6,
  curbPreset: 'poured_concrete_curb',
  drainagePreset: 'french_drain_perforated',
  countPurpose: 'catchBasin',
  countQuantity: 1,
  deckPreset: 'pressure_treated_wood',
  deckEdgeClickMode: 'cycle',
};

export function deckEdgePresetForPurpose(purpose: SiteDeckEdgePurpose): SiteDeckEdgePreset {
  if (purpose === 'ledger') return 'deck_ledger';
  if (purpose === 'railing') return 'deck_railing';
  return 'deck_edge_open';
}

export function countPresetForPurpose(purpose: SiteCountPurpose): SiteCountPreset {
  if (purpose === 'catchBasin') return 'catch_basin_yard_drain';
  if (purpose === 'bollard') return 'bollard';
  return 'fence_gate_site_post';
}

export function isSiteDeckChildEdge(
  entity: SiteEntity
): entity is Extract<SiteEntity, { kind: 'siteLine' }> & {
  purpose: SiteDeckEdgePurpose;
  parentId: string;
} {
  return (
    entity.kind === 'siteLine' &&
    Boolean(entity.parentId) &&
    (entity.purpose === 'open' || entity.purpose === 'railing' || entity.purpose === 'ledger')
  );
}

export function getDeckChildEdges(
  entities: readonly SiteEntity[],
  deckId: string
): Array<Extract<SiteEntity, { kind: 'siteLine' }> & { purpose: SiteDeckEdgePurpose; parentId: string }> {
  const edges = entities.filter(
    (e): e is Extract<SiteEntity, { kind: 'siteLine' }> & { purpose: SiteDeckEdgePurpose; parentId: string } =>
      isSiteDeckChildEdge(e) && e.parentId === deckId
  );
  return [...edges].sort((a, b) => (a.site?.deckEdgeIndex ?? 999) - (b.site?.deckEdgeIndex ?? 999));
}

/**
 * Resolve which polygon segment index `[polygon[i], polygon[(i+1)%N]]` a child deck edge belongs to.
 * Prefers explicit `site.deckEdgeIndex`, falling back to geometric endpoint matching for hand-authored JSON.
 */
export function resolveDeckEdgeIndex(
  edge: Extract<SiteEntity, { kind: 'siteLine' }>,
  polygon: readonly Point[]
): number {
  const n = polygon.length;
  const idx = edge.site?.deckEdgeIndex;
  if (idx !== undefined && Number.isInteger(idx) && idx >= 0 && idx < n) {
    return idx;
  }
  const eps = 1e-4;
  for (let i = 0; i < n; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % n];
    const forward =
      Math.hypot(edge.start.x - a.x, edge.start.y - a.y) <= eps &&
      Math.hypot(edge.end.x - b.x, edge.end.y - b.y) <= eps;
    const reverse =
      Math.hypot(edge.start.x - b.x, edge.start.y - b.y) <= eps &&
      Math.hypot(edge.end.x - a.x, edge.end.y - a.y) <= eps;
    if (forward || reverse) return i;
  }
  return -1;
}

/**
 * `UWS-DRF-02`: Shallow section thicknesses display/edit in inches (`in`) in Imperial
 * and millimetres (`mm`) in Metric; deep earthwork & structural dimensions display/edit in `ft` / `m`.
 */
export function siteRegionDepthUsesShallowUnits(
  purpose: Extract<SiteEntity, { kind: 'siteRegion' }>['purpose'],
  preset?: string
): boolean {
  if (purpose === 'excavation') return preset === 'topsoil_strip';
  if (purpose === 'hardscape') {
    return preset === 'concrete_driveway_walkway' || preset === 'gravel_driveway';
  }
  return false;
}

export function siteEntityLabel(entity: SiteEntity): string {
  if (entity.site?.label?.trim()) return entity.site.label.trim();
  if (entity.kind === 'siteLine') {
    if (entity.purpose === 'trench') {
      const preset = (entity.site?.preset as SiteTrenchPreset | undefined) ?? 'general';
      return SITE_TRENCH_PRESET_LABELS[preset]?.short ?? 'Trench Excavation';
    }
    if (entity.purpose === 'retainingWall') {
      const preset =
        (entity.site?.preset as SiteRetainingWallPreset | undefined) ?? 'concrete_retaining_wall';
      return SITE_RETAINING_WALL_PRESET_LABELS[preset] ?? 'Retaining Wall';
    }
    if (entity.purpose === 'fence') {
      const preset = (entity.site?.preset as SiteFencePreset | undefined) ?? 'wood_privacy';
      return SITE_FENCE_PRESET_LABELS[preset] ?? 'Fencing';
    }
    if (entity.purpose === 'curb') {
      const preset = (entity.site?.preset as SiteCurbPreset | undefined) ?? 'poured_concrete_curb';
      return SITE_CURB_PRESET_LABELS[preset] ?? 'Curb & Edging';
    }
    if (entity.purpose === 'drainage') {
      const preset =
        (entity.site?.preset as SiteDrainagePreset | undefined) ?? 'french_drain_perforated';
      return SITE_DRAINAGE_PRESET_LABELS[preset] ?? 'Site Drainage';
    }
    if (entity.purpose === 'ledger' || entity.purpose === 'railing' || entity.purpose === 'open') {
      return SITE_DECK_EDGE_LABELS[entity.purpose];
    }
    return `Site Line (${entity.purpose})`;
  }
  if (entity.kind === 'siteCount') {
    return SITE_COUNT_PURPOSE_LABELS[entity.purpose] ?? `Site Feature (${entity.purpose})`;
  }
  if (entity.purpose === 'excavation') {
    const preset = (entity.site?.preset as SiteExcavationPreset | undefined) ?? 'bulk_basement';
    return SITE_EXCAVATION_PRESET_LABELS[preset] ?? 'Area Excavation';
  }
  if (entity.purpose === 'fill') {
    const preset = (entity.site?.preset as SiteFillPreset | undefined) ?? 'native_backfill';
    return SITE_FILL_PRESET_LABELS[preset] ?? 'Backfill / Fill';
  }
  if (entity.purpose === 'hardscape') {
    const preset = (entity.site?.preset as SiteHardscapePreset | undefined) ?? 'asphalt_driveway';
    return SITE_HARDSCAPE_PRESET_LABELS[preset] ?? 'Hardscape / Paving';
  }
  if (entity.purpose === 'landscape') {
    const preset = (entity.site?.preset as SiteLandscapePreset | undefined) ?? 'sod_seeded_lawn';
    return SITE_LANDSCAPE_PRESET_LABELS[preset] ?? 'Grading / Landscape';
  }
  if (entity.purpose === 'deck') {
    const preset = (entity.site?.preset as SiteDeckPreset | undefined) ?? 'pressure_treated_wood';
    return SITE_DECK_PRESET_LABELS[preset] ?? 'Site Deck';
  }
  return `Site Region (${entity.purpose})`;
}

/** Physical 2D footprint polygon for hit-testing and trench ribbon rendering. */
export function siteFootprint(entity: SiteEntity): Point[] | null {
  if (entity.kind === 'siteRegion') return entity.polygon;
  if (entity.kind === 'siteLine') {
    if (entity.widthFt && entity.widthFt > 0) {
      try {
        return orientedStripFootprint(entity.start, entity.end, entity.widthFt);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export interface SiteCommitResult {
  entities: SiteEntity[];
  selectedIds: string[];
}

export function commitSiteRegion(
  existing: readonly SiteEntity[],
  tool: SiteRegionTool,
  polygon: readonly Point[],
  options: SiteDraftOptions,
  createId: () => string,
  sourceReference?: string
): SiteCommitResult {
  if (tool === 'site_deck') {
    return commitSiteDeck(existing, polygon, options, createId, sourceReference);
  }

  const id = createId();
  const pts = polygon.map((p) => ({ x: p.x, y: p.y }));

  let entity: SiteEntity;
  if (tool === 'site_excavation') {
    const preset = options.excavationPreset;
    const depthFt =
      preset === 'topsoil_strip'
        ? options.excavationTopsoilStripDepthFt
        : options.excavationBulkDepthFt;
    entity = {
      id,
      physicalId: id,
      assemblyId: id,
      source: { reference: sourceReference ?? SITE_EXCAVATION_PRESET_LABELS[preset] },
      kind: 'siteRegion',
      purpose: 'excavation',
      polygon: pts,
      depthFt,
      elevationFt: null,
      scopeApplicability: { status: 'included' },
      site: {
        version: 1,
        preset,
      },
    };
  } else if (tool === 'site_fill') {
    const preset = options.fillPreset;
    entity = {
      id,
      physicalId: id,
      assemblyId: id,
      source: { reference: sourceReference ?? SITE_FILL_PRESET_LABELS[preset] },
      kind: 'siteRegion',
      purpose: 'fill',
      polygon: pts,
      depthFt: options.fillDepthFt,
      elevationFt: null,
      scopeApplicability: { status: 'included' },
      site: {
        version: 1,
        preset,
      },
    };
  } else if (tool === 'site_hardscape') {
    const preset = options.hardscapePreset;
    const depthFt =
      preset === 'concrete_driveway_walkway'
        ? options.hardscapeIncludeConcreteVolume
          ? options.hardscapeConcreteThicknessFt
          : null
        : preset === 'gravel_driveway'
          ? options.hardscapeGravelDepthFt
          : null;
    entity = {
      id,
      physicalId: id,
      assemblyId: id,
      source: { reference: sourceReference ?? SITE_HARDSCAPE_PRESET_LABELS[preset] },
      kind: 'siteRegion',
      purpose: 'hardscape',
      polygon: pts,
      depthFt,
      elevationFt: null,
      scopeApplicability: { status: 'included' },
      site: {
        version: 1,
        preset,
        ...(preset === 'concrete_driveway_walkway'
          ? { includeConcreteVolume: options.hardscapeIncludeConcreteVolume }
          : {}),
        ...(options.hardscapeIncludeSubBase
          ? {
              subBase: {
                enabled: true,
                material: options.hardscapeSubBaseMaterial,
                depthFt: options.hardscapeSubBaseDepthFt,
              },
            }
          : {}),
      },
    };
  } else {
    const preset = options.landscapePreset;
    entity = {
      id,
      physicalId: id,
      assemblyId: id,
      source: { reference: sourceReference ?? SITE_LANDSCAPE_PRESET_LABELS[preset] },
      kind: 'siteRegion',
      purpose: 'landscape',
      polygon: pts,
      depthFt: null,
      elevationFt: null,
      scopeApplicability: { status: 'included' },
      site: {
        version: 1,
        preset,
        ...(options.landscapeIncludeTopsoil
          ? {
              topsoilLayer: {
                enabled: true,
                depthFt: options.landscapeTopsoilDepthFt,
              },
            }
          : {}),
      },
    };
  }

  const next = [...existing, entity];
  validateSiteTopology(next);
  return { entities: next, selectedIds: [id] };
}

/**
 * Commit a Site Deck polygon and atomically generate explicit synchronized child
 * perimeter `siteLine` records (`parentId = deck.id`, defaulting to `purpose: 'open'`
 * per SYSTEM_BIBLE.md no-silent-assumptions contract).
 */
export function commitSiteDeck(
  existing: readonly SiteEntity[],
  polygon: readonly Point[],
  options: SiteDraftOptions,
  createId: () => string,
  sourceReference?: string
): SiteCommitResult {
  const deckId = createId();
  const preset = options.deckPreset;
  const pts = polygon.map((p) => ({ x: p.x, y: p.y }));
  const ref = sourceReference ?? SITE_DECK_PRESET_LABELS[preset];

  const deck: SiteEntity = {
    id: deckId,
    physicalId: deckId,
    assemblyId: deckId,
    source: { reference: ref },
    kind: 'siteRegion',
    purpose: 'deck',
    polygon: pts,
    depthFt: null,
    elevationFt: null,
    scopeApplicability: { status: 'included' },
    site: {
      version: 1,
      preset,
    },
  };

  const childEdges: SiteEntity[] = pts.map((start, idx) => {
    const end = pts[(idx + 1) % pts.length];
    const edgeId = createId();
    return {
      id: edgeId,
      physicalId: edgeId,
      assemblyId: deckId,
      source: { reference: `${ref} — Edge ${idx + 1}` },
      kind: 'siteLine',
      purpose: 'open',
      parentId: deckId,
      start: { x: start.x, y: start.y },
      end: { x: end.x, y: end.y },
      scopeApplicability: { status: 'included' },
      site: {
        version: 1,
        preset: 'deck_edge_open',
        deckEdgeIndex: idx,
      },
    };
  });

  const next = [...existing, deck, ...childEdges];
  validateSiteTopology(next);
  return { entities: next, selectedIds: [deckId] };
}

export function commitSiteTrench(
  existing: readonly SiteEntity[],
  start: Point,
  end: Point,
  options: SiteDraftOptions,
  createId: () => string,
  sourceReference?: string
): SiteCommitResult {
  const id = createId();
  const preset = options.trenchPreset;
  const isSloped = options.trenchDepthMode === 'sloped';
  const trench: SiteEntity = {
    id,
    physicalId: id,
    assemblyId: id,
    source: { reference: sourceReference ?? SITE_TRENCH_PRESET_LABELS[preset].short },
    kind: 'siteLine',
    purpose: 'trench',
    start: { x: start.x, y: start.y },
    end: { x: end.x, y: end.y },
    widthFt: options.trenchWidthFt,
    depthFt: isSloped ? (options.trenchDepthFt ?? options.trenchStartDepthFt) : options.trenchDepthFt,
    ...(isSloped
      ? {
          depthMode: 'sloped' as const,
          startDepthFt: options.trenchStartDepthFt,
          endDepthFt: options.trenchEndDepthFt,
        }
      : { depthMode: 'uniform' as const }),
    scopeApplicability: { status: 'included' },
    site: {
      version: 1,
      preset,
    },
  };
  const next = [...existing, trench];
  validateSiteTopology(next);
  return { entities: next, selectedIds: [id] };
}

export function commitSiteLinear(
  existing: readonly SiteEntity[],
  tool: SiteLinearTool,
  start: Point,
  end: Point,
  options: SiteDraftOptions,
  createId: () => string,
  sourceReference?: string
): SiteCommitResult {
  if (tool === 'site_trench') {
    return commitSiteTrench(existing, start, end, options, createId, sourceReference);
  }

  const id = createId();
  let entity: SiteEntity;

  if (tool === 'site_retaining_wall') {
    const preset = options.retainingWallPreset;
    entity = {
      id,
      physicalId: id,
      assemblyId: id,
      source: { reference: sourceReference ?? SITE_RETAINING_WALL_PRESET_LABELS[preset] },
      kind: 'siteLine',
      purpose: 'retainingWall',
      start: { x: start.x, y: start.y },
      end: { x: end.x, y: end.y },
      heightFt: options.retainingWallHeightFt,
      scopeApplicability: { status: 'included' },
      site: { version: 1, preset },
    };
  } else if (tool === 'site_fence') {
    const preset = options.fencePreset;
    entity = {
      id,
      physicalId: id,
      assemblyId: id,
      source: { reference: sourceReference ?? SITE_FENCE_PRESET_LABELS[preset] },
      kind: 'siteLine',
      purpose: 'fence',
      start: { x: start.x, y: start.y },
      end: { x: end.x, y: end.y },
      heightFt: options.fenceHeightFt,
      scopeApplicability: { status: 'included' },
      site: { version: 1, preset },
    };
  } else if (tool === 'site_curb') {
    const preset = options.curbPreset;
    entity = {
      id,
      physicalId: id,
      assemblyId: id,
      source: { reference: sourceReference ?? SITE_CURB_PRESET_LABELS[preset] },
      kind: 'siteLine',
      purpose: 'curb',
      start: { x: start.x, y: start.y },
      end: { x: end.x, y: end.y },
      scopeApplicability: { status: 'included' },
      site: { version: 1, preset },
    };
  } else {
    const preset = options.drainagePreset;
    entity = {
      id,
      physicalId: id,
      assemblyId: id,
      source: { reference: sourceReference ?? SITE_DRAINAGE_PRESET_LABELS[preset] },
      kind: 'siteLine',
      purpose: 'drainage',
      start: { x: start.x, y: start.y },
      end: { x: end.x, y: end.y },
      scopeApplicability: { status: 'included' },
      site: { version: 1, preset },
    };
  }

  const next = [...existing, entity];
  validateSiteTopology(next);
  return { entities: next, selectedIds: [id] };
}

export function commitSiteCount(
  existing: readonly SiteEntity[],
  point: Point,
  options: SiteDraftOptions,
  createId: () => string,
  sourceReference?: string
): SiteCommitResult {
  const id = createId();
  const purpose = options.countPurpose;
  const count = Math.max(1, Math.round(Number.isFinite(options.countQuantity) ? options.countQuantity : 1));
  const entity: SiteEntity = {
    id,
    physicalId: id,
    assemblyId: id,
    source: { reference: sourceReference ?? SITE_COUNT_PURPOSE_LABELS[purpose] },
    kind: 'siteCount',
    purpose,
    point: { x: point.x, y: point.y },
    count,
    scopeApplicability: { status: 'included' },
    site: {
      version: 1,
      preset: countPresetForPurpose(purpose),
    },
  };
  const next = [...existing, entity];
  validateSiteTopology(next);
  return { entities: next, selectedIds: [id] };
}

export function nextDeckEdgePurpose(current: SiteDeckEdgePurpose): SiteDeckEdgePurpose {
  if (current === 'open') return 'railing';
  if (current === 'railing') return 'ledger';
  return 'open';
}

export function setSiteDeckEdgePurpose(
  existing: readonly SiteEntity[],
  edgeId: string,
  nextPurpose: SiteDeckEdgePurpose
): SiteEntity[] {
  const next = existing.map((e) => {
    if (e.id !== edgeId || !isSiteDeckChildEdge(e)) return e;
    return {
      ...e,
      purpose: nextPurpose,
      site: {
        version: 1 as const,
        ...e.site,
        preset: deckEdgePresetForPurpose(nextPurpose),
      },
    };
  });
  validateSiteTopology(next);
  return next;
}

export function markOpenDeckEdgesAsRailing(
  existing: readonly SiteEntity[],
  deckIds: readonly string[]
): SiteEntity[] {
  const deckSet = new Set(deckIds);
  const next = existing.map((e) => {
    if (!isSiteDeckChildEdge(e) || !deckSet.has(e.parentId) || e.purpose !== 'open') return e;
    return {
      ...e,
      purpose: 'railing' as const,
      site: {
        version: 1 as const,
        ...e.site,
        preset: 'deck_railing' as const,
      },
    };
  });
  validateSiteTopology(next);
  return next;
}

export function updateSiteEntities(
  existing: readonly SiteEntity[],
  entityIds: readonly string[],
  updater: (entity: SiteEntity) => SiteEntity
): SiteEntity[] {
  const idSet = new Set(entityIds);
  const next = existing.map((e) => (idSet.has(e.id) ? updater(e) : e));
  validateSiteTopology(next);
  return next;
}

/**
 * Atomically delete selected Site entities.
 * Deleting a Deck cascades to all its child perimeter `siteLine` edges (`parentId === deck.id`).
 * Standalone deletion of a child deck edge without its parent Deck is blocked to preserve topology.
 */
export function deleteSiteSelection(
  existing: readonly SiteEntity[],
  selectedIds: readonly string[]
): SiteEntity[] {
  const requested = new Set(selectedIds);
  const toDelete = new Set<string>();

  for (const e of existing) {
    if (!requested.has(e.id)) continue;
    // Block standalone deletion of a child deck edge unless its parent Deck is also being deleted
    if (isSiteDeckChildEdge(e) && !requested.has(e.parentId)) continue;
    toDelete.add(e.id);
  }

  // Cascade parent Deck deletions to all child perimeter edges
  for (const e of existing) {
    if (isSiteDeckChildEdge(e) && toDelete.has(e.parentId)) {
      toDelete.add(e.id);
    }
  }

  const remaining = existing.filter((e) => !toDelete.has(e.id));
  validateSiteTopology(remaining);
  return remaining;
}

export type SiteEditResult =
  | {
      ok: true;
      entities: SiteEntity[];
      movedIds: Set<string>;
      selectionIds: string[];
    }
  | {
      ok: false;
      reason: string;
      previewEntities: SiteEntity[];
      movedIds: Set<string>;
      selectionIds: string[];
    };

/**
 * Expand a selection set with any child deck edges owned by selected Deck regions.
 */
export function expandSiteMovingIds(
  entities: readonly SiteEntity[],
  selectedIds: readonly string[]
): Set<string> {
  const moved = new Set(selectedIds.filter((id) => entities.some((e) => e.id === id)));
  for (const e of entities) {
    if (isSiteDeckChildEdge(e) && moved.has(e.parentId)) {
      moved.add(e.id);
    }
  }
  return moved;
}

/**
 * Atomically translate selected Site entities by `(dx, dy)` in canonical feet
 * for rigid Layer 2 `Select & Move` drags (`RigidDragMath.ts`).
 *
 * Deck synchronization invariant:
 * - Translating a Deck automatically translates all child `parentId === deck.id` edges.
 * - Standalone translation of a child deck edge without its parent Deck is rejected.
 */
export function translateSiteEntities(
  entities: readonly SiteEntity[],
  selectedIds: readonly string[],
  dx: number,
  dy: number
): SiteEditResult {
  const requestedIds = selectedIds.filter((id) => entities.some((e) => e.id === id));
  const requestedSet = new Set(requestedIds);

  // Reject standalone child deck edge drag
  for (const id of requestedIds) {
    const ent = entities.find((e) => e.id === id);
    if (ent && isSiteDeckChildEdge(ent) && !requestedSet.has(ent.parentId)) {
      return {
        ok: false,
        reason: 'Deck perimeter edges move with their parent deck. Select the deck to move.',
        previewEntities: [...entities],
        movedIds: new Set<string>(),
        selectionIds: requestedIds,
      };
    }
  }

  const movedIds = expandSiteMovingIds(entities, requestedIds);
  const selectionIds = requestedIds;

  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    return {
      ok: false,
      reason: 'Invalid translation offset.',
      previewEntities: [...entities],
      movedIds,
      selectionIds,
    };
  }
  if (movedIds.size === 0) {
    return {
      ok: false,
      reason: 'Select site geometry to move.',
      previewEntities: [...entities],
      movedIds,
      selectionIds,
    };
  }

  const shift = (p: Point): Point => ({ x: p.x + dx, y: p.y + dy });
  const next: SiteEntity[] = entities.map((e) => {
    if (!movedIds.has(e.id)) return e;
    if (e.kind === 'siteRegion') {
      return { ...e, polygon: e.polygon.map(shift) };
    }
    if (e.kind === 'siteLine') {
      return { ...e, start: shift(e.start), end: shift(e.end) };
    }
    return { ...e, point: shift(e.point) };
  });

  try {
    validateSiteTopology(next);
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : String(err),
      previewEntities: next,
      movedIds,
      selectionIds,
    };
  }

  return { ok: true, entities: next, movedIds, selectionIds };
}

/**
 * Directly drag a single corner vertex of a selected `siteRegion` polygon.
 * When dragging a Deck (`purpose: 'deck'`), atomically recomputes all child
 * perimeter `siteLine` edges while preserving every edge's classification (`ledger`/`railing`/`open`).
 * Rejects self-intersecting polygons, coincident vertices, or zero-area results.
 */
export function moveSiteRegionVertex(
  entities: readonly SiteEntity[],
  entityId: string,
  vertexIndex: number,
  nextPoint: Point
): SiteEditResult {
  const movedIds = new Set([entityId]);
  const selectionIds = [entityId];
  const target = entities.find((e) => e.id === entityId);

  if (
    !target ||
    target.kind !== 'siteRegion' ||
    vertexIndex < 0 ||
    vertexIndex >= target.polygon.length ||
    !Number.isFinite(nextPoint.x) ||
    !Number.isFinite(nextPoint.y)
  ) {
    return {
      ok: false,
      reason: 'Invalid site polygon vertex.',
      previewEntities: [...entities],
      movedIds,
      selectionIds,
    };
  }

  const oldPolygon = target.polygon;
  const nextPolygon = oldPolygon.map((pt, idx) =>
    idx === vertexIndex ? { x: nextPoint.x, y: nextPoint.y } : pt
  );
  const n = nextPolygon.length;

  const next: SiteEntity[] = entities.map((e) => {
    if (e.id === entityId && e.kind === 'siteRegion') {
      return { ...e, polygon: nextPolygon };
    }
    if (target.purpose === 'deck' && isSiteDeckChildEdge(e) && e.parentId === entityId) {
      const edgeIdx = resolveDeckEdgeIndex(e, oldPolygon);
      if (edgeIdx >= 0 && edgeIdx < n) {
        movedIds.add(e.id);
        return {
          ...e,
          start: { ...nextPolygon[edgeIdx] },
          end: { ...nextPolygon[(edgeIdx + 1) % n] },
          site: e.site
            ? { ...e.site, deckEdgeIndex: edgeIdx }
            : {
                version: 1 as const,
                preset: deckEdgePresetForPurpose(e.purpose),
                deckEdgeIndex: edgeIdx,
              },
        };
      }
    }
    return e;
  });

  try {
    validateSiteTopology(next);
  } catch {
    return {
      ok: false,
      reason: 'Polygon cannot self-intersect or collapse to zero area.',
      previewEntities: next,
      movedIds,
      selectionIds,
    };
  }

  return { ok: true, entities: next, movedIds, selectionIds };
}

/**
 * Directly drag the start or end handle of a selected standalone `siteLine`.
 * Explicitly blocks endpoint dragging on child Deck perimeter edges (`parentId` set).
 * Rejects collapsed zero-length segments.
 */
export function moveSiteLineEndpoint(
  entities: readonly SiteEntity[],
  entityId: string,
  endpoint: 'start' | 'end',
  nextPoint: Point
): SiteEditResult {
  const movedIds = new Set([entityId]);
  const selectionIds = [entityId];
  const target = entities.find((e) => e.id === entityId);

  if (
    !target ||
    target.kind !== 'siteLine' ||
    !Number.isFinite(nextPoint.x) ||
    !Number.isFinite(nextPoint.y)
  ) {
    return {
      ok: false,
      reason: 'Invalid site line endpoint.',
      previewEntities: [...entities],
      movedIds,
      selectionIds,
    };
  }

  if (isSiteDeckChildEdge(target)) {
    return {
      ok: false,
      reason: 'Reshape deck edges by dragging the parent deck corner vertices.',
      previewEntities: [...entities],
      movedIds: new Set<string>(),
      selectionIds,
    };
  }

  const nextStart = endpoint === 'start' ? { x: nextPoint.x, y: nextPoint.y } : target.start;
  const nextEnd = endpoint === 'end' ? { x: nextPoint.x, y: nextPoint.y } : target.end;
  const next: SiteEntity[] = entities.map((e) =>
    e.id === entityId && e.kind === 'siteLine'
      ? { ...e, start: nextStart, end: nextEnd }
      : e
  );

  if (Math.hypot(nextEnd.x - nextStart.x, nextEnd.y - nextStart.y) <= 1e-4) {
    return {
      ok: false,
      reason: 'Linear segment cannot collapse to zero length.',
      previewEntities: next,
      movedIds,
      selectionIds,
    };
  }

  try {
    validateSiteTopology(next);
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : String(err),
      previewEntities: next,
      movedIds,
      selectionIds,
    };
  }

  return { ok: true, entities: next, movedIds, selectionIds };
}

export function isSiteAreaTool(tool: ActiveTool): tool is SiteRegionTool {
  return (
    tool === 'site_excavation' ||
    tool === 'site_fill' ||
    tool === 'site_hardscape' ||
    tool === 'site_landscape' ||
    tool === 'site_deck'
  );
}
