/**
 * C.2B — Trade-Scoped & Row-Selection-Scoped Contractor Takeoff CSV Exporter.
 *
 * Pure deterministic RFC-4180 generator supporting both Unpriced and Optional Priced
 * (`Estimated Material Value`) modes, with explicit `Filtered Selection (X of Y items)`
 * disclosure when a transient row subset is exported.
 */

import type { CompanyBranding } from '../types';
import { TAKEOFF_TRADE_PACKAGE_LABELS } from '../engine/models/takeoffReporting';
import type {
  ConsolidatedTakeoffRow,
  ProjectTakeoffReport,
} from '../engine/reporting/projectTakeoffEngine';
import type { ProjectPricingSummary } from '../engine/reporting/materialPricing';
import { escapeCsvCell } from '../engine/reporting/materialCsvExchange';

export interface TakeoffCsvExportOptions {
  report: ProjectTakeoffReport;
  /** Rows to export (full filtered report or transient row-selection subset). */
  exportRows: readonly ConsolidatedTakeoffRow[];
  /** Total visible rows before transient checkbox subsetting. */
  totalVisibleRowCount: number;
  includePricing: boolean;
  pricingSummary?: ProjectPricingSummary;
  branding?: CompanyBranding;
  exportDateIso?: string;
  /** ELEV-PHOTO-R1: Active workspace names backed by rectified site-photo underlays. */
  photoUnderlayWorkspaceNames?: string[];
}

export function buildTakeoffExportTitle(report: ProjectTakeoffReport): string {
  if (report.selectedTradePackageIds.length === 1) {
    return `Material Takeoff — ${TAKEOFF_TRADE_PACKAGE_LABELS[report.selectedTradePackageIds[0]]} Package`;
  }
  if (report.selectedTradePackageIds.length > 1) {
    const names = report.selectedTradePackageIds.map((id) => TAKEOFF_TRADE_PACKAGE_LABELS[id]);
    return `Material Takeoff — Selected Trades (${names.join(', ')})`;
  }
  return 'Consolidated Material Takeoff — All Trades';
}

