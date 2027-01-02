import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  DollarSign,
  Download,
  FileText,
  Filter,
  Info,
  Layers,
  Plus,
  Printer,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { ProjectDocument } from '../../engine/projectDocument';
import {
  TAKEOFF_TRADE_PACKAGE_IDS,
  TAKEOFF_TRADE_PACKAGE_LABELS,
  type ProjectTakeoffManualItem,
  type ProjectTakeoffReportingConfig,
  type TakeoffStockPresetKey,
  type TakeoffTradePackageId,
} from '../../engine/models/takeoffReporting';
import {
  buildProjectTakeoffReport,
  type TakeoffScopeMode,
} from '../../engine/reporting/projectTakeoffEngine';
import { resolveStockPresets } from '../../engine/reporting/purchasingConversions';
import {
  evaluateTakeoffMaterialPricing,
  formatCadCurrency,
} from '../../engine/reporting/materialPricing';
import {
  buildTakeoffExportFilename,
  generateTakeoffCsv,
} from '../../utils/takeoffCsvExport';
import { exportTakeoffVectorPdf } from '../../utils/takeoffPdfExport';
import { TakeoffReportTable, formatTakeoffNumber } from './TakeoffReportTable';
import { ManualTakeoffItemModal } from './ManualTakeoffItemModal';
import { TakeoffPrintDocument } from './TakeoffPrintDocument';
import { isRetailFeedSyncAvailable } from '../../utils/retailFeedSync';
import { countStalePricedProjectItems } from './retailSyncHelpers';

interface TakeoffReportViewProps {
  document: ProjectDocument;
  onUpdateTakeoffReporting: (next: ProjectTakeoffReportingConfig) => void;
  onOpenExteriorAuthorityModal: () => void;
  onOpenMaterialCatalogueModal?: () => void;
  printRequestToken?: number;
}

