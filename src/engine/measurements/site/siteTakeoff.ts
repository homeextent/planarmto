/**
 * SITE-C1D-A & SITE-C1D-B — Unit-Safe Site Takeoff Grouping & Presentation Formatting.
 *
 * Groups canonical Site ledger contributions without recalculating geometry or
 * weakening unquantified/pending disclosures. Display rounding happens strictly
 * at presentation boundaries.
 */

import type {
  QuantityContribution,
  QuantityUnit,
  SiteEntity,
} from '../measurementTypes';
import {
  SITE_CODE_SPECIFICATIONS,
  SITE_DECK_BEAM_PLACEMENT_LABELS,
  SITE_DECK_JOIST_SIZE_LABELS,
  computeDeckFramingGeometry,
  getEnabledTrenchServices,
  isSiteInformationalCode,
  type DeckFramingComputation,
  type SiteMeasurementOptions,
} from './siteMeasurements';

export type SiteTakeoffCategory =
  | 'Area Excavation'
  | 'Trench Excavation'
  | 'Utility Service Lines'
  | 'Backfill & Granular Fill'
  | 'Hardscape & Paving'
  | 'Grading & Landscape'
  | 'Retaining Walls & Structures'
  | 'Fencing, Curbs & Drainage'
  | 'Site Features & Counts'
  | 'Decks & Perimeter Railings'
  | 'Deck Structural Framing & Piers'
  | 'Informational Reference';

export const SITE_TAKEOFF_CATEGORY_ORDER: readonly SiteTakeoffCategory[] = [
  'Area Excavation',
  'Trench Excavation',
  'Utility Service Lines',
  'Backfill & Granular Fill',
  'Hardscape & Paving',
  'Grading & Landscape',
  'Retaining Walls & Structures',
  'Fencing, Curbs & Drainage',
  'Site Features & Counts',
  'Decks & Perimeter Railings',
  'Deck Structural Framing & Piers',
  'Informational Reference',
];

export type SiteServiceOriginBadge = 'Shared Trench' | 'Trench Service';

export interface SiteTakeoffRow {
  key: string;
  category: SiteTakeoffCategory;
  code: string;
  specification: string;
  /** Optional purchasing attribute detail (e.g., Fence height) without altering canonical specification. */
  heightFt?: number | null;
  /** Optional purchasing attribute label (e.g., Drop Beam / Flush Beam, matched PT ledger depth). */
  purchasingAttributes?: string;
  /** Non-key display badge identifying shared-trench vs single-service trench utility runs. */
  serviceOriginBadge?: SiteServiceOriginBadge;
  unit: QuantityUnit;
  informational: boolean;
  quantity: number;
  known: number;
  pending: number;
  contributions: QuantityContribution[];
}

export function formatSiteFeetInches(feet: number): string {
  const wholeFt = Math.floor(feet + 1e-6);
  const remIn = Math.round((feet - wholeFt) * 12);
  if (remIn === 12) return `${wholeFt + 1}'-0"`;
  return `${wholeFt}'-${remIn}"`;
}

function categoryOfSiteCode(code: string): SiteTakeoffCategory {
  if (isSiteInformationalCode(code)) return 'Informational Reference';
  if (code.startsWith('site.excavation.')) return 'Area Excavation';
  if (code.startsWith('site.trench.')) return 'Trench Excavation';
  if (code.startsWith('site.utility.')) return 'Utility Service Lines';
  if (
    code.startsWith('site.fill.') ||
    code.startsWith('site.subbase.') ||
    code === 'site.landscape.topsoil.cy'
  ) {
    return 'Backfill & Granular Fill';
  }
  if (code.startsWith('site.hardscape.')) return 'Hardscape & Paving';
  if (code.startsWith('site.landscape.')) return 'Grading & Landscape';
  if (code.startsWith('site.retaining_wall.')) return 'Retaining Walls & Structures';
  if (
    code.startsWith('site.fence.') ||
    code.startsWith('site.curb.') ||
    code.startsWith('site.drainage.')
  ) {
    return 'Fencing, Curbs & Drainage';
  }
  if (code.startsWith('site.count.')) return 'Site Features & Counts';
  if (code.startsWith('site.deck.framing.') || code.startsWith('site.deck.pier.')) {
    return 'Deck Structural Framing & Piers';
  }
  if (code.startsWith('site.deck.')) return 'Decks & Perimeter Railings';
  return 'Informational Reference';
}

