import React, { useMemo, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import type {
  CadWall,
  ExteriorCladdingMaterial,
  ExteriorEnvelopeLayerOverride,
  ExteriorSheathingMaterial,
  ExteriorWrbMode,
  FloorGableOpening,
  FloorGableSpec,
  FloorplanState,
  SelectionState,
} from '../../types';
import type { FloorExteriorShell } from '../../engine/measurements/floorShell';
import {
  EXTERIOR_CLADDING_LABELS,
  EXTERIOR_SHEATHING_LABELS,
  isIntegratedWrbSheathing,
  resolveConsensusExteriorEnvelope,
} from '../../engine/measurements/floor/exteriorEnvelope';
import {
  computeFloorGableCanvasOverlays,
  computeGableOpeningAreaSf,
  evaluateFloorGables,
  findCollinearExteriorWallRun,
} from '../../engine/measurements/floor/gableMeasurements';
import { Plus, Trash2, AlertTriangle, Crosshair, ChevronRight, ChevronDown } from 'lucide-react';

const PITCH_PRESETS = [4, 5, 6, 7, 8, 9, 10, 12] as const;

const fmtArea = (sf: number, metric: boolean) =>
  metric ? `${(sf * 0.092903).toFixed(2)} m²` : `${sf.toFixed(2)} SF`;

const fmtLen = (ft: number, metric: boolean) =>
  metric ? `${(ft * 0.3048).toFixed(2)} m` : `${ft.toFixed(2)}'`;

interface FloorGableSectionProps {
  walls: CadWall[];
  state: FloorplanState;
  shells: FloorExteriorShell[];
  metric: boolean;
  onChange: (newState: FloorplanState) => void;
  onSelect?: (selection: SelectionState) => void;
  onHoverGable?: (gableId: string | null) => void;
}

export const FloorGableSection: React.FC<FloorGableSectionProps> = ({
  walls,
  state,
  shells,
  metric,
  onChange,
  onSelect,
  onHoverGable,
}) => {
  const [openingDraftByGable, setOpeningDraftByGable] = useState<
    Record<
      string,
      { mode: 'rect' | 'custom'; label: string; width: string; height: string; customArea: string; error?: string }
    >
  >({});
  const [expandedGableIds, setExpandedGableIds] = useState<Record<string, boolean>>({});

  const primaryWall = walls[0];
  const run = useMemo(
    () => (primaryWall ? findCollinearExteriorWallRun(primaryWall.id, state, shells) : null),
    [primaryWall, state, shells]
  );

  const evaluations = useMemo(() => evaluateFloorGables(state, shells), [state, shells]);
  const evalById = useMemo(
    () => new Map(evaluations.map((e) => [e.gableId, e])),
    [evaluations]
  );
  const overlays = useMemo(() => computeFloorGableCanvasOverlays(state, shells), [state, shells]);
  const overlayById = useMemo(
    () => new Map(overlays.map((o) => [o.gableId, o])),
    [overlays]
  );

  const selectedWallIdSet = useMemo(() => new Set(walls.map((w) => w.id)), [walls]);
  const allSelectedOnSingleRun = useMemo(
    () => Boolean(run && walls.every((w) => run.wallIds.includes(w.id))),
    [run, walls]
  );
  const runWallIdSet = useMemo(
    () => new Set(allSelectedOnSingleRun && run ? run.wallIds : []),
    [allSelectedOnSingleRun, run]
  );

  const relatedGables = useMemo(() => {
    const all = state.floorGables ?? [];
    return all.filter((g) =>
      g.wallIds.some((wid) => selectedWallIdSet.has(wid) || runWallIdSet.has(wid))
    );
  }, [state.floorGables, selectedWallIdSet, runWallIdSet]);

  const updateGables = (updater: (prev: FloorGableSpec[]) => FloorGableSpec[]) => {
    const next = updater(state.floorGables ?? []);
    onChange({
      ...state,
      floorGables: next.length > 0 ? next : undefined,
    });
  };

  const handleAddGable = (partial: boolean) => {
    if (!run) return;
    const existingCount = (state.floorGables ?? []).length;
    const defaultSpan = partial ? Math.min(12, Math.max(4, Number((run.totalSpanFt / 2).toFixed(2)))) : undefined;
    const newGable: FloorGableSpec = {
      id: `gable_${uuidv4().slice(0, 8)}`,
      label: existingCount === 0 ? 'Gable End' : `Gable End ${existingCount + 1}`,
      wallIds: [...run.wallIds],
      pitchRise: 6,
      ...(partial && defaultSpan !== undefined
        ? {
            spanOverrideFt: defaultSpan,
            startOffsetFt: 0,
            anchorStart: { ...run.startPt },
            anchorDirection: { ...run.dir },
          }
        : {}),
    };
    updateGables((prev) => [...prev, newGable]);
  };

  const patchGable = (gableId: string, patch: Partial<FloorGableSpec>) => {
    updateGables((prev) => prev.map((g) => (g.id === gableId ? { ...g, ...patch } : g)));
  };

  const patchGableOverride = (gableId: string, patch: Partial<ExteriorEnvelopeLayerOverride>) => {
    updateGables((prev) =>
      prev.map((g) => {
        if (g.id !== gableId) return g;
        const merged: ExteriorEnvelopeLayerOverride = { ...(g.envelopeOverride ?? {}), ...patch };
        const cleaned: ExteriorEnvelopeLayerOverride = {};
        if (merged.sheathing !== undefined) cleaned.sheathing = merged.sheathing;
        if (merged.sheathingProduct) cleaned.sheathingProduct = merged.sheathingProduct;
        if (merged.wrb !== undefined) cleaned.wrb = merged.wrb;
        if (merged.wrbProduct) cleaned.wrbProduct = merged.wrbProduct;
        if (merged.cladding !== undefined) cleaned.cladding = merged.cladding;
        if (merged.claddingProduct) cleaned.claddingProduct = merged.claddingProduct;
        return {
          ...g,
          envelopeOverride: Object.keys(cleaned).length > 0 ? cleaned : undefined,
        };
      })
    );
  };

  const handleRemoveGable = (gableId: string) => {
    updateGables((prev) => prev.filter((g) => g.id !== gableId));
  };

  const getDraft = (gableId: string) =>
    openingDraftByGable[gableId] ?? {
      mode: 'rect' as const,
      label: '',
      width: '',
      height: '',
      customArea: '',
    };

  const setDraft = (
    gableId: string,
    patch: Partial<{ mode: 'rect' | 'custom'; label: string; width: string; height: string; customArea: string; error?: string }>
  ) => {
    setOpeningDraftByGable((prev) => ({
      ...prev,
      [gableId]: { ...getDraft(gableId), ...patch },
    }));
  };

  const handleAddOpening = (gable: FloorGableSpec) => {
    const draft = getDraft(gable.id);
    let opening: FloorGableOpening;
    if (draft.mode === 'rect') {
      const w = parseFloat(draft.width);
      const h = parseFloat(draft.height);
      if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(h) || h <= 0) {
        setDraft(gable.id, { error: 'Enter positive width and height in feet.' });
        return;
      }
      opening = {
        id: `gop_${uuidv4().slice(0, 8)}`,
        ...(draft.label.trim() ? { label: draft.label.trim() } : {}),
        widthFt: w,
        heightFt: h,
      };
    } else {
      const area = parseFloat(draft.customArea);
      if (!Number.isFinite(area) || area <= 0) {
        setDraft(gable.id, { error: 'Enter a positive custom area in SF.' });
        return;
      }
      opening = {
        id: `gop_${uuidv4().slice(0, 8)}`,
        ...(draft.label.trim() ? { label: draft.label.trim() } : {}),
        customAreaSf: area,
      };
    }

    patchGable(gable.id, { openings: [...(gable.openings ?? []), opening] });
    setDraft(gable.id, { label: '', width: '', height: '', customArea: '', error: undefined });
  };

  const handleRemoveOpening = (gable: FloorGableSpec, openingId: string) => {
    const next = (gable.openings ?? []).filter((o) => o.id !== openingId);
    patchGable(gable.id, { openings: next.length > 0 ? next : undefined });
  };

  const hasFullRunGable = relatedGables.some((g) => !g.excluded && g.spanOverrideFt === undefined);

  return (
    <div
      data-testid="floor-gable-section"
      className="pt-2 border-t border-slate-800 space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] uppercase font-bold text-sky-300 tracking-wide">
          Gable End Exterior Envelope
        </span>
        {allSelectedOnSingleRun && run && (
          <span className="text-[10px] text-slate-400 font-mono">
            {run.wallIds.length} {run.wallIds.length === 1 ? 'wall' : 'walls'} · {fmtLen(run.totalSpanFt, metric)}
          </span>
        )}
      </div>

      {!allSelectedOnSingleRun && relatedGables.length === 0 && (
        <p className="text-[11px] text-slate-400">
          {!run
            ? 'Close the exterior wall perimeter to attach a Floor-derived gable exterior envelope.'
            : 'Select a single exterior wall (or collinear wall run) to attach a new gable end.'}
        </p>
      )}

      {allSelectedOnSingleRun && run && relatedGables.length === 0 && (
        <button
          type="button"
          onClick={() => handleAddGable(false)}
          className="w-full py-1.5 px-2.5 rounded-lg bg-sky-950/60 hover:bg-sky-900/70 border border-sky-500/40 text-sky-200 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Gable End ({fmtLen(run.totalSpanFt, metric)} run)
        </button>
      )}

      {relatedGables.map((gable) => {
        const evalRes = evalById.get(gable.id);
        const overlay = overlayById.get(gable.id);
        const gableRun = gable.wallIds[0]
          ? findCollinearExteriorWallRun(gable.wallIds[0], state, shells)
          : null;
        const draft = getDraft(gable.id);
        const isPresetPitch = PITCH_PRESETS.includes(gable.pitchRise as (typeof PITCH_PRESETS)[number]);
        const coveredWalls = (evalRes?.coveredWallIds ?? [])
          .map((wid) => state.walls.find((w) => w.id === wid))
          .filter((w): w is CadWall => Boolean(w));
        const consensus = resolveConsensusExteriorEnvelope(coveredWalls);
        const effectiveSheathing =
          gable.envelopeOverride?.sheathing ??
          (consensus.conflicts.sheathing ? undefined : consensus.baseSpec.sheathing);
        const wrbIntegrated = isIntegratedWrbSheathing(effectiveSheathing);

        const isGableOpen =
          expandedGableIds[gable.id] !== undefined
            ? expandedGableIds[gable.id]
            : relatedGables.length === 1;
        const summaryMeta = [
          overlay ? overlay.orientationLabel : null,
          `${gable.pitchRise}:12`,
          evalRes?.status === 'unquantified'
            ? 'Unresolved'
            : evalRes?.status === 'excluded'
            ? 'Excluded'
            : evalRes?.netAreaSf !== undefined
            ? fmtArea(evalRes.netAreaSf, metric)
            : null,
        ]
          .filter(Boolean)
          .join(' · ');

        return (
          <div
            key={gable.id}
            data-gable-id={gable.id}
            onMouseEnter={() => onHoverGable?.(gable.id)}
            onMouseLeave={() => onHoverGable?.(null)}
            className="rounded-lg border border-slate-700/80 bg-slate-950/70 overflow-hidden"
          >
            {/* Compact collapsible gable header */}
            <div className="flex items-center justify-between gap-1.5 px-2 py-1.5 bg-slate-900/70">
              <button
                type="button"
                aria-expanded={isGableOpen}
                onClick={() =>
                  setExpandedGableIds((prev) => ({
                    ...prev,
                    [gable.id]: !isGableOpen,
                  }))
                }
                className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
              >
                {isGableOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-100 truncate">
                    {gable.label?.trim() || 'Gable End'}
                  </div>
                  <div
                    className={`text-[10px] font-mono truncate ${
                      evalRes?.status === 'unquantified' ? 'text-amber-300' : 'text-sky-300/90'
                    }`}
                  >
                    {summaryMeta}
                  </div>
                </div>
              </button>
              {onSelect && gable.wallIds.length > 0 && (
                <button
                  type="button"
                  aria-label={`Select supporting walls for ${gable.label || 'Gable End'}`}
                  title="Select supporting exterior wall(s) on canvas"
                  onClick={() => {
                    const existingIds = gable.wallIds.filter((wid) =>
                      state.walls.some((w) => w.id === wid)
                    );
                    if (existingIds.length === 1) {
                      onSelect({ type: 'wall', id: existingIds[0] });
                    } else if (existingIds.length > 1) {
                      onSelect({ type: 'multiple', ids: existingIds });
                    }
                  }}
                  className="px-1.5 py-1 rounded border border-sky-500/40 bg-sky-950/60 hover:bg-sky-900/70 text-[10px] text-sky-200 flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Crosshair className="w-3 h-3" />
                  Locate
                </button>
              )}
              <button
                type="button"
                aria-label="Remove gable"
                onClick={() => {
                  onHoverGable?.(null);
                  handleRemoveGable(gable.id);
                }}
                className="p-1 text-red-400 hover:text-red-300 cursor-pointer shrink-0"
                title="Remove gable"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {isGableOpen && (
            <div className="p-2.5 space-y-2.5 border-t border-slate-800/80">
              <input
                type="text"
                aria-label="Gable label"
                value={gable.label ?? ''}
                placeholder="Gable End"
                onChange={(e) => patchGable(gable.id, { label: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 font-medium"
              />

            {overlay && (
              <div className="text-[10px] text-sky-300/90 font-mono flex items-center justify-between">
                <span>
                  {overlay.orientationLabel} Exterior Wall ({gable.wallIds.length}{' '}
                  {gable.wallIds.length === 1 ? 'wall' : 'walls'})
                </span>
                <span>{fmtLen(overlay.spanFt, metric)}</span>
              </div>
            )}

            {evalRes?.status === 'unquantified' && (
              <div
                role="alert"
                className="rounded border border-amber-500/40 bg-amber-950/40 px-2 py-1.5 text-[11px] text-amber-200 space-y-1.5"
              >
                <div className="flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                  <span>{evalRes.reason}</span>
                </div>
                {gableRun &&
                  gable.spanOverrideFt !== undefined &&
                  (evalRes.reason?.includes('moved') || evalRes.reason?.includes('orientation changed')) && (
                    <button
                      type="button"
                      onClick={() =>
                        patchGable(gable.id, {
                          anchorStart: { ...gableRun.startPt },
                          anchorDirection: { ...gableRun.dir },
                        })
                      }
                      className="px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-[10px] font-medium text-amber-100 cursor-pointer"
                    >
                      Re-confirm Location on Current Wall
                    </button>
                  )}
              </div>
            )}

            {/* Pitch & Coverage Mode */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Roof Pitch (Rise / 12)
                </label>
                <select
                  aria-label="Gable pitch preset"
                  value={isPresetPitch ? String(gable.pitchRise) : '__custom__'}
                  onChange={(e) => {
                    if (e.target.value === '__custom__') return;
                    patchGable(gable.id, { pitchRise: Number(e.target.value) });
                  }}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
                >
                  {PITCH_PRESETS.map((p) => (
                    <option key={p} value={String(p)}>
                      {p}:12
                    </option>
                  ))}
                  {!isPresetPitch && <option value="__custom__">Custom ({gable.pitchRise}:12)</option>}
                </select>
                <input
                  type="number"
                  aria-label="Gable pitch rise"
                  min="0.5"
                  max="24"
                  step="0.5"
                  value={gable.pitchRise}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v) && v > 0) patchGable(gable.id, { pitchRise: v });
                  }}
                  className="mt-1 w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 font-mono"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Span Coverage
                </label>
                <select
                  aria-label="Gable span mode"
                  value={gable.spanOverrideFt !== undefined ? 'partial' : 'full'}
                  onChange={(e) => {
                    if (e.target.value === 'full') {
                      patchGable(gable.id, {
                        spanOverrideFt: undefined,
                        startOffsetFt: undefined,
                        anchorStart: undefined,
                        anchorDirection: undefined,
                      });
                    } else if (gableRun) {
                      const defaultSpan = Math.min(
                        gableRun.totalSpanFt,
                        Math.max(4, Number((gableRun.totalSpanFt / 2).toFixed(2)))
                      );
                      patchGable(gable.id, {
                        spanOverrideFt: defaultSpan,
                        startOffsetFt: 0,
                        anchorStart: { ...gableRun.startPt },
                        anchorDirection: { ...gableRun.dir },
                      });
                    }
                  }}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
                >
                  <option value="full">Full Exterior Run</option>
                  <option value="partial">Partial Span</option>
                </select>
              </div>
            </div>

            {gable.spanOverrideFt !== undefined && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Start Offset (ft)
                  </label>
                  <input
                    type="number"
                    aria-label="Gable start offset"
                    min="0"
                    step="0.5"
                    value={gable.startOffsetFt ?? 0}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v) && v >= 0) {
                        patchGable(gable.id, {
                          startOffsetFt: v,
                          ...(gableRun
                            ? { anchorStart: { ...gableRun.startPt }, anchorDirection: { ...gableRun.dir } }
                            : {}),
                        });
                      }
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Confirmed Span (ft)
                  </label>
                  <input
                    type="number"
                    aria-label="Gable confirmed span"
                    min="0.5"
                    step="0.5"
                    value={gable.spanOverrideFt}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v) && v > 0) {
                        patchGable(gable.id, {
                          spanOverrideFt: v,
                          ...(gableRun
                            ? { anchorStart: { ...gableRun.startPt }, anchorDirection: { ...gableRun.dir } }
                            : {}),
                        });
                      }
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 font-mono"
                  />
                </div>
              </div>
            )}

            {/* Derived Gable Geometry Summary */}
            {evalRes && evalRes.spanFt !== undefined && evalRes.riseFt !== undefined && evalRes.grossAreaSf !== undefined && (
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 rounded bg-slate-900/90 border border-slate-800 px-2 py-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-400">Span:</span>
                  <span className="font-mono text-slate-200">{fmtLen(evalRes.spanFt, metric)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Rise:</span>
                  <span className="font-mono text-slate-200">{fmtLen(evalRes.riseFt, metric)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Gross:</span>
                  <span className="font-mono text-slate-200">{fmtArea(evalRes.grossAreaSf, metric)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Openings:</span>
                  <span className="font-mono text-slate-200">
                    -{fmtArea(evalRes.openingAreaSf ?? 0, metric)}
                  </span>
                </div>
                {evalRes.netAreaSf !== undefined && (
                  <div className="col-span-2 flex justify-between pt-1 border-t border-slate-800">
                    <span className="text-sky-300 font-medium">Net Gable Area:</span>
                    <span className="font-mono font-semibold text-sky-300">
                      {fmtArea(evalRes.netAreaSf, metric)}
                      {evalRes.netAreaSf === 0 ? ' (Confirmed Zero)' : ''}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Gable Opening Deductions (Area Deductions Only) */}
            <details className="rounded border border-slate-800 bg-slate-900/50">
              <summary className="px-2 py-1.5 text-[11px] font-medium text-slate-300 cursor-pointer select-none flex justify-between">
                <span>Gable Openings ({(gable.openings ?? []).length})</span>
                <span className="text-[10px] text-slate-400">Area deductions only</span>
              </summary>
              <div className="px-2 pb-2 pt-1 space-y-2 border-t border-slate-800">
                <p className="text-[10px] text-slate-400">
                  Contractor-confirmed area deductions above wall top plate (not added to window/door schedules).
                </p>
                {(gable.openings ?? []).map((op) => {
                  const area = computeGableOpeningAreaSf(op);
                  return (
                    <div
                      key={op.id}
                      className="flex items-center justify-between gap-2 text-[11px] bg-slate-950/80 rounded px-2 py-1 border border-slate-800"
                    >
                      <span className="truncate text-slate-200">
                        {op.label || 'Opening'} ·{' '}
                        {op.customAreaSf !== undefined
                          ? `${op.customAreaSf.toFixed(2)} SF`
                          : `${op.widthFt}' × ${op.heightFt}' (${(area ?? 0).toFixed(2)} SF)`}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove opening ${op.label || op.id}`}
                        onClick={() => handleRemoveOpening(gable, op.id)}
                        className="text-red-400 hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}

                <div className="space-y-1.5">
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDraft(gable.id, { mode: 'rect', error: undefined })}
                      className={`flex-1 py-1 text-[10px] rounded border cursor-pointer ${
                        draft.mode === 'rect'
                          ? 'bg-sky-950 border-sky-500/50 text-sky-200'
                          : 'bg-slate-950 border-slate-700 text-slate-400'
                      }`}
                    >
                      Rect (W × H)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraft(gable.id, { mode: 'custom', error: undefined })}
                      className={`flex-1 py-1 text-[10px] rounded border cursor-pointer ${
                        draft.mode === 'custom'
                          ? 'bg-sky-950 border-sky-500/50 text-sky-200'
                          : 'bg-slate-950 border-slate-700 text-slate-400'
                      }`}
                    >
                      Custom Area (SF)
                    </button>
                  </div>

                  <input
                    type="text"
                    aria-label="Gable opening label"
                    placeholder="Label (e.g. Attic Louver)"
                    value={draft.label}
                    onChange={(e) => setDraft(gable.id, { label: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
                  />

                  {draft.mode === 'rect' ? (
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        aria-label="Gable opening width"
                        placeholder="Width (ft)"
                        min="0.1"
                        step="0.25"
                        value={draft.width}
                        onChange={(e) => setDraft(gable.id, { width: e.target.value, error: undefined })}
                        className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 font-mono"
                      />
                      <input
                        type="number"
                        aria-label="Gable opening height"
                        placeholder="Height (ft)"
                        min="0.1"
                        step="0.25"
                        value={draft.height}
                        onChange={(e) => setDraft(gable.id, { height: e.target.value, error: undefined })}
                        className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 font-mono"
                      />
                    </div>
                  ) : (
                    <input
                      type="number"
                      aria-label="Gable opening custom area"
                      placeholder="Confirmed Area (SF)"
                      min="0.1"
                      step="0.5"
                      value={draft.customArea}
                      onChange={(e) => setDraft(gable.id, { customArea: e.target.value, error: undefined })}
                      className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 font-mono"
                    />
                  )}

                  {draft.error && <p className="text-[10px] text-red-300">{draft.error}</p>}

                  <button
                    type="button"
                    onClick={() => handleAddOpening(gable)}
                    className="w-full py-1 px-2 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                  >
                    + Add Gable Opening
                  </button>
                </div>
              </div>
            </details>

            {/* Gable Material Overrides */}
            <details
              className="rounded border border-slate-800 bg-slate-900/50"
              open={Boolean(
                evalRes &&
                  (evalRes.layerConflicts.sheathing ||
                    evalRes.layerConflicts.wrb ||
                    evalRes.layerConflicts.cladding)
              )}
            >
              <summary className="px-2 py-1.5 text-[11px] font-medium text-slate-300 cursor-pointer select-none">
                Gable Material Overrides
              </summary>
              <div className="px-2 pb-2 pt-1.5 space-y-2 border-t border-slate-800">
                {/* Sheathing override */}
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                    Gable Sheathing
                  </label>
                  <select
                    aria-label="Gable sheathing override"
                    value={gable.envelopeOverride?.sheathing ?? '__inherit__'}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__inherit__') {
                        patchGableOverride(gable.id, { sheathing: undefined, sheathingProduct: undefined });
                      } else {
                        const sheathing = val as ExteriorSheathingMaterial;
                        patchGableOverride(gable.id, {
                          sheathing,
                          ...(isIntegratedWrbSheathing(sheathing)
                            ? { wrb: 'integrated', wrbProduct: undefined }
                            : gable.envelopeOverride?.wrb === 'integrated'
                            ? { wrb: undefined }
                            : {}),
                        });
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
                  >
                    <option value="__inherit__">Inherit from adjoining wall</option>
                    {(Object.keys(EXTERIOR_SHEATHING_LABELS) as ExteriorSheathingMaterial[]).map((k) => (
                      <option key={k} value={k}>
                        {EXTERIOR_SHEATHING_LABELS[k]}
                      </option>
                    ))}
                  </select>
                  {evalRes?.layerConflicts.sheathing && (
                    <p className="text-[10px] text-amber-300 mt-0.5">{evalRes.layerConflicts.sheathing}</p>
                  )}
                </div>

                {/* WRB override */}
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                    Gable Weather Barrier (WRB)
                  </label>
                  {wrbIntegrated ? (
                    <div className="text-[11px] text-emerald-300 bg-emerald-950/40 border border-emerald-500/30 rounded px-2 py-1">
                      Integrated with Sheathing (no duplicate housewrap)
                    </div>
                  ) : (
                    <select
                      aria-label="Gable WRB override"
                      value={gable.envelopeOverride?.wrb ?? '__inherit__'}
                      onChange={(e) => {
                        const val = e.target.value;
                        patchGableOverride(gable.id, {
                          wrb: val === '__inherit__' ? undefined : (val as ExteriorWrbMode),
                        });
                      }}
                      className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
                    >
                      <option value="__inherit__">Inherit from adjoining wall</option>
                      <option value="separate_housewrap">Separate Housewrap (WRB)</option>
                      <option value="none">None (Excluded)</option>
                    </select>
                  )}
                  {evalRes?.layerConflicts.wrb && (
                    <p className="text-[10px] text-amber-300 mt-0.5">{evalRes.layerConflicts.wrb}</p>
                  )}
                </div>

                {/* Cladding override */}
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                    Gable Cladding
                  </label>
                  <select
                    aria-label="Gable cladding override"
                    value={gable.envelopeOverride?.cladding ?? '__inherit__'}
                    onChange={(e) => {
                      const val = e.target.value;
                      patchGableOverride(gable.id, {
                        cladding:
                          val === '__inherit__' ? undefined : (val as ExteriorCladdingMaterial),
                      });
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
                  >
                    <option value="__inherit__">Inherit from adjoining wall</option>
                    {(Object.keys(EXTERIOR_CLADDING_LABELS) as ExteriorCladdingMaterial[]).map((k) => (
                      <option key={k} value={k}>
                        {EXTERIOR_CLADDING_LABELS[k]}
                      </option>
                    ))}
                  </select>
                  {evalRes?.layerConflicts.cladding && (
                    <p className="text-[10px] text-amber-300 mt-0.5">{evalRes.layerConflicts.cladding}</p>
                  )}
                </div>
              </div>
            </details>

            <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(gable.excluded)}
                onChange={(e) => patchGable(gable.id, { excluded: e.target.checked || undefined })}
                className="rounded bg-slate-950 border-slate-700 text-sky-500"
              />
              <span>Exclude gable exterior envelope</span>
            </label>
            </div>
            )}
          </div>
        );
      })}

      {run && relatedGables.length > 0 && !hasFullRunGable && (
        <button
          type="button"
          onClick={() => handleAddGable(true)}
          className="w-full py-1 px-2 rounded border border-slate-700 hover:border-sky-500/50 text-xs text-slate-300 hover:text-sky-200 flex items-center justify-center gap-1 cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          Add Another Partial Gable on Run
        </button>
      )}
    </div>
  );
};
