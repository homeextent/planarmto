/**
 * C.2B — Independent Optional Material Pricing Engine.
 *
 * Strictly computes and labels `Estimated Material Value (CAD)` = `pricingQuantity * materialRate`
 * (never mislabelled as actual supplier purchase-order invoice cost when stock rounding buys full packs).
 *
 * Non-negotiable guarantees:
 * 1. Zero runtime coupling to legacy `settings.costRates`, `rates.ts`, or `estimator.ts`.
 * 2. Unit-compatibility guard: blocks multiplication whenever `rateEntry.unit !== row.pricingBasisUnit`.
 * 3. Zero silent `$0`: missing rates remain `'unpriced'`, incompatible units remain `'unit_mismatch'`,
 *    and withheld quantities remain `'withheld_unresolved'`.
 * 4. Full Float64 precision internally; display/export rounding strictly at presentation boundaries.
 */

import type { QuantityUnit } from '../measurements/measurementTypes';
import type {
  MaterialRateEntry,
  MaterialRateSource,
  ProjectTakeoffPricingSnapshot,
} from '../models/takeoffReporting';
import type { ConsolidatedTakeoffRow } from './projectTakeoffEngine';
import { resolveStandardCatalogueVariantForRow } from './standardMaterialCatalog';

export type MaterialRowPricingStatus =
  | 'priced'
  | 'unpriced'
  | 'unit_mismatch'
  | 'withheld_unresolved';

export interface PricedTakeoffRowSummary {
  materialVariantKey: string;
  measurementUnit: QuantityUnit;
  pricingBasisUnit: QuantityUnit;
  pricingQuantity: number | null;
  materialRate: number | null;
  rateUnit: QuantityUnit | null;
  rateSource: MaterialRateSource | null;
  rateUpdatedAt?: string;
  supplierName?: string;
  supplierSku?: string;
  /** Full Float64 `pricingQuantity * materialRate`; null unless `pricingStatus === 'priced'`. */
  estimatedMaterialValue: number | null;
  pricingStatus: MaterialRowPricingStatus;
  /** True when a valid rate's `updatedAt` timestamp exceeds `staleThresholdDays`. */
  isStale: boolean;
  /** Set when a rate was inherited via Tier 2 canonical standard-catalogue resolution. */
  resolvedFromVariantKey?: string;
  statusDetail?: string;
}

export interface ProjectPricingSummary {
  currency: 'CAD';
  /** Full Float64 sum of `estimatedMaterialValue` across all `'priced'` rows in scope. */
  estimatedMaterialTotal: number;
  totalRowCount: number;
  pricedRowCount: number;
  unpricedRowCount: number;
  unitMismatchRowCount: number;
  withheldRowCount: number;
  staleRowCount: number;
  completeness: 'complete' | 'partial' | 'unpriced';
  byVariantKey: Record<string, PricedTakeoffRowSummary>;
}

export const DEFAULT_STALE_RATE_DAYS = 30;

export function isRateTimestampStale(
  updatedAt: string | undefined,
  nowMs: number,
  staleThresholdDays = DEFAULT_STALE_RATE_DAYS
): boolean {
  if (!updatedAt) return false;
  const parsed = Date.parse(updatedAt);
  if (!Number.isFinite(parsed)) return false;
  const ageDays = (nowMs - parsed) / (1000 * 60 * 60 * 24);
  return ageDays > staleThresholdDays;
}

