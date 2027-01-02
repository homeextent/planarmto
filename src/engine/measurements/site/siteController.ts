/**
 * SITE-C1D-A & SITE-C1D-B — Direct-Commit Site Workspace Controller.
 *
 * Pure immutable operations for creating, updating, deleting, rigidly translating,
 * and directly reshaping (`siteRegion` vertices / `siteLine` endpoints) Site Phase 1
 * & Phase 2 entities with strict Deck parent-child edge synchronization and full
 * `validateSiteTopology` validation.
 */

import type { ActiveTool } from '../../../types';
import {
  getSiteLinePoints,
  type Point,
  type SiteCountPreset,
  type SiteCurbPreset,
  type SiteDeckEdgePreset,
  type SiteDeckFramingSpec,
  type SiteDeckPreset,
  type SiteDrainagePreset,
  type SiteEntity,
  type SiteExcavationPreset,
  type SiteFencePreset,
  type SiteFillPreset,
  type SiteHardscapePreset,
  type SiteLandscapePreset,
  type SiteRetainingWallPreset,
  type SiteSubBaseMaterial,
  type SiteTrenchDepthMode,
  type SiteTrenchPreset,
} from '../measurementTypes';
import { orientedStripFootprint } from '../foundationGeometry';
import { simplePolygon } from '../roofMeasurements';
import {
  DEFAULT_SITE_DECK_FRAMING,
  SITE_COUNT_PURPOSE_LABELS,
  SITE_CURB_PRESET_LABELS,
  SITE_DECK_EDGE_LABELS,
  SITE_DECK_GUARDRAIL_THRESHOLD_FT,
  SITE_DECK_PRESET_LABELS,
  computeDeckFramingGeometry,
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
  trenchPreset: 'general',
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

/**
 * Build a single continuous, non-overlapping mitered ribbon polygon for a polyline
 * of physical width `widthFt`.
 *
 * Returns `null` (signalling the renderer to use its single-pass round-join Canvas
 * stroke fallback) for:
 * - Closed loops (`points[0]` coincident with `points[last]`)
 * - Sharp hairpins / reversals (`dot < -0.5`, turn angle > 120°)
 * - Short legs where inner miter offsets invert relative to segment direction
 * - Self-intersecting offset ribbons
 *
 * Straight-through collinear intermediate points (`180°` interior angle, `dot > 1 - 1e-6`)
 * are offset cleanly without miter division artifacts.
 */
export function buildPolylineRibbonPolygon(
  points: readonly Point[],
  widthFt: number
): Point[] | null {
  if (points.length < 2 || !Number.isFinite(widthFt) || widthFt <= 1e-6) return null;
  if (points.length === 2) {
    try {
      return orientedStripFootprint(points[0], points[1], widthFt);
    } catch {
      return null;
    }
  }

  const n = points.length;
  // Delegate closed-loop runs to single-pass Canvas stroke to avoid butt-seam overlap at P0===Plast
  if (Math.hypot(points[0].x - points[n - 1].x, points[0].y - points[n - 1].y) <= 1e-4) {
    return null;
  }

  const h = widthFt / 2;
  const segCount = n - 1;
  const tangents: Point[] = [];
  const normals: Point[] = [];

  for (let k = 0; k < segCount; k++) {
    const dx = points[k + 1].x - points[k].x;
    const dy = points[k + 1].y - points[k].y;
    const len = Math.hypot(dx, dy);
    if (!Number.isFinite(len) || len <= 1e-6) return null;
    const ux = dx / len;
    const uy = dy / len;
    tangents.push({ x: ux, y: uy });
    normals.push({ x: -uy, y: ux });
  }

  const leftChain: Point[] = [];
  const rightChain: Point[] = [];

  // Start butt cap
  leftChain.push({
    x: points[0].x + normals[0].x * h,
    y: points[0].y + normals[0].y * h,
  });
  rightChain.push({
    x: points[0].x - normals[0].x * h,
    y: points[0].y - normals[0].y * h,
  });

  // Interior vertices
  for (let i = 1; i < n - 1; i++) {
    const uPrev = tangents[i - 1];
    const uNext = tangents[i];
    const nPrev = normals[i - 1];
    const nNext = normals[i];
    const dot = uPrev.x * uNext.x + uPrev.y * uNext.y;

    if (dot > 1 - 1e-6) {
      // Straight-through collinear intermediate point (180° interior angle)
      leftChain.push({
        x: points[i].x + nPrev.x * h,
        y: points[i].y + nPrev.y * h,
      });
      rightChain.push({
        x: points[i].x - nPrev.x * h,
        y: points[i].y - nPrev.y * h,
      });
      continue;
    }

    // Reject sharp hairpins / 180° reversals -> single-pass round-join Canvas stroke fallback
    if (dot < -0.5) {
      return null;
    }

    const denom = 1 + (nPrev.x * nNext.x + nPrev.y * nNext.y);
    if (!Number.isFinite(denom) || denom <= 0.45) {
      return null;
    }
    const mx = nPrev.x + nNext.x;
    const my = nPrev.y + nNext.y;
    const scale = h / denom;
    const lx = points[i].x + mx * scale;
    const ly = points[i].y + my * scale;
    const rx = points[i].x - mx * scale;
    const ry = points[i].y - my * scale;
    if (!Number.isFinite(lx) || !Number.isFinite(ly) || !Number.isFinite(rx) || !Number.isFinite(ry)) {
      return null;
    }
    leftChain.push({ x: lx, y: ly });
    rightChain.push({ x: rx, y: ry });
  }

  // End butt cap
  const lastN = normals[segCount - 1];
  leftChain.push({
    x: points[n - 1].x + lastN.x * h,
    y: points[n - 1].y + lastN.y * h,
  });
  rightChain.push({
    x: points[n - 1].x - lastN.x * h,
    y: points[n - 1].y - lastN.y * h,
  });

  // Guard against short-leg inner miter inversion
  for (let k = 0; k < segCount; k++) {
    const u = tangents[k];
    const lDot = (leftChain[k + 1].x - leftChain[k].x) * u.x + (leftChain[k + 1].y - leftChain[k].y) * u.y;
    const rDot = (rightChain[k + 1].x - rightChain[k].x) * u.x + (rightChain[k + 1].y - rightChain[k].y) * u.y;
    if (lDot <= 1e-4 || rDot <= 1e-4) {
      return null;
    }
  }

  const polygon = [...leftChain, ...rightChain.reverse()];
  return simplePolygon(polygon) ? polygon : null;
}

/** Physical 2D footprint polygon for hit-testing and trench ribbon rendering. */
export function siteFootprint(entity: SiteEntity): Point[] | null {
  if (entity.kind === 'siteRegion') return entity.polygon;
  if (entity.kind === 'siteLine') {
    if (entity.widthFt && entity.widthFt > 0) {
      return buildPolylineRibbonPolygon(getSiteLinePoints(entity), entity.widthFt);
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

/**
 * Commit a continuous standalone Site linear run (`siteLine`) from 2 or more ordered vertices.
 * Populates `start = pts[0]`, `end = pts[pts.length - 1]`, and additive `points` for multi-bend runs (`pts.length > 2`).
 */
export function commitSitePolyline(
  existing: readonly SiteEntity[],
  tool: SiteLinearTool,
  points: readonly Point[],
  options: SiteDraftOptions,
  createId: () => string,
  sourceReference?: string
): SiteCommitResult {
  if (points.length < 2) {
    throw new Error('Site linear run requires at least 2 distinct points.');
  }
  const pts = points.map((p) => ({ x: p.x, y: p.y }));
  const start = { ...pts[0] };
  const end = { ...pts[pts.length - 1] };
  const polyField = pts.length > 2 ? { points: pts } : {};
  const id = createId();

  let entity: SiteEntity;
  if (tool === 'site_trench') {
    const preset = options.trenchPreset;
    const isSloped = options.trenchDepthMode === 'sloped';
    entity = {
      id,
      physicalId: id,
      assemblyId: id,
      source: { reference: sourceReference ?? SITE_TRENCH_PRESET_LABELS[preset].short },
      kind: 'siteLine',
      purpose: 'trench',
      start,
      end,
      ...polyField,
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
  } else if (tool === 'site_retaining_wall') {
    const preset = options.retainingWallPreset;
    entity = {
      id,
      physicalId: id,
      assemblyId: id,
      source: { reference: sourceReference ?? SITE_RETAINING_WALL_PRESET_LABELS[preset] },
      kind: 'siteLine',
      purpose: 'retainingWall',
      start,
      end,
      ...polyField,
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
      start,
      end,
      ...polyField,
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
      start,
      end,
      ...polyField,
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
      start,
      end,
      ...polyField,
      scopeApplicability: { status: 'included' },
      site: { version: 1, preset },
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
  return commitSitePolyline(existing, 'site_trench', [start, end], options, createId, sourceReference);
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
  return commitSitePolyline(existing, tool, [start, end], options, createId, sourceReference);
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

export interface UpdateSiteDeckFramingResult {
  entities: SiteEntity[];
  guardrailFlippedCount: number;
}

/**
 * Atomically update `SiteDeckFramingSpec` on the target deck(s), maintaining:
 * 1. `postHeightAuto` synchronization (`heightAboveGroundFt` -> `postHeightFt` while auto,
 *    switching to manual override on explicit `postHeightFt` edit, 1-click reset when
 *    `patch.postHeightAuto === true`). Legacy PR #86 decks (`postHeightAuto === undefined`)
 *    are treated as `false` so existing manual `postHeightFt` values are never overwritten.
 * 2. One-shot jurisdiction-neutral guardrail auto-flip (`guardrailAutoApplied` latch):
 *    when `heightAboveGroundFt` crosses `>= 24"` (`2'-0"`) from below/unset, currently
 *    `'open'` child perimeter edges flip once to `'railing'` in the same atomic transaction
 *    (never touching `'ledger'` edges), so a single Undo reverts both and manual edits back
 *    to `'open'` are permanently respected afterward.
 */
export function updateSiteDeckFraming(
  existing: readonly SiteEntity[],
  deckIds: readonly string[],
  patch: Partial<SiteDeckFramingSpec>
): UpdateSiteDeckFramingResult {
  const deckSet = new Set(deckIds);
  const autoFlipDeckIds = new Set<string>();

  const updatedDecks = existing.map((ent) => {
    if (ent.kind !== 'siteRegion' || ent.purpose !== 'deck' || !deckSet.has(ent.id)) {
      return ent;
    }

    const existingFraming = ent.site?.deckFraming;
    const base: SiteDeckFramingSpec = existingFraming ?? {
      ...DEFAULT_SITE_DECK_FRAMING,
      includeFraming: true,
    };
    const baseAuto = existingFraming ? existingFraming.postHeightAuto === true : true;

    const merged: SiteDeckFramingSpec = {
      ...base,
      ...patch,
    };

    if ('postHeightFt' in patch && patch.postHeightAuto !== true) {
      merged.postHeightAuto = false;
    } else if (patch.postHeightAuto === true) {
      merged.postHeightAuto = true;
      merged.postHeightFt = merged.heightAboveGroundFt ?? null;
    } else if ('heightAboveGroundFt' in patch && baseAuto) {
      merged.postHeightAuto = true;
      merged.postHeightFt = merged.heightAboveGroundFt ?? null;
    }

    if ('beamLineCount' in patch && patch.beamLineCountAuto !== true) {
      merged.beamLineCountAuto = false;
    } else if (patch.beamLineCountAuto === true || !existingFraming) {
      merged.beamLineCountAuto = true;
      merged.beamLineCount = computeDeckFramingGeometry(ent, existing, {
        ...merged,
        beamLineCountAuto: true,
      }).autoBeamLineCount;
    }

    if ('heightAboveGroundFt' in patch && merged.includeFraming) {
      const prevHeight = base.heightAboveGroundFt ?? null;
      const nextHeight = merged.heightAboveGroundFt ?? null;
      const crossedThreshold =
        !base.guardrailAutoApplied &&
        (prevHeight === null || prevHeight < SITE_DECK_GUARDRAIL_THRESHOLD_FT - 1e-9) &&
        nextHeight !== null &&
        nextHeight >= SITE_DECK_GUARDRAIL_THRESHOLD_FT - 1e-9;
      if (crossedThreshold) {
        autoFlipDeckIds.add(ent.id);
        merged.guardrailAutoApplied = true;
      }
    }

    return {
      ...ent,
      site: {
        version: 1 as const,
        preset: (ent.site?.preset as SiteDeckPreset | undefined) ?? 'pressure_treated_wood',
        ...ent.site,
        deckFraming: merged,
      },
    };
  });

  let guardrailFlippedCount = 0;
  const next =
    autoFlipDeckIds.size === 0
      ? updatedDecks
      : updatedDecks.map((ent) => {
          if (!isSiteDeckChildEdge(ent) || !autoFlipDeckIds.has(ent.parentId) || ent.purpose !== 'open') {
            return ent;
          }
          guardrailFlippedCount += 1;
          return {
            ...ent,
            purpose: 'railing' as const,
            site: {
              version: 1 as const,
              ...ent.site,
              preset: 'deck_railing' as const,
            },
          };
        });

  validateSiteTopology(next);
  return { entities: next, guardrailFlippedCount };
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
      return {
        ...e,
        start: shift(e.start),
        end: shift(e.end),
        ...(e.points ? { points: e.points.map(shift) } : {}),
      };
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
 * Directly drag any vertex (`points[0..n-1]`, start, end, or intermediate bend) of a
 * selected standalone `siteLine`. Explicitly blocks dragging on child Deck perimeter
 * edges (`parentId` set). Keeps `start` / `end` synchronized and rejects degenerate
 * zero-length adjacent segments.
 */
export function moveSiteLineVertex(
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
    target.kind !== 'siteLine' ||
    !Number.isFinite(nextPoint.x) ||
    !Number.isFinite(nextPoint.y)
  ) {
    return {
      ok: false,
      reason: 'Invalid site line vertex.',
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

  const oldPoints = getSiteLinePoints(target);
  if (!Number.isInteger(vertexIndex) || vertexIndex < 0 || vertexIndex >= oldPoints.length) {
    return {
      ok: false,
      reason: 'Invalid site line vertex index.',
      previewEntities: [...entities],
      movedIds,
      selectionIds,
    };
  }

  const nextPoints = oldPoints.map((pt, idx) =>
    idx === vertexIndex ? { x: nextPoint.x, y: nextPoint.y } : { x: pt.x, y: pt.y }
  );
  const nextStart = { ...nextPoints[0] };
  const nextEnd = { ...nextPoints[nextPoints.length - 1] };
  const preservePoints = nextPoints.length > 2 || target.points !== undefined;

  const next: SiteEntity[] = entities.map((e) =>
    e.id === entityId && e.kind === 'siteLine'
      ? {
          ...e,
          start: nextStart,
          end: nextEnd,
          ...(preservePoints ? { points: nextPoints } : {}),
        }
      : e
  );

  // Reject collapsing either segment adjacent to the moved vertex
  if (
    vertexIndex > 0 &&
    Math.hypot(
      nextPoints[vertexIndex].x - nextPoints[vertexIndex - 1].x,
      nextPoints[vertexIndex].y - nextPoints[vertexIndex - 1].y
    ) <= 1e-4
  ) {
    return {
      ok: false,
      reason: 'Linear segment cannot collapse to zero length.',
      previewEntities: next,
      movedIds,
      selectionIds,
    };
  }
  if (
    vertexIndex < nextPoints.length - 1 &&
    Math.hypot(
      nextPoints[vertexIndex + 1].x - nextPoints[vertexIndex].x,
      nextPoints[vertexIndex + 1].y - nextPoints[vertexIndex].y
    ) <= 1e-4
  ) {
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

/**
 * Directly drag the start or end handle of a selected standalone `siteLine`.
 * Thin wrapper over `moveSiteLineVertex` preserved for 2-point caller compatibility.
 */
export function moveSiteLineEndpoint(
  entities: readonly SiteEntity[],
  entityId: string,
  endpoint: 'start' | 'end',
  nextPoint: Point
): SiteEditResult {
  const target = entities.find((e) => e.id === entityId);
  if (!target || target.kind !== 'siteLine') {
    return moveSiteLineVertex(entities, entityId, 0, nextPoint);
  }
  const pts = getSiteLinePoints(target);
  const idx = endpoint === 'start' ? 0 : pts.length - 1;
  return moveSiteLineVertex(entities, entityId, idx, nextPoint);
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
