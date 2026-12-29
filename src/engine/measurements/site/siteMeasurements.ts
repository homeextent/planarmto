/**
 * SITE-C1D-A & SITE-C1D-B — Authoritative Site Workspace Measurement Engine.
 *
 * Pure full-precision measurement solver for Site Phase 1 & Phase 2 entities:
 * Phase 1 (SITE-C1D-A):
 * - Area Excavation (`siteRegion`, `purpose: 'excavation'`): Bulk / Basement (`CY`), Topsoil Strip (`CY` + `SF` reference)
 * - Trench Excavation (`siteLine`, `purpose: 'trench'`): Uniform OR optional Sloped (Start → End) trapezoidal prism (`CY` + `LF`)
 * - Backfill & Site Granular / Fill (`siteRegion`, `purpose: 'fill'`): Native Backfill, Imported Structural Fill, Granular A/B, 3/4" Clear Stone, Topsoil (`CY`)
 * - Hardscape & Paving (`siteRegion`, `purpose: 'hardscape'`): Asphalt (`SF`), Concrete (`SF` + opt-in `CY`), Pavers (`SF`), Gravel (`CY` + `SF` reference), plus opt-in derived Sub-Base Granular (`CY`)
 * - Grading / Landscape (`siteRegion`, `purpose: 'landscape'`): Sod/Seeded Lawn (`SF`), Mulch/Planting Bed (`SF`), plus opt-in derived Topsoil (`CY`)
 *
 * Phase 2 (SITE-C1D-B):
 * - Retaining Walls (`siteLine`, `purpose: 'retainingWall'`): Face Area (`SF` = length × height; missing height → `unquantified`) + Linear Run (`LF` informational reference)
 * - Fencing (`siteLine`, `purpose: 'fence'`): Linear Run (`LF`, optional `heightFt` surfaced in geometry/attributes without blocking `LF`)
 * - Curbs & Edging (`siteLine`, `purpose: 'curb'`): Linear Run (`LF`)
 * - Site Drainage & Swales (`siteLine`, `purpose: 'drainage'`): Linear Run (`LF`)
 * - Site Point Features (`siteCount`, `purpose: 'catchBasin' | 'post' | 'bollard'`): Count (`EA`)
 * - Site Decks (`siteRegion`, `purpose: 'deck'`) + Synchronized Perimeter Edges (`siteLine`, `parentId`, `purpose: 'ledger' | 'railing' | 'open'`): Deck Area (`SF`), Ledger (`LF`), Railing (`LF`), Open (no material emitted)
 *
 * Guarantees:
 * - Canonical feet & Float64 precision internally; rounding strictly at presentation boundaries.
 * - Missing depth/width/height emits `status: 'unquantified'` — never `0`.
 * - Excluded entities (including child edges of excluded Decks) retain geometry and emit zero quantities.
 */

import {
  getSiteLinePoints,
  validateContributionSet,
  validateSpecialistEntities,
  type Point,
  type QuantityContribution,
  type QuantityUnit,
  type SiteCurbPreset,
  type SiteDeckPreset,
  type SiteDrainagePreset,
  type SiteEntity,
  type SiteExcavationPreset,
  type SiteFencePreset,
  type SiteFillPreset,
  type SiteHardscapePreset,
  type SiteLandscapePreset,
  type SiteRetainingWallPreset,
  type SiteTrenchPreset,
} from '../measurementTypes';
import { projectedArea, simplePolygon } from '../roofMeasurements';

export type SiteScopeDiagnostic = {
  elementId: string;
  physicalId: string;
  assemblyId: string;
  status: 'included' | 'excluded' | 'pending' | 'legacy';
  reason?: string;
};

export interface SiteMeasurementResult {
  rows: QuantityContribution[];
  warnings: string[];
  scopeDiagnostics: SiteScopeDiagnostic[];
}

export const SITE_EXCAVATION_PRESET_LABELS: Record<SiteExcavationPreset, string> = {
  bulk_basement: 'Bulk / Basement Excavation',
  topsoil_strip: 'Topsoil Strip Excavation',
};

export const SITE_TRENCH_PRESET_LABELS: Record<
  SiteTrenchPreset,
  { volume: string; length: string; short: string }