export function evaluateRowMaterialPricing(
  row: ConsolidatedTakeoffRow,
  entry: MaterialRateEntry | undefined,
  nowMs = Date.now(),
  staleThresholdDays = DEFAULT_STALE_RATE_DAYS
): PricedTakeoffRowSummary {
  // Withheld or unresolved rows NEVER enter material pricing.
  if (row.authoritativeQuantity === null || row.pricingQuantity === null) {
    return {
      materialVariantKey: row.materialVariantKey,
      measurementUnit: row.measurementUnit,
      pricingBasisUnit: row.pricingBasisUnit,
      pricingQuantity: null,
      materialRate: entry ? entry.materialRate : null,
      rateUnit: entry ? entry.unit : null,
      rateSource: entry ? entry.source : null,
      rateUpdatedAt: entry?.updatedAt,
      supplierName: entry?.supplierName,
      supplierSku: entry?.supplierSku,
      estimatedMaterialValue: null,
      pricingStatus: 'withheld_unresolved',
      isStale: false,
      statusDetail: 'Quantity withheld due to unresolved authority or unverified scale.',
    };
  }

  if (!entry) {
    return {
      materialVariantKey: row.materialVariantKey,
      measurementUnit: row.measurementUnit,
      pricingBasisUnit: row.pricingBasisUnit,
      pricingQuantity: row.pricingQuantity,
      materialRate: null,
      rateUnit: null,
      rateSource: null,
      estimatedMaterialValue: null,
      pricingStatus: 'unpriced',
      isStale: false,
      statusDetail: 'No material rate assigned for this variant.',
    };
  }

  if (entry.unit !== row.pricingBasisUnit) {
    return {
      materialVariantKey: row.materialVariantKey,
      measurementUnit: row.measurementUnit,
      pricingBasisUnit: row.pricingBasisUnit,
      pricingQuantity: row.pricingQuantity,
      materialRate: entry.materialRate,
      rateUnit: entry.unit,
      rateSource: entry.source,
      rateUpdatedAt: entry.updatedAt,
      supplierName: entry.supplierName,
      supplierSku: entry.supplierSku,
      estimatedMaterialValue: null,
      pricingStatus: 'unit_mismatch',
      isStale: isRateTimestampStale(entry.updatedAt, nowMs, staleThresholdDays),
      statusDetail: `Rate unit (${entry.unit}) does not match pricing basis unit (${row.pricingBasisUnit}).`,
    };
  }

  const value = row.pricingQuantity * entry.materialRate;
  return {
    materialVariantKey: row.materialVariantKey,
    measurementUnit: row.measurementUnit,
    pricingBasisUnit: row.pricingBasisUnit,
    pricingQuantity: row.pricingQuantity,
    materialRate: entry.materialRate,
    rateUnit: entry.unit,
    rateSource: entry.source,
    rateUpdatedAt: entry.updatedAt,
    supplierName: entry.supplierName,
    supplierSku: entry.supplierSku,
    estimatedMaterialValue: value,
    pricingStatus: 'priced',
    isStale: isRateTimestampStale(entry.updatedAt, nowMs, staleThresholdDays),
  };
}

/**
 * Evaluates optional material pricing across any set of consolidated takeoff rows
 * (supports full report, trade-filtered report, or transient row-selection subset).
 */
export function evaluateTakeoffMaterialPricing(
  rows: readonly ConsolidatedTakeoffRow[],
  snapshot?: ProjectTakeoffPricingSnapshot,
  options?: { nowMs?: number; staleThresholdDays?: number }
): ProjectPricingSummary {
  const nowMs = options?.nowMs ?? Date.now();
  const staleThresholdDays = options?.staleThresholdDays ?? DEFAULT_STALE_RATE_DAYS;
  const entries = snapshot?.entries ?? {};

  let estimatedMaterialTotal = 0;
  let pricedRowCount = 0;
  let unpricedRowCount = 0;
  let unitMismatchRowCount = 0;
  let withheldRowCount = 0;
  let staleRowCount = 0;

  const byVariantKey: Record<string, PricedTakeoffRowSummary> = {};

  for (const row of rows) {
    // Tier 1: Exact row-level materialVariantKey always wins.
    const directEntry = entries[row.materialVariantKey];
    let resolvedEntry = directEntry;
    let resolvedFromVariantKey: string | undefined;

    // Tier 2: Deterministic canonical standard-catalogue fallback (strictly unit-guarded).
    if (!resolvedEntry) {
      const canonical = resolveStandardCatalogueVariantForRow(row);
      if (canonical && canonical.materialVariantKey !== row.materialVariantKey) {
        const canonicalEntry = entries[canonical.materialVariantKey];
        if (canonicalEntry) {
          resolvedEntry = canonicalEntry;
          resolvedFromVariantKey = canonical.materialVariantKey;
        }
      }
    }

    const baseRes = evaluateRowMaterialPricing(
      row,
      resolvedEntry,
      nowMs,
      staleThresholdDays
    );
    const res: PricedTakeoffRowSummary = resolvedFromVariantKey
      ? { ...baseRes, resolvedFromVariantKey }
      : baseRes;
    byVariantKey[row.materialVariantKey] = res;

    if (res.pricingStatus === 'priced' && res.estimatedMaterialValue !== null) {
      estimatedMaterialTotal += res.estimatedMaterialValue;
      pricedRowCount += 1;
      if (res.isStale) staleRowCount += 1;
    } else if (res.pricingStatus === 'unpriced') {
      unpricedRowCount += 1;
    } else if (res.pricingStatus === 'unit_mismatch') {
      unitMismatchRowCount += 1;
    } else if (res.pricingStatus === 'withheld_unresolved') {
      withheldRowCount += 1;
    }
  }

  const totalRowCount = rows.length;
  const completeness: ProjectPricingSummary['completeness'] =
    totalRowCount === 0 || pricedRowCount === 0
      ? 'unpriced'
      : pricedRowCount === totalRowCount
        ? 'complete'
        : 'partial';

  return {
    currency: 'CAD',
    estimatedMaterialTotal,
    totalRowCount,
    pricedRowCount,
    unpricedRowCount,
    unitMismatchRowCount,
    withheldRowCount,
    staleRowCount,
    completeness,
    byVariantKey,
  };
}

export function formatCadCurrency(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('en-CA', {
    style: 'currency',
    currency: 'CAD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
