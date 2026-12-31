import type {
  MaterialRateEntry,
  ProjectTakeoffPricingSnapshot,
} from '../../engine/models/takeoffReporting';
import { evaluateTakeoffMaterialPricing } from '../../engine/reporting/materialPricing';
import type { ConsolidatedTakeoffRow } from '../../engine/reporting/projectTakeoffEngine';

export interface AppliedPricingSnapshotsResult {
  appliedCount: number;
  mergedProjectEntries: Record<string, MaterialRateEntry>;
  projectSnapshot: ProjectTakeoffPricingSnapshot;
  mergedMasterEntries: Record<string, MaterialRateEntry>;
}

/**
 * Pure 1-step persistence helper for Material CSV / Retail Price Sync review confirmation.
 * Merges reviewed applicable entries onto the active project entries, preserves unrelated
 * browser-local Master Catalogue entries when saving to Master, and stamps import provenance.
 */
export function buildAppliedPricingSnapshots(params: {
  existingProjectEntries: Record<string, MaterialRateEntry>;
  applicableEntries: Record<string, MaterialRateEntry>;
  sourceLabel: string;
  nowIso?: string;
  existingMasterEntries?: Record<string, MaterialRateEntry>;
}): AppliedPricingSnapshotsResult {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const appliedCount = Object.keys(params.applicableEntries).length;
  const mergedProjectEntries: Record<string, MaterialRateEntry> = {
    ...params.existingProjectEntries,
    ...params.applicableEntries,
  };
  const projectSnapshot: ProjectTakeoffPricingSnapshot = {
    currency: 'CAD',
    entries: mergedProjectEntries,
    lastImportedAt: nowIso,
    lastImportSource: params.sourceLabel,
  };
  const mergedMasterEntries: Record<string, MaterialRateEntry> = {
    ...(params.existingMasterEntries ?? {}),
    ...mergedProjectEntries,
  };
  return {
    appliedCount,
    mergedProjectEntries,
    projectSnapshot,
    mergedMasterEntries,
  };
}

/**
 * Reuses PlanarMTO's existing 30-day `Updated Date` freshness check (`evaluateTakeoffMaterialPricing`)
 * to count priced project takeoff rows whose resolved rate (Tier 1 or Tier 2) is older than 30 days.
 * Always returns 0 when the WordPress retail feed is not configured.
 */
export function countStalePricedProjectItems(
  rows: readonly ConsolidatedTakeoffRow[],
  pricingSnapshot: ProjectTakeoffPricingSnapshot | undefined,
  retailFeedConfigured: boolean,
  nowMs?: number
): number {
  if (!retailFeedConfigured) return 0;
  if (rows.length === 0) return 0;
  if (!pricingSnapshot || Object.keys(pricingSnapshot.entries).length === 0) return 0;
  return evaluateTakeoffMaterialPricing(
    rows,
    pricingSnapshot,
    nowMs !== undefined ? { nowMs } : undefined
  ).staleRowCount;
}