> = {
  water: {
    short: 'Utility / Service Trench — Water',
    volume: 'Utility Trench Excavation — Water',
    length: 'Utility Trench Run — Water',
  },
  sanitary_storm: {
    short: 'Utility / Service Trench — Sanitary / Storm',
    volume: 'Utility Trench Excavation — Sanitary / Storm',
    length: 'Utility Trench Run — Sanitary / Storm',
  },
  hydro_gas: {
    short: 'Utility / Service Trench — Hydro / Gas',
    volume: 'Utility Trench Excavation — Hydro / Gas',
    length: 'Utility Trench Run — Hydro / Gas',
  },
  general: {
    short: 'General Trench',
    volume: 'General Trench Excavation',
    length: 'General Trench Run',
  },
};

export const SITE_FILL_PRESET_LABELS: Record<SiteFillPreset, string> = {
  native_backfill: 'Native Backfill',
  imported_structural_fill: 'Imported Structural Fill',
  granular_a: "Granular 'A' Base Aggregate",
  granular_b: "Granular 'B' Sub-Base Aggregate",
  clear_stone_3_4: '3/4" Clear Crushed Stone (Site)',
  topsoil: 'Screened Topsoil',
};

export const SITE_HARDSCAPE_PRESET_LABELS: Record<SiteHardscapePreset, string> = {
  asphalt_driveway: 'Asphalt Driveway Paving',
  concrete_driveway_walkway: 'Poured Concrete Driveway / Walkway',
  interlock_pavers: 'Interlock Concrete Pavers',
  gravel_driveway: 'Gravel Driveway',
};

export const SITE_LANDSCAPE_PRESET_LABELS: Record<SiteLandscapePreset, string> = {
  sod_seeded_lawn: 'Sod / Seeded Lawn',
  mulch_planting_bed: 'Mulch / Planting Bed',
};

export const SITE_RETAINING_WALL_PRESET_LABELS: Record<SiteRetainingWallPreset, string> = {
  concrete_retaining_wall: 'Concrete Retaining Wall',
  interlock_block_retaining_wall: 'Interlock / Segmental Block Retaining Wall',
  timber_armour_stone_retaining_wall: 'Timber / Armour Stone Retaining Wall',
};

export const SITE_FENCE_PRESET_LABELS: Record<SiteFencePreset, string> = {
  wood_privacy: 'Wood Privacy Fence',
  chain_link: 'Chain-Link Fence',
  ornamental_aluminum: 'Ornamental / Aluminum Fence',
  vinyl_fence: 'Vinyl Fence',
};

export const SITE_CURB_PRESET_LABELS: Record<SiteCurbPreset, string> = {
  poured_concrete_curb: 'Poured Concrete Curb',
  landscape_interlock_edging: 'Landscape / Interlock Edging',
};

export const SITE_DRAINAGE_PRESET_LABELS: Record<SiteDrainagePreset, string> = {
  french_drain_perforated: 'French Drain / Perforated Pipe',
  solid_storm_downspout: 'Solid Storm / Downspout Pipe',
  graded_drainage_swale: 'Graded Drainage Swale',
};

export type SiteCountPurpose = Extract<SiteEntity, { kind: 'siteCount' }>['purpose'];

export const SITE_COUNT_PURPOSE_LABELS: Record<SiteCountPurpose, string> = {
  catchBasin: 'Catch Basin / Yard Drain',
  post: 'Fence / Gate / Site Post',
  bollard: 'Bollard',
};

export const SITE_DECK_PRESET_LABELS: Record<SiteDeckPreset, string> = {
  pressure_treated_wood: 'Pressure-Treated Wood Deck',
  composite_pvc: 'Composite / PVC Decking',
  cedar_deck: 'Cedar Deck',
};

export type SiteDeckEdgePurpose = 'open' | 'railing' | 'ledger';

export const SITE_DECK_EDGE_LABELS: Record<SiteDeckEdgePurpose, string> = {
  open: 'Open Edge (No Railing)',
  railing: 'Guardrail / Railing',
  ledger: 'Ledger (House Attachment)',
};

