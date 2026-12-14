import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ShieldCheck, AlertTriangle, Layers, Sparkles, Info } from 'lucide-react';
import {
  EXTERIOR_ENVELOPE_AUTHORITY_LAYERS,
  EXTERIOR_ENVELOPE_LAYER_LABELS,
  buildSuggestedElevationImportAuthorityLayers,
  type ExteriorEnvelopeAuthorityLayer,
  type ExteriorEnvelopeAuthorityPolicy,
  type ExteriorEnvelopeAuthoritySource,
  type ExteriorEnvelopeLayerPolicy,
} from '../engine/models/exteriorEnvelopeAuthority';
import type {
  ProjectExteriorEnvelopeLedger,
  ReconciledExteriorLayer,
} from '../engine/measurements/exteriorEnvelopeAuthority';

interface Props {
  open: boolean;
  policy: ExteriorEnvelopeAuthorityPolicy | undefined;
  ledger: ProjectExteriorEnvelopeLedger;
  metric: boolean;
  onSave: (nextPolicy: ExteriorEnvelopeAuthorityPolicy) => void;
  onClose: () => void;
}

function getLayerStatusPill(info: ReconciledExteriorLayer): { label: string; className: string } {
  if (info.selectedSource === 'unresolved_conflict') {
    return {
      label: 'Conflict',
      className: 'bg-rose-950/80 text-rose-200 border-rose-700/60',
    };
  }
  if (info.selectedSource === 'excluded') {
    return {
      label: 'Excluded',
      className: 'bg-slate-800 text-slate-300 border-slate-600',
    };
  }
  if (info.eligibility === 'eligible') {
    return {
      label: 'Active',
      className: 'bg-emerald-950/80 text-emerald-300 border-emerald-700/60',
    };
  }
  if (info.eligibility === 'partially_unresolved' || info.eligibility === 'ineligible') {
    return {
      label: 'Attention',
      className: 'bg-amber-950/80 text-amber-200 border-amber-700/60',
    };
  }
  return {
    label: '—',
    className: 'bg-slate-900 text-slate-400 border-slate-700',
  };
}

