/**
 * C.2 — Dedicated Consolidated Material Takeoff Reporting Data Contracts.
 * Additive Schema v3 persistence model & strict structural validation.
 *
 * Strictly zero dependencies on projectDocument.ts, measurement engines,
 * or legacy cost models (UnitCostRates / rates.ts / estimator.ts).
 */

import type { QuantityUnit } from '../measurements/measurementTypes';

export type TakeoffTradePackageId =
  | 'lumber_framing'
  | 'roofing'
  | 'exterior_envelope'
  | 'foundation_concrete'
  | 'insulation_thermal'
  | 'drywall_finishes'
  | 'windows_doors'
  | 'electrical'
  | 'plumbing'
  | 'hvac_mechanical'
  | 'site_manual';

export const TAKEOFF_TRADE_PACKAGE_IDS: readonly TakeoffTradePackageId[] = [
  'lumber_framing',
  'roofing',
  'exterior_envelope',
  'foundation_concrete',
  'insulation_thermal',
  'drywall_finishes',
  'windows_doors',
  'electrical',
  'plumbing',
  'hvac_mechanical',
  'site_manual',
] as const;

export const TAKEOFF_TRADE_PACKAGE_LABELS: Record<TakeoffTradePackageId, string> = {
  lumber_framing: 'Lumber & Framing',
  roofing: 'Roofing',
  exterior_envelope: 'Exterior Envelope / Siding',
  foundation_concrete: 'Foundation & Concrete',
  insulation_thermal: 'Insulation & Thermal',
  drywall_finishes: 'Drywall & Interior Finishes',
  windows_doors: 'Windows & Doors',
  electrical: 'Electrical',
  plumbing: 'Plumbing',
  hvac_mechanical: 'HVAC & Mechanical',
  site_manual: 'Site & Manual',
};

export type TakeoffManualItemDomain =
  | 'site'
  | 'floor'
  | 'roof'
  | 'foundation'
  | 'elevation'
  | 'general';

export const TAKEOFF_MANUAL_DOMAINS: readonly TakeoffManualItemDomain[] = [
  'site',
  'floor',
  'roof',
  'foundation',
  'elevation',
  'general',
] as const;

export type TakeoffStockPresetKey =
  | 'plateStockLengthFt'
  | 'maxDimensionalJoistStockFt'
  | 'drywallSheetAreaSf'
  | 'ceilingDrywallSheetAreaSf'
  | 'sheathingSheetAreaSf'
  | 'wrbRollAreaSf'
  | 'roofBundlesPerSquare'
  | 'concreteOrderIncrementCy';

export interface TakeoffStockConversionPreset {
  /** Plate lumber stock length in feet (default: 16). */
  plateStockLengthFt?: 16 | 12 | 10 | 8;
  /** Maximum commercial dimensional joist stock length in feet (default: 16; optional 20). */
  maxDimensionalJoistStockFt?: 16 | 20;
  /** Wall drywall sheet area in SF (default: 32 for 4x8; 40 for 4x10; 48 for 4x12). */
  drywallSheetAreaSf?: 32 | 40 | 48;
  /** Ceiling drywall sheet area in SF (default: 40 for 4x10; 32 for 4x8; 48 for 4x12). */
  ceilingDrywallSheetAreaSf?: 32 | 40 | 48;
  /** Structural sheathing/subfloor sheet area in SF (default: 32 for 4x8). */
  sheathingSheetAreaSf?: 32 | 40 | 48;
  /** Housewrap / WRB roll coverage in SF (default: 900 for 9x100). */
  wrbRollAreaSf?: number;
  /** Shingle bundles per roofing square (default: 3). */
  roofBundlesPerSquare?: number;
  /** Optional ready-mix concrete order rounding increment in CY (0 = exact 2dp). */
  concreteOrderIncrementCy?: 0 | 0.25 | 0.5;
  /** Whether to snap wall plates to plateStockLengthFt sticks (default: true). */
  enablePlateStockSnapping?: boolean;
  /**
   * Explicit contractor confirmation per preset key.
   * Selecting a preset from a dropdown remains `default_preset_assumed` until
   * the contractor explicitly marks it confirmed here (`confirmed_product_spec`).
   */
  confirmedPresets?: Partial<Record<TakeoffStockPresetKey, boolean>>;
}

