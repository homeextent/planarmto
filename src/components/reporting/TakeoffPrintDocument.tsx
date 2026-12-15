import React from 'react';
import type { CompanyBranding } from '../../types';
import type {
  ConsolidatedTakeoffRow,
  ProjectTakeoffReport,
} from '../../engine/reporting/projectTakeoffEngine';
import {
  formatCadCurrency,
  type ProjectPricingSummary,
} from '../../engine/reporting/materialPricing';
import { buildTakeoffExportTitle } from '../../utils/takeoffCsvExport';
import { formatTakeoffNumber } from './TakeoffReportTable';

interface TakeoffPrintDocumentProps {
  report: ProjectTakeoffReport;
  exportRows: readonly ConsolidatedTakeoffRow[];
  totalVisibleRowCount: number;
  includePricing: boolean;
  pricingSummary?: ProjectPricingSummary;
  branding?: CompanyBranding;
  photoUnderlayWorkspaceNames?: readonly string[];
}

export const TakeoffPrintDocument: React.FC<TakeoffPrintDocumentProps> = ({
  report,
  exportRows,
  totalVisibleRowCount,
  includePricing,
  pricingSummary,
  branding,
  photoUnderlayWorkspaceNames = [],
}) => {
  const isSubset = exportRows.length < totalVisibleRowCount;
  const title = buildTakeoffExportTitle(report);
  const dateStr = new Date().toISOString().split('T')[0];

  // Group exportRows by trade package for crisp print readability
  const tradeGroups = React.useMemo(() => {
    const map = new Map<string, { title: string; rows: ConsolidatedTakeoffRow[] }>();
    for (const row of exportRows) {
      const key = row.isMapped ? row.tradePackageId : 'unmapped';
      const label = row.isMapped ? row.tradePackageLabel : 'Unmapped Specialist Materials';
      let g = map.get(key);
      if (!g) {
        g = { title: label, rows: [] };
        map.set(key, g);
      }
      g.rows.push(row);
    }
    return Array.from(map.values());
  }, [exportRows]);

  return (
    <div
      className="bg-white text-slate-900 p-8 max-w-[1000px] mx-auto font-sans text-xs leading-normal"
      data-testid="takeoff-print-document"
    >
      {/* Header & Branding */}
      <div className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-4 mb-5">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">{title}</h1>
          <div className="text-sm font-semibold text-slate-700 mt-0.5 flex flex-wrap items-center gap-x-3">
            <span>{report.projectName}</span>
            {branding?.projectNumber && (
              <span className="text-xs font-medium text-slate-500">#{branding.projectNumber}</span>
            )}
          </div>
          {(branding?.clientName || branding?.jobsiteAddress) && (
            <div className="text-[11px] text-slate-700 mt-1 flex flex-wrap gap-x-4 gap-y-0.5">
              {branding.clientName && (
                <span>
                  <strong>Client:</strong> {branding.clientName}
                </span>
              )}
              {branding.jobsiteAddress && (
                <span>
                  <strong>Jobsite:</strong> {branding.jobsiteAddress}
                </span>
              )}
            </div>
          )}
          <div className="text-[11px] text-slate-600 mt-1 flex flex-wrap gap-x-4 gap-y-0.5">
            <span>Date: {dateStr}</span>
            {branding?.estimatorName && <span>Estimator: {branding.estimatorName}</span>}
            <span>
              Scope:{' '}
              {report.scopeMode === 'project'
                ? 'Entire Project'
                : report.scopeMode === 'workspace'
                  ? 'Single Workspace'
                  : `Selected Workspaces (${report.selectedWorkspaceIds.length})`}
            </span>
            {isSubset && (
              <span className="font-bold text-slate-900">
                Filtered Selection ({exportRows.length} of {totalVisibleRowCount} items)
              </span>
            )}
            <span>
              Mode:{' '}
              {includePricing
                ? 'Optional Material Pricing — Estimated Material Value (CAD)'
                : 'Unpriced Material Takeoff'}
            </span>
          </div>
        </div>
        {(branding?.companyName || branding?.logoUrl || branding?.contact || branding?.address) && (
          <div className="text-right text-[11px] text-slate-700 shrink-0">
            {branding.logoUrl && (
              <img
                src={branding.logoUrl}
                alt="Company Logo"
                className="h-10 max-w-[140px] object-contain ml-auto mb-1"
              />
            )}
            {branding.companyName && (
              <div className="font-bold text-sm text-slate-900">{branding.companyName}</div>
            )}
            {branding.contact && <div>{branding.contact}</div>}
            {branding.address && <div>{branding.address}</div>}
          </div>
        )}
      </div>

      {/* Completeness & Pricing Summary */}
      <div className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 mb-5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div>
          <strong>Takeoff Completeness:</strong> {report.completeness.status.toUpperCase()} (
          {exportRows.length} exported {exportRows.length === 1 ? 'item' : 'items'}
          {report.completeness.withheldRowCount > 0
            ? ` · ${report.completeness.withheldRowCount} withheld`
            : ''}
          )
        </div>
        {includePricing && pricingSummary && (
          <div className="text-right">
            <strong>Estimated Material Value (CAD):</strong>{' '}
            <span className="font-extrabold text-sm text-slate-900">
              {formatCadCurrency(pricingSummary.estimatedMaterialTotal)}
            </span>{' '}
            <span className="text-slate-600">
              ({pricingSummary.completeness.toUpperCase()}: {pricingSummary.pricedRowCount} of{' '}
              {pricingSummary.totalRowCount} priced)
            </span>
          </div>
        )}
      </div>

      {/* Site Photo Underlay Provenance Disclosure */}
      {photoUnderlayWorkspaceNames.length > 0 && (
        <div className="rounded-lg border border-sky-300 bg-sky-50 px-4 py-2 mb-4 text-[10.5px] text-slate-800">
          <strong>Site Photo Underlay Provenance:</strong> Exterior Elevation quantities from{' '}
          <strong>{photoUnderlayWorkspaceNames.join(', ')}</strong> are traced over site photography
          (single-plane rectification; out-of-plane projections and lens distortion may affect accuracy).
        </div>
      )}

      {/* Trade Tables */}
      <div className="space-y-5">
        {tradeGroups.map((group) => (
          <div key={group.title} className="break-inside-avoid">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 bg-slate-100 border border-slate-300 px-3 py-1.5">
              {group.title} ({group.rows.length})
            </h2>
            <table className="w-full table-fixed border-collapse border-x border-b border-slate-300 text-[11px]">
              <colgroup>
                <col style={{ width: includePricing ? '26%' : '28%' }} />
                <col style={{ width: includePricing ? '11%' : '14%' }} />
                <col style={{ width: includePricing ? '10%' : '12%' }} />
                <col style={{ width: includePricing ? '7%' : '9%' }} />
                <col style={{ width: includePricing ? '10%' : '12%' }} />
                <col style={{ width: includePricing ? '13%' : '15%' }} />
                {includePricing && <col style={{ width: '11%' }} />}
                {includePricing && <col style={{ width: '12%' }} />}
                {!includePricing && <col style={{ width: '10%' }} />}
              </colgroup>
              <thead>
                <tr className="bg-slate-50 border-b border-slate-300 text-[10px] uppercase text-slate-600">
                  <th className="py-1.5 px-2.5 text-left">Material & Specification</th>
                  <th className="py-1.5 px-2 text-left">Provenance</th>
                  <th className="py-1.5 px-2 text-right">Net Meas.</th>
                  <th className="py-1.5 px-2 text-right">Waste</th>
                  <th className="py-1.5 px-2 text-right">Adjusted</th>
                  <th className="py-1.5 px-2 text-right">Final Purchase</th>
                  {includePricing ? (
                    <>
                      <th className="py-1.5 px-2 text-right">Rate</th>
                      <th className="py-1.5 px-2.5 text-right">Est. Value</th>
                    </>
                  ) : (
                    <th className="py-1.5 px-2.5 text-right">Status</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {group.rows.map((row) => {
                  const p = includePricing
                    ? pricingSummary?.byVariantKey[row.materialVariantKey]
                    : undefined;
                  return (
                    <tr key={row.materialVariantKey}>
                      <td className="py-1.5 px-2.5 align-top">
                        <div className="font-semibold text-slate-900">
                          {row.specification}
                          {row.origin === 'manual_sourced' ? ' [Manual]' : ''}
                        </div>
                        <div className="text-[10px] text-slate-600">{row.constructionUse}</div>
                      </td>
                      <td className="py-1.5 px-2 align-top text-[10px] text-slate-600">
                        {Array.from(new Set(row.sourceProvenance.map((sp) => sp.workspaceName))).join(', ')}
                      </td>
                      <td className="py-1.5 px-2 align-top text-right tabular-nums">
                        {formatTakeoffNumber(row.measuredSubtotal, row.measurementUnit)}{' '}
                        {row.measurementUnit}
                      </td>
                      <td className="py-1.5 px-2 align-top text-right tabular-nums">
                        {row.wastePercent !== null ? `${row.wastePercent}%` : '—'}
                      </td>
                      <td className="py-1.5 px-2 align-top text-right tabular-nums">
                        {row.adjustedQuantity !== null
                          ? `${formatTakeoffNumber(row.adjustedQuantity, row.measurementUnit)} ${row.measurementUnit}`
                          : 'Withheld'}
                      </td>
                      <td className="py-1.5 px-2 align-top text-right tabular-nums font-semibold">
                        {row.finalPurchaseQuantity !== null && row.finalPurchaseUnit
                          ? `${formatTakeoffNumber(row.finalPurchaseQuantity, row.finalPurchaseUnit)} ${row.finalPurchaseUnit}`
                          : 'Withheld'}
                        {row.conversionConfidence === 'default_preset_assumed' && (
                          <div className="text-[9px] font-normal text-slate-500">Assumed Preset</div>
                        )}
                      </td>
                      {includePricing ? (
                        <>
                          <td className="py-1.5 px-2 align-top text-right tabular-nums">
                            {p && p.materialRate !== null
                              ? `${formatCadCurrency(p.materialRate)}/${p.rateUnit}`
                              : 'Unpriced'}
                          </td>
                          <td className="py-1.5 px-2.5 align-top text-right tabular-nums font-semibold">
                            {p?.pricingStatus === 'priced' && p.estimatedMaterialValue !== null
                              ? formatCadCurrency(p.estimatedMaterialValue)
                              : p?.pricingStatus === 'unit_mismatch'
                                ? 'Unit Mismatch'
                                : p?.pricingStatus === 'withheld_unresolved'
                                  ? 'Withheld'
                                  : 'Unpriced'}
                          </td>
                        </>
                      ) : (
                        <td className="py-1.5 px-2.5 align-top text-right text-[10px]">
                          {row.status === 'authoritative'
                            ? 'OK'
                            : row.status === 'manual_sourced'
                              ? 'Manual'
                              : 'Withheld'}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>

      {/* Disclosures: Exclusions & Unresolved */}
      {report.exclusions.length > 0 && (
        <div className="mt-5 pt-3 border-t border-slate-300">
          <h3 className="text-[11px] font-bold uppercase text-slate-800 mb-1">
            Explicit Exclusions With Reasons
          </h3>
          <ul className="list-disc pl-5 text-[10px] text-slate-700 space-y-0.5">
            {report.exclusions.map((ex, i) => (
              <li key={i}>
                <strong>{ex.label}:</strong> {ex.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {report.issues.length > 0 && (
        <div className="mt-4 pt-3 border-t border-slate-300">
          <h3 className="text-[11px] font-bold uppercase text-amber-800 mb-1">
            Unresolved Requirements, Scale Gates & Conflicts
          </h3>
          <ul className="list-disc pl-5 text-[10px] text-slate-700 space-y-0.5">
            {report.issues.map((iss, i) => (
              <li key={i}>
                [{iss.severity.toUpperCase()}] {iss.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {includePricing && (
        <div className="mt-4 pt-2 border-t border-slate-200 text-[10px] text-slate-500">
          Note: Estimated Material Value reflects Adjusted Quantity × Normalized Material Unit Rate (CAD) and excludes labour, taxes, delivery, overhead, profit, and full-pack supplier invoice rounding.
        </div>
      )}
    </div>
  );
};
