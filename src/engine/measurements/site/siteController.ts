/**
 * SITE-C1D-A — Direct-Commit Site Workspace Controller.
 *
 * Pure immutable operations for creating, updating, deleting, rigidly translating,
 * and directly reshaping (`siteRegion` vertices / `siteLine` endpoints) Site Phase 1
 * entities with full `validateSiteTopology` validation.
 */

import type { ActiveTool } from '../../../types';
import type {
  Point,
  SiteEntity,
  SiteExcavationPreset,
  SiteFillPreset,
  SiteHardscapePreset,
  SiteLandscapePreset,
  SiteSubBaseMaterial,
  SiteTrenchPreset,
} from '../measurementTypes';
import { orientedStripFootprint } from '../foundationGeometry';
import {
  SITE_EXCAVATION_PRESET_LABELS,
  SITE_FILL_PRESET_LABELS,
  SITE_HARDSCAPE_PRESET_LABELS,
  SITE_LANDSCAPE_PRESET_LABELS,
  SITE_TRENCH_PRESET_LABELS,
  validateSiteTopology,
} from './siteMeasurements';

export type SiteRegionTool =
  | 'site_excavation'
  | 'site_fill'
  | 'site_hardscape'
  | 'site_landscape';

export interface SiteDraftOptions {
  // Area Excavation
  excavationPreset: SiteExcavationPreset;
  excavationBulkDepthFt: number | null;
  excavationTopsoilStripDepthFt: number | null;
  // Trench Excavation
  trenchPreset: SiteTrenchPreset;
  trenchWidthFt: number | null;
  trenchDepthFt: number | null;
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
}

export const DEFAULT_SITE_DRAFT_OPTIONS: SiteDraftOptions = {
  excavationPreset: 'bulk_basement',
  excavationBulkDepthFt: 6,
  excavationTopsoilStripDepthFt: 6 / 12, // 6" shallow section
  trenchPreset: 'water',
  trenchWidthFt: 3,
  trenchDepthFt: 4,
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
};

/**
 * `UWS-DRF-02`: Shallow section thicknesses display/edit in inches (`in`) in Imperial
 * and millimetres (`mm`) in Metric; deep earthwork dimensions display/edit in `ft` / `m`.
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
    return `Site Line (${entity.purpose})`;
  }
  if (entity.kind === 'siteCount') {
    return `Site Count (${entity.purpose})`;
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
    depthFt: options.trenchDepthFt,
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

export function deleteSiteSelection(
  existing: readonly SiteEntity[],
  selectedIds: readonly string[]
): SiteEntity[] {
  const toDelete = new Set(selectedIds);
  return existing.filter((e) => !toDelete.has(e.id));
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
 * Atomically translate selected Site entities by `(dx, dy)` in canonical feet
 * for rigid Layer 2 `Select & Move` drags (`RigidDragMath.ts`).
 */
export function translateSiteEntities(
  entities: readonly SiteEntity[],
  selectedIds: readonly string[],
  dx: number,
  dy: number
): SiteEditResult {
  const movedIds = new Set(
    selectedIds.filter((id) => entities.some((e) => e.id === id))
  );
  const selectionIds = [...movedIds];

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

  const nextPolygon = target.polygon.map((pt, idx) =>
    idx === vertexIndex ? { x: nextPoint.x, y: nextPoint.y } : pt
  );
  const next: SiteEntity[] = entities.map((e) =>
    e.id === entityId && e.kind === 'siteRegion' ? { ...e, polygon: nextPolygon } : e
  );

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
 * Directly drag the start or end handle of a selected `siteLine` trench.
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
      reason: 'Trench run cannot collapse to zero length.',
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
    tool === 'site_landscape'
  );
}
