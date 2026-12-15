/**
 * C.2C — Native Vector jsPDF Contractor-Ready Takeoff PDF Exporter.
 *
 * Generates crisp, selectable, multi-page vector PDFs directly via `jsPDF`
 * (eliminating `html2canvas` / Tailwind v4 `oklch(...)` rasterization failures).
 */

import { jsPDF } from 'jspdf';
import type { CompanyBranding } from '../types';
import type {
  ConsolidatedTakeoffRow,
  ProjectTakeoffReport,
} from '../engine/reporting/projectTakeoffEngine';
import {
  formatCadCurrency,
  type ProjectPricingSummary,
} from '../engine/reporting/materialPricing';
import {
  buildTakeoffExportFilename,
  buildTakeoffExportTitle,
} from './takeoffCsvExport';

export interface TakeoffVectorPdfOptions {
  report: ProjectTakeoffReport;
  exportRows: readonly ConsolidatedTakeoffRow[];
  totalVisibleRowCount: number;
  includePricing: boolean;
  pricingSummary?: ProjectPricingSummary;
  branding?: CompanyBranding;
  exportDateIso?: string;
  photoUnderlayWorkspaceNames?: readonly string[];
}

function formatQty(value: number, unit: string): string {
  if (!Number.isFinite(value)) return '-';
  if (
    unit === 'EA' ||
    unit.startsWith('sticks') ||
    unit.startsWith('sheets') ||
    unit.startsWith('rolls') ||
    unit.startsWith('bundles')
  ) {
    return Math.round(value).toLocaleString('en-CA');
  }
  if (unit === 'CY') {
    return value.toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return value.toLocaleString('en-CA', { maximumFractionDigits: 2 });
}

export function exportTakeoffVectorPdf(options: TakeoffVectorPdfOptions): boolean {
  const {
    report,
    exportRows,
    totalVisibleRowCount,
    includePricing,
    pricingSummary,
    branding,
    exportDateIso = new Date().toISOString(),
    photoUnderlayWorkspaceNames = [],
  } = options;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
    compress: true,
  });

  const pageWidth = 215.9;
  const pageHeight = 279.4;
  const marginX = 12;
  const marginTop = 14;
  const marginBottom = 14;
  const contentWidth = pageWidth - marginX * 2;
  let y = marginTop;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - marginBottom) {
      pdf.addPage();
      y = marginTop;
    }
  };

  const title = buildTakeoffExportTitle(report);
  const dateStr = exportDateIso.split('T')[0];
  const isSubset = exportRows.length < totalVisibleRowCount;

  // --- 1. Header & Branding ---
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.text(title, marginX, y);

  // Right-side company branding block
  let rightY = marginTop;
  if (branding?.companyName || branding?.contact || branding?.address) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    if (branding.companyName) {
      pdf.text(branding.companyName, pageWidth - marginX, rightY, { align: 'right' });
      rightY += 4.2;
    }
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(71, 85, 105);
    if (branding.contact) {
      pdf.text(branding.contact, pageWidth - marginX, rightY, { align: 'right' });
      rightY += 3.6;
    }
    if (branding.address) {
      pdf.text(branding.address, pageWidth - marginX, rightY, { align: 'right' });
      rightY += 3.6;
    }
  }

  y += 5.5;
  pdf.setTextColor(51, 65, 85);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  const projectLine = branding?.projectNumber
    ? `${report.projectName}  (#${branding.projectNumber})`
    : report.projectName;
  pdf.text(projectLine, marginX, y);
  y += 4.5;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.2);
  pdf.setTextColor(71, 85, 105);
  if (branding?.clientName || branding?.jobsiteAddress) {
    const clientParts: string[] = [];
    if (branding.clientName) clientParts.push(`Client: ${branding.clientName}`);
    if (branding.jobsiteAddress) clientParts.push(`Jobsite: ${branding.jobsiteAddress}`);
    pdf.text(clientParts.join('   |   '), marginX, y);
    y += 4;
  }

  const scopeLabel =
    report.scopeMode === 'project'
      ? 'Entire Project'
      : report.scopeMode === 'workspace'
        ? 'Single Workspace'
        : `Selected Workspaces (${report.selectedWorkspaceIds.length})`;
  const metaParts = [`Date: ${dateStr}`, `Scope: ${scopeLabel}`];
  if (branding?.estimatorName) metaParts.push(`Estimator: ${branding.estimatorName}`);
  if (isSubset) {
    metaParts.push(`Filtered Selection (${exportRows.length} of ${totalVisibleRowCount} items)`);
  }
  pdf.text(metaParts.join('   |   '), marginX, y);
  y = Math.max(y + 4, rightY + 2);

  // Header divider
  pdf.setDrawColor(15, 23, 42);
  pdf.setLineWidth(0.5);
  pdf.line(marginX, y, pageWidth - marginX, y);
  y += 4.5;

  // --- 2. Completeness & Pricing Summary Bar ---
  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(203, 213, 225);
  pdf.setLineWidth(0.25);
  pdf.roundedRect(marginX, y, contentWidth, 9, 1.5, 1.5, 'FD');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.2);
  pdf.setTextColor(15, 23, 42);
  const compText = `Completeness: ${report.completeness.status.toUpperCase()} (${exportRows.length} exported ${
    exportRows.length === 1 ? 'item' : 'items'
  }${report.completeness.withheldRowCount > 0 ? ` · ${report.completeness.withheldRowCount} withheld` : ''})`;
  pdf.text(compText, marginX + 3, y + 5.7);

  if (includePricing && pricingSummary) {
    const priceText = `Est. Material Value (CAD): ${formatCadCurrency(
      pricingSummary.estimatedMaterialTotal
    )} (${pricingSummary.completeness.toUpperCase()}: ${pricingSummary.pricedRowCount}/${pricingSummary.totalRowCount} priced)`;
    pdf.text(priceText, pageWidth - marginX - 3, y + 5.7, { align: 'right' });
  } else {
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(100, 116, 139);
    pdf.text('Unpriced Material Takeoff', pageWidth - marginX - 3, y + 5.7, { align: 'right' });
  }
  y += 13;

  if (photoUnderlayWorkspaceNames.length > 0) {
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(7.6);
    pdf.setTextColor(30, 64, 175);
    const note = `Site Photo Underlay Provenance: Elevation quantities from ${photoUnderlayWorkspaceNames.join(', ')} are traced over site photography (single-plane rectification; out-of-plane projections and lens distortion may affect accuracy).`;
    const wrapped = pdf.splitTextToSize(note, contentWidth);
    ensureSpace(wrapped.length * 3.6 + 2);
    pdf.text(wrapped, marginX, y);
    y += wrapped.length * 3.6 + 2.5;
  }

  // --- 3. Trade-Grouped Tables ---
  const tradeGroups = new Map<string, { title: string; rows: ConsolidatedTakeoffRow[] }>();
  for (const row of exportRows) {
    const key = row.isMapped ? row.tradePackageId : 'unmapped';
    const label = row.isMapped ? row.tradePackageLabel : 'Unmapped Specialist Materials';
    let g = tradeGroups.get(key);
    if (!g) {
      g = { title: label, rows: [] };
      tradeGroups.set(key, g);
    }
    g.rows.push(row);
  }

  // Column x-positions & widths (in mm, summing to contentWidth = 191.9 mm)
  const cols = includePricing
    ? {
        spec: { x: marginX + 2, w: 50 },
        prov: { x: marginX + 54, w: 20 },
        net: { x: marginX + 94, align: 'right' as const },
        waste: { x: marginX + 107, align: 'right' as const },
        adj: { x: marginX + 126, align: 'right' as const },
        purch: { x: marginX + 152, align: 'right' as const },
        rate: { x: marginX + 170, align: 'right' as const },
        val: { x: pageWidth - marginX - 2, align: 'right' as const },
      }
    : {
        spec: { x: marginX + 2, w: 58 },
        prov: { x: marginX + 62, w: 24 },
        net: { x: marginX + 109, align: 'right' as const },
        waste: { x: marginX + 123, align: 'right' as const },
        adj: { x: marginX + 144, align: 'right' as const },
        purch: { x: marginX + 173, align: 'right' as const },
        status: { x: pageWidth - marginX - 2, align: 'right' as const },
      };

  const drawTableHeader = () => {
    pdf.setFillColor(241, 245, 249);
    pdf.setDrawColor(203, 213, 225);
    pdf.rect(marginX, y, contentWidth, 6, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7);
    pdf.setTextColor(71, 85, 105);
    pdf.text('MATERIAL & SPECIFICATION', cols.spec.x, y + 4.1);
    pdf.text('PROVENANCE', cols.prov.x, y + 4.1);
    pdf.text('NET MEAS.', cols.net.x, y + 4.1, { align: 'right' });
    pdf.text('WASTE', cols.waste.x, y + 4.1, { align: 'right' });
    pdf.text('ADJUSTED', cols.adj.x, y + 4.1, { align: 'right' });
    pdf.text('PURCHASE', cols.purch.x, y + 4.1, { align: 'right' });
    if (includePricing && 'rate' in cols && 'val' in cols) {
      pdf.text('RATE', cols.rate.x, y + 4.1, { align: 'right' });
      pdf.text('EST. VALUE', cols.val.x, y + 4.1, { align: 'right' });
    } else if ('status' in cols) {
      pdf.text('STATUS', cols.status.x, y + 4.1, { align: 'right' });
    }
    y += 6;
  };

  for (const group of tradeGroups.values()) {
    ensureSpace(18);
    // Trade section banner
    pdf.setFillColor(226, 232, 240);
    pdf.setDrawColor(148, 163, 184);
    pdf.rect(marginX, y, contentWidth, 6.5, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(15, 23, 42);
    pdf.text(`${group.title.toUpperCase()} (${group.rows.length})`, marginX + 2.5, y + 4.4);
    y += 6.5;

    drawTableHeader();

    for (const row of group.rows) {
      const specTitle =
        row.origin === 'manual_sourced' ? `${row.specification} [Manual]` : row.specification;
      const specLines = pdf.splitTextToSize(specTitle, cols.spec.w) as string[];
      const useLines = pdf.splitTextToSize(row.constructionUse, cols.spec.w) as string[];
      const provUnique = Array.from(
        new Set(row.sourceProvenance.map((sp) => sp.workspaceName))
      ).join(', ');
      const provLines = pdf.splitTextToSize(provUnique, cols.prov.w) as string[];

      const lineCount = Math.max(specLines.length + Math.min(useLines.length, 1), provLines.length, 1);
      const rowHeight = Math.max(7.5, lineCount * 3.6 + 2.5);

      if (y + rowHeight > pageHeight - marginBottom) {
        pdf.addPage();
        y = marginTop;
        drawTableHeader();
      }

      pdf.setDrawColor(226, 232, 240);
      pdf.line(marginX, y + rowHeight, pageWidth - marginX, y + rowHeight);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7.6);
      pdf.setTextColor(15, 23, 42);
      pdf.text(specLines, cols.spec.x, y + 3.8);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(6.6);
      pdf.setTextColor(100, 116, 139);
      if (useLines.length > 0) {
        pdf.text(useLines[0], cols.spec.x, y + 3.8 + specLines.length * 3.3);
      }

      pdf.setFontSize(7);
      pdf.text(provLines, cols.prov.x, y + 3.8);

      pdf.setFontSize(7.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text(
        `${formatQty(row.measuredSubtotal, row.measurementUnit)} ${row.measurementUnit}`,
        cols.net.x,
        y + 3.8,
        { align: 'right' }
      );
      pdf.text(row.wastePercent !== null ? `${row.wastePercent}%` : '-', cols.waste.x, y + 3.8, {
        align: 'right',
      });
      pdf.text(
        row.adjustedQuantity !== null
          ? `${formatQty(row.adjustedQuantity, row.measurementUnit)} ${row.measurementUnit}`
          : 'Withheld',
        cols.adj.x,
        y + 3.8,
        { align: 'right' }
      );

      pdf.setFont('helvetica', 'bold');
      const purchText =
        row.finalPurchaseQuantity !== null && row.finalPurchaseUnit
          ? `${formatQty(row.finalPurchaseQuantity, row.finalPurchaseUnit)} ${row.finalPurchaseUnit}`
          : 'Withheld';
      pdf.text(purchText, cols.purch.x, y + 3.8, { align: 'right' });

      if (includePricing && 'rate' in cols && 'val' in cols) {
        const p = pricingSummary?.byVariantKey[row.materialVariantKey];
        pdf.setFont('helvetica', 'normal');
        const rateText =
          p && p.materialRate !== null
            ? `${formatCadCurrency(p.materialRate)}/${p.rateUnit}`
            : 'Unpriced';
        pdf.text(rateText, cols.rate.x, y + 3.8, { align: 'right' });

        pdf.setFont('helvetica', 'bold');
        const valText =
          p?.pricingStatus === 'priced' && p.estimatedMaterialValue !== null
            ? formatCadCurrency(p.estimatedMaterialValue)
            : p?.pricingStatus === 'unit_mismatch'
              ? 'Unit Mismatch'
              : p?.pricingStatus === 'withheld_unresolved'
                ? 'Withheld'
                : 'Unpriced';
        pdf.text(valText, cols.val.x, y + 3.8, { align: 'right' });
      } else if ('status' in cols) {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7);
        const stText =
          row.status === 'authoritative'
            ? 'OK'
            : row.status === 'manual_sourced'
              ? 'Manual'
              : 'Withheld';
        pdf.text(stText, cols.status.x, y + 3.8, { align: 'right' });
      }

      y += rowHeight;
    }

    y += 4;
  }

  // --- 4. Disclosures: Exclusions & Unresolved ---
  if (report.exclusions.length > 0) {
    ensureSpace(14);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(15, 23, 42);
    pdf.text('EXPLICIT EXCLUSIONS WITH REASONS', marginX, y);
    y += 4;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.4);
    pdf.setTextColor(51, 65, 85);
    for (const ex of report.exclusions) {
      const wrapped = pdf.splitTextToSize(`• ${ex.label}: ${ex.reason}`, contentWidth) as string[];
      ensureSpace(wrapped.length * 3.5 + 1.5);
      pdf.text(wrapped, marginX + 1, y);
      y += wrapped.length * 3.5 + 1;
    }
    y += 3;
  }

  if (report.issues.length > 0) {
    ensureSpace(14);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(146, 64, 14);
    pdf.text('UNRESOLVED REQUIREMENTS, SCALE GATES & CONFLICTS', marginX, y);
    y += 4;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.4);
    pdf.setTextColor(51, 65, 85);
    for (const iss of report.issues) {
      const wrapped = pdf.splitTextToSize(
        `• [${iss.severity.toUpperCase()}] ${iss.message}`,
        contentWidth
      ) as string[];
      ensureSpace(wrapped.length * 3.5 + 1.5);
      pdf.text(wrapped, marginX + 1, y);
      y += wrapped.length * 3.5 + 1;
    }
    y += 3;
  }

  if (includePricing) {
    ensureSpace(10);
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(7);
    pdf.setTextColor(100, 116, 139);
    const note = pdf.splitTextToSize(
      'Note: Estimated Material Value reflects Adjusted Quantity × Normalized Material Unit Rate (CAD) and excludes labour, taxes, delivery, overhead, profit, and full-pack supplier invoice rounding.',
      contentWidth
    ) as string[];
    pdf.text(note, marginX, y);
  }

  const fileName = buildTakeoffExportFilename(report, 'pdf', exportDateIso);
  pdf.save(fileName);
  return true;
}