export interface TakeoffPurchasingConfig {
  /** Per-trade default waste % overrides (C.2-owned, independent of legacy settings.wasteFactorPercentage). */
  tradeWasteOverrides?: Partial<Record<TakeoffTradePackageId, number>>;
  /** Per-row waste % overrides (keyed by canonical composite `materialVariantKey`). */
  rowWasteOverrides?: Record<string, number>;
  /** Downstream stock/pack conversion presets and explicit confirmations. */
  stockPresets?: TakeoffStockConversionPreset;
}

export interface ProjectTakeoffManualItem {
  id: string;
  tradePackageId: TakeoffTradePackageId;
  domain: TakeoffManualItemDomain;
  specification: string;
  constructionUse?: string;
  quantity: number;
  unit: QuantityUnit;
  /** Mandatory provenance (e.g., "Site Plan A-01", "Electrical Spec E-1"). */
  sourceReference: string;
  note?: string;
  wastePercentOverride?: number;
  excluded?: boolean;
  exclusionReason?: string;
}

export type MaterialRateSource =
  | 'default_catalogue'
  | 'master_profile'
  | 'csv_import'
  | 'manual_override';

export interface MaterialRateEntry {
  materialRate: number;
  unit: QuantityUnit;
  source: MaterialRateSource;
  updatedAt?: string;
  supplierName?: string;
  supplierSku?: string;
  market?: string;
  note?: string;
}

export interface ProjectTakeoffPricingSnapshot {
  currency?: 'CAD';
  /** Keyed by canonical composite `materialVariantKey`. */
  entries: Record<string, MaterialRateEntry>;
  lastImportedAt?: string;
  lastImportSource?: string;
}

export interface ProjectTakeoffReportingConfig {
  purchasing?: TakeoffPurchasingConfig;
  manualItems?: ProjectTakeoffManualItem[];
  pricingSnapshot?: ProjectTakeoffPricingSnapshot;
}

const VALID_TRADES = new Set<string>(TAKEOFF_TRADE_PACKAGE_IDS);
const VALID_DOMAINS = new Set<string>(TAKEOFF_MANUAL_DOMAINS);
const VALID_UNITS = new Set<string>(['SF', 'LF', 'CY', 'EA', 'SQ', 'BF']);
const VALID_RATE_SOURCES = new Set<string>([
  'default_catalogue',
  'master_profile',
  'csv_import',
  'manual_override',
]);
const VALID_STOCK_PRESET_KEYS = new Set<string>([
  'plateStockLengthFt',
  'maxDimensionalJoistStockFt',
  'drywallSheetAreaSf',
  'ceilingDrywallSheetAreaSf',
  'sheathingSheetAreaSf',
  'wrbRollAreaSf',
  'roofBundlesPerSquare',
  'concreteOrderIncrementCy',
]);

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isNonEmptyString = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0;
const isFiniteNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);
const isValidWastePercent = (v: unknown): v is number =>
  isFiniteNumber(v) && v >= 0 && v <= 100;

function requireReporting(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error('Invalid project: takeoffReporting ' + message);
  }
}