export function describeSiteCode(code: string): string {
  return SITE_CODE_SPECIFICATIONS[code] ?? code;
}

export function formatSiteFencePurchasingAttributes(
  heightFt: number | null | undefined,
  metric: boolean
): string | undefined {
  if (heightFt === null || heightFt === undefined || !Number.isFinite(heightFt) || heightFt <= 0) {
    return undefined;
  }
  return `Height: ${formatSiteDepthDisplay(heightFt, false, metric)}`;
}

export function groupSiteTakeoff(
  ledger: readonly QuantityContribution[],
  entities: readonly SiteEntity[],
  options?: SiteMeasurementOptions
): SiteTakeoffRow[] {
  const byId = new Map(entities.map((e) => [e.id, e]));
  const deckCalcCache = new Map<string, DeckFramingComputation>();
  const getDeckCalc = (deck: Extract<SiteEntity, { kind: 'siteRegion' }>): DeckFramingComputation => {
    let cached = deckCalcCache.get(deck.id);
    if (!cached) {
      cached = computeDeckFramingGeometry(deck, entities, undefined, options);
      deckCalcCache.set(deck.id, cached);
    }
    return cached;
  };
  const grouped = new Map<string, SiteTakeoffRow>();

  for (const record of ledger) {
    const entity = byId.get(record.elementId);
    if (!entity || entity.scopeApplicability?.status === 'excluded') continue;
    if (entity.kind === 'siteLine' && entity.parentId) {
      const parent = byId.get(entity.parentId);
      if (parent?.scopeApplicability?.status === 'excluded') continue;
    }

    const informational = isSiteInformationalCode(record.code);
    const category = categoryOfSiteCode(record.code);
    let specification = describeSiteCode(record.code);
    let purchasingAttributes: string | undefined;

    if (
      entity.kind === 'siteRegion' &&
      entity.purpose === 'deck' &&
      entity.site?.deckFraming?.includeFraming
    ) {
      const framing = entity.site.deckFraming;
      if (record.code.startsWith('site.deck.framing.joists.')) {
        const calc = getDeckCalc(entity);
        specification = `${specification} · ${calc.stockLengthFt}' Stock @ ${framing.joistSpacingInches}" O.C.`;
      } else if (record.code.startsWith('site.deck.framing.beam.')) {
        purchasingAttributes = SITE_DECK_BEAM_PLACEMENT_LABELS[framing.beamPlacement];
      } else if (record.code.startsWith('site.deck.framing.post.')) {
        specification =
          framing.postHeightFt !== null &&
          Number.isFinite(framing.postHeightFt) &&
          framing.postHeightFt > 0
            ? `${specification} · ${formatSiteFeetInches(framing.postHeightFt)} H`
            : `${specification} (Height Unspecified)`;
      } else if (record.code === 'site.deck.pier.sonotube.ea') {
        specification =
          framing.pierDiameterIn !== null &&
          Number.isFinite(framing.pierDiameterIn) &&
          framing.pierDiameterIn > 0 &&
          framing.pierDepthFt !== null &&
          Number.isFinite(framing.pierDepthFt) &&
          framing.pierDepthFt > 0
            ? `${specification} · ${Number(framing.pierDiameterIn.toFixed(2))}" Ø × ${formatSiteFeetInches(framing.pierDepthFt)} D`
            : `${specification} (Dimensions Unspecified)`;
      }
    } else if (
      entity.kind === 'siteLine' &&
      entity.purpose === 'ledger' &&
      entity.parentId
    ) {
      const parent = byId.get(entity.parentId);
      if (
        parent?.kind === 'siteRegion' &&
        parent.purpose === 'deck' &&
        parent.site?.deckFraming?.includeFraming
      ) {
        purchasingAttributes = SITE_DECK_JOIST_SIZE_LABELS[parent.site.deckFraming.joistSize];
      }
    }

    const fenceHeightKey =
      entity.kind === 'siteLine' && entity.purpose === 'fence'
        ? entity.heightFt !== undefined && entity.heightFt !== null && Number.isFinite(entity.heightFt)
          ? Number(entity.heightFt.toFixed(4))
          : null
        : undefined;
    const key = JSON.stringify([
      record.code,
      record.unit,
      specification,
      informational,
      fenceHeightKey ?? null,
      purchasingAttributes ?? null,
    ]);

    const serviceOriginBadge: SiteServiceOriginBadge | undefined =
      record.code.startsWith('site.utility.') &&
      entity.kind === 'siteLine' &&
      entity.purpose === 'trench'
        ? getEnabledTrenchServices(entity).length >= 2
          ? 'Shared Trench'
          : 'Trench Service'
        : undefined;

    const row =
      grouped.get(key) ?? {
        key,
        category,
        code: record.code,
        specification,
        ...(fenceHeightKey !== undefined ? { heightFt: fenceHeightKey } : {}),
        ...(purchasingAttributes !== undefined ? { purchasingAttributes } : {}),
        ...(serviceOriginBadge !== undefined ? { serviceOriginBadge } : {}),
        unit: record.unit,
        informational,
        quantity: 0,
        known: 0,
        pending: 0,
        contributions: [],
      };

    if (serviceOriginBadge === 'Shared Trench') {
      row.serviceOriginBadge = 'Shared Trench';
    } else if (serviceOriginBadge && !row.serviceOriginBadge) {
      row.serviceOriginBadge = serviceOriginBadge;
    }

    row.contributions.push(record);
    if (record.status === 'measured') {
      row.quantity += record.quantity;
      row.known += 1;
    } else {
      row.pending += 1;
    }
    grouped.set(key, row);
  }

  return [...grouped.values()];
}