export const SITE_CODE_SPECIFICATIONS: Record<string, string> = {
  // Phase 1 (SITE-C1D-A)
  'site.excavation.bulk.cy': 'Bulk / Basement Excavation',
  'site.excavation.topsoil_strip.cy': 'Topsoil Strip Excavation',
  'site.excavation.topsoil_strip.sf': 'Topsoil Strip Surface Area (Reference)',
  'site.trench.water.cy': 'Utility Trench Excavation — Water',
  'site.trench.water.lf': 'Utility Trench Run — Water',
  'site.trench.sanitary_storm.cy': 'Utility Trench Excavation — Sanitary / Storm',
  'site.trench.sanitary_storm.lf': 'Utility Trench Run — Sanitary / Storm',
  'site.trench.hydro_gas.cy': 'Utility Trench Excavation — Hydro / Gas',
  'site.trench.hydro_gas.lf': 'Utility Trench Run — Hydro / Gas',
  'site.trench.general.cy': 'General Trench Excavation',
  'site.trench.general.lf': 'General Trench Run',
  'site.fill.native_backfill.cy': 'Native Backfill',
  'site.fill.imported_structural_fill.cy': 'Imported Structural Fill',
  'site.fill.granular_a.cy': "Granular 'A' Base Aggregate",
  'site.fill.granular_b.cy': "Granular 'B' Sub-Base Aggregate",
  'site.fill.clear_stone_3_4.cy': '3/4" Clear Crushed Stone (Site)',
  'site.fill.topsoil.cy': 'Screened Topsoil',
  'site.hardscape.asphalt.sf': 'Asphalt Driveway Paving',
  'site.hardscape.concrete.sf': 'Poured Concrete Driveway / Walkway (Area)',
  'site.hardscape.concrete.cy': 'Poured Concrete Driveway / Walkway (Volume)',
  'site.hardscape.pavers.sf': 'Interlock Concrete Pavers',
  'site.hardscape.gravel.sf': 'Gravel Driveway Surface Area (Reference)',
  'site.hardscape.gravel.cy': 'Gravel Driveway Aggregate',
  'site.subbase.granular_a.cy': "Granular 'A' Base Aggregate",
  'site.subbase.granular_b.cy': "Granular 'B' Sub-Base Aggregate",
  'site.landscape.lawn.sf': 'Sod / Seeded Lawn',
  'site.landscape.mulch.sf': 'Mulch / Planting Bed',
  'site.landscape.topsoil.cy': 'Screened Topsoil',

  // Phase 2 (SITE-C1D-B)
  'site.retaining_wall.concrete.sf': 'Concrete Retaining Wall (Face Area)',
  'site.retaining_wall.interlock_block.sf': 'Interlock / Segmental Block Retaining Wall (Face Area)',
  'site.retaining_wall.timber_armour_stone.sf': 'Timber / Armour Stone Retaining Wall (Face Area)',
  'site.retaining_wall.concrete.lf': 'Concrete Retaining Wall Run (Reference)',
  'site.retaining_wall.interlock_block.lf': 'Interlock / Segmental Block Retaining Wall Run (Reference)',
  'site.retaining_wall.timber_armour_stone.lf': 'Timber / Armour Stone Retaining Wall Run (Reference)',
  'site.fence.wood_privacy.lf': 'Wood Privacy Fence',
  'site.fence.chain_link.lf': 'Chain-Link Fence',
  'site.fence.ornamental_aluminum.lf': 'Ornamental / Aluminum Fence',
  'site.fence.vinyl.lf': 'Vinyl Fence',
  'site.curb.concrete.lf': 'Poured Concrete Curb',
  'site.curb.landscape_edging.lf': 'Landscape / Interlock Edging',
  'site.drainage.french_drain.lf': 'French Drain / Perforated Pipe',
  'site.drainage.solid_storm.lf': 'Solid Storm / Downspout Pipe',
  'site.drainage.graded_swale.lf': 'Graded Drainage Swale',
  'site.count.catch_basin.ea': 'Catch Basin / Yard Drain',
  'site.count.post.ea': 'Fence / Gate / Site Post',
  'site.count.bollard.ea': 'Bollard',
  'site.deck.pressure_treated.sf': 'Pressure-Treated Wood Deck',
  'site.deck.composite_pvc.sf': 'Composite / PVC Decking',
  'site.deck.cedar.sf': 'Cedar Deck',
  'site.deck.ledger.lf': 'Deck Ledger (House Attachment)',
  'site.deck.railing.lf': 'Deck Guardrail / Railing',
};

const SITE_INFORMATIONAL_CODES = new Set<string>([
  'site.excavation.topsoil_strip.sf',
  'site.hardscape.gravel.sf',
  'site.retaining_wall.concrete.lf',
  'site.retaining_wall.interlock_block.lf',
  'site.retaining_wall.timber_armour_stone.lf',
]);

