/**
 * C.2B — Canonical Material CSV Exchange (100% Offline, Pre-Apply Diff Review).
 *
 * Defines PlanarMTO C.2's own canonical Material CSV schema keyed by `Material Variant Key`:
 *   Material Variant Key, Catalogue Key, Trade Package, Material & Specification,
 *   Unit, Material Rate (CAD), Supplier, SKU, Updated Date
 *
 * Strictly rejects blank/non-numeric rate cells (never coercing to `$0`) and validates
 * unit compatibility before presenting a diff review to the contractor.
 */

import type { QuantityUnit } from '../measurements/measurementTypes';
import type { MaterialRateEntry } from '../models/takeoffReporting';
import { STANDARD_MATERIAL_CATALOGUE_VARIANTS } from './standardMaterialCatalog';

export interface MaterialCsvCatalogRow {
  materialVariantKey: string;
  catalogueKey: string;
  tradePackageLabel: string;
  specification: string;
  unit: QuantityUnit;
  entry?: MaterialRateEntry;
}

export type MaterialCsvDiffKind =
  | 'updated'
  | 'unchanged'
  | 'new_entry'
  | 'preserved_manual_override'
  | 'skipped_blank_or_invalid'
  | 'unit_mismatch';

export interface MaterialCsvDiffItem {
  rowNumber: number;
  kind: MaterialCsvDiffKind;
  materialVariantKey: string;
  specification: string;
  csvUnit: string;
  expectedUnit?: QuantityUnit;
  previousRate?: number;
  incomingRate?: number;
  supplierName?: string;
  supplierSku?: string;
  updatedAt?: string;
  reason?: string;
}

export interface MaterialCsvImportPreview {
  items: MaterialCsvDiffItem[];
  applicableEntries: Record<string, MaterialRateEntry>;
  counts: {
    updated: number;
    newEntries: number;
    unchanged: number;
    preservedManualOverrides: number;
    skipped: number;
    unitMismatches: number;
  };
}

export interface MaterialCsvImportOptions {
  /**
   * When true, incoming rows matching an existing entry whose `source === 'manual_override'`
   * are protected from being overwritten and reported under `preserved_manual_override`.
   */
  preserveManualOverrides?: boolean;
}

const VALID_UNITS = new Set<string>(['SF', 'LF', 'CY', 'EA', 'SQ', 'BF']);

export const MATERIAL_CSV_HEADERS = [
  'Material Variant Key',
  'Catalogue Key',
  'Trade Package',
  'Material & Specification',
  'Unit',
  'Material Rate (CAD)',
  'Supplier',
  'SKU',
  'Updated Date',
] as const;