export function formatSiteQuantity(
  value: number,
  unit: QuantityUnit,
  metric: boolean
): string {
  if (!Number.isFinite(value)) return '—';
  if (unit === 'EA') return `${Math.round(value)} EA`;
  if (unit === 'CY') {
    return metric
      ? `${(value * 0.764554857984).toFixed(2)} m³`
      : `${value.toFixed(2)} CY`;
  }
  if (unit === 'SF') {
    return metric
      ? `${(value * 0.09290304).toFixed(2)} m²`
      : `${value.toFixed(2)} SF`;
  }
  if (unit === 'LF') {
    return metric
      ? `${(value * 0.3048).toFixed(2)} m`
      : `${value.toFixed(2)} LF`;
  }
  return `${value.toFixed(2)} ${unit}`;
}

/**
 * Format a shallow section thickness (`UWS-DRF-02`: inches in imperial, mm in metric)
 * or deep earthwork / structural dimension (`ft` in imperial, `m` in metric).
 */
export function formatSiteDepthDisplay(
  depthFt: number | null | undefined,
  shallowSection: boolean,
  metric: boolean
): string {
  if (depthFt === null || depthFt === undefined || !Number.isFinite(depthFt)) {
    return 'Unspecified';
  }
  if (shallowSection) {
    return metric
      ? `${Math.round(depthFt * 304.8)} mm`
      : `${Number((depthFt * 12).toFixed(2))}"`;
  }
  return metric
    ? `${(depthFt * 0.3048).toFixed(2)} m`
    : `${Number(depthFt.toFixed(2))} ft`;
}
