import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit2,
  Info,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { ConsolidatedTakeoffRow } from '../../engine/reporting/projectTakeoffEngine';
import type { TakeoffTradePackageId } from '../../engine/models/takeoffReporting';
import {
  formatCadCurrency,
  type ProjectPricingSummary,
} from '../../engine/reporting/materialPricing';

interface TakeoffReportTableProps {
  rows: ConsolidatedTakeoffRow[];
  groupBy: 'trade' | 'workspace';
  /** Transient deselected variant keys (all visible rows are selected by default). */
  deselectedKeys?: ReadonlySet<string>;
  onToggleRowSelected?: (materialVariantKey: string, selected: boolean) => void;
  onToggleGroupSelected?: (variantKeys: string[], selected: boolean) => void;
  showPricing?: boolean;
  pricingSummary?: ProjectPricingSummary;
  tradeWasteOverrides?: Partial<Record<TakeoffTradePackageId, number>>;
  onTradeWasteOverrideChange?: (
    tradePackageId: TakeoffTradePackageId,
    wastePercent: number | undefined
  ) => void;
  onRowWasteOverrideChange: (materialVariantKey: string, wastePercent: number | undefined) => void;
  onEditManualItem: (manualItemId: string) => void;
  onDeleteManualItem: (manualItemId: string) => void;
}

