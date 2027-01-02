import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudDownload,
  Download,
  Percent,
  RefreshCw,
  Save,
  Search,
  Star,
  Upload,
  X,
} from 'lucide-react';
import type { ProjectDocument } from '../../engine/projectDocument';
import type { QuantityUnit } from '../../engine/measurements/measurementTypes';
import {
  TAKEOFF_TRADE_PACKAGE_IDS,
  TAKEOFF_TRADE_PACKAGE_LABELS,
  type MaterialRateEntry,
  type ProjectTakeoffPricingSnapshot,
  type TakeoffTradePackageId,
} from '../../engine/models/takeoffReporting';
import { buildProjectTakeoffReport } from '../../engine/reporting/projectTakeoffEngine';
import {
  loadMasterMaterialCatalogue,
  saveMasterMaterialCatalogue,
} from '../../engine/reporting/masterCatalogueStorage';
import {
  findStandardCatalogueVariant,
  resolveStandardCatalogueVariantForRow,
  STANDARD_MATERIAL_CATALOGUE_VARIANTS,
} from '../../engine/reporting/standardMaterialCatalog';
import {
  buildCanonicalMasterCsvRows,
  exportMaterialCatalogueCsv,
  previewMaterialCatalogueCsvImport,
} from '../../engine/reporting/materialCsvExchange';
import {
  fetchRetailCatalogueFeed,
  isRetailFeedSyncAvailable,
} from '../../utils/retailFeedSync';
import { MaterialCsvReviewPanel } from './MaterialCsvReviewPanel';
import { buildAppliedPricingSnapshots } from './retailSyncHelpers';

interface MaterialCatalogueModalProps {
  isOpen: boolean;
  document: ProjectDocument;
  onClose: () => void;
  onSavePricingSnapshot: (snapshot: ProjectTakeoffPricingSnapshot) => void;
}

interface CatalogueDisplayRow {
  materialVariantKey: string;
  catalogueKey: string;
  tradePackageId: TakeoffTradePackageId;
  tradePackageLabel: string;
  specification: string;
  constructionUse: string;
  unit: QuantityUnit;
  inCurrentProject: boolean;
  /** Canonical 114-row standard variant key inherited when no direct row override exists. */
  canonicalVariantKey?: string;
}

