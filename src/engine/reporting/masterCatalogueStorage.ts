/**
 * C.2B — Independently Versioned Browser-Local Master Material Catalogue Persistence.
 *
 * Explicitly browser/profile-local (`localStorage`), zero server/cloud dependency,
 * and zero coupling to legacy `UnitCostRates` storage.
 * Updating Master NEVER mutates saved project snapshots; contractors explicitly
 * trigger `Sync from Master` inside a project when desired.
 */

import type {
  MaterialRateEntry,
  ProjectTakeoffPricingSnapshot,
} from '../models/takeoffReporting';

export const C2_MASTER_CATALOGUE_STORAGE_KEY = 'planarmto_c2_master_catalogue_v1';

export interface MasterMaterialCatalogue {
  schemaVersion: 1;
  currency: 'CAD';
  updatedAt: string;
  /** When true (default), brand-new blank projects auto-seed from Master rates without mutating existing saved projects. */
  autoSeedNewProjects?: boolean;
  /** Keyed by canonical composite `materialVariantKey`. */
  entries: Record<string, MaterialRateEntry>;
}

const VALID_UNITS = new Set<string>(['SF', 'LF', 'CY', 'EA', 'SQ', 'BF']);
const VALID_SOURCES = new Set<string>([
  'default_catalogue',
  'master_profile',
  'csv_import',
  'manual_override',
]);

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isNonEmptyString = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0;
const isFiniteNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);

function requireCatalogue(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error('Invalid Master Material Catalogue: ' + message);
  }
}

export function validateMasterMaterialCatalogue(
  value: unknown
): asserts value is MasterMaterialCatalogue {
  requireCatalogue(isRecord(value), 'must be an object');
  requireCatalogue(value.schemaVersion === 1, 'unsupported schemaVersion');
  requireCatalogue(value.currency === 'CAD', 'currency must be CAD');
  requireCatalogue(isNonEmptyString(value.updatedAt), 'updatedAt required');
  if (value.autoSeedNewProjects !== undefined) {
    requireCatalogue(
      typeof value.autoSeedNewProjects === 'boolean',
      'autoSeedNewProjects must be boolean'
    );
  }
  requireCatalogue(isRecord(value.entries), 'entries map missing');

  for (const [variantKey, entry] of Object.entries(value.entries)) {
    requireCatalogue(isNonEmptyString(variantKey), 'variant key must be non-empty');
    requireCatalogue(isRecord(entry), `entry "${variantKey}" must be an object`);
    requireCatalogue(
      isFiniteNumber(entry.materialRate) && entry.materialRate >= 0,
      `entry "${variantKey}" materialRate must be finite >= 0`
    );
    requireCatalogue(
      typeof entry.unit === 'string' && VALID_UNITS.has(entry.unit),
      `entry "${variantKey}" has invalid unit`
    );
    requireCatalogue(
      typeof entry.source === 'string' && VALID_SOURCES.has(entry.source),
      `entry "${variantKey}" has invalid source`
    );
    for (const optStr of ['updatedAt', 'supplierName', 'supplierSku', 'market', 'note'] as const) {
      if (entry[optStr] !== undefined) {
        requireCatalogue(
          typeof entry[optStr] === 'string',
          `entry "${variantKey}" ${optStr} must be string`
        );
      }
    }
  }
}

export function createEmptyMasterCatalogue(nowIso = new Date().toISOString()): MasterMaterialCatalogue {
  return {
    schemaVersion: 1,
    currency: 'CAD',
    updatedAt: nowIso,
    autoSeedNewProjects: true,
    entries: {},
  };
}

export function loadMasterMaterialCatalogue(
  storage?: Pick<Storage, 'getItem'>
): MasterMaterialCatalogue {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return createEmptyMasterCatalogue();
  try {
    const raw = store.getItem(C2_MASTER_CATALOGUE_STORAGE_KEY);
    if (!raw) return createEmptyMasterCatalogue();
    const parsed: unknown = JSON.parse(raw);
    validateMasterMaterialCatalogue(parsed);
    return structuredClone(parsed);
  } catch {
    return createEmptyMasterCatalogue();
  }
}

export function saveMasterMaterialCatalogue(
  entries: Record<string, MaterialRateEntry>,
  storage?: Pick<Storage, 'setItem'>,
  nowIso = new Date().toISOString(),
  autoSeedNewProjects = true
): MasterMaterialCatalogue {
  const normalizedEntries: Record<string, MaterialRateEntry> = {};
  for (const [key, entry] of Object.entries(entries)) {
    normalizedEntries[key] = {
      ...entry,
      source: 'master_profile',
      updatedAt: entry.updatedAt ?? nowIso,
    };
  }
  const payload: MasterMaterialCatalogue = {
    schemaVersion: 1,
    currency: 'CAD',
    updatedAt: nowIso,
    autoSeedNewProjects,
    entries: normalizedEntries,
  };
  validateMasterMaterialCatalogue(payload);
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (store) {
    store.setItem(C2_MASTER_CATALOGUE_STORAGE_KEY, JSON.stringify(payload));
  }
  return payload;
}

/**
 * Returns a detached ProjectTakeoffPricingSnapshot for a brand-new blank project
 * if Master Catalogue has entries and `autoSeedNewProjects !== false`.
 * Existing saved projects NEVER call this helper (strict snapshot isolation).
 */
export function buildAutoSeededPricingSnapshotFromMaster(
  storage?: Pick<Storage, 'getItem'>
): ProjectTakeoffPricingSnapshot | undefined {
  const master = loadMasterMaterialCatalogue(storage);
  if (master.autoSeedNewProjects === false) return undefined;
  const keys = Object.keys(master.entries);
  if (keys.length === 0) return undefined;
  return {
    currency: 'CAD',
    entries: structuredClone(master.entries),
  };
}