export function validateTakeoffReporting(
  value: unknown
): asserts value is ProjectTakeoffReportingConfig {
  requireReporting(isRecord(value), 'must be an object');

  if (value.purchasing !== undefined) {
    const p = value.purchasing;
    requireReporting(isRecord(p), 'purchasing must be an object');

    if (p.tradeWasteOverrides !== undefined) {
      requireReporting(isRecord(p.tradeWasteOverrides), 'tradeWasteOverrides must be an object');
      for (const [trade, pct] of Object.entries(p.tradeWasteOverrides)) {
        requireReporting(VALID_TRADES.has(trade), `invalid tradeWasteOverrides key "${trade}"`);
        if (pct === undefined) continue;
        requireReporting(isValidWastePercent(pct), `tradeWasteOverrides["${trade}"] must be in [0, 100]`);
      }
    }

    if (p.rowWasteOverrides !== undefined) {
      requireReporting(isRecord(p.rowWasteOverrides), 'rowWasteOverrides must be an object');
      for (const [key, pct] of Object.entries(p.rowWasteOverrides)) {
        requireReporting(isNonEmptyString(key), 'rowWasteOverrides keys must be non-empty');
        requireReporting(isValidWastePercent(pct), `rowWasteOverrides["${key}"] must be in [0, 100]`);
      }
    }

    if (p.stockPresets !== undefined) {
      const s = p.stockPresets;
      requireReporting(isRecord(s), 'stockPresets must be an object');
      if (s.plateStockLengthFt !== undefined) {
        requireReporting(
          s.plateStockLengthFt === 8 ||
            s.plateStockLengthFt === 10 ||
            s.plateStockLengthFt === 12 ||
            s.plateStockLengthFt === 16,
          'plateStockLengthFt must be 8, 10, 12, or 16'
        );
      }
      if (s.maxDimensionalJoistStockFt !== undefined) {
        requireReporting(
          s.maxDimensionalJoistStockFt === 16 || s.maxDimensionalJoistStockFt === 20,
          'maxDimensionalJoistStockFt must be 16 or 20'
        );
      }
      if (s.drywallSheetAreaSf !== undefined) {
        requireReporting(
          s.drywallSheetAreaSf === 32 || s.drywallSheetAreaSf === 40 || s.drywallSheetAreaSf === 48,
          'drywallSheetAreaSf must be 32, 40, or 48'
        );
      }
      if (s.ceilingDrywallSheetAreaSf !== undefined) {
        requireReporting(
          s.ceilingDrywallSheetAreaSf === 32 ||
            s.ceilingDrywallSheetAreaSf === 40 ||
            s.ceilingDrywallSheetAreaSf === 48,
          'ceilingDrywallSheetAreaSf must be 32, 40, or 48'
        );
      }
      if (s.sheathingSheetAreaSf !== undefined) {
        requireReporting(
          s.sheathingSheetAreaSf === 32 || s.sheathingSheetAreaSf === 40 || s.sheathingSheetAreaSf === 48,
          'sheathingSheetAreaSf must be 32, 40, or 48'
        );
      }
      if (s.wrbRollAreaSf !== undefined) {
        requireReporting(isFiniteNumber(s.wrbRollAreaSf) && s.wrbRollAreaSf > 0, 'wrbRollAreaSf must be > 0');
      }
      if (s.roofBundlesPerSquare !== undefined) {
        requireReporting(
          isFiniteNumber(s.roofBundlesPerSquare) && s.roofBundlesPerSquare > 0,
          'roofBundlesPerSquare must be > 0'
        );
      }
      if (s.concreteOrderIncrementCy !== undefined) {
        requireReporting(
          s.concreteOrderIncrementCy === 0 ||
            s.concreteOrderIncrementCy === 0.25 ||
            s.concreteOrderIncrementCy === 0.5,
          'concreteOrderIncrementCy must be 0, 0.25, or 0.5'
        );
      }
      if (s.enablePlateStockSnapping !== undefined) {
        requireReporting(
          typeof s.enablePlateStockSnapping === 'boolean',
          'enablePlateStockSnapping must be boolean'
        );
      }
      if (s.confirmedPresets !== undefined) {
        requireReporting(isRecord(s.confirmedPresets), 'confirmedPresets must be an object');
        for (const [k, v] of Object.entries(s.confirmedPresets)) {
          requireReporting(VALID_STOCK_PRESET_KEYS.has(k), `invalid confirmedPresets key "${k}"`);
          if (v !== undefined) {
            requireReporting(typeof v === 'boolean', `confirmedPresets["${k}"] must be boolean`);
          }
        }
      }
    }
  }

  if (value.manualItems !== undefined) {
    requireReporting(Array.isArray(value.manualItems), 'manualItems must be an array');
    const seenIds = new Set<string>();
    for (const item of value.manualItems) {
      requireReporting(isRecord(item), 'manualItem must be an object');
      requireReporting(isNonEmptyString(item.id), 'manualItem id required');
      requireReporting(!seenIds.has(item.id), `duplicate manualItem id "${item.id}"`);
      seenIds.add(item.id);
      requireReporting(
        typeof item.tradePackageId === 'string' && VALID_TRADES.has(item.tradePackageId),
        `manualItem "${item.id}" has invalid tradePackageId`
      );
      requireReporting(
        typeof item.domain === 'string' && VALID_DOMAINS.has(item.domain),
        `manualItem "${item.id}" has invalid domain`
      );
      requireReporting(isNonEmptyString(item.specification), `manualItem "${item.id}" specification required`);
      if (item.constructionUse !== undefined) {
        requireReporting(typeof item.constructionUse === 'string', `manualItem "${item.id}" constructionUse must be string`);
      }
      requireReporting(
        typeof item.unit === 'string' && VALID_UNITS.has(item.unit),
        `manualItem "${item.id}" has invalid unit`
      );
      requireReporting(isNonEmptyString(item.sourceReference), `manualItem "${item.id}" sourceReference required`);
      if (item.note !== undefined) {
        requireReporting(typeof item.note === 'string', `manualItem "${item.id}" note must be string`);
      }
      if (item.wastePercentOverride !== undefined) {
        requireReporting(
          isValidWastePercent(item.wastePercentOverride),
          `manualItem "${item.id}" wastePercentOverride must be in [0, 100]`
        );
      }
      const isExcluded = item.excluded === true;
      if (item.excluded !== undefined) {
        requireReporting(typeof item.excluded === 'boolean', `manualItem "${item.id}" excluded must be boolean`);
      }
      if (isExcluded) {
        requireReporting(
          isNonEmptyString(item.exclusionReason),
          `manualItem "${item.id}" requires non-empty exclusionReason when excluded`
        );
        requireReporting(
          isFiniteNumber(item.quantity) && item.quantity >= 0,
          `manualItem "${item.id}" quantity must be finite >= 0`
        );
      } else {
        requireReporting(
          isFiniteNumber(item.quantity) && item.quantity > 0,
          `manualItem "${item.id}" quantity must be finite > 0 when included`
        );
        if (item.exclusionReason !== undefined) {
          requireReporting(typeof item.exclusionReason === 'string', `manualItem "${item.id}" exclusionReason must be string`);
        }
      }
    }
  }

  if (value.pricingSnapshot !== undefined) {
    const snap = value.pricingSnapshot;
    requireReporting(isRecord(snap), 'pricingSnapshot must be an object');
    if (snap.currency !== undefined) {
      requireReporting(snap.currency === 'CAD', 'pricingSnapshot currency must be CAD');
    }
    requireReporting(isRecord(snap.entries), 'pricingSnapshot entries must be an object');
    for (const [variantKey, entry] of Object.entries(snap.entries)) {
      requireReporting(isNonEmptyString(variantKey), 'pricingSnapshot variant key must be non-empty');
      requireReporting(isRecord(entry), `pricingSnapshot entry "${variantKey}" must be an object`);
      requireReporting(
        isFiniteNumber(entry.materialRate) && entry.materialRate >= 0,
        `pricingSnapshot entry "${variantKey}" materialRate must be finite >= 0`
      );
      requireReporting(
        typeof entry.unit === 'string' && VALID_UNITS.has(entry.unit),
        `pricingSnapshot entry "${variantKey}" has invalid unit`
      );
      requireReporting(
        typeof entry.source === 'string' && VALID_RATE_SOURCES.has(entry.source),
        `pricingSnapshot entry "${variantKey}" has invalid source`
      );
      for (const optStr of ['updatedAt', 'supplierName', 'supplierSku', 'market', 'note'] as const) {
        if (entry[optStr] !== undefined) {
          requireReporting(
            typeof entry[optStr] === 'string',
            `pricingSnapshot entry "${variantKey}" ${optStr} must be string`
          );
        }
      }
    }
    if (snap.lastImportedAt !== undefined) {
      requireReporting(typeof snap.lastImportedAt === 'string', 'pricingSnapshot lastImportedAt must be string');
    }
    if (snap.lastImportSource !== undefined) {
      requireReporting(typeof snap.lastImportSource === 'string', 'pricingSnapshot lastImportSource must be string');
    }
  }
}
