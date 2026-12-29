/**
 * SITE-C1D-A — Authoritative Site Phase 1 & Earthworks Measurement Engine.
 *
 * Pure full-precision measurement solver for Site Phase 1 entities:
 * - Area Excavation (`siteRegion`, `purpose: 'excavation'`): Bulk / Basement (`CY`), Topsoil Strip (`CY` + `SF` reference)
 * - Trench Excavation (`siteLine`, `purpose: 'trench'`): Water, Sanitary/Storm, Hydro/Gas, General (`CY` + `LF`)
 * - Backfill & Site Granular / Fill (`siteRegion`, `purpose: 'fill'`): Native Backfill, Imported Structural Fill, Granular A/B, 3/4" Clear Stone, Topsoil (`CY`)
 * - Hardscape & Paving (`siteRegion`, `purpose: 'hardscape'`): Asphalt (`SF`), Concrete (`SF` + opt-in `CY`), Pavers (`SF`), Gravel (`CY` + `SF` reference), plus opt-in derived Sub-Base Granular (`CY`)
 * - Grading / Landscape (`siteRegion`, `purpose: 'landscape'`): Sod/Seeded Lawn (`SF`), Mulch/Planting Bed (`SF`), plus opt-in derived Topsoil (`CY`)
 *
 * Guarantees:
 * - Canonical feet & Float64 precision internally; rounding strictly at presentation boundaries.
 * - Missing depth/width emits `status: 'unquantified'` — never `0`.
 * - Excluded entities retain geometry and emit zero quantities.
 * - Phase 2 entities (`deck`, `reference`, non-trench `siteLine`, `siteCount`) are preserved cleanly without error.
 */

import {
  validateContributionSet,
  validateSpecialistEntities,
  type QuantityContribution,
  type QuantityUnit,
  type SiteEntity,
  type SiteExcavationPreset,
  type SiteFillPreset,
  type SiteHardscapePreset,
  type SiteLandscapePreset,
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

export const SITE_CODE_SPECIFICATIONS: Record<string, string> = {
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
};

export function isSiteInformationalCode(code: string): boolean {
  return (
    code === 'site.excavation.topsoil_strip.sf' ||
    code === 'site.hardscape.gravel.sf'
  );
}

export function validateSiteTopology(entities: SiteEntity[]): void {
  validateSpecialistEntities('site', entities);
  for (const e of entities) {
    if (e.kind === 'siteRegion') {
      if (!simplePolygon(e.polygon)) {
        throw new Error('Invalid site polygon (self-intersecting or degenerate): ' + e.id);
      }
      if (projectedArea(e.polygon) <= 1e-6) {
        throw new Error('Site region must enclose a nonzero area: ' + e.id);
      }
    } else if (e.kind === 'siteLine') {
      const len = Math.hypot(e.end.x - e.start.x, e.end.y - e.start.y);
      if (!Number.isFinite(len) || len <= 1e-8) {
        throw new Error('Invalid site line length: ' + e.id);
      }
    }
  }
}

export function measureSite(
  workspaceId: string,
  entities: SiteEntity[]
): SiteMeasurementResult {
  validateSiteTopology(entities);

  const scopeDiagnostics: SiteScopeDiagnostic[] = entities.map((e) => ({
    elementId: e.id,
    physicalId: e.physicalId,
    assemblyId: e.assemblyId,
    status: e.scopeApplicability?.status ?? 'legacy',
    ...(e.scopeApplicability && 'reason' in e.scopeApplicability
      ? { reason: e.scopeApplicability.reason }
      : {}),
  }));

  const active = entities.filter((e) => e.scopeApplicability?.status !== 'excluded');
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
    if (e.scopeApplicability?.status === 'pending') {
      finalValue = null;
      finalReason = 'Scope pending: ' + e.scopeApplicability.reason;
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
      if (e.purpose !== 'trench') {
        warnings.push(`${e.id}: Phase 2 site linear feature (${e.purpose}) is outside Phase 1 measurement scope.`);
        continue;
      }
      const preset: SiteTrenchPreset =
        (e.site?.preset as SiteTrenchPreset | undefined) ?? 'general';
      const lengthFt = Math.hypot(e.end.x - e.start.x, e.end.y - e.start.y);
      const lengthCode = `site.trench.${preset}.lf`;
      const volumeCode = `site.trench.${preset}.cy`;

      // Trench run length (LF) is always measured for valid segments
      add(e, lengthCode, 'LF', 'traced trench centreline length', lengthFt);

      // Trench volume (CY) requires explicit widthFt & depthFt
      const missingParts: string[] = [];
      if (e.widthFt === null || e.widthFt === undefined || e.widthFt <= 0) {
        missingParts.push('trench width');
      }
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
      continue;
    }

    if (e.kind === 'siteCount') {
      warnings.push(`${e.id}: Phase 2 site count feature (${e.purpose}) is outside Phase 1 measurement scope.`);
      continue;
    }

    // `siteRegion`
    if (e.purpose === 'deck' || e.purpose === 'reference') {
      warnings.push(`${e.id}: Phase 2 site region (${e.purpose}) is outside Phase 1 measurement scope.`);
      continue;
    }

    const areaSF = projectedArea(e.polygon);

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