export function buildTakeoffExportFilename(
  report: ProjectTakeoffReport,
  extension: 'csv' | 'pdf',
  exportDateIso = new Date().toISOString()
): string {
  const safeProject = (report.projectName || 'PlanarMTO_Project')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const tradeSlug =
    report.selectedTradePackageIds.length === 1
      ? TAKEOFF_TRADE_PACKAGE_LABELS[report.selectedTradePackageIds[0]]
          .replace(/[^a-zA-Z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
      : report.selectedTradePackageIds.length > 1
        ? 'Selected_Trades'
        : 'All_Trades';
  const datePart = exportDateIso.split('T')[0];
  return `${safeProject}_${tradeSlug}_Takeoff_${datePart}.${extension}`;
}

export function generateTakeoffCsv(options: TakeoffCsvExportOptions): string {
  const {
    report,
    exportRows,
    totalVisibleRowCount,
    includePricing,
    pricingSummary,
    branding,
    exportDateIso = new Date().toISOString(),
    photoUnderlayWorkspaceNames,
  } = options;

  const hasPhotoUnderlays = Boolean(
    photoUnderlayWorkspaceNames && photoUnderlayWorkspaceNames.length > 0
  );

  const isSubset = exportRows.length < totalVisibleRowCount;
  const lines: string[] = [];
  const pushRow = (cells: Array<string | number | undefined | null>) =>
    lines.push(cells.map(escapeCsvCell).join(','));

  // 1. Metadata Header Block
  pushRow(['Report Title', buildTakeoffExportTitle(report)]);
  pushRow(['Project Name', report.projectName]);
  if (branding?.projectNumber) pushRow(['Project Number', branding.projectNumber]);
  if (branding?.clientName) pushRow(['Client Name', branding.clientName]);
  if (branding?.jobsiteAddress) pushRow(['Jobsite Address', branding.jobsiteAddress]);
  if (branding?.companyName) pushRow(['Company', branding.companyName]);
  if (branding?.estimatorName) pushRow(['Estimator', branding.estimatorName]);
  pushRow(['Export Date', exportDateIso.split('T')[0]]);
  pushRow([
    'Workspace Scope',
    report.scopeMode === 'project'
      ? 'Entire Project'
      : report.scopeMode === 'workspace'
        ? 'Single Workspace'
        : `Selected Workspaces (${report.selectedWorkspaceIds.length})`,
  ]);
  if (isSubset) {
    pushRow([
      'Row Selection',
      `Filtered Selection (${exportRows.length} of ${totalVisibleRowCount} items)`,
    ]);
  }
  pushRow([
    'Pricing Mode',
    includePricing
      ? 'Optional Material Pricing — Estimated Material Value (CAD)'
      : 'Unpriced Material Takeoff',
  ]);
  pushRow(['Completeness Status', report.completeness.status.toUpperCase()]);
  if (hasPhotoUnderlays && photoUnderlayWorkspaceNames) {
    pushRow(['Site Photo Underlays', photoUnderlayWorkspaceNames.join('; ')]);
  }
  pushRow([]);

  // 2. Main Material Schedule
  const headers = [
    'Trade Package',
    'Origin',
    'Material Variant Key',
    'Material & Specification',
    'Construction Use',
    'Purchasing Attributes',
    'Provenance',
    '1. Net Measured Qty',
    'Measured Unit',
    '2. Waste %',
    '3. Adjusted Qty',
    '4. Final Purchase Qty',
    'Purchase Unit',
    'Conversion Confidence',
    'Status',
  ];
  if (includePricing) {
    headers.push(
      'Material Rate (CAD)',
      'Pricing Unit',
      'Estimated Material Value (CAD)',
      'Pricing Status',
      'Rate Source'
    );
  }
  pushRow(headers);

  for (const row of exportRows) {
    const prov = row.sourceProvenance
      .map((p) =>
        p.sourceReference ? `${p.workspaceName} (${p.sourceReference})` : p.workspaceName
      )
      .join('; ');
    const baseCells: Array<string | number | undefined | null> = [
      row.tradePackageLabel,
      row.origin === 'manual_sourced' ? 'Manual (Sourced)' : 'Specialist Measured',
      row.materialVariantKey,
      row.specification,
      row.constructionUse,
      row.purchasingAttributes,
      prov,
      row.measuredSubtotal.toFixed(2),
      row.measurementUnit,
      row.wastePercent !== null ? `${row.wastePercent}%` : 'Withheld',
      row.adjustedQuantity !== null ? row.adjustedQuantity.toFixed(2) : 'Withheld',
      row.finalPurchaseQuantity !== null ? row.finalPurchaseQuantity : 'Withheld',
      row.finalPurchaseUnit ?? '',
      row.conversionConfidence === 'confirmed_product_spec'
        ? 'Confirmed Spec'
        : row.conversionConfidence === 'default_preset_assumed'
          ? 'Assumed Preset'
          : 'None',
      row.status,
    ];

    if (includePricing) {
      const p = pricingSummary?.byVariantKey[row.materialVariantKey];
      baseCells.push(
        p && p.materialRate !== null ? p.materialRate.toFixed(2) : '',
        row.pricingBasisUnit,
        p && p.estimatedMaterialValue !== null ? p.estimatedMaterialValue.toFixed(2) : '',
        p ? p.pricingStatus : 'unpriced',
        p?.rateSource ?? ''
      );
    }
    pushRow(baseCells);
  }

  // Optional Material Value Summary Row
  if (includePricing && pricingSummary) {
    pushRow([]);
    pushRow([
      'Estimated Material Value Total (CAD)',
      pricingSummary.estimatedMaterialTotal.toFixed(2),
      'Pricing Completeness',
      `${pricingSummary.completeness.toUpperCase()} (${pricingSummary.pricedRowCount} of ${pricingSummary.totalRowCount} items priced)`,
    ]);
  }

  // 3. Informational Equivalents (Non-Additive)
  if (report.informationalRows.length > 0) {
    pushRow([]);
    pushRow(['Informational Equivalents (Non-Additive — Excluded from Purchasing & Pricing)']);
    pushRow(['Trade Package', 'Specification', 'Quantity', 'Unit', 'Workspaces', 'Note']);
    for (const info of report.informationalRows) {
      pushRow([
        info.tradePackageLabel,
        info.specification,
        info.quantity.toFixed(2),
        info.unit,
        info.workspaceNames.join('; '),
        info.note,
      ]);
    }
  }

  // 4. Explicit Exclusions (With Reasons)
  if (report.exclusions.length > 0) {
    pushRow([]);
    pushRow(['Explicit Exclusions (With Reasons)']);
    pushRow(['Source', 'Workspace', 'Item', 'Reason']);
    for (const ex of report.exclusions) {
      pushRow([ex.source, ex.workspaceName ?? '', ex.label, ex.reason]);
    }
  }

  // 5. Unresolved Requirements & Conflicts
  if (report.issues.length > 0 || hasPhotoUnderlays) {
    pushRow([]);
    pushRow(['Unresolved Requirements, Scale Gates & Conflicts']);
    pushRow(['Severity', 'Code', 'Workspace', 'Message']);
    for (const iss of report.issues) {
      pushRow([iss.severity, iss.code, iss.workspaceName ?? '', iss.message]);
    }
    if (hasPhotoUnderlays && photoUnderlayWorkspaceNames) {
      pushRow([
        'info',
        'ELEV-PHOTO-R1',
        photoUnderlayWorkspaceNames.join('; '),
        'Exterior elevation measurements derived from rectified site photo underlay(s); verify critical dimensions on site before ordering.',
      ]);
    }
  }

  return lines.join('\n');
}