export function isSiteInformationalCode(code: string): boolean {
  return SITE_INFORMATIONAL_CODES.has(code);
}

const DECK_EDGE_PURPOSES = new Set(['ledger', 'railing', 'open']);
const DECK_EDGE_EPS = 1e-4;

function pointsClose(a: Point, b: Point): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) <= DECK_EDGE_EPS;
}

function edgeMatchesPolygonSegment(
  start: Point,
  end: Point,
  a: Point,
  b: Point
): boolean {
  return (
    (pointsClose(start, a) && pointsClose(end, b)) ||
    (pointsClose(start, b) && pointsClose(end, a))
  );
}

export function siteLineLength(
  line: Pick<Extract<SiteEntity, { kind: 'siteLine' }>, 'start' | 'end' | 'points'>
): number {
  const pts = getSiteLinePoints(line);
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
  }
  return total;
}

export function validateSiteTopology(entities: SiteEntity[]): void {
  validateSpecialistEntities('site', entities);
  const byId = new Map(entities.map((e) => [e.id, e]));
  const seenDeckEdgeIndices = new Map<string, Set<number>>();

  for (const e of entities) {
    if (e.kind === 'siteRegion') {
      if (!simplePolygon(e.polygon)) {
        throw new Error('Invalid site polygon (self-intersecting or degenerate): ' + e.id);
      }
      if (projectedArea(e.polygon) <= 1e-6) {
        throw new Error('Site region must enclose a nonzero area: ' + e.id);
      }
    } else if (e.kind === 'siteLine') {
      const pts = getSiteLinePoints(e);
      let totalLen = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const segLen = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
        if (!Number.isFinite(segLen) || segLen <= 1e-6) {
          throw new Error('Invalid site line segment length: ' + e.id);
        }
        totalLen += segLen;
      }
      if (!Number.isFinite(totalLen) || totalLen <= 1e-6) {
        throw new Error('Invalid site line length: ' + e.id);
      }
      if (DECK_EDGE_PURPOSES.has(e.purpose)) {
        const parent = e.parentId ? byId.get(e.parentId) : undefined;
        if (!parent || parent.kind !== 'siteRegion' || parent.purpose !== 'deck') {
          throw new Error('Deck perimeter edge missing parent deck: ' + e.id);
        }
        const n = parent.polygon.length;
        const idx = e.site?.deckEdgeIndex;
        if (idx !== undefined) {
          if (idx < 0 || idx >= n) {
            throw new Error('Deck perimeter edge index out of range: ' + e.id);
          }
          const seen = seenDeckEdgeIndices.get(parent.id) ?? new Set<number>();
          if (seen.has(idx)) {
            throw new Error('Duplicate deck perimeter edge index: ' + e.id);
          }
          seen.add(idx);
          seenDeckEdgeIndices.set(parent.id, seen);

          const a = parent.polygon[idx];
          const b = parent.polygon[(idx + 1) % n];
          if (!edgeMatchesPolygonSegment(e.start, e.end, a, b)) {
            throw new Error('Deck perimeter edge out of sync with parent polygon: ' + e.id);
          }
        }
      }
    }
  }
}