export const MaterialCatalogueModal: React.FC<MaterialCatalogueModalProps> = ({
  isOpen,
  document,
  onClose,
  onSavePricingSnapshot,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);
  const [localEntries, setLocalEntries] = useState<Record<string, MaterialRateEntry>>({});
  const [selectedTrade, setSelectedTrade] = useState<'all' | TakeoffTradePackageId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [projectOnly, setProjectOnly] = useState(true);
  const [autoSeedNewProjects, setAutoSeedNewProjects] = useState(true);
  const [globalAdjustPct, setGlobalAdjustPct] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSyncingRetail, setIsSyncingRetail] = useState(false);
  const [preserveManualOverrides, setPreserveManualOverrides] = useState(true);
  const [pendingCsvImport, setPendingCsvImport] = useState<{
    fileName: string;
    csvText: string;
    isRetailSync: boolean;
  } | null>(null);
  const retailSyncAvailable = isRetailFeedSyncAvailable();

  // Build canonical project variants from C.2A report so every material in the project is immediately priceable
  const projectReport = useMemo(
    () => (isOpen ? buildProjectTakeoffReport(document, { scopeMode: 'project' }) : null),
    [isOpen, document]
  );

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    setLocalEntries(structuredClone(document.takeoffReporting?.pricingSnapshot?.entries ?? {}));
    const master = loadMasterMaterialCatalogue();
    setAutoSeedNewProjects(master.autoSeedNewProjects !== false);
    // When opening on a blank project with no drafted items yet, show the full pre-seeded standard catalogue immediately
    setProjectOnly((projectReport?.rows.length ?? 0) > 0);
    setStatusMessage(null);
    setPendingCsvImport(null);
    setPreserveManualOverrides(true);
    setIsSyncingRetail(false);
    setGlobalAdjustPct('');
  }, [isOpen, document.takeoffReporting?.pricingSnapshot, projectReport?.rows.length]);

  const catalogueRows: CatalogueDisplayRow[] = useMemo(() => {
    const map = new Map<string, CatalogueDisplayRow>();
    // 1. Add all active project rows first (marked inCurrentProject: true)
    if (projectReport) {
      for (const r of projectReport.rows) {
        if (!map.has(r.materialVariantKey)) {
          const canonical = resolveStandardCatalogueVariantForRow(r);
          map.set(r.materialVariantKey, {
            materialVariantKey: r.materialVariantKey,
            catalogueKey: r.catalogueKey,
            tradePackageId: r.tradePackageId,
            tradePackageLabel: r.tradePackageLabel,
            specification: r.specification,
            constructionUse: r.constructionUse,
            unit: r.pricingBasisUnit,
            inCurrentProject: true,
            canonicalVariantKey:
              canonical && canonical.materialVariantKey !== r.materialVariantKey
                ? canonical.materialVariantKey
                : undefined,
          });
        }
      }
    }

    // 2. Pre-seed all standard PlanarMTO material variants under their real Trade Packages
    for (const std of STANDARD_MATERIAL_CATALOGUE_VARIANTS) {
      if (map.has(std.materialVariantKey)) continue;
      map.set(std.materialVariantKey, {
        materialVariantKey: std.materialVariantKey,
        catalogueKey: std.catalogueKey,
        tradePackageId: std.tradePackageId,
        tradePackageLabel: std.tradePackageLabel,
        specification: std.specification,
        constructionUse: std.constructionUse,
        unit: std.unit,
        inCurrentProject: false,
      });
    }

    // 3. Include any additional custom/manual entries saved in project snapshot or Master Catalogue
    const master = isOpen ? loadMasterMaterialCatalogue() : null;
    const extraKeys = new Set<string>([
      ...Object.keys(localEntries),
      ...(master ? Object.keys(master.entries) : []),
    ]);
    for (const variantKey of extraKeys) {
      if (map.has(variantKey)) continue;
      const entry = localEntries[variantKey] ?? master?.entries[variantKey];
      if (!entry) continue;
      const stdMatch = findStandardCatalogueVariant(variantKey);
      if (stdMatch) {
        map.set(variantKey, {
          ...stdMatch,
          inCurrentProject: false,
        });
        continue;
      }
      const parts = variantKey.split('::');
      const catalogueKey = parts[0] || 'custom';
      const spec = parts[1] || variantKey;
      const use = parts[3] || 'Custom Material Variant';
      const manualTradeMatch = catalogueKey.startsWith('manual.')
        ? (catalogueKey.slice('manual.'.length) as TakeoffTradePackageId)
        : undefined;
      const tradePackageId: TakeoffTradePackageId =
        manualTradeMatch && TAKEOFF_TRADE_PACKAGE_LABELS[manualTradeMatch]
          ? manualTradeMatch
          : 'site_manual';
      map.set(variantKey, {
        materialVariantKey: variantKey,
        catalogueKey,
        tradePackageId,
        tradePackageLabel: TAKEOFF_TRADE_PACKAGE_LABELS[tradePackageId],
        specification: spec,
        constructionUse: use,
        unit: entry.unit,
        inCurrentProject: false,
      });
    }

    return Array.from(map.values()).sort((a, b) =>
      a.tradePackageLabel.localeCompare(b.tradePackageLabel) ||
      a.specification.localeCompare(b.specification, undefined, { numeric: true })
    );
  }, [projectReport, localEntries, isOpen]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalogueRows.filter((row) => {
      if (projectOnly && !row.inCurrentProject) return false;
      if (selectedTrade !== 'all' && row.tradePackageId !== selectedTrade) return false;
      if (q) {
        return (
          row.specification.toLowerCase().includes(q) ||
          row.constructionUse.toLowerCase().includes(q) ||
          row.tradePackageLabel.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [catalogueRows, projectOnly, selectedTrade, searchQuery]);

  const csvPreview = useMemo(() => {
    if (!isOpen || !pendingCsvImport) return null;
    const expectedUnits: Record<string, QuantityUnit> = {};
    for (const r of catalogueRows) expectedUnits[r.materialVariantKey] = r.unit;
    try {
      const preview = previewMaterialCatalogueCsvImport(
        pendingCsvImport.csvText,
        localEntries,
        expectedUnits,
        undefined,
        { preserveManualOverrides }
      );
      return {
        fileName: pendingCsvImport.fileName,
        preview,
      };
    } catch {
      return null;
    }
  }, [isOpen, pendingCsvImport, catalogueRows, localEntries, preserveManualOverrides]);

  if (!isOpen) return null;

  const setBanner = (msg: string) => {
    setStatusMessage(msg);
  };

  const handleRateInputChange = (row: CatalogueDisplayRow, rawValue: string) => {
    const trimmed = rawValue.trim();
    setLocalEntries((prev) => {
      const next = { ...prev };
      if (trimmed === '') {
        delete next[row.materialVariantKey];
        return next;
      }
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed) || parsed < 0) return prev;
      const existing = prev[row.materialVariantKey];
      next[row.materialVariantKey] = {
        ...existing,
        materialRate: parsed,
        unit: row.unit,
        source: 'manual_override',
        updatedAt: new Date().toISOString(),
      };
      return next;
    });
  };

  const handleMetaChange = (
    row: CatalogueDisplayRow,
    field: 'supplierName' | 'supplierSku',
    val: string
  ) => {
    setLocalEntries((prev) => {
      const existing = prev[row.materialVariantKey];
      if (!existing) return prev;
      return {
        ...prev,
        [row.materialVariantKey]: {
          ...existing,
          [field]: val.trim() || undefined,
        },
      };
    });
  };

  const handleApplyGlobalAdjustment = () => {
    const pct = Number(globalAdjustPct);
    if (!Number.isFinite(pct) || pct === 0) return;
    const multiplier = 1 + pct / 100;
    const now = new Date().toISOString();
    let adjustedCount = 0;
    setLocalEntries((prev) => {
      const next = { ...prev };
      for (const row of filteredRows) {
        const cur = next[row.materialVariantKey];
        if (!cur) continue;
        next[row.materialVariantKey] = {
          ...cur,
          materialRate: Math.max(0, Math.round(cur.materialRate * multiplier * 100) / 100),
          source: 'manual_override',
          updatedAt: now,
        };
        adjustedCount += 1;
      }
      return next;
    });
    setGlobalAdjustPct('');
    setBanner(`Adjusted ${adjustedCount} priced material rate(s) by ${pct > 0 ? '+' : ''}${pct}%.`);
  };

  const handleSyncFromMaster = () => {
    const master = loadMasterMaterialCatalogue();
    const keys = Object.keys(master.entries);
    if (keys.length === 0) {
      setBanner('No browser-local Master Material Catalogue entries found yet.');
      return;
    }
    setLocalEntries((prev) => ({
      ...prev,
      ...master.entries,
    }));
    setBanner(
      `Pulled ${keys.length} rate(s) from browser-local Master Catalogue. Click "Save to Project" to persist.`
    );
  };

  const handleSaveToMaster = () => {
    const count = Object.keys(localEntries).length;
    saveMasterMaterialCatalogue(localEntries, undefined, undefined, autoSeedNewProjects);
    setBanner(
      `Saved ${count} rate(s) to browser-local Master Catalogue (existing saved projects remain untouched).`
    );
  };

  const handleExportCsv = () => {
    const master = loadMasterMaterialCatalogue();
    const canonicalRows = buildCanonicalMasterCsvRows(localEntries, master.entries);
    const csv = exportMaterialCatalogueCsv(canonicalRows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = window.document.createElement('a');
    link.href = url;
    link.download = 'catalog_planarmto_current.csv';
    window.document.body.appendChild(link);
    link.click();
    window.document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setBanner(
      `Exported ${canonicalRows.length} canonical Master Catalogue rows to catalog_planarmto_current.csv.`
    );
  };

  const handleImportCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = String(ev.target?.result ?? '');
        const expectedUnits: Record<string, QuantityUnit> = {};
        for (const r of catalogueRows) expectedUnits[r.materialVariantKey] = r.unit;
        // Validate eagerly so malformed CSVs show an immediate error banner
        previewMaterialCatalogueCsvImport(text, localEntries, expectedUnits, undefined, {
          preserveManualOverrides: false,
        });
        setPreserveManualOverrides(false);
        setPendingCsvImport({ fileName: file.name, csvText: text, isRetailSync: false });
      } catch (err) {
        setBanner(`CSV import error: ${err instanceof Error ? err.message : String(err)}`);
      }
    };
    reader.readAsText(file);
  };

  const handleSyncRetailPrices = async () => {
    if (isSyncingRetail) return;
    setIsSyncingRetail(true);
    setStatusMessage(null);
    try {
      const res = await fetchRetailCatalogueFeed();
      const expectedUnits: Record<string, QuantityUnit> = {};
      for (const r of catalogueRows) expectedUnits[r.materialVariantKey] = r.unit;
      // Validate eagerly before opening diff review
      previewMaterialCatalogueCsvImport(res.csv, localEntries, expectedUnits, undefined, {
        preserveManualOverrides: true,
      });
      setPreserveManualOverrides(true);
      setPendingCsvImport({
        fileName: res.sourceLabel,
        csvText: res.csv,
        isRetailSync: true,
      });
    } catch (err) {
      setBanner(`Retail price sync failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsSyncingRetail(false);
    }
  };

  const handleApplyAndSaveCsvPreview = (saveToMaster: boolean) => {
    if (!csvPreview) return;
    const nowIso = new Date().toISOString();
    const existingMasterEntries = saveToMaster
      ? loadMasterMaterialCatalogue().entries
      : undefined;
    const {
      appliedCount,
      mergedProjectEntries,
      projectSnapshot,
      mergedMasterEntries,
    } = buildAppliedPricingSnapshots({
      existingProjectEntries: localEntries,
      applicableEntries: csvPreview.preview.applicableEntries,
      sourceLabel: csvPreview.fileName,
      nowIso,
      existingMasterEntries,
    });
    setLocalEntries(mergedProjectEntries);
    onSavePricingSnapshot(projectSnapshot);
    if (saveToMaster) {
      saveMasterMaterialCatalogue(mergedMasterEntries, undefined, nowIso, autoSeedNewProjects);
    }
    setPendingCsvImport(null);
    setBanner(
      saveToMaster
        ? `Applied & saved ${appliedCount} reviewed ${appliedCount === 1 ? 'rate' : 'rates'} to this project and Master Catalogue.`
        : `Applied & saved ${appliedCount} reviewed ${appliedCount === 1 ? 'rate' : 'rates'} to this project.`
    );
  };

  const handleSaveProject = () => {
    onSavePricingSnapshot({
      currency: 'CAD',
      entries: localEntries,
      lastImportedAt: document.takeoffReporting?.pricingSnapshot?.lastImportedAt,
      lastImportSource: document.takeoffReporting?.pricingSnapshot?.lastImportSource,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Material Catalogue & Optional Pricing"
      data-testid="material-catalogue-modal"
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <span>Material Catalogue & Optional Pricing</span>
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-sky-950 border border-sky-500/40 text-sky-300">
                Material-Only · CAD
              </span>
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Project rates are stored inside this project snapshot. Master Catalogue is local to this browser profile; use CSV Export/Import for backup or cross-device transfer.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Close Material Catalogue"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controls Bar */}
        <div className="px-5 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search material or spec..."
                className="pl-8 pr-3 py-1.5 w-52 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter catalogue by trade"
              value={selectedTrade}
              onChange={(e) => setSelectedTrade(e.target.value as 'all' | TakeoffTradePackageId)}
              className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
            >
              <option value="all">All Trades</option>
              {TAKEOFF_TRADE_PACKAGE_IDS.map((id) => (
                <option key={id} value={id}>
                  {TAKEOFF_TRADE_PACKAGE_LABELS[id]}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={projectOnly}
                onChange={(e) => setProjectOnly(e.target.checked)}
                className="rounded border-slate-600 bg-slate-950 text-sky-500"
              />
              <span>Show Project Items Only</span>
            </label>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Global Material % Adjustment */}
            <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1">
              <Percent className="w-3 h-3 text-slate-400" />
              <input
                type="number"
                step="0.5"
                value={globalAdjustPct}
                onChange={(e) => setGlobalAdjustPct(e.target.value)}
                placeholder="±%"
                className="w-12 bg-transparent text-right text-slate-100 tabular-nums focus:outline-none placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={handleApplyGlobalAdjustment}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-sky-300 cursor-pointer"
              >
                Adjust
              </button>
            </div>

            <button
              type="button"
              onClick={handleSyncFromMaster}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium flex items-center gap-1.5 cursor-pointer"
              title="Pull rates from browser-local Master Catalogue into this project"
            >
              <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
              <span>Sync from Master</span>
            </button>

            <button
              type="button"
              onClick={handleSaveToMaster}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-medium flex items-center gap-1.5 cursor-pointer"
              title="Save current rates as browser-local Master Catalogue"
            >
              <Star className="w-3.5 h-3.5" />
              <span>Save to Master</span>
            </button>

            <button
              type="button"
              onClick={handleSyncRetailPrices}
              disabled={!retailSyncAvailable || isSyncingRetail}
              data-testid="sync-retail-prices-btn"
              title={
                retailSyncAvailable
                  ? 'Fetch latest Ontario retail prices from configured WordPress feed'
                  : 'Configure Retail Feed URL in WordPress Admin → PlanarMTO'
              }
              className={`px-2.5 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 ${
                retailSyncAvailable && !isSyncingRetail
                  ? 'bg-emerald-950/60 hover:bg-emerald-900/70 border-emerald-500/40 text-emerald-200 cursor-pointer'
                  : 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              {isSyncingRetail ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-400" />
              ) : (
                <CloudDownload className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>{isSyncingRetail ? 'Syncing...' : 'Sync Retail Prices'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              data-testid="export-master-csv-btn"
              title="Export clean 218-row canonical Master Catalogue CSV (for backup or Ontario retail price sheet sync)"
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-sky-400" />
              <span>Import CSV</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleImportCsvFile}
              className="hidden"
            />
          </div>
        </div>

        {/* Status / CSV Review Area */}
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-3">
          {statusMessage && (
            <div className="rounded-lg bg-sky-950/50 border border-sky-500/40 px-3 py-2 text-xs text-sky-200">
              {statusMessage}
            </div>
          )}

          {csvPreview && (
            <MaterialCsvReviewPanel
              preview={csvPreview.preview}
              fileName={csvPreview.fileName}
              preserveManualOverrides={preserveManualOverrides}
              onTogglePreserveManualOverrides={setPreserveManualOverrides}
              onCancel={() => setPendingCsvImport(null)}
              onApplyAndSaveProject={() => handleApplyAndSaveCsvPreview(false)}
              onApplyAndSaveProjectAndMaster={() => handleApplyAndSaveCsvPreview(true)}
            />
          )}

          {filteredRows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-xs text-slate-400">
              No materials match the current filter. Draft geometry or add a Sourced Manual Item to populate project variants.
            </div>
          ) : (
            <div className="rounded-xl border border-slate-800 overflow-hidden">
              <table className="w-full table-fixed text-xs border-collapse">
                <colgroup>
                  <col style={{ width: '34%' }} />
                  <col style={{ width: '16%' }} />
                  <col style={{ width: '8%' }} />
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '16%' }} />
                  <col style={{ width: '12%' }} />
                </colgroup>
                <thead>
                  <tr className="bg-slate-950 text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                    <th className="py-2 px-3 text-left">Material & Specification</th>
                    <th className="py-2 px-2.5 text-left">Trade</th>
                    <th className="py-2 px-2 text-center">Unit</th>
                    <th className="py-2 px-2.5 text-right">Material Rate (CAD)</th>
                    <th className="py-2 px-2.5 text-left">Supplier / Ref</th>
                    <th className="py-2 px-3 text-left">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredRows.map((row) => {
                    const directEntry = localEntries[row.materialVariantKey];
                    const inheritedEntry =
                      !directEntry && row.canonicalVariantKey
                        ? localEntries[row.canonicalVariantKey]
                        : undefined;
                    const entry = directEntry ?? inheritedEntry;
                    const isInherited = Boolean(inheritedEntry);
                    return (
                      <tr key={row.materialVariantKey} className="hover:bg-slate-800/40">
                        <td className="py-2 px-3 align-top">
                          <div className="font-semibold text-slate-100 truncate" title={row.specification}>
                            {row.specification}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate" title={row.constructionUse}>
                            {row.constructionUse}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 align-top text-[11px] text-slate-300 truncate">
                          {row.tradePackageLabel}
                        </td>
                        <td className="py-2 px-2 align-top text-center font-semibold text-sky-300">
                          {row.unit}
                        </td>
                        <td className="py-2 px-2.5 align-top text-right">
                          <div className="inline-flex items-center gap-1">
                            <span className="text-slate-500">$</span>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              aria-label={`Material rate for ${row.specification}`}
                              data-testid={`catalogue-rate-input-${row.catalogueKey}`}
                              value={entry ? entry.materialRate : ''}
                              placeholder="Unpriced"
                              onChange={(e) => handleRateInputChange(row, e.target.value)}
                              className="w-24 rounded bg-slate-950 border border-slate-700 focus:border-sky-500 px-2 py-1 text-right text-slate-100 tabular-nums focus:outline-none placeholder:text-slate-600"
                            />
                          </div>
                        </td>
                        <td className="py-2 px-2.5 align-top">
                          <input
                            type="text"
                            disabled={!directEntry}
                            value={entry?.supplierName ?? ''}
                            placeholder={directEntry ? 'Optional supplier' : entry ? '' : '—'}
                            title={
                              isInherited
                                ? 'Supplier inherited from Standard Catalogue (enter a rate to override for this project)'
                                : undefined
                            }
                            onChange={(e) => handleMetaChange(row, 'supplierName', e.target.value)}
                            className="w-full rounded bg-slate-950 border border-slate-800 focus:border-sky-500 px-2 py-1 text-[11px] text-slate-200 disabled:opacity-50 focus:outline-none"
                          />
                        </td>
                        <td className="py-2 px-3 align-top text-[10px]">
                          {isInherited ? (
                            <span
                              className="inline-flex px-1.5 py-0.5 rounded bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 font-medium"
                              title="Rate inherited from canonical 218-row Standard Catalogue"
                            >
                              standard rate
                            </span>
                          ) : directEntry && row.canonicalVariantKey ? (
                            <span
                              className="inline-flex px-1.5 py-0.5 rounded bg-sky-950/70 border border-sky-500/40 text-sky-300 font-medium"
                              title="Direct project-level override (takes precedence over Standard Catalogue)"
                            >
                              project override
                            </span>
                          ) : directEntry ? (
                            <span className="inline-flex px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-medium">
                              {directEntry.source.replace('_', ' ')}
                            </span>
                          ) : (
                            <span className="text-slate-500 italic">Unpriced</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/70 flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
          <div className="flex items-center gap-4 flex-wrap">
            <span className="text-slate-400">
              {Object.keys(localEntries).length} priced variant(s) in this project snapshot
            </span>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoSeedNewProjects}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setAutoSeedNewProjects(checked);
                  const master = loadMasterMaterialCatalogue();
                  saveMasterMaterialCatalogue(master.entries, undefined, undefined, checked);
                }}
                className="rounded border-slate-600 bg-slate-950 text-sky-500"
              />
              <span>Auto-apply Master rates to new blank projects</span>
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveProject}
              data-testid="save-catalogue-to-project"
              className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save to Project</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