export const TakeoffReportView: React.FC<TakeoffReportViewProps> = ({
  document,
  onUpdateTakeoffReporting,
  onOpenExteriorAuthorityModal,
  onOpenMaterialCatalogueModal,
  printRequestToken = 0,
}) => {
  const [scopeMode, setScopeMode] = useState<TakeoffScopeMode>('project');
  const [singleWorkspaceId, setSingleWorkspaceId] = useState<string>(document.activeWorkspaceId);
  const [selectedWorkspaceIds, setSelectedWorkspaceIds] = useState<string[]>(() =>
    document.workspaces.map((w) => w.id)
  );
  const [selectedTrades, setSelectedTrades] = useState<TakeoffTradePackageId[]>([]);
  const [groupBy, setGroupBy] = useState<'trade' | 'workspace'>('trade');
  const [showPurchasingRules, setShowPurchasingRules] = useState(false);
  const [showWorkspacePicker, setShowWorkspacePicker] = useState(false);
  const [showPricing, setShowPricing] = useState(false);
  const [deselectedKeys, setDeselectedKeys] = useState<Set<string>>(() => new Set());
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const printDocRef = useRef<HTMLDivElement>(null);

  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [editingManualItem, setEditingManualItem] = useState<ProjectTakeoffManualItem | null>(null);

  const [showInformational, setShowInformational] = useState(false);
  const [showExclusions, setShowExclusions] = useState(true);
  const [showIssues, setShowIssues] = useState(true);

  React.useEffect(() => {
    if (printRequestToken > 0) {
      setShowPrintPreview(true);
    }
  }, [printRequestToken]);

  const effectiveSingleWsId = document.workspaces.some((w) => w.id === singleWorkspaceId)
    ? singleWorkspaceId
    : document.activeWorkspaceId;

  const activeWorkspaceIds = useMemo(() => {
    if (scopeMode === 'project') return document.workspaces.map((w) => w.id);
    if (scopeMode === 'workspace') return [effectiveSingleWsId];
    const validSet = new Set(document.workspaces.map((w) => w.id));
    return selectedWorkspaceIds.filter((id) => validSet.has(id));
  }, [scopeMode, effectiveSingleWsId, selectedWorkspaceIds, document.workspaces]);

  const report = useMemo(
    () =>
      buildProjectTakeoffReport(document, {
        scopeMode,
        workspaceIds: activeWorkspaceIds,
        tradePackageIds: selectedTrades,
      }),
    [document, scopeMode, activeWorkspaceIds, selectedTrades]
  );

  const currentReporting: ProjectTakeoffReportingConfig = document.takeoffReporting ?? {};
  const stockPresets = resolveStockPresets(currentReporting.purchasing?.stockPresets);

  // Transient row-level export selection (all visible rows selected by default)
  const selectedExportRows = useMemo(
    () => report.rows.filter((r) => !deselectedKeys.has(r.materialVariantKey)),
    [report.rows, deselectedKeys]
  );

  // Optional C.2B material pricing evaluated strictly on selected rows
  const pricingSummary = useMemo(
    () =>
      showPricing
        ? evaluateTakeoffMaterialPricing(selectedExportRows, currentReporting.pricingSnapshot)
        : undefined,
    [showPricing, selectedExportRows, currentReporting.pricingSnapshot]
  );

  const retailSyncAvailable = isRetailFeedSyncAvailable();
  const stalePricedRowCount = useMemo(
    () =>
      countStalePricedProjectItems(
        report.rows,
        currentReporting.pricingSnapshot,
        retailSyncAvailable
      ),
    [report.rows, currentReporting.pricingSnapshot, retailSyncAvailable]
  );

  const handleToggleRowSelected = (variantKey: string, selected: boolean) => {
    setDeselectedKeys((prev) => {
      const next = new Set(prev);
      if (selected) next.delete(variantKey);
      else next.add(variantKey);
      return next;
    });
  };

  const handleToggleGroupSelected = (variantKeys: string[], selected: boolean) => {
    setDeselectedKeys((prev) => {
      const next = new Set(prev);
      for (const k of variantKeys) {
        if (selected) next.delete(k);
        else next.add(k);
      }
      return next;
    });
  };

  const activeWorkspaceIdSet = useMemo(() => new Set(activeWorkspaceIds), [activeWorkspaceIds]);
  const photoUnderlayWorkspaceNames = useMemo(
    () =>
      document.workspaces
        .filter((w) => activeWorkspaceIdSet.has(w.id) && Boolean(w.geometry.underlay?.photoSource))
        .map((w) => w.name),
    [document.workspaces, activeWorkspaceIdSet]
  );

  const handleExportTakeoffCsv = () => {
    const csv = generateTakeoffCsv({
      report,
      exportRows: selectedExportRows,
      totalVisibleRowCount: report.rows.length,
      includePricing: showPricing,
      pricingSummary,
      branding: document.settings.companyBranding,
      photoUnderlayWorkspaceNames,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = window.document.createElement('a');
    link.href = url;
    link.download = buildTakeoffExportFilename(report, 'csv');
    window.document.body.appendChild(link);
    link.click();
    window.document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportTakeoffPdf = () => {
    setIsExportingPdf(true);
    try {
      exportTakeoffVectorPdf({
        report,
        exportRows: selectedExportRows,
        totalVisibleRowCount: report.rows.length,
        includePricing: showPricing,
        pricingSummary,
        branding: document.settings.companyBranding,
        photoUnderlayWorkspaceNames,
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const updatePurchasing = (
    updater: (
      prev: NonNullable<ProjectTakeoffReportingConfig['purchasing']>
    ) => NonNullable<ProjectTakeoffReportingConfig['purchasing']>
  ) => {
    const nextPurchasing = updater(currentReporting.purchasing ?? {});
    onUpdateTakeoffReporting({
      ...currentReporting,
      purchasing: nextPurchasing,
    });
  };

  const handleTradeWasteOverride = (
    tradePackageId: TakeoffTradePackageId,
    wastePercent: number | undefined
  ) => {
    updatePurchasing((prev) => {
      const nextTrades = { ...(prev.tradeWasteOverrides ?? {}) };
      if (wastePercent === undefined) {
        delete nextTrades[tradePackageId];
      } else {
        nextTrades[tradePackageId] = wastePercent;
      }
      return {
        ...prev,
        tradeWasteOverrides: nextTrades,
      };
    });
  };

  const handleRowWasteOverride = (variantKey: string, wastePercent: number | undefined) => {
    updatePurchasing((prev) => {
      const nextOverrides = { ...(prev.rowWasteOverrides ?? {}) };
      if (wastePercent === undefined) {
        delete nextOverrides[variantKey];
      } else {
        nextOverrides[variantKey] = wastePercent;
      }
      return {
        ...prev,
        rowWasteOverrides: nextOverrides,
      };
    });
  };

  const handleStockPresetChange = <K extends keyof typeof stockPresets>(
    key: K,
    value: (typeof stockPresets)[K]
  ) => {
    updatePurchasing((prev) => ({
      ...prev,
      stockPresets: {
        ...(prev.stockPresets ?? {}),
        [key]: value,
      },
    }));
  };

  const handleConfirmPresetToggle = (key: TakeoffStockPresetKey, confirmed: boolean) => {
    updatePurchasing((prev) => ({
      ...prev,
      stockPresets: {
        ...(prev.stockPresets ?? {}),
        confirmedPresets: {
          ...(prev.stockPresets?.confirmedPresets ?? {}),
          [key]: confirmed,
        },
      },
    }));
  };

  const handleSaveManualItem = (item: ProjectTakeoffManualItem) => {
    const existing = currentReporting.manualItems ?? [];
    const idx = existing.findIndex((m) => m.id === item.id);
    const nextItems =
      idx >= 0 ? existing.map((m, i) => (i === idx ? item : m)) : [...existing, item];
    onUpdateTakeoffReporting({
      ...currentReporting,
      manualItems: nextItems,
    });
  };

  const handleDeleteManualItem = (manualItemId: string) => {
    const existing = currentReporting.manualItems ?? [];
    onUpdateTakeoffReporting({
      ...currentReporting,
      manualItems: existing.filter((m) => m.id !== manualItemId),
    });
  };

  const toggleTradeFilter = (tradeId: TakeoffTradePackageId) => {
    setSelectedTrades((prev) =>
      prev.includes(tradeId) ? prev.filter((id) => id !== tradeId) : [...prev, tradeId]
    );
  };

  const toggleWorkspaceInSubset = (wsId: string) => {
    setSelectedWorkspaceIds((prev) =>
      prev.includes(wsId) ? prev.filter((id) => id !== wsId) : [...prev, wsId]
    );
  };

  const singleSelectedTradeSummary =
    selectedTrades.length === 1
      ? report.tradeSummaries.find((t) => t.tradePackageId === selectedTrades[0])
      : null;

  return (
    <div
      className="flex-1 flex flex-col bg-slate-950 text-slate-100 overflow-hidden print:block print:overflow-visible print:bg-white"
      data-testid="takeoff-report-view"
    >
      {/* Top Report Control Bar */}
      <div className="px-5 py-3 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0 print:hidden">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-sky-400" />
            <h1 className="text-sm font-bold text-white">Consolidated Material Takeoff</h1>
            <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">
              {showPricing ? 'Optional Material Pricing (CAD)' : 'Unpriced Schedule'}
            </span>
          </div>

          <div className="h-5 w-[1px] bg-slate-800 hidden sm:block" />

          {/* Workspace Scope Selector */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[11px] font-semibold text-slate-400">Scope:</span>
            <div className="flex items-center bg-slate-950 p-0.5 rounded-lg border border-slate-800">
              {(
                [
                  ['project', 'Entire Project'],
                  ['workspace', 'Single Workspace'],
                  ['selected', 'Selected Workspaces'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setScopeMode(mode);
                    setShowWorkspacePicker(mode === 'selected');
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                    scopeMode === mode
                      ? 'bg-sky-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {scopeMode === 'workspace' && (
              <select
                aria-label="Select single workspace"
                value={effectiveSingleWsId}
                onChange={(e) => setSingleWorkspaceId(e.target.value)}
                className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                {document.workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name} ({ws.type})
                  </option>
                ))}
              </select>
            )}

            {scopeMode === 'selected' && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowWorkspacePicker((v) => !v)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-sky-400" />
                  <span>
                    {activeWorkspaceIds.length} of {document.workspaces.length} selected
                  </span>
                </button>
                {showWorkspacePicker && (
                  <div className="absolute left-0 mt-1.5 w-64 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl p-3 z-40 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 pb-1 border-b border-slate-800">
                      Include Workspaces
                    </div>
                    {document.workspaces.map((ws) => (
                      <label
                        key={ws.id}
                        className="flex items-center justify-between gap-2 text-xs text-slate-200 py-1 cursor-pointer hover:text-white"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <input
                            type="checkbox"
                            checked={activeWorkspaceIds.includes(ws.id)}
                            onChange={() => toggleWorkspaceInSubset(ws.id)}
                            className="rounded border-slate-600 bg-slate-950 text-sky-500"
                          />
                          <span className="truncate">{ws.name}</span>
                        </span>
                        <span className="text-[10px] uppercase text-slate-500">{ws.type}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Actions: Group By, Pricing Toggle, Catalogue, Purchasing Presets, Exports, Add Manual Item */}
        <div className="flex items-center gap-1.5 text-xs flex-wrap">
          <div className="flex items-center bg-slate-950 p-0.5 rounded-lg border border-slate-800">
            <button
              type="button"
              onClick={() => setGroupBy('trade')}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                groupBy === 'trade' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              By Trade
            </button>
            <button
              type="button"
              onClick={() => setGroupBy('workspace')}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                groupBy === 'workspace' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              By Workspace
            </button>
          </div>

          <button
            type="button"
            data-testid="toggle-material-pricing"
            aria-pressed={showPricing}
            onClick={() => setShowPricing((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
              showPricing
                ? 'bg-emerald-950 border-emerald-500/70 text-emerald-300'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
            }`}
            title="Toggle optional Estimated Material Value pricing columns"
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>{showPricing ? 'Pricing On' : 'Show Pricing'}</span>
          </button>

          {retailSyncAvailable && stalePricedRowCount > 0 && onOpenMaterialCatalogueModal && (
            <button
              type="button"
              data-testid="stale-retail-rates-pill"
              onClick={onOpenMaterialCatalogueModal}
              className="px-2.5 py-1.5 rounded-full bg-amber-950/70 hover:bg-amber-900/80 border border-amber-500/50 text-amber-200 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              title={`${stalePricedRowCount} priced project ${stalePricedRowCount === 1 ? 'item has a rate' : 'items have rates'} older than 30 days. Click to open Material Catalogue & sync retail prices.`}
            >
              <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Retail rates &gt;30d old · Sync</span>
            </button>
          )}

          {onOpenMaterialCatalogueModal && (
            <button
              type="button"
              data-testid="open-material-catalogue-btn"
              onClick={onOpenMaterialCatalogueModal}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <span>Material Catalogue</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowPurchasingRules((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              showPurchasingRules
                ? 'bg-sky-950 border-sky-500 text-sky-300'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
            <span>Purchasing Rules</span>
          </button>

          <button
            type="button"
            disabled={selectedExportRows.length === 0}
            onClick={handleExportTakeoffCsv}
            data-testid="export-takeoff-csv"
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 disabled:opacity-40 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            title="Export selected rows as contractor-ready CSV"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            disabled={selectedExportRows.length === 0}
            onClick={() => setShowPrintPreview(true)}
            data-testid="export-takeoff-pdf"
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 disabled:opacity-40 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            title="Preview, Print, or Export PDF for selected rows"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF / Print</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingManualItem(null);
              setManualModalOpen(true);
            }}
            className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Manual Item</span>
          </button>
        </div>
      </div>

      {/* Collapsible Purchasing & Stock Presets Bar */}
      {showPurchasingRules && (
        <div
          className="px-5 py-3.5 bg-slate-900/80 border-b border-slate-800 text-xs"
          data-testid="purchasing-rules-panel"
        >
          <div className="flex items-center justify-between mb-2.5">
            <div>
              <h2 className="font-bold text-slate-100">
                Downstream Purchasing & Stock Conversion Presets
              </h2>
              <p className="text-[11px] text-slate-400">
                Presets remain badged as <span className="text-amber-300">Assumed Preset</span> until you explicitly confirm the actual supplier product specification.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {/* Wall Plates */}
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200">Wall Plate Stock Length</span>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stockPresets.enablePlateStockSnapping}
                    onChange={(e) =>
                      handleStockPresetChange('enablePlateStockSnapping', e.target.checked)
                    }
                    className="rounded border-slate-600 bg-slate-950 text-sky-500"
                  />
                  Snap to sticks
                </label>
              </div>
              <div className="flex items-center justify-between gap-2">
                <select
                  aria-label="Plate stock length"
                  value={stockPresets.plateStockLengthFt}
                  onChange={(e) =>
                    handleStockPresetChange(
                      'plateStockLengthFt',
                      Number(e.target.value) as 8 | 10 | 12 | 16
                    )
                  }
                  className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-slate-100"
                >
                  <option value={16}>16' sticks</option>
                  <option value={12}>12' sticks</option>
                  <option value={10}>10' sticks</option>
                  <option value={8}>8' sticks</option>
                </select>
                <label className="flex items-center gap-1.5 text-[11px] text-emerald-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stockPresets.confirmedPresets.plateStockLengthFt === true}
                    onChange={(e) =>
                      handleConfirmPresetToggle('plateStockLengthFt', e.target.checked)
                    }
                    className="rounded border-slate-600 bg-slate-950 text-emerald-500"
                  />
                  Confirm spec
                </label>
              </div>
            </div>

            {/* Dimensional Joist Commercial Max Stock */}
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-2">
              <span className="font-semibold text-slate-200 block">
                Dimensional Joist Max Stock
              </span>
              <div className="flex items-center justify-between gap-2">
                <select
                  aria-label="Max dimensional joist stock length"
                  value={stockPresets.maxDimensionalJoistStockFt}
                  onChange={(e) =>
                    handleStockPresetChange(
                      'maxDimensionalJoistStockFt',
                      Number(e.target.value) as 16 | 20
                    )
                  }
                  className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-slate-100"
                >
                  <option value={16}>16&apos; max (Standard)</option>
                  <option value={20}>20&apos; max (Long Stock)</option>
                </select>
                <label className="flex items-center gap-1.5 text-[11px] text-emerald-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stockPresets.confirmedPresets.maxDimensionalJoistStockFt === true}
                    onChange={(e) =>
                      handleConfirmPresetToggle('maxDimensionalJoistStockFt', e.target.checked)
                    }
                    className="rounded border-slate-600 bg-slate-950 text-emerald-500"
                  />
                  Confirm spec
                </label>
              </div>
            </div>

            {/* Wall Drywall Sheets */}
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-2">
              <span className="font-semibold text-slate-200 block">Wall Drywall Sheet Size</span>
              <div className="flex items-center justify-between gap-2">
                <select
                  aria-label="Wall drywall sheet size"
                  value={stockPresets.drywallSheetAreaSf}
                  onChange={(e) =>
                    handleStockPresetChange(
                      'drywallSheetAreaSf',
                      Number(e.target.value) as 32 | 40 | 48
                    )
                  }
                  className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-slate-100"
                >
                  <option value={32}>4'×8' (32 SF)</option>
                  <option value={40}>4'×10' (40 SF)</option>
                  <option value={48}>4'×12' (48 SF)</option>
                </select>
                <label className="flex items-center gap-1.5 text-[11px] text-emerald-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stockPresets.confirmedPresets.drywallSheetAreaSf === true}
                    onChange={(e) =>
                      handleConfirmPresetToggle('drywallSheetAreaSf', e.target.checked)
                    }
                    className="rounded border-slate-600 bg-slate-950 text-emerald-500"
                  />
                  Confirm spec
                </label>
              </div>
            </div>

            {/* Ceiling Drywall Sheets */}
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-2">
              <span className="font-semibold text-slate-200 block">Ceiling Drywall Sheet Size</span>
              <div className="flex items-center justify-between gap-2">
                <select
                  aria-label="Ceiling drywall sheet size"
                  value={stockPresets.ceilingDrywallSheetAreaSf}
                  onChange={(e) =>
                    handleStockPresetChange(
                      'ceilingDrywallSheetAreaSf',
                      Number(e.target.value) as 32 | 40 | 48
                    )
                  }
                  className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-slate-100"
                >
                  <option value={32}>4'×8' (32 SF)</option>
                  <option value={40}>4'×10' (40 SF)</option>
                  <option value={48}>4'×12' (48 SF)</option>
                </select>
                <label className="flex items-center gap-1.5 text-[11px] text-emerald-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stockPresets.confirmedPresets.ceilingDrywallSheetAreaSf === true}
                    onChange={(e) =>
                      handleConfirmPresetToggle('ceilingDrywallSheetAreaSf', e.target.checked)
                    }
                    className="rounded border-slate-600 bg-slate-950 text-emerald-500"
                  />
                  Confirm spec
                </label>
              </div>
            </div>

            {/* Structural Sheathing */}
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-2">
              <span className="font-semibold text-slate-200 block">Subfloor & Sheathing Sheets</span>
              <div className="flex items-center justify-between gap-2">
                <select
                  aria-label="Sheathing sheet size"
                  value={stockPresets.sheathingSheetAreaSf}
                  onChange={(e) =>
                    handleStockPresetChange(
                      'sheathingSheetAreaSf',
                      Number(e.target.value) as 32 | 40 | 48
                    )
                  }
                  className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-slate-100"
                >
                  <option value={32}>4'×8' (32 SF)</option>
                  <option value={40}>4'×10' (40 SF)</option>
                  <option value={48}>4'×12' (48 SF)</option>
                </select>
                <label className="flex items-center gap-1.5 text-[11px] text-emerald-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stockPresets.confirmedPresets.sheathingSheetAreaSf === true}
                    onChange={(e) =>
                      handleConfirmPresetToggle('sheathingSheetAreaSf', e.target.checked)
                    }
                    className="rounded border-slate-600 bg-slate-950 text-emerald-500"
                  />
                  Confirm spec
                </label>
              </div>
            </div>

            {/* WRB Rolls */}
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-2">
              <span className="font-semibold text-slate-200 block">WRB / Housewrap Roll Coverage</span>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={100}
                    step={50}
                    value={stockPresets.wrbRollAreaSf}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val > 0) {
                        handleStockPresetChange('wrbRollAreaSf', val);
                      }
                    }}
                    className="w-20 rounded bg-slate-900 border border-slate-700 px-2 py-1 text-slate-100 tabular-nums"
                  />
                  <span className="text-slate-400">SF / roll</span>
                </div>
                <label className="flex items-center gap-1.5 text-[11px] text-emerald-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stockPresets.confirmedPresets.wrbRollAreaSf === true}
                    onChange={(e) =>
                      handleConfirmPresetToggle('wrbRollAreaSf', e.target.checked)
                    }
                    className="rounded border-slate-600 bg-slate-950 text-emerald-500"
                  />
                  Confirm spec
                </label>
              </div>
            </div>

            {/* Roof Bundles */}
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-2">
              <span className="font-semibold text-slate-200 block">Roofing Shingle Bundles / SQ</span>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={10}
                    step={0.5}
                    value={stockPresets.roofBundlesPerSquare}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val > 0) {
                        handleStockPresetChange('roofBundlesPerSquare', val);
                      }
                    }}
                    className="w-16 rounded bg-slate-900 border border-slate-700 px-2 py-1 text-slate-100 tabular-nums"
                  />
                  <span className="text-slate-400">bundles / SQ</span>
                </div>
                <label className="flex items-center gap-1.5 text-[11px] text-emerald-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stockPresets.confirmedPresets.roofBundlesPerSquare === true}
                    onChange={(e) =>
                      handleConfirmPresetToggle('roofBundlesPerSquare', e.target.checked)
                    }
                    className="rounded border-slate-600 bg-slate-950 text-emerald-500"
                  />
                  Confirm spec
                </label>
              </div>
            </div>

            {/* Concrete Increment */}
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-2">
              <span className="font-semibold text-slate-200 block">Concrete Order Increment</span>
              <div className="flex items-center justify-between gap-2">
                <select
                  aria-label="Concrete order increment"
                  value={stockPresets.concreteOrderIncrementCy}
                  onChange={(e) =>
                    handleStockPresetChange(
                      'concreteOrderIncrementCy',
                      Number(e.target.value) as 0 | 0.25 | 0.5
                    )
                  }
                  className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-slate-100"
                >
                  <option value={0}>Exact (2 decimal places)</option>
                  <option value={0.25}>Round up to 0.25 CY</option>
                  <option value={0.5}>Round up to 0.50 CY</option>
                </select>
                <label className="flex items-center gap-1.5 text-[11px] text-emerald-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stockPresets.confirmedPresets.concreteOrderIncrementCy === true}
                    onChange={(e) =>
                      handleConfirmPresetToggle('concreteOrderIncrementCy', e.target.checked)
                    }
                    className="rounded border-slate-600 bg-slate-950 text-emerald-500"
                  />
                  Confirm spec
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Trade Package Filter Strip */}
      <div
        className="px-5 py-2.5 bg-slate-950 border-b border-slate-800/90 flex items-center gap-2 overflow-x-auto shrink-0 print:hidden"
        data-testid="trade-package-filter-bar"
      >
        <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1 shrink-0 mr-1">
          <Filter className="w-3.5 h-3.5" />
          Trades:
        </span>
        <button
          type="button"
          onClick={() => setSelectedTrades([])}
          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer transition-colors border ${
            selectedTrades.length === 0
              ? 'bg-sky-600 border-sky-500 text-white'
              : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
          }`}
        >
          All Trades
        </button>

        {TAKEOFF_TRADE_PACKAGE_IDS.map((tradeId) => {
          const summary = report.tradeSummaries.find((t) => t.tradePackageId === tradeId)!;
          const isSelected = selectedTrades.includes(tradeId);
          const count = summary.measuredRowCount + summary.manualRowCount;
          const dotColor =
            summary.status === 'complete'
              ? 'bg-emerald-400'
              : summary.status === 'partial'
                ? 'bg-amber-400'
                : summary.status === 'excluded'
                  ? 'bg-rose-400'
                  : 'bg-slate-600';

          return (
            <button
              key={tradeId}
              type="button"
              onClick={() => toggleTradeFilter(tradeId)}
              data-testid={`trade-pill-${tradeId}`}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0 cursor-pointer transition-colors border flex items-center gap-1.5 ${
                isSelected
                  ? 'bg-sky-950 border-sky-500 text-sky-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
              title={`${summary.label} — Status: ${summary.status.replace('_', ' ')}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
              <span>{TAKEOFF_TRADE_PACKAGE_LABELS[tradeId]}</span>
              {count > 0 && (
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-800 text-slate-300 tabular-nums">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Scrollable Report Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 print:hidden">
        {/* Completeness & EXT-AUTH-R1-A Authority Banner */}
        <div
          className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
            report.completeness.status === 'complete'
              ? 'bg-emerald-950/25 border-emerald-500/30'
              : report.completeness.status === 'partial'
                ? 'bg-amber-950/30 border-amber-500/40'
                : 'bg-slate-900 border-slate-800'
          }`}
          data-testid="takeoff-completeness-banner"
        >
          <div className="flex items-start gap-2.5">
            {report.completeness.status === 'complete' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            ) : report.completeness.status === 'partial' ? (
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
            )}
            <div className="text-xs space-y-0.5">
              <div className="font-bold text-slate-100">
                {report.completeness.status === 'complete'
                  ? 'Authoritative Takeoff Complete for Selected Scope'
                  : report.completeness.status === 'partial'
                    ? 'Partial Takeoff — Review Required Before Final Purchasing'
                    : 'No Quantified Materials in Selected Scope'}
              </div>
              <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>{report.completeness.authoritativeRowCount} authoritative/sourced</span>
                {report.completeness.withheldRowCount > 0 && (
                  <span className="text-amber-300 font-semibold">
                    {report.completeness.withheldRowCount} withheld
                  </span>
                )}
                {report.completeness.conflictCount > 0 && (
                  <span className="text-rose-300 font-semibold">
                    {report.completeness.conflictCount} conflict(s)
                  </span>
                )}
                {report.completeness.unverifiedWorkspaceCount > 0 && (
                  <span className="text-amber-300 font-semibold">
                    {report.completeness.unverifiedWorkspaceCount} unverified scale workspace(s)
                  </span>
                )}
                {report.completeness.exclusionCount > 0 && (
                  <span className="text-slate-400">
                    {report.completeness.exclusionCount} explicit exclusion(s)
                  </span>
                )}
              </div>
            </div>
          </div>

          {report.exteriorEnvelopeLedger.hasElevationWorkspaces && (
            <button
              type="button"
              onClick={onOpenExteriorAuthorityModal}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              Exterior Envelope Authority
            </button>
          )}
        </div>

        {/* Site Photo Underlay Provenance Disclosure (ELEV-PHOTO-R1-B) */}
        {photoUnderlayWorkspaceNames.length > 0 && (
          <div
            data-testid="takeoff-photo-provenance-disclosure"
            className="rounded-lg bg-sky-950/35 border border-sky-700/45 px-3.5 py-2.5 text-xs text-sky-100 flex items-start gap-2"
          >
            <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <span>
              <strong>Site Photo Underlay Provenance:</strong> Exterior Elevation quantities from{' '}
              <strong>{photoUnderlayWorkspaceNames.join(', ')}</strong> are traced over site photography. Single-plane photo measurements assume features lie on the rectified wall plane (out-of-plane projections and lens distortion may affect accuracy).
            </span>
          </div>
        )}

        {/* Single-Trade Scope Disclosure Banner (e.g., MEP or Site) */}
        {singleSelectedTradeSummary?.scopeDisclosure && (
          <div className="rounded-lg bg-slate-900 border border-slate-800 px-3.5 py-2.5 text-xs text-slate-300 flex items-start gap-2">
            <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <span>{singleSelectedTradeSummary.scopeDisclosure}</span>
          </div>
        )}

        {/* Optional Material Pricing Summary & Row Selection Subset Banner */}
        {(showPricing || selectedExportRows.length < report.rows.length) && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              {selectedExportRows.length < report.rows.length && (
                <div
                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-sky-950/70 border border-sky-500/40 text-sky-200 font-semibold"
                  data-testid="filtered-selection-banner"
                >
                  <span>
                    Filtered Selection ({selectedExportRows.length} of {report.rows.length} items)
                  </span>
                  <button
                    type="button"
                    onClick={() => setDeselectedKeys(new Set())}
                    className="text-[11px] underline text-sky-300 hover:text-white cursor-pointer"
                  >
                    Select All
                  </button>
                </div>
              )}
            </div>

            {showPricing && pricingSummary && (
              <div
                className="flex items-center gap-3 flex-wrap ml-auto"
                data-testid="pricing-summary-banner"
              >
                <span className="text-slate-400">
                  Estimated Material Value (CAD):{' '}
                  <strong className="text-sm text-emerald-300 tabular-nums">
                    {formatCadCurrency(pricingSummary.estimatedMaterialTotal)}
                  </strong>
                </span>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                    pricingSummary.completeness === 'complete'
                      ? 'bg-emerald-950 border-emerald-500/40 text-emerald-300'
                      : 'bg-amber-950 border-amber-500/40 text-amber-300'
                  }`}
                >
                  {pricingSummary.completeness === 'complete'
                    ? `Complete (${pricingSummary.pricedRowCount}/${pricingSummary.totalRowCount} priced)`
                    : `Partial (${pricingSummary.pricedRowCount} of ${pricingSummary.totalRowCount} priced · ${pricingSummary.unpricedRowCount + pricingSummary.unitMismatchRowCount + pricingSummary.withheldRowCount} unpriced/withheld)`}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Main Consolidated Table OR Explicit "Not Quantified" Empty State */}
        {report.rows.length > 0 ? (
          <TakeoffReportTable
            rows={report.rows}
            groupBy={groupBy}
            deselectedKeys={deselectedKeys}
            onToggleRowSelected={handleToggleRowSelected}
            onToggleGroupSelected={handleToggleGroupSelected}
            showPricing={showPricing}
            pricingSummary={pricingSummary}
            tradeWasteOverrides={currentReporting.purchasing?.tradeWasteOverrides}
            onTradeWasteOverrideChange={handleTradeWasteOverride}
            onRowWasteOverrideChange={handleRowWasteOverride}
            onEditManualItem={(id) => {
              const found = (currentReporting.manualItems ?? []).find((m) => m.id === id) ?? null;
              if (found) {
                setEditingManualItem(found);
                setManualModalOpen(true);
              }
            }}
            onDeleteManualItem={handleDeleteManualItem}
          />
        ) : (
          <div
            className="rounded-xl border border-dashed border-slate-700 bg-slate-900/50 p-8 text-center space-y-2.5"
            data-testid="takeoff-empty-state"
          >
            <div className="text-sm font-bold text-slate-200">
              {singleSelectedTradeSummary
                ? `${singleSelectedTradeSummary.label} — Not Quantified`
                : 'No Quantified Materials Found'}
            </div>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Missing or unmeasured trade scope is never treated as zero required. Draft geometry in a measurement workspace or add an explicitly sourced manual item.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingManualItem(null);
                setManualModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Sourced Manual Item</span>
            </button>
          </div>
        )}

        {/* Unresolved Items & Conflicts */}
        {report.issues.length > 0 && (
          <section className="rounded-xl border border-amber-500/30 bg-slate-900/90 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowIssues((v) => !v)}
              className="w-full px-4 py-2.5 flex items-center justify-between bg-amber-950/30 border-b border-amber-500/20 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
                {showIssues ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                <span>Unresolved Requirements, Scale Gates & Conflicts ({report.issues.length})</span>
              </div>
            </button>
            {showIssues && (
              <ul className="divide-y divide-slate-800/80 text-xs">
                {report.issues.map((iss, idx) => (
                  <li key={`${iss.code}-${idx}`} className="px-4 py-2 flex items-start gap-2.5">
                    <span
                      className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 mt-0.5 ${
                        iss.severity === 'conflict'
                          ? 'bg-rose-950 border border-rose-500/40 text-rose-300'
                          : 'bg-amber-950 border border-amber-500/40 text-amber-300'
                      }`}
                    >
                      {iss.severity.replace('_', ' ')}
                    </span>
                    <span className="text-slate-200">{iss.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Explicit Exclusions (With Reasons) */}
        {report.exclusions.length > 0 && (
          <section className="rounded-xl border border-slate-800 bg-slate-900/90 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowExclusions((v) => !v)}
              className="w-full px-4 py-2.5 flex items-center justify-between bg-slate-950/60 border-b border-slate-800 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                {showExclusions ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                <span>Explicit Exclusions With Reasons ({report.exclusions.length})</span>
              </div>
            </button>
            {showExclusions && (
              <ul className="divide-y divide-slate-800/80 text-xs">
                {report.exclusions.map((ex, idx) => (
                  <li key={`${ex.label}-${idx}`} className="px-4 py-2 flex items-center justify-between gap-4">
                    <div>
                      <span className="font-semibold text-slate-200">{ex.label}</span>
                      {ex.workspaceName && (
                        <span className="text-[11px] text-slate-500 ml-2">({ex.workspaceName})</span>
                      )}
                    </div>
                    <span className="text-slate-400 text-[11px]">{ex.reason}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Informational Equivalents (Non-Additive) */}
        {report.informationalRows.length > 0 && (
          <section className="rounded-xl border border-slate-800 bg-slate-900/90 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowInformational((v) => !v)}
              className="w-full px-4 py-2.5 flex items-center justify-between bg-slate-950/60 border-b border-slate-800 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                {showInformational ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                <span>Informational Equivalents & Geometric References — Non-Additive ({report.informationalRows.length})</span>
              </div>
            </button>
            {showInformational && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <tbody className="divide-y divide-slate-800/70">
                    {report.informationalRows.map((info) => (
                      <tr key={info.key}>
                        <td className="py-2 px-4 text-slate-200 font-medium">{info.specification}</td>
                        <td className="py-2 px-3 text-slate-400 text-[11px]">
                          {info.workspaceNames.join(', ')}
                        </td>
                        <td className="py-2 px-4 text-right tabular-nums text-slate-200 font-semibold">
                          {formatTakeoffNumber(info.quantity, info.unit)}{' '}
                          <span className="text-slate-400 text-[10px]">{info.unit}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Manual Sourced Quantity Modal */}
      <ManualTakeoffItemModal
        isOpen={manualModalOpen}
        initialItem={editingManualItem}
        defaultTradePackageId={selectedTrades.length === 1 ? selectedTrades[0] : 'site_manual'}
        onClose={() => {
          setManualModalOpen(false);
          setEditingManualItem(null);
        }}
        onSave={handleSaveManualItem}
      />

      {/* Contractor Print & PDF Export Preview Modal (C.2B) */}
      {showPrintPreview && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-slate-950/85 backdrop-blur-sm p-4 print:static print:inset-auto print:block print:bg-white print:p-0"
          role="dialog"
          aria-modal="true"
          aria-label="Takeoff Print & PDF Preview"
          data-testid="takeoff-print-preview-modal"
        >
          <div className="max-w-[1040px] w-full mx-auto mb-3 flex items-center justify-between rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-xs print:hidden">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-sky-400" />
              <span className="font-bold text-slate-100">Takeoff Print & PDF Preview</span>
              {selectedExportRows.length < report.rows.length && (
                <span className="px-2 py-0.5 rounded bg-sky-950 border border-sky-500/40 text-sky-300 font-semibold">
                  Filtered Selection ({selectedExportRows.length} of {report.rows.length})
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
              <button
                type="button"
                disabled={isExportingPdf}
                onClick={handleExportTakeoffPdf}
                className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isExportingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPrintPreview(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                aria-label="Close print preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto print:overflow-visible">
            <div ref={printDocRef}>
              <TakeoffPrintDocument
                report={report}
                exportRows={selectedExportRows}
                totalVisibleRowCount={report.rows.length}
                includePricing={showPricing}
                pricingSummary={pricingSummary}
                branding={document.settings.companyBranding}
                photoUnderlayWorkspaceNames={photoUnderlayWorkspaceNames}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
