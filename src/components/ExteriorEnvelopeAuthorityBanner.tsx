import React from 'react';
import { ShieldCheck, AlertTriangle, Sparkles } from 'lucide-react';
import {
  EXTERIOR_ENVELOPE_AUTHORITY_LAYERS,
  type ExteriorEnvelopeAuthorityLayer,
} from '../engine/models/exteriorEnvelopeAuthority';
import type { ProjectExteriorEnvelopeLedger } from '../engine/measurements/exteriorEnvelopeAuthority';

interface Props {
  workspaceFamily: 'floor' | 'elevation';
  ledger: ProjectExteriorEnvelopeLedger;
  onOpenModal: () => void;
  onApplyRecommendedSplit?: () => void;
}

const SHORT_LAYER_LABELS: Record<ExteriorEnvelopeAuthorityLayer, string> = {
  cladding: 'Cladding',
  sheathing: 'Sheathing',
  wrb: 'WRB',
  openingTrim: 'Opening Trim',
};

/**
 * Compact Project Exterior Authority status card rendered inside the Quantities tab
 * of both FloorInspector and ElevationInspector whenever the project includes an
 * Elevation workspace. Collapses to a single-line summary when healthy and offers
 * a 1-click "Apply Recommended Split" action on dual-source conflicts.
 */
export const ExteriorEnvelopeAuthorityBanner: React.FC<Props> = ({
  workspaceFamily,
  ledger,
  onOpenModal,
  onApplyRecommendedSplit,
}) => {
  if (!ledger.hasElevationWorkspaces) return null;

  const hasConflict = ledger.hasBlockingConflicts;
  const hasUnresolved = ledger.hasUnresolvedItems;
  const hasDualSourceConflict = ledger.issues.some((i) => i.code === 'dual_source_conflict');

  // Compact single-row summary when no conflict or unresolved attention is required
  if (!hasConflict && !hasUnresolved) {
    const elevLayers = EXTERIOR_ENVELOPE_AUTHORITY_LAYERS.filter(
      (l) => ledger.layers[l].selectedSource === 'elevation'
    ).map((l) => SHORT_LAYER_LABELS[l]);
    const floorLayers = EXTERIOR_ENVELOPE_AUTHORITY_LAYERS.filter(
      (l) => ledger.layers[l].selectedSource === 'floor'
    ).map((l) => SHORT_LAYER_LABELS[l]);
    const summaryParts: string[] = [];
    if (elevLayers.length > 0) summaryParts.push(`${elevLayers.join(', ')} → Elev`);
    if (floorLayers.length > 0) summaryParts.push(`${floorLayers.join(', ')} → Floor`);
    const summaryText = summaryParts.length > 0 ? summaryParts.join(' · ') : 'Active';

    return (
      <div
        aria-label="Project Exterior Envelope Authority"
        className="rounded-xl border border-sky-700/50 bg-slate-950/75 px-2.5 py-2 text-[11px] flex items-center justify-between gap-2"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-sky-400" />
          <div className="min-w-0">
            <div className="font-semibold text-slate-100 leading-tight">Project Authority</div>
            <div className="text-[10px] text-slate-400 truncate" title={summaryText}>
              {summaryText}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenModal}
          className="shrink-0 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-semibold text-sky-300 cursor-pointer"
        >
          Manage Authority
        </button>
      </div>
    );
  }

  const statusText = hasConflict
    ? 'Authority Conflict — Action Needed'
    : 'Authority Attention Needed';

  const borderCls = hasConflict
    ? 'border-rose-600/70 bg-rose-950/25'
    : 'border-amber-600/60 bg-amber-950/25';

  return (
    <div
      aria-label="Project Exterior Envelope Authority"
      className={`rounded-xl border p-2.5 space-y-2 text-[11px] ${borderCls}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <AlertTriangle
            className={`w-3.5 h-3.5 shrink-0 ${
              hasConflict ? 'text-rose-400' : 'text-amber-400'
            }`}
          />
          <span className="font-semibold text-slate-100 truncate">{statusText}</span>
        </div>
        <button
          type="button"
          onClick={onOpenModal}
          className="shrink-0 px-2 py-0.5 rounded-md bg-sky-600/90 hover:bg-sky-500 text-[10px] font-semibold text-white cursor-pointer"
        >
          Manage Authority
        </button>
      </div>

      {hasDualSourceConflict && onApplyRecommendedSplit && (
        <button
          type="button"
          onClick={onApplyRecommendedSplit}
          className="w-full px-2.5 py-1.5 rounded-lg bg-sky-600/25 hover:bg-sky-600/40 border border-sky-500/50 text-[10px] font-semibold text-sky-100 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3 h-3 text-sky-300 shrink-0" />
          <span>Apply Recommended Split (Elev: Siding/Trim · Floor: Sheathing/WRB)</span>
        </button>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        {EXTERIOR_ENVELOPE_AUTHORITY_LAYERS.map((layer) => {
          const info = ledger.layers[layer];
          const isThisFamily = info.selectedSource === workspaceFamily;
          const isOtherFamily =
            (info.selectedSource === 'floor' || info.selectedSource === 'elevation') &&
            info.selectedSource !== workspaceFamily;

          const roleLabel =
            info.selectedSource === 'unresolved_conflict'
              ? 'Conflict'
              : info.selectedSource === 'excluded'
                ? 'Excluded'
                : info.selectedSource === 'not_applicable'
                  ? '—'
                  : isThisFamily
                    ? 'Authoritative'
                    : isOtherFamily
                      ? `Superseded (${info.selectedSource === 'elevation' ? 'Elev' : 'Floor'})`
                      : '—';

          const pillCls =
            info.selectedSource === 'unresolved_conflict' || info.eligibility === 'ineligible'
              ? 'text-rose-300'
              : info.eligibility === 'partially_unresolved'
                ? 'text-amber-300'
                : isThisFamily && info.eligibility === 'eligible'
                  ? 'text-emerald-300'
                  : 'text-slate-400';

          return (
            <div
              key={layer}
              className="rounded-lg border border-slate-800/90 bg-slate-900/70 px-2 py-1"
            >
              <div className="text-[10px] font-medium text-slate-300 truncate">
                {SHORT_LAYER_LABELS[layer]}
              </div>
              <div className={`text-[10px] font-semibold truncate ${pillCls}`}>{roleLabel}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