export function measureSite(
  workspaceId: string,
  entities: SiteEntity[]
): SiteMeasurementResult {
  validateSiteTopology(entities);

  const byId = new Map(entities.map((e) => [e.id, e]));

  const scopeDiagnostics: SiteScopeDiagnostic[] = entities.map((e) => ({
    elementId: e.id,
    physicalId: e.physicalId,
    assemblyId: e.assemblyId,
    status: e.scopeApplicability?.status ?? 'legacy',
    ...(e.scopeApplicability && 'reason' in e.scopeApplicability
      ? { reason: e.scopeApplicability.reason }
      : {}),
  }));

  const isEffectivelyExcluded = (e: SiteEntity): boolean => {
    if (e.scopeApplicability?.status === 'excluded') return true;
    if (e.kind === 'siteLine' && e.parentId) {
      const parent = byId.get(e.parentId);
      if (parent?.scopeApplicability?.status === 'excluded') return true;
    }
    return false;
  };

  const effectivePendingReason = (e: SiteEntity): string | null => {
    if (e.scopeApplicability?.status === 'pending') {
      return e.scopeApplicability.reason;
    }
    if (e.kind === 'siteLine' && e.parentId) {
      const parent = byId.get(e.parentId);
      if (parent?.scopeApplicability?.status === 'pending') {
        return parent.scopeApplicability.reason;
      }
    }
    return null;
  };

  const active = entities.filter((e) => !isEffectivelyExcluded(e));
  const rows: QuantityContribution[] = [];
  const warnings: string[] = [];

  const add = (
    e: SiteEntity,
    code: string,
    unit: QuantityUnit,
    basis: string,
    value: number | null,
    reason = 'Missing or unconfirmed site input'
  ) => {
    const base = {
      workspaceId,
      elementId: e.id,
      physicalId: e.physicalId,
      assemblyId: e.assemblyId,
      source: e.source,
      code,
      unit,
      basis,
    };
    let finalValue = value;
    let finalReason = reason;
    const pendingReason = effectivePendingReason(e);
    if (pendingReason !== null) {
      finalValue = null;
      finalReason = 'Scope pending: ' + pendingReason;
    }
    rows.push(
      finalValue === null
        ? { ...base, status: 'unquantified', reason: finalReason }
        : { ...base, status: 'measured', quantity: finalValue }
    );
    if (finalValue === null && !isSiteInformationalCode(code)) {
      warnings.push(`${e.id}: ${finalReason}`);
    }
  };

  for (const e of active) {
    if (e.kind === 'siteLine') {
      const lengthFt = siteLineLength(e);

      if (e.purpose === 'trench') {
        const preset: SiteTrenchPreset =
          (e.site?.preset as SiteTrenchPreset | undefined) ?? 'general';
        const lengthCode = `site.trench.${preset}.lf`;
        const volumeCode = `site.trench.${preset}.cy`;

        // Trench run length (LF) is always measured for valid segments
        add(e, lengthCode, 'LF', 'traced trench centreline length', lengthFt);

        const isSloped = e.depthMode === 'sloped';
        const missingParts: string[] = [];
        if (e.widthFt === null || e.widthFt === undefined || e.widthFt <= 0) {
          missingParts.push('trench width');
        }

        if (isSloped) {
          if (e.startDepthFt === null || e.startDepthFt === undefined || e.startDepthFt <= 0) {
            missingParts.push('start depth');
          }
          if (e.endDepthFt === null || e.endDepthFt === undefined || e.endDepthFt <= 0) {
            missingParts.push('end depth');
          }
          if (missingParts.length > 0) {
            add(
              e,
              volumeCode,
              'CY',
              'trench length × width × average sloped depth',
              null,
              `Enter ${missingParts.join(' and ')}`
            );
          } else {
            const avgDepthFt = (e.startDepthFt! + e.endDepthFt!) / 2;
            const volumeCy = (lengthFt * e.widthFt! * avgDepthFt) / 27;
            add(
              e,
              volumeCode,
              'CY',
              'trench length × width × average sloped depth',
              volumeCy
            );
          }
        } else {
          if (e.depthFt === null || e.depthFt === undefined || e.depthFt <= 0) {
            missingParts.push('trench depth');
          }
          if (missingParts.length > 0) {
            add(
              e,
              volumeCode,
              'CY',
              'trench length × width × depth',
              null,
              `Enter ${missingParts.join(' and ')}`
            );
          } else {
            const volumeCy = (lengthFt * e.widthFt! * e.depthFt!) / 27;
            add(e, volumeCode, 'CY', 'trench length × width × depth', volumeCy);
          }
        }
        continue;
      }

      if (e.purpose === 'retainingWall') {
        const preset: SiteRetainingWallPreset =
          (e.site?.preset as SiteRetainingWallPreset | undefined) ?? 'concrete_retaining_wall';
        const suffix =
          preset === 'interlock_block_retaining_wall'
            ? 'interlock_block'
            : preset === 'timber_armour_stone_retaining_wall'
              ? 'timber_armour_stone'
              : 'concrete';
        const faceCode = `site.retaining_wall.${suffix}.sf`;
        const runCode = `site.retaining_wall.${suffix}.lf`;

        // Informational linear run reference (prevents double-pricing against SF face area)
        add(
          e,
          runCode,
          'LF',
          'retaining wall run length (informational)',
          lengthFt
        );

        // Purchasable face area (SF = length × height); missing height -> unquantified, never 0
        if (e.heightFt === null || e.heightFt === undefined || e.heightFt <= 0) {
          add(
            e,
            faceCode,
            'SF',
            'retaining wall length × height',
            null,
            'Enter retaining wall height'
          );
        } else {
          add(
            e,
            faceCode,
            'SF',
            'retaining wall length × height',
            lengthFt * e.heightFt
          );
        }
        continue;
      }

      if (e.purpose === 'fence') {
        const preset: SiteFencePreset =
          (e.site?.preset as SiteFencePreset | undefined) ?? 'wood_privacy';
        const suffix =
          preset === 'chain_link'
            ? 'chain_link'
            : preset === 'ornamental_aluminum'
              ? 'ornamental_aluminum'
              : preset === 'vinyl_fence'
                ? 'vinyl'
                : 'wood_privacy';
        add(e, `site.fence.${suffix}.lf`, 'LF', 'traced fence run length', lengthFt);
        continue;
      }

      if (e.purpose === 'curb') {
        const preset: SiteCurbPreset =
          (e.site?.preset as SiteCurbPreset | undefined) ?? 'poured_concrete_curb';
        const code =
          preset === 'landscape_interlock_edging'
            ? 'site.curb.landscape_edging.lf'
            : 'site.curb.concrete.lf';
        add(e, code, 'LF', 'traced curb / edging run length', lengthFt);
        continue;
      }

      if (e.purpose === 'drainage') {
        const preset: SiteDrainagePreset =
          (e.site?.preset as SiteDrainagePreset | undefined) ?? 'french_drain_perforated';
        const code =
          preset === 'solid_storm_downspout'
            ? 'site.drainage.solid_storm.lf'
            : preset === 'graded_drainage_swale'
              ? 'site.drainage.graded_swale.lf'
              : 'site.drainage.french_drain.lf';
        add(e, code, 'LF', 'traced site drainage run length', lengthFt);
        continue;
      }

      if (e.purpose === 'ledger') {
        add(e, 'site.deck.ledger.lf', 'LF', 'deck house-attachment ledger edge length', lengthFt);
        continue;
      }

      if (e.purpose === 'railing') {
        add(e, 'site.deck.railing.lf', 'LF', 'deck perimeter guardrail / railing length', lengthFt);
        continue;
      }

      // `purpose === 'open'`: Open Deck Edge (No Railing) — emits zero material rows.
      continue;
    }

    if (e.kind === 'siteCount') {
      const code =
        e.purpose === 'catchBasin'
          ? 'site.count.catch_basin.ea'
          : e.purpose === 'bollard'
            ? 'site.count.bollard.ea'
            : 'site.count.post.ea';
      add(e, code, 'EA', 'placed site feature count', e.count);
      continue;
    }

    // `siteRegion`
    if (e.purpose === 'reference') {
      continue;
    }

    const areaSF = projectedArea(e.polygon);

    if (e.purpose === 'deck') {
      const preset: SiteDeckPreset =
        (e.site?.preset as SiteDeckPreset | undefined) ?? 'pressure_treated_wood';
      const code =
        preset === 'composite_pvc'
          ? 'site.deck.composite_pvc.sf'
          : preset === 'cedar_deck'
            ? 'site.deck.cedar.sf'
            : 'site.deck.pressure_treated.sf';
      add(e, code, 'SF', 'traced deck footprint area', areaSF);
      continue;
    }

    if (e.purpose === 'excavation') {
      const preset: SiteExcavationPreset =
        (e.site?.preset as SiteExcavationPreset | undefined) ?? 'bulk_basement';
      const volCode =
        preset === 'topsoil_strip'
          ? 'site.excavation.topsoil_strip.cy'
          : 'site.excavation.bulk.cy';

      if (e.depthFt === null || e.depthFt <= 0) {
        add(e, volCode, 'CY', 'traced area × excavation depth', null, 'Enter excavation depth');
      } else {
        add(e, volCode, 'CY', 'traced area × excavation depth', (areaSF * e.depthFt) / 27);
      }

      if (preset === 'topsoil_strip') {
        add(
          e,
          'site.excavation.topsoil_strip.sf',
          'SF',
          'topsoil strip surface reference (informational)',
          areaSF
        );
      }
      continue;
    }

    if (e.purpose === 'fill') {
      const preset: SiteFillPreset =
        (e.site?.preset as SiteFillPreset | undefined) ?? 'native_backfill';
      const code = `site.fill.${preset}.cy`;
      if (e.depthFt === null || e.depthFt <= 0) {
        add(e, code, 'CY', 'traced area × fill depth', null, 'Enter backfill / fill depth');
      } else {
        add(e, code, 'CY', 'traced area × fill depth', (areaSF * e.depthFt) / 27);
      }
      continue;
    }

    if (e.purpose === 'hardscape') {
      const preset: SiteHardscapePreset =
        (e.site?.preset as SiteHardscapePreset | undefined) ?? 'asphalt_driveway';

      if (preset === 'asphalt_driveway') {
        add(e, 'site.hardscape.asphalt.sf', 'SF', 'traced hardscape surface area', areaSF);
      } else if (preset === 'interlock_pavers') {
        add(e, 'site.hardscape.pavers.sf', 'SF', 'traced hardscape surface area', areaSF);
      } else if (preset === 'concrete_driveway_walkway') {
        add(e, 'site.hardscape.concrete.sf', 'SF', 'traced concrete flatwork area', areaSF);
        if (e.site?.includeConcreteVolume) {
          if (e.depthFt === null || e.depthFt <= 0) {
            add(
              e,
              'site.hardscape.concrete.cy',
              'CY',
              'traced area × concrete slab thickness',
              null,
              'Enter concrete slab thickness'
            );
          } else {
            add(
              e,
              'site.hardscape.concrete.cy',
              'CY',
              'traced area × concrete slab thickness',
              (areaSF * e.depthFt) / 27
            );
          }
        }
      } else if (preset === 'gravel_driveway') {
        // Surface area is informational reference only (prevents double-pricing against gravel CY)
        add(
          e,
          'site.hardscape.gravel.sf',
          'SF',
          'gravel driveway surface reference (informational)',
          areaSF
        );
        if (e.depthFt === null || e.depthFt <= 0) {
          add(
            e,
            'site.hardscape.gravel.cy',
            'CY',
            'traced area × gravel depth',
            null,
            'Enter gravel driveway depth'
          );
        } else {
          add(
            e,
            'site.hardscape.gravel.cy',
            'CY',
            'traced area × gravel depth',
            (areaSF * e.depthFt) / 27
          );
        }
      }

      // Opt-in Derived Sub-Base Granular layer sharing the same traced hardscape footprint
      const subBase = e.site?.subBase;
      if (subBase?.enabled) {
        const sbCode =
          subBase.material === 'granular_b'
            ? 'site.subbase.granular_b.cy'
            : 'site.subbase.granular_a.cy';
        if (subBase.depthFt === null || subBase.depthFt <= 0) {
          add(
            e,
            sbCode,
            'CY',
            'derived hardscape footprint × sub-base depth',
            null,
            'Enter sub-base granular depth'
          );
        } else {
          add(
            e,
            sbCode,
            'CY',
            'derived hardscape footprint × sub-base depth',
            (areaSF * subBase.depthFt) / 27
          );
        }
      }
      continue;
    }

    if (e.purpose === 'landscape') {
      const preset: SiteLandscapePreset =
        (e.site?.preset as SiteLandscapePreset | undefined) ?? 'sod_seeded_lawn';
      const surfCode =
        preset === 'mulch_planting_bed'
          ? 'site.landscape.mulch.sf'
          : 'site.landscape.lawn.sf';
      add(e, surfCode, 'SF', 'traced landscape surface area', areaSF);

      // Opt-in Derived Topsoil layer sharing the same traced landscape footprint
      const topsoilLayer = e.site?.topsoilLayer;
      if (topsoilLayer?.enabled) {
        if (topsoilLayer.depthFt === null || topsoilLayer.depthFt <= 0) {
          add(
            e,
            'site.landscape.topsoil.cy',
            'CY',
            'derived landscape footprint × topsoil depth',
            null,
            'Enter topsoil depth'
          );
        } else {
          add(
            e,
            'site.landscape.topsoil.cy',
            'CY',
            'derived landscape footprint × topsoil depth',
            (areaSF * topsoilLayer.depthFt) / 27
          );
        }
      }
    }
  }

  validateContributionSet(rows);
  return { rows, warnings, scopeDiagnostics };
}