export function escapeCsvCell(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function parseCsvRecords(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (csvText[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

/**
 * Builds the strictly canonical 218-row Master Material Catalogue CSV payload in deterministic
 * seed order (`STANDARD_MATERIAL_CATALOGUE_VARIANTS`), preserving active project Master rates
 * first and falling back to browser-local Master Catalogue entries.
 *
 * Strictly excludes runtime-only drafted project rows (which resolve via Tier 2) and custom/manual
 * non-canonical keys so Ontario retail-feed resyncs always contain exact canonical rows.
 */
export function buildCanonicalMasterCsvRows(
  projectEntries: Record<string, MaterialRateEntry>,
  masterEntries?: Record<string, MaterialRateEntry>
): MaterialCsvCatalogRow[] {
  return STANDARD_MATERIAL_CATALOGUE_VARIANTS.map((variant) => ({
    materialVariantKey: variant.materialVariantKey,
    catalogueKey: variant.catalogueKey,
    tradePackageLabel: variant.tradePackageLabel,
    specification: variant.specification,
    unit: variant.unit,
    entry:
      projectEntries[variant.materialVariantKey] ??
      masterEntries?.[variant.materialVariantKey],
  }));
}

export function exportMaterialCatalogueCsv(rows: readonly MaterialCsvCatalogRow[]): string {
  const lines: string[] = [MATERIAL_CSV_HEADERS.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.materialVariantKey,
        r.catalogueKey,
        r.tradePackageLabel,
        r.specification,
        r.unit,
        r.entry ? r.entry.materialRate.toFixed(2) : '',
        r.entry?.supplierName ?? '',
        r.entry?.supplierSku ?? '',
        r.entry?.updatedAt ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}

export function previewMaterialCatalogueCsvImport(
  csvText: string,
  existingEntries: Record<string, MaterialRateEntry>,
  expectedUnitByVariantKey?: Record<string, QuantityUnit>,
  nowIso = new Date().toISOString(),
  options?: MaterialCsvImportOptions
): MaterialCsvImportPreview {
  const preserveManualOverrides = options?.preserveManualOverrides === true;
  const records = parseCsvRecords(csvText);
  if (records.length < 2) {
    throw new Error('CSV file must include a header row and at least one material row.');
  }

  const headerMap = new Map<string, number>();
  records[0].forEach((h, idx) => headerMap.set(h.trim().toLowerCase(), idx));

  const keyIdx = headerMap.get('material variant key');
  const specIdx = headerMap.get('material & specification');
  const unitIdx = headerMap.get('unit');
  const rateIdx =
    headerMap.get('material rate (cad)') ?? headerMap.get('material rate');
  const supplierIdx = headerMap.get('supplier');
  const skuIdx = headerMap.get('sku');
  const dateIdx = headerMap.get('updated date');

  if (keyIdx === undefined || unitIdx === undefined || rateIdx === undefined) {
    throw new Error(
      'CSV missing required columns: "Material Variant Key", "Unit", and "Material Rate (CAD)".'
    );
  }

  const items: MaterialCsvDiffItem[] = [];
  const applicableEntries: Record<string, MaterialRateEntry> = {};
  const counts = {
    updated: 0,
    newEntries: 0,
    unchanged: 0,
    preservedManualOverrides: 0,
    skipped: 0,
    unitMismatches: 0,
  };

  for (let i = 1; i < records.length; i++) {
    const rec = records[i];
    const rowNumber = i + 1;
    const variantKey = (rec[keyIdx] ?? '').trim();
    const spec = specIdx !== undefined ? (rec[specIdx] ?? '').trim() : variantKey;
    const rawUnit = (rec[unitIdx] ?? '').trim().toUpperCase();
    const rawRate = (rec[rateIdx] ?? '').trim();
    const supplierName = supplierIdx !== undefined ? (rec[supplierIdx] ?? '').trim() : '';
    const supplierSku = skuIdx !== undefined ? (rec[skuIdx] ?? '').trim() : '';
    const updatedAt = dateIdx !== undefined ? (rec[dateIdx] ?? '').trim() : '';

    if (!variantKey) {
      counts.skipped += 1;
      items.push({
        rowNumber,
        kind: 'skipped_blank_or_invalid',
        materialVariantKey: '',
        specification: spec || '(blank)',
        csvUnit: rawUnit,
        reason: 'Missing Material Variant Key.',
      });
      continue;
    }

    if (!rawRate) {
      counts.skipped += 1;
      items.push({
        rowNumber,
        kind: 'skipped_blank_or_invalid',
        materialVariantKey: variantKey,
        specification: spec,
        csvUnit: rawUnit,
        reason: 'Blank rate cell skipped (never coerced to $0).',
      });
      continue;
    }

    const cleanedRateStr = rawRate.replace(/[$,\s]/g, '');
    const parsedRate = Number(cleanedRateStr);
    if (!Number.isFinite(parsedRate) || parsedRate < 0) {
      counts.skipped += 1;
      items.push({
        rowNumber,
        kind: 'skipped_blank_or_invalid',
        materialVariantKey: variantKey,
        specification: spec,
        csvUnit: rawUnit,
        reason: `Invalid numeric rate "${rawRate}".`,
      });
      continue;
    }

    if (!VALID_UNITS.has(rawUnit)) {
      counts.unitMismatches += 1;
      items.push({
        rowNumber,
        kind: 'unit_mismatch',
        materialVariantKey: variantKey,
        specification: spec,
        csvUnit: rawUnit,
        reason: `Unsupported unit "${rawUnit}".`,
      });
      continue;
    }

    const expectedUnit = expectedUnitByVariantKey?.[variantKey];
    if (expectedUnit && expectedUnit !== rawUnit) {
      counts.unitMismatches += 1;
      items.push({
        rowNumber,
        kind: 'unit_mismatch',
        materialVariantKey: variantKey,
        specification: spec,
        csvUnit: rawUnit,
        expectedUnit,
        incomingRate: parsedRate,
        reason: `CSV unit "${rawUnit}" does not match expected variant unit "${expectedUnit}".`,
      });
      continue;
    }

    const prev = existingEntries[variantKey];
    const nextEntry: MaterialRateEntry = {
      materialRate: parsedRate,
      unit: rawUnit as QuantityUnit,
      source: 'csv_import',
      updatedAt: updatedAt || nowIso,
      ...(supplierName ? { supplierName } : {}),
      ...(supplierSku ? { supplierSku } : {}),
    };

    if (prev && Math.abs(prev.materialRate - parsedRate) < 1e-9 && prev.unit === nextEntry.unit) {
      counts.unchanged += 1;
      items.push({
        rowNumber,
        kind: 'unchanged',
        materialVariantKey: variantKey,
        specification: spec,
        csvUnit: rawUnit,
        previousRate: prev.materialRate,
        incomingRate: parsedRate,
      });
      continue;
    }

    if (preserveManualOverrides && prev?.source === 'manual_override') {
      counts.preservedManualOverrides += 1;
      items.push({
        rowNumber,
        kind: 'preserved_manual_override',
        materialVariantKey: variantKey,
        specification: spec,
        csvUnit: rawUnit,
        previousRate: prev.materialRate,
        incomingRate: parsedRate,
        supplierName: supplierName || undefined,
        supplierSku: supplierSku || undefined,
        updatedAt: nextEntry.updatedAt,
        reason: 'Existing manual override preserved',
      });
      continue;
    }

    applicableEntries[variantKey] = nextEntry;
    if (prev) {
      counts.updated += 1;
      items.push({
        rowNumber,
        kind: 'updated',
        materialVariantKey: variantKey,
        specification: spec,
        csvUnit: rawUnit,
        previousRate: prev.materialRate,
        incomingRate: parsedRate,
        supplierName: supplierName || undefined,
        supplierSku: supplierSku || undefined,
        updatedAt: nextEntry.updatedAt,
      });
    } else {
      counts.newEntries += 1;
      items.push({
        rowNumber,
        kind: 'new_entry',
        materialVariantKey: variantKey,
        specification: spec,
        csvUnit: rawUnit,
        incomingRate: parsedRate,
        supplierName: supplierName || undefined,
        supplierSku: supplierSku || undefined,
        updatedAt: nextEntry.updatedAt,
      });
    }
  }

  return { items, applicableEntries, counts };
}
