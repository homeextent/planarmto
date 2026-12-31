import React from 'react';
import { AlertTriangle, CheckCircle2, Info, Save, ShieldCheck, Star, X } from 'lucide-react';
import type { MaterialCsvImportPreview } from '../../engine/reporting/materialCsvExchange';

interface MaterialCsvReviewPanelProps {
  preview: MaterialCsvImportPreview;
  fileName: string;
  preserveManualOverrides?: boolean;
  onTogglePreserveManualOverrides?: (next: boolean) => void;
  onCancel: () => void;
  onApplyAndSaveProject: () => void;
  onApplyAndSaveProjectAndMaster: () => void;
}

export const MaterialCsvReviewPanel: React.FC<MaterialCsvReviewPanelProps> = ({
  preview,
  fileName,
  preserveManualOverrides = false,
  onTogglePreserveManualOverrides,
  onCancel,
  onApplyAndSaveProject,
  onApplyAndSaveProjectAndMaster,
}) => {
  const applicableCount = Object.keys(preview.applicableEntries).length;

  return (
    <div
      className="rounded-xl border border-sky-500/40 bg-slate-950/90 p-4 space-y-3 text-xs"
      data-testid="material-csv-review-panel"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-100">
            Review Material CSV Import — <span className="text-sky-300">{fileName}</span>
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Blank or invalid cells are skipped (never coerced to $0). Unit mismatches are blocked.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          aria-label="Cancel CSV import review"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Summary Counts & Manual Override Protection Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2 py-0.5 rounded-full bg-emerald-950 border border-emerald-500/40 text-emerald-300 font-semibold">
            {preview.counts.updated} Updated
          </span>
          <span className="px-2 py-0.5 rounded-full bg-sky-950 border border-sky-500/40 text-sky-300 font-semibold">
            {preview.counts.newEntries} New
          </span>
          <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
            {preview.counts.unchanged} Unchanged
          </span>
          {preview.counts.preservedManualOverrides > 0 && (
            <span
              className="px-2 py-0.5 rounded-full bg-violet-950 border border-violet-500/40 text-violet-300 font-semibold"
              data-testid="preserved-manual-overrides-badge"
            >
              {preview.counts.preservedManualOverrides} Manual{' '}
              {preview.counts.preservedManualOverrides === 1 ? 'Override' : 'Overrides'} Protected
            </span>
          )}
          {preview.counts.skipped > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-950 border border-amber-500/40 text-amber-300 font-semibold">
              {preview.counts.skipped} Skipped (Blank/Invalid)
            </span>
          )}
          {preview.counts.unitMismatches > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-rose-950 border border-rose-500/40 text-rose-300 font-semibold">
              {preview.counts.unitMismatches} Unit Mismatch
            </span>
          )}
        </div>

        {onTogglePreserveManualOverrides && (
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={preserveManualOverrides}
              onChange={(e) => onTogglePreserveManualOverrides(e.target.checked)}
              data-testid="preserve-manual-overrides-checkbox"
              className="rounded border-slate-600 bg-slate-950 text-violet-500"
            />
            <ShieldCheck className="w-3.5 h-3.5 text-violet-400" />
            <span>Preserve my manual overrides</span>
          </label>
        )}
      </div>

      {/* Diff Table */}
      <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-800">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="bg-slate-900 text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
              <th className="py-1.5 px-2.5 text-left">Row</th>
              <th className="py-1.5 px-2.5 text-left">Material</th>
              <th className="py-1.5 px-2.5 text-left">Unit</th>
              <th className="py-1.5 px-2.5 text-right">Change</th>
              <th className="py-1.5 px-2.5 text-left">Disposition</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {preview.items.map((item) => (
              <tr key={`${item.rowNumber}-${item.materialVariantKey}`}>
                <td className="py-1.5 px-2.5 text-slate-500 tabular-nums">#{item.rowNumber}</td>
                <td className="py-1.5 px-2.5 text-slate-200 truncate max-w-[200px]" title={item.materialVariantKey}>
                  {item.specification}
                </td>
                <td className="py-1.5 px-2.5 text-slate-300">{item.csvUnit || '—'}</td>
                <td className="py-1.5 px-2.5 text-right tabular-nums text-slate-200 whitespace-nowrap">
                  {item.kind === 'updated' && item.previousRate !== undefined && item.incomingRate !== undefined ? (
                    <span>
                      <span className="text-slate-500 line-through mr-1">
                        ${item.previousRate.toFixed(2)}
                      </span>
                      <span className="text-emerald-300 font-semibold">
                        ${item.incomingRate.toFixed(2)}
                      </span>
                    </span>
                  ) : item.kind === 'preserved_manual_override' && item.previousRate !== undefined ? (
                    <span>
                      <span className="text-violet-300 font-semibold">
                        ${item.previousRate.toFixed(2)}
                      </span>
                      {item.incomingRate !== undefined && (
                        <span className="text-slate-500 ml-1">
                          (feed ${item.incomingRate.toFixed(2)})
                        </span>
                      )}
                    </span>
                  ) : item.incomingRate !== undefined ? (
                    <span className="text-sky-300 font-semibold">${item.incomingRate.toFixed(2)}</span>
                  ) : (
                    <span className="text-slate-500">—</span>
                  )}
                </td>
                <td className="py-1.5 px-2.5">
                  {item.kind === 'updated' && (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <CheckCircle2 className="w-3 h-3" /> Update
                    </span>
                  )}
                  {item.kind === 'new_entry' && (
                    <span className="inline-flex items-center gap-1 text-sky-400">
                      <CheckCircle2 className="w-3 h-3" /> Add
                    </span>
                  )}
                  {item.kind === 'unchanged' && (
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Info className="w-3 h-3" /> Unchanged
                    </span>
                  )}
                  {item.kind === 'preserved_manual_override' && (
                    <span
                      className="inline-flex items-center gap-1 text-violet-300"
                      title={item.reason}
                    >
                      <ShieldCheck className="w-3 h-3 shrink-0" /> Protected (Manual)
                    </span>
                  )}
                  {(item.kind === 'skipped_blank_or_invalid' || item.kind === 'unit_mismatch') && (
                    <span
                      className={`inline-flex items-center gap-1 ${
                        item.kind === 'unit_mismatch' ? 'text-rose-400' : 'text-amber-300'
                      }`}
                      title={item.reason}
                    >
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span className="truncate max-w-[180px]">{item.reason}</span>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span
          className="text-[11px] text-slate-400"
          data-testid="csv-review-applicable-count"
        >
          {applicableCount} reviewed {applicableCount === 1 ? 'rate' : 'rates'} ready to apply
        </span>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={applicableCount === 0}
            onClick={onApplyAndSaveProjectAndMaster}
            data-testid="csv-review-apply-project-master"
            className={`px-3 py-1.5 rounded-lg border font-semibold inline-flex items-center gap-1.5 ${
              applicableCount > 0
                ? 'bg-slate-800 hover:bg-slate-700 border-amber-500/40 text-amber-300 cursor-pointer'
                : 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            <span>Apply &amp; Save to Project + Master</span>
          </button>
          <button
            type="button"
            disabled={applicableCount === 0}
            onClick={onApplyAndSaveProject}
            data-testid="csv-review-apply-project"
            className={`px-3.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 ${
              applicableCount > 0
                ? 'bg-sky-600 hover:bg-sky-500 text-white cursor-pointer'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>Apply &amp; Save to Project</span>
          </button>
        </div>
      </div>
    </div>
  );
};