export function formatTakeoffNumber(value: number, unit: string): string {
  if (!Number.isFinite(value)) return '—';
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

interface RowGroup {
  groupKey: string;
  tradePackageId?: TakeoffTradePackageId;
  title: string;
  rows: ConsolidatedTakeoffRow[];
}

export const TakeoffReportTable: React.FC<TakeoffReportTableProps> = ({
  rows,
  groupBy,
  deselectedKeys,
  onToggleRowSelected,
  onToggleGroupSelected,
  showPricing = false,
  pricingSummary,
  tradeWasteOverrides,
  onTradeWasteOverrideChange,
  onRowWasteOverrideChange,
  onEditManualItem,
  onDeleteManualItem,
}) => {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [editingWasteKey, setEditingWasteKey] = useState<string | null>(null);
  const [wasteInput, setWasteInput] = useState<string>('');

  const groups: RowGroup[] = React.useMemo(() => {
    const map = new Map<string, RowGroup>();
    for (const row of rows) {
      if (groupBy === 'trade') {
        const gKey = row.isMapped ? row.tradePackageId : 'unmapped';
        const title = row.isMapped ? row.tradePackageLabel : 'Unmapped Specialist Materials';
        let g = map.get(gKey);
        if (!g) {
          g = {
            groupKey: gKey,
            tradePackageId: row.isMapped ? row.tradePackageId : undefined,
            title,
            rows: [],
          };
          map.set(gKey, g);
        }
        g.rows.push(row);
      } else {
        const wsNames = Array.from(new Set<string>(row.sourceProvenance.map((p) => p.workspaceName)));
        const title: string =
          wsNames.length === 1
            ? wsNames[0]
            : wsNames.length > 1
              ? 'Multiple Workspaces (Consolidated)'
              : 'Unassigned';
        let g = map.get(title);
        if (!g) {
          g = { groupKey: title, title, rows: [] };
          map.set(title, g);
        }
        g.rows.push(row);
      }
    }
    return Array.from(map.values());
  }, [rows, groupBy]);

  const toggleGroup = (key: string) =>
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));

  const commitWasteEdit = (materialVariantKey: string) => {
    const trimmed = wasteInput.trim();
    if (trimmed === '') {
      onRowWasteOverrideChange(materialVariantKey, undefined);
    } else {
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
        onRowWasteOverrideChange(materialVariantKey, parsed);
      }
    }
    setEditingWasteKey(null);
  };

  const hasSelectionControls = Boolean(onToggleRowSelected && onToggleGroupSelected);

  return (
    <div className="space-y-3" data-testid="takeoff-report-table">
      {groups.map((group) => {
        const isCollapsed = !!collapsed[group.groupKey];
        const withheldInGroup = group.rows.filter(
          (r) => r.status !== 'authoritative' && r.status !== 'manual_sourced'
        ).length;
        const hasWasteApplicableRows = group.rows.some(
          (r) => r.wasteConversionPolicy === 'waste_applicable'
        );
        const currentTradeWaste =
          group.tradePackageId !== undefined
            ? tradeWasteOverrides?.[group.tradePackageId]
            : undefined;

        const groupVariantKeys = group.rows.map((r) => r.materialVariantKey);
        const selectedInGroup = groupVariantKeys.filter((k) => !deselectedKeys?.has(k)).length;
        const allSelectedInGroup = selectedInGroup === group.rows.length;

        return (
          <section
            key={group.groupKey}
            className="rounded-xl border border-slate-800 bg-slate-900/90 overflow-hidden shadow-sm"
          >
            <div className="w-full px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-slate-950/70 hover:bg-slate-950 border-b border-slate-800/80 transition-colors">
              <div className="flex items-center gap-2.5">
                {hasSelectionControls && (
                  <input
                    type="checkbox"
                    aria-label={`Select all items in ${group.title}`}
                    data-testid={`group-select-${group.groupKey}`}
                    checked={allSelectedInGroup}
                    onChange={(e) =>
                      onToggleGroupSelected?.(groupVariantKeys, e.target.checked)
                    }
                    className="rounded border-slate-600 bg-slate-950 text-sky-500 cursor-pointer"
                    title={
                      allSelectedInGroup
                        ? `Uncheck all items in ${group.title} for export`
                        : `Select all items in ${group.title} for export`
                    }
                  />
                )}
                <button
                  type="button"
                  onClick={() => toggleGroup(group.groupKey)}
                  className="flex items-center gap-2 text-left cursor-pointer"
                >
                  {isCollapsed ? (
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-100">
                    {group.title}
                  </span>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                    {hasSelectionControls && selectedInGroup < group.rows.length
                      ? `${selectedInGroup}/${group.rows.length} selected`
                      : `${group.rows.length} ${group.rows.length === 1 ? 'item' : 'items'}`}
                  </span>
                  {withheldInGroup > 0 && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-950/80 border border-amber-500/40 text-amber-300">
                      {withheldInGroup} withheld
                    </span>
                  )}
                </button>
              </div>

              {groupBy === 'trade' &&
                group.tradePackageId &&
                hasWasteApplicableRows &&
                onTradeWasteOverrideChange && (
                  <div
                    className="flex items-center gap-1.5 text-[11px] text-slate-300"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <label
                      htmlFor={`trade-waste-${group.tradePackageId}`}
                      className="text-slate-400 font-medium"
                    >
                      Trade Waste:
                    </label>
                    <input
                      id={`trade-waste-${group.tradePackageId}`}
                      data-testid={`trade-waste-input-${group.tradePackageId}`}
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={currentTradeWaste ?? ''}
                      placeholder="Default"
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (raw === '') {
                          onTradeWasteOverrideChange(group.tradePackageId!, undefined);
                          return;
                        }
                        const parsed = Number(raw);
                        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
                          onTradeWasteOverrideChange(group.tradePackageId!, parsed);
                        }
                      }}
                      title="Applies to waste-applicable materials in this trade (preserves row overrides and leaves discrete counts / pre-counted joists unaffected)"
                      className="w-16 rounded bg-slate-900 border border-slate-700 focus:border-sky-500 px-1.5 py-0.5 text-right text-xs text-slate-100 tabular-nums focus:outline-none placeholder:text-slate-500"
                    />
                    <span className="text-slate-400">%</span>
                    {currentTradeWaste !== undefined && (
                      <button
                        type="button"
                        onClick={() =>
                          onTradeWasteOverrideChange(group.tradePackageId!, undefined)
                        }
                        className="text-[10px] text-slate-400 hover:text-white px-1 cursor-pointer"
                        title="Reset trade waste to suggested defaults"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                )}
            </div>

            {!isCollapsed && (
              <div className="overflow-x-auto">
                <table className="w-full table-fixed text-xs border-collapse min-w-[920px]">
                  <colgroup>
                    {hasSelectionControls && <col style={{ width: '36px' }} />}
                    <col style={{ width: showPricing ? '23%' : '29%' }} />
                    <col style={{ width: showPricing ? '10%' : '13%' }} />
                    <col style={{ width: showPricing ? '9%' : '11%' }} />
                    <col style={{ width: showPricing ? '7%' : '9%' }} />
                    <col style={{ width: showPricing ? '9%' : '11%' }} />
                    <col style={{ width: showPricing ? '12%' : '14%' }} />
                    {showPricing && <col style={{ width: '9%' }} />}
                    {showPricing && <col style={{ width: '10%' }} />}
                    <col style={{ width: showPricing ? '11%' : '13%' }} />
                  </colgroup>
                  <thead>
                    <tr className="bg-slate-950/40 text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                      {hasSelectionControls && <th className="py-2 pl-4 pr-1 text-left" />}
                      <th className="py-2 px-3 text-left font-semibold">Material, Specification & Use</th>
                      <th className="py-2 px-2.5 text-left font-semibold">Provenance</th>
                      <th className="py-2 px-2.5 text-right font-semibold">1. Net Meas.</th>
                      <th className="py-2 px-2 text-right font-semibold">2. Waste</th>
                      <th className="py-2 px-2.5 text-right font-semibold">3. Adjusted</th>
                      <th className="py-2 px-2.5 text-right font-semibold">4. Purchase</th>
                      {showPricing && (
                        <>
                          <th className="py-2 px-2.5 text-right font-semibold">Rate</th>
                          <th className="py-2 px-2.5 text-right font-semibold">Est. Value</th>
                        </>
                      )}
                      <th className="py-2 px-3 text-left font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {group.rows.map((row) => {
                      const isWithheld =
                        row.status !== 'authoritative' && row.status !== 'manual_sourced';
                      const isEditingWaste = editingWasteKey === row.materialVariantKey;
                      const isRowSelected = !deselectedKeys?.has(row.materialVariantKey);
                      const priced = showPricing
                        ? pricingSummary?.byVariantKey[row.materialVariantKey]
                        : undefined;

                      return (
                        <tr
                          key={row.materialVariantKey}
                          data-testid={`takeoff-row-${row.catalogueKey}`}
                          className={`hover:bg-slate-800/40 transition-colors ${
                            isWithheld ? 'bg-amber-950/10' : ''
                          } ${hasSelectionControls && !isRowSelected ? 'opacity-45' : ''}`}
                        >
                          {hasSelectionControls && (
                            <td className="py-2.5 pl-4 pr-1 align-top">
                              <input
                                type="checkbox"
                                aria-label={`Include ${row.specification} in export`}
                                data-testid={`row-select-${row.catalogueKey}`}
                                checked={isRowSelected}
                                onChange={(e) =>
                                  onToggleRowSelected?.(row.materialVariantKey, e.target.checked)
                                }
                                className="rounded border-slate-600 bg-slate-950 text-sky-500 cursor-pointer mt-0.5"
                              />
                            </td>
                          )}

                          {/* Material & Spec */}
                          <td className="py-2.5 px-3 align-top">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-100 flex items-center gap-1.5 flex-wrap">
                                <span className="break-words">{row.specification}</span>
                                {row.origin === 'manual_sourced' && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-950 border border-indigo-500/40 text-indigo-300 font-semibold">
                                    Manual (Sourced)
                                  </span>
                                )}
                                {row.serviceOriginBadge && (
                                  <span
                                    className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold ${
                                      row.serviceOriginBadge === 'Shared Trench'
                                        ? 'bg-teal-950/80 border-teal-500/40 text-teal-300'
                                        : 'bg-slate-800 border-slate-600 text-slate-300'
                                    }`}
                                  >
                                    {row.serviceOriginBadge}
                                  </span>
                                )}
                                {!row.isMapped && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-slate-300 font-semibold">
                                    Unmapped
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5 truncate" title={row.constructionUse}>
                                {row.constructionUse}
                                {row.purchasingAttributes &&
                                  row.purchasingAttributes !== 'Standard' && (
                                    <span className="text-slate-500"> · {row.purchasingAttributes}</span>
                                  )}
                              </div>
                              {row.manualNote && (
                                <div className="text-[11px] text-slate-400 italic mt-0.5 truncate">
                                  Note: {row.manualNote}
                                </div>
                              )}
                            </div>
                          </td>

                          {/* Provenance */}
                          <td className="py-2.5 px-2.5 align-top text-[11px] text-slate-300">
                            <div className="flex flex-wrap gap-1">
                              {row.sourceProvenance.map((p, idx) => (
                                <span
                                  key={`${p.workspaceId}-${p.specialistCode}-${idx}`}
                                  className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-800/90 border border-slate-700/70 text-[10px] text-slate-300 max-w-full truncate"
                                  title={`Code: ${p.specialistCode}${p.sourceReference ? ` | Ref: ${p.sourceReference}` : ''}`}
                                >
                                  {p.workspaceName}
                                </span>
                              ))}
                            </div>
                          </td>

                          {/* 1. Net Measured */}
                          <td className="py-2.5 px-2.5 align-top text-right tabular-nums font-medium text-slate-200 whitespace-nowrap">
                            {formatTakeoffNumber(row.measuredSubtotal, row.measurementUnit)}{' '}
                            <span className="text-slate-400 text-[10px]">{row.measurementUnit}</span>
                          </td>

                          {/* 2. Waste % */}
                          <td className="py-2.5 px-2 align-top text-right tabular-nums whitespace-nowrap">
                            {isWithheld ? (
                              <span className="text-slate-500">—</span>
                            ) : isEditingWaste ? (
                              <input
                                type="number"
                                step="0.5"
                                min="0"
                                max="100"
                                autoFocus
                                value={wasteInput}
                                onChange={(e) => setWasteInput(e.target.value)}
                                onBlur={() => commitWasteEdit(row.materialVariantKey)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitWasteEdit(row.materialVariantKey);
                                  if (e.key === 'Escape') setEditingWasteKey(null);
                                }}
                                className="w-14 text-right rounded bg-slate-950 border border-sky-500 px-1 py-0.5 text-xs text-white focus:outline-none"
                              />
                            ) : (
                              <div className="inline-flex flex-col items-end">
                                <button
                                  type="button"
                                  disabled={row.origin === 'manual_sourced'}
                                  onClick={() => {
                                    setEditingWasteKey(row.materialVariantKey);
                                    setWasteInput(String(row.wastePercent ?? 0));
                                  }}
                                  className={`px-1.5 py-0.5 rounded text-[11px] font-medium transition-colors ${
                                    row.origin === 'manual_sourced'
                                      ? 'text-slate-300 cursor-default'
                                      : 'hover:bg-slate-800 text-slate-200 cursor-pointer border border-transparent hover:border-slate-700'
                                  }`}
                                  title="Click to override waste % for this row"
                                >
                                  {row.wastePercent ?? 0}%
                                </button>
                                {row.wasteSource === 'suggested_default' && (
                                  <span className="text-[9px] text-slate-500">Suggested</span>
                                )}
                                {row.wasteSource === 'trade_override' && (
                                  <span className="text-[9px] text-sky-400">Trade</span>
                                )}
                                {row.wasteSource === 'row_override' && (
                                  <span className="text-[9px] text-sky-300">Override</span>
                                )}
                                {row.overrideOnPreCountedWarning && (
                                  <span
                                    className="text-[9px] text-amber-400 font-semibold"
                                    title="Manual waste override applied to a pre-counted specialist row"
                                  >
                                    Pre-counted
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          {/* 3. Adjusted Qty */}
                          <td className="py-2.5 px-2.5 align-top text-right tabular-nums text-slate-200 whitespace-nowrap">
                            {row.adjustedQuantity === null ? (
                              <span className="text-amber-400/80 text-[11px]">Withheld</span>
                            ) : (
                              <>
                                {formatTakeoffNumber(row.adjustedQuantity, row.measurementUnit)}{' '}
                                <span className="text-slate-400 text-[10px]">
                                  {row.measurementUnit}
                                </span>
                              </>
                            )}
                          </td>

                          {/* 4. Final Purchase Qty */}
                          <td className="py-2.5 px-2.5 align-top text-right tabular-nums whitespace-nowrap">
                            {row.finalPurchaseQuantity === null || !row.finalPurchaseUnit ? (
                              <span className="text-amber-400/80 text-[11px]">Withheld</span>
                            ) : (
                              <div className="inline-flex flex-col items-end">
                                <span
                                  className="font-bold text-white"
                                  title={row.conversionFormula ?? undefined}
                                >
                                  {formatTakeoffNumber(
                                    row.finalPurchaseQuantity,
                                    row.finalPurchaseUnit
                                  )}{' '}
                                  <span className="text-sky-300 font-semibold text-[11px]">
                                    {row.finalPurchaseUnit}
                                  </span>
                                </span>
                                {row.secondaryPurchaseNote && (
                                  <span className="text-[10px] text-slate-400">
                                    {row.secondaryPurchaseNote}
                                  </span>
                                )}
                                {row.conversionConfidence === 'default_preset_assumed' && (
                                  <span className="text-[9px] text-amber-300/90 mt-0.5">
                                    Assumed Preset
                                  </span>
                                )}
                                {row.conversionConfidence === 'confirmed_product_spec' && (
                                  <span className="text-[9px] text-emerald-400 mt-0.5">
                                    Confirmed Spec
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Optional C.2B Pricing Columns */}
                          {showPricing && (
                            <>
                              <td className="py-2.5 px-2.5 align-top text-right tabular-nums whitespace-nowrap">
                                {priced && priced.materialRate !== null ? (
                                  <div className="inline-flex flex-col items-end">
                                    <span className="text-slate-200">
                                      {formatCadCurrency(priced.materialRate)}
                                      <span className="text-[10px] text-slate-400">
                                        /{priced.rateUnit}
                                      </span>
                                    </span>
                                    {priced.isStale && (
                                      <span className="text-[9px] text-amber-400">Stale</span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-[11px] text-slate-500 italic">Unpriced</span>
                                )}
                              </td>
                              <td className="py-2.5 px-2.5 align-top text-right tabular-nums whitespace-nowrap">
                                {priced?.pricingStatus === 'priced' &&
                                priced.estimatedMaterialValue !== null ? (
                                  <span className="font-bold text-emerald-300">
                                    {formatCadCurrency(priced.estimatedMaterialValue)}
                                  </span>
                                ) : priced?.pricingStatus === 'unit_mismatch' ? (
                                  <span
                                    className="text-[10px] font-semibold text-rose-400"
                                    title={priced.statusDetail}
                                  >
                                    Unit Mismatch
                                  </span>
                                ) : priced?.pricingStatus === 'withheld_unresolved' ? (
                                  <span className="text-[10px] text-amber-400/80">Withheld</span>
                                ) : (
                                  <span className="text-[11px] text-slate-500 italic">Unpriced</span>
                                )}
                              </td>
                            </>
                          )}

                          {/* Status & Actions */}
                          <td className="py-2.5 px-3 align-top">
                            <div className="flex items-center justify-between gap-1">
                              <div className="truncate">
                                {row.status === 'authoritative' && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                    <span>Authoritative</span>
                                  </span>
                                )}
                                {row.status === 'manual_sourced' && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-300">
                                    <Info className="w-3.5 h-3.5 shrink-0" />
                                    <span>Sourced</span>
                                  </span>
                                )}
                                {row.status === 'withheld_unverified_scale' && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-300"
                                    title={row.withheldReason}
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>Unverified</span>
                                  </span>
                                )}
                                {row.status === 'withheld_unresolved' && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-300"
                                    title={row.withheldReason}
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>Unresolved</span>
                                  </span>
                                )}
                                {row.status === 'withheld_conflict' && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-400"
                                    title={row.withheldReason}
                                  >
                                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                                    <span>Conflict</span>
                                  </span>
                                )}
                              </div>

                              {row.origin === 'manual_sourced' && row.manualItemId && (
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onEditManualItem(row.manualItemId!)}
                                    className="p-1 rounded text-slate-400 hover:text-sky-300 hover:bg-slate-800 cursor-pointer"
                                    title="Edit manual item"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteManualItem(row.manualItemId!)}
                                    className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                                    title="Delete manual item"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};