export const ExteriorEnvelopeAuthorityModal: React.FC<Props> = ({
  open,
  policy,
  ledger,
  metric,
  onSave,
  onClose,
}) => {
  const [draftLayers, setDraftLayers] = useState<
    Partial<Record<ExteriorEnvelopeAuthorityLayer, ExteriorEnvelopeLayerPolicy>>
  >(() => structuredClone(policy?.layers ?? {}));
  const [draftNote, setDraftNote] = useState<string>(() => policy?.note ?? '');
  const [validationError, setValidationError] = useState<string>('');

  React.useEffect(() => {
    if (!open) return;
    setDraftLayers(structuredClone(policy?.layers ?? {}));
    setDraftNote(policy?.note ?? '');
    setValidationError('');
  }, [open, policy]);

  const fmtQty = (qty: number, unit: 'SF' | 'LF') => {
    if (unit === 'SF') {
      return metric ? `${(qty * 0.09290304).toFixed(1)} m²` : `${qty.toFixed(1)} SF`;
    }
    return metric ? `${(qty * 0.3048).toFixed(2)} m` : `${qty.toFixed(2)} LF`;
  };

  const hasSupersedingChoice = useMemo(() => {
    return EXTERIOR_ENVELOPE_AUTHORITY_LAYERS.some((layer) => {
      const info = ledger.layers[layer];
      const chosen =
        draftLayers[layer]?.source ??
        (info.selectedSource === 'floor' || info.selectedSource === 'elevation'
          ? info.selectedSource
          : undefined);
      return (
        (chosen === 'elevation' && info.hasRelevantFloor) ||
        (chosen === 'floor' && info.hasRelevantElevation)
      );
    });
  }, [draftLayers, ledger.layers]);

  if (!open) return null;

  const applyRecommendedSplit = () => {
    setValidationError('');
    setDraftLayers(buildSuggestedElevationImportAuthorityLayers());
  };

  const setLayerSource = (
    layer: ExteriorEnvelopeAuthorityLayer,
    source: ExteriorEnvelopeAuthoritySource | 'auto'
  ) => {
    setValidationError('');
    setDraftLayers((prev) => {
      const next = { ...prev };
      if (source === 'auto') {
        delete next[layer];
      } else if (source === 'excluded') {
        next[layer] = {
          source: 'excluded',
          exclusionReason: prev[layer]?.exclusionReason?.trim() || 'Excluded from project scope',
        };
      } else {
        next[layer] = { source };
      }
      return next;
    });
  };

  const setLayerExclusionReason = (layer: ExteriorEnvelopeAuthorityLayer, reason: string) => {
    setValidationError('');
    setDraftLayers((prev) => ({
      ...prev,
      [layer]: {
        source: 'excluded',
        exclusionReason: reason,
      },
    }));
  };

  const handleSave = () => {
    const cleanedLayers: Partial<
      Record<ExteriorEnvelopeAuthorityLayer, ExteriorEnvelopeLayerPolicy>
    > = {};
    for (const layer of EXTERIOR_ENVELOPE_AUTHORITY_LAYERS) {
      const entry = draftLayers[layer];
      if (!entry) continue;
      if (entry.source === 'excluded') {
        const trimmed = (entry.exclusionReason ?? '').trim();
        if (!trimmed) {
          setValidationError(
            `Provide an exclusion reason for ${EXTERIOR_ENVELOPE_LAYER_LABELS[layer]}.`
          );
          return;
        }
        cleanedLayers[layer] = { source: 'excluded', exclusionReason: trimmed };
      } else {
        cleanedLayers[layer] = { source: entry.source };
      }
    }

    const nextPolicy: ExteriorEnvelopeAuthorityPolicy = {
      mode: 'explicit',
      layers: cleanedLayers,
      ...(draftNote.trim() ? { note: draftNote.trim() } : {}),
    };
    onSave(nextPolicy);
  };

  return createPortal(
    <div className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Exterior Envelope Measurement Authority"
        className="bg-slate-900 text-slate-100 rounded-xl border border-slate-700 w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-white">
                  Exterior Envelope Authority
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
                  {ledger.elevationWorkspaceCount} Elevation{' '}
                  {ledger.elevationWorkspaceCount === 1 ? 'workspace' : 'workspaces'} active
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Choose which workspace family governs each overlapping exterior layer to prevent double-counting.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close authority dialog"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Contractor Reassurance Note on Supersession */}
          {hasSupersedingChoice && (
            <div
              role="note"
              className="rounded-lg border border-sky-700/50 bg-sky-950/35 px-3.5 py-2.5 text-xs text-sky-100 flex items-start gap-2.5"
            >
              <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Non-authoritative workspace quantities are{' '}
                <strong className="text-white">automatically superseded in project totals</strong>.
                You do not need to manually remove cladding or trim specifications from Floor walls
                when Elevation is authoritative (or vice versa).
              </p>
            </div>
          )}

          {/* Active Conflicts / Unresolved Issues */}
          {ledger.issues.length > 0 && (
            <div
              role="status"
              aria-label="Authority eligibility issues"
              className="rounded-lg border border-amber-700/60 bg-amber-950/30 p-3 space-y-1.5"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Active Notices ({ledger.issues.length})</span>
              </div>
              <ul className="space-y-1 pl-6 list-disc text-[11px] text-amber-100/90">
                {ledger.issues.map((iss, idx) => (
                  <li key={idx}>{iss.message}</li>
                ))}
              </ul>
            </div>
          )}

          {/* 1-Click Recommended Split Bar */}
          <div className="rounded-xl border border-sky-700/40 bg-slate-950/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="text-[11px] text-slate-300">
              <span className="font-semibold text-white">Recommended Split:</span>{' '}
              Elevation for Cladding &amp; Opening Trim · Floor for Sheathing &amp; WRB
            </div>
            <button
              type="button"
              onClick={applyRecommendedSplit}
              className="px-3 py-1.5 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/50 text-xs font-semibold text-sky-200 flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              <span>Apply Recommended Split</span>
            </button>
          </div>

          {/* Per-Layer Source Picker */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-sky-400" />
              <span>Per-Layer Source Authority</span>
            </div>

            <div className="space-y-2">
              {EXTERIOR_ENVELOPE_AUTHORITY_LAYERS.map((layer) => {
                const info = ledger.layers[layer];
                const savedEntry = draftLayers[layer];
                const selectVal: ExteriorEnvelopeAuthoritySource | 'auto' =
                  savedEntry?.source ?? 'auto';
                const effectiveSource =
                  savedEntry?.source ??
                  (info.selectedSource === 'floor' || info.selectedSource === 'elevation'
                    ? info.selectedSource
                    : undefined);
                const statusPill = getLayerStatusPill(info);

                return (
                  <div
                    key={layer}
                    data-authority-layer={layer}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-white">{info.label}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusPill.className}`}
                        >
                          {statusPill.label}
                        </span>
                      </div>

                      <label className="text-[11px] text-slate-400 flex items-center gap-1.5">
                        <span>Source</span>
                        <select
                          aria-label={`${info.label} authority`}
                          value={selectVal}
                          onChange={(e) =>
                            setLayerSource(
                              layer,
                              e.target.value as ExteriorEnvelopeAuthoritySource | 'auto'
                            )
                          }
                          className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-100"
                        >
                          <option value="auto">Automatic (Single Source Only)</option>
                          <option value="floor">Floor Workspaces</option>
                          <option value="elevation">Exterior Elevation Workspaces</option>
                          <option value="excluded">Excluded from Project Scope</option>
                        </select>
                      </label>
                    </div>

                    {/* Simple 2-column Floor vs. Elevation subtotal comparison */}
                    <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-900/60 rounded-lg p-2 border border-slate-800/80">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <span className="text-slate-400">Floor</span>
                        <span
                          className={`font-mono ${
                            effectiveSource === 'floor'
                              ? 'text-emerald-300 font-semibold'
                              : effectiveSource === 'elevation' || effectiveSource === 'excluded'
                                ? 'text-slate-500 line-through'
                                : 'text-slate-200'
                          }`}
                        >
                          {info.hasRelevantFloor
                            ? fmtQty(info.floorMeasuredSubtotal, info.unit)
                            : '—'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 px-1 border-l border-slate-800">
                        <span className="text-slate-400">Elevation</span>
                        <span
                          className={`font-mono ${
                            effectiveSource === 'elevation'
                              ? 'text-emerald-300 font-semibold'
                              : effectiveSource === 'floor' || effectiveSource === 'excluded'
                                ? 'text-slate-500 line-through'
                                : 'text-slate-200'
                          }`}
                        >
                          {info.hasRelevantElevation
                            ? fmtQty(info.elevationMeasuredSubtotal, info.unit)
                            : '—'}
                        </span>
                      </div>
                    </div>

                    {savedEntry?.source === 'excluded' && (
                      <label className="block space-y-1 text-[11px]">
                        <span className="text-slate-400">Exclusion Reason (Required)</span>
                        <input
                          type="text"
                          aria-label={`${info.label} exclusion reason`}
                          value={savedEntry.exclusionReason ?? ''}
                          onChange={(e) => setLayerExclusionReason(layer, e.target.value)}
                          placeholder="e.g. Existing siding retained / owner-supplied"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Elevation-Exclusive Non-Opening Linear Summary */}
          {ledger.elevationExclusiveLinear.eligibility !== 'not_applicable' && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 flex items-center justify-between text-xs">
              <div>
                <div className="font-semibold text-slate-200">
                  Elevation-Exclusive Linear Features
                </div>
                <div className="text-[11px] text-slate-400">
                  Trim bands, corner trim, J-channel, flashing &amp; water tables (always sourced from Elevation).
                </div>
              </div>
              <div className="text-right font-mono text-sky-200">
                {fmtQty(ledger.elevationExclusiveLinear.measuredSubtotal, 'LF')}
              </div>
            </div>
          )}

          {/* Optional Note */}
          <label className="block space-y-1 text-[11px]">
            <span className="text-slate-400">Project Authority Note (Optional)</span>
            <input
              type="text"
              aria-label="Project authority note"
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              placeholder="e.g. Elevations govern siding & casing; Floor governs OSB & housewrap"
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
            />
          </label>

          {validationError && (
            <p
              role="alert"
              className="text-xs text-rose-300 bg-rose-950/40 border border-rose-700/60 rounded-lg px-3 py-2"
            >
              {validationError}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-400">
            Changes update Consolidated Takeoff totals immediately.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer"
            >
              Save Authority Policy
            </button>
          </div>
        </div>
      </section>
    </div>,
    document.body
  );
};
