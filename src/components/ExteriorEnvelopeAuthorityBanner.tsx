import React from 'react';
import { ShieldCheck, AlertTriangle } from 'lucide-react';
import {
  EXTERIOR_ENVELOPE_AUTHORITY_LAYERS,
  type ExteriorEnvelopeAuthorityLayer,
} from '../engine/models/exteriorEnvelopeAuthority';
import type { ProjectExteriorEnvelopeLedger } from '../engine/measurements/exteriorEnvelopeAuthority';

interface Props {
  workspaceFamily: 'floor' | 'elevation';
  ledger: ProjectExteriorEnvelopeLedger;
  onOpenModal: () => void;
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
 * Elevation workspace (EXT-AUTH-R1-A). Preserves all local Quantities tables untouched.
 */
export const ExteriorEnvelopeAuthorityBanner: React.FC<Props> = ({
  workspaceFamily,
  ledger,
  onOpenModal,
}) => {
  if (!ledger.hasElevationWorkspaces) return null;

  const hasConflict = ledger.hasBlockingConflicts;
  const hasUnresolved = ledger.hasUnresolvedItems;

  const statusText = hasConflict
    ? 'Authority Conflict — Action Needed'
    : hasUnresolved
    ? 'Coverage / Eligibility Review Needed'
    : 'Project Authority Active';

  const borderCls = hasConflict
    ? 'border-rose-600/70 bg-rose-950/25'
    : hasUnresolved
    ? 'border-amber-600/60 bg-amber-950/25'
    : 'border-sky-700/60 bg-slate-950/75';

  return (
    <div
      aria-label="Project Exterior Envelope Authority"
      className={`rounded-xl border p-2.5 space-y-2 text-[11px] ${borderCls}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {hasConflict || hasUnresolved ? (
            <AlertTriangle
              className={`w-3.5 h-3.5 shrink-0 ${
                hasConflict ? 'text-rose-400' : 'text-amber-400'
              }`}
            />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-sky-400" />
          )}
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

          const originTag =
            info.policyOrigin === 'confirmed'
              ? 'Confirmed'
              : info.policyOrigin === 'automatic'
              ? 'Automatic'
              : '';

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
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-medium text-slate-300 truncate">
                  {SHORT_LAYER_LABELS[layer]}
                </span>
                {originTag && (
                  <span className="text-[9px] text-sky-300/90 font-semibold">{originTag}</span>
                )}
              </div>
              <div className={`text-[10px] font-semibold truncate ${pillCls}`}>{roleLabel}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
