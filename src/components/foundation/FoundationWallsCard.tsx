import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type { WallOpening } from '../../engine/measurements/measurementTypes';
import type { WallEntity } from '../../engine/measurements/foundation/foundationWallGraph';
import { isCmuWallMaterial } from '../../engine/measurements/foundationMaterialCatalogue';

interface FoundationWallsCardProps {
  walls: WallEntity[];
  metric: boolean;
  onUpdateWalls: (
    wallIds: string[],
    patch: {
      widthFt?: number | null;
      heightFt?: number | null;
      material?: string;
      wallOpenings?: WallOpening[];
    }
  ) => void;
}

const WALL_THICKNESS_PRESETS = [
  { ft: 6 / 12, imperial: '6"', metric: '150 mm' },
  { ft: 8 / 12, imperial: '8"', metric: '200 mm' },
  { ft: 10 / 12, imperial: '10"', metric: '250 mm' },
  { ft: 12 / 12, imperial: '12"', metric: '300 mm' },
] as const;

const CMU_WALL_THICKNESS_PRESETS = [
  { ft: 8 / 12, imperial: '8" (200 mm)', metric: '200 mm (8")' },
  { ft: 10 / 12, imperial: '10" (250 mm)', metric: '250 mm (10")' },
  { ft: 12 / 12, imperial: '12" (300 mm)', metric: '300 mm (12")' },
] as const;

const fmtSection = (ft: number | null | undefined, metric: boolean) => {
  if (ft == null) return 'Unspecified';
  return metric ? `${Math.round(ft * 304.8)} mm` : `${(ft * 12).toFixed(0)}"`;
};

/**
 * Compute a non-overlapping default opening position inside the widest available
 * clear span along `(0, wallLen)` so adding a second opening doesn't collide.
 */
function suggestNonOverlappingOpening(
  wallLenFt: number,
  wallHeightFt: number,
  existing: readonly WallOpening[]
): { widthFt: number; heightFt: number; offsetFt: number; sillFt: number } {
  const sorted = [...existing].sort((a, b) => a.offsetFt - b.offsetFt);
  const gaps: Array<{ start: number; end: number }> = [];
  let cursor = 0;
  for (const o of sorted) {
    if (o.offsetFt > cursor + 0.05) {
      gaps.push({ start: cursor, end: o.offsetFt });
    }
    cursor = Math.max(cursor, o.offsetFt + o.widthFt);
  }
  if (wallLenFt > cursor + 0.05) {
    gaps.push({ start: cursor, end: wallLenFt });
  }

  let bestGap = { start: 0, end: wallLenFt };
  for (const g of gaps) {
    if (g.end - g.start > bestGap.end - bestGap.start) {
      bestGap = g;
    }
  }

  const gapSpan = Math.max(0.5, bestGap.end - bestGap.start);
  const margin = Math.min(0.5, gapSpan * 0.15);
  const usable = Math.max(0.25, gapSpan - margin * 2);
  const widthFt = Number(Math.min(3, usable).toFixed(2));
  const offsetFt = Number((bestGap.start + (gapSpan - widthFt) / 2).toFixed(2));
  const heightFt = Number(Math.min(2, wallHeightFt * 0.4).toFixed(2));
  const sillFt = Number(Math.max(0, wallHeightFt - heightFt - 1).toFixed(2));
  return { widthFt, heightFt, offsetFt, sillFt };
}

export const FoundationWallsCard: React.FC<FoundationWallsCardProps> = ({
  walls,
  metric,
  onUpdateWalls,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [showOpeningForm, setShowOpeningForm] = useState(false);
  const [draftWidth, setDraftWidth] = useState('');
  const [draftHeight, setDraftHeight] = useState('');
  const [draftOffset, setDraftOffset] = useState('');
  const [draftSill, setDraftSill] = useState('');
  const [openingError, setOpeningError] = useState('');

  if (walls.length === 0) return null;

  const wallIds = walls.map((w) => w.id);
  const first = walls[0];
  const allSameWidth = walls.every((w) => w.widthFt === first.widthFt);
  const allSameHeight = walls.every((w) => w.heightFt === first.heightFt);
  const normWallMat = (w: WallEntity) =>
    isCmuWallMaterial(w.foundation?.material) ? 'concrete block' : 'poured concrete';
  const firstMaterial = normWallMat(first);
  const allSameMaterial = walls.every((w) => normWallMat(w) === firstMaterial);
  const materialValue = allSameMaterial ? firstMaterial : '';
  const materialSummary = !allSameMaterial
    ? 'Mixed'
    : firstMaterial === 'concrete block'
      ? 'Concrete block (CMU)'
      : 'Poured concrete';
  const thicknessPresets =
    materialValue === 'concrete block'
      ? CMU_WALL_THICKNESS_PRESETS
      : WALL_THICKNESS_PRESETS;

  const widthFt = allSameWidth ? first.widthFt : null;
  const heightFt = allSameHeight ? first.heightFt : null;
  const hasMatchingPreset =
    widthFt != null &&
    thicknessPresets.some((p) => Math.abs(p.ft - widthFt) <= 1e-4);

  const summaryText = `${fmtSection(widthFt, metric)} × ${
    heightFt != null
      ? metric
        ? `${(heightFt * 0.3048).toFixed(2)} m`
        : `${heightFt.toFixed(1)} ft`
      : 'Mixed'
  }`;

  const singleWall = walls.length === 1 ? walls[0] : null;
  const singleWallLen = singleWall
    ? Math.hypot(
        singleWall.end.x - singleWall.start.x,
        singleWall.end.y - singleWall.start.y
      )
    : 0;
  const openings = singleWall?.foundation?.wallOpenings ?? [];
  const unitFactor = metric ? 0.3048 : 1;
  const unitLabel = metric ? 'm' : 'ft';

  const handleOpenForm = () => {
    if (!singleWall || singleWallLen <= 1) return;
    const suggestion = suggestNonOverlappingOpening(
      singleWallLen,
      singleWall.heightFt ?? 8,
      openings
    );
    setDraftWidth((suggestion.widthFt * unitFactor).toFixed(2));
    setDraftHeight((suggestion.heightFt * unitFactor).toFixed(2));
    setDraftOffset((suggestion.offsetFt * unitFactor).toFixed(2));
    setDraftSill((suggestion.sillFt * unitFactor).toFixed(2));
    setOpeningError('');
    setShowOpeningForm(true);
  };

  const handleSaveOpening = () => {
    if (!singleWall) return;
    const wVal = Number(draftWidth) / unitFactor;
    const hVal = Number(draftHeight) / unitFactor;
    const offVal = Number(draftOffset) / unitFactor;
    const sillVal = Number(draftSill) / unitFactor;

    if (
      !Number.isFinite(wVal) ||
      wVal <= 0 ||
      !Number.isFinite(hVal) ||
      hVal <= 0 ||
      !Number.isFinite(offVal) ||
      offVal <= 0 ||
      !Number.isFinite(sillVal) ||
      sillVal < 0
    ) {
      setOpeningError('Enter positive Width, Height, Offset, and non-negative Sill.');
      return;
    }
    if (offVal + wVal >= singleWallLen) {
      setOpeningError('Opening must stay strictly inside the wall length.');
      return;
    }
    if (singleWall.heightFt !== null && sillVal + hVal > singleWall.heightFt + 1e-6) {
      setOpeningError('Opening Sill + Height exceeds wall height.');
      return;
    }
    const overlaps = openings.some(
      (q) =>
        Math.min(offVal + wVal, q.offsetFt + q.widthFt) >
          Math.max(offVal, q.offsetFt) + 1e-6 &&
        Math.min(sillVal + hVal, q.sillFt + q.heightFt) >
          Math.max(sillVal, q.sillFt) + 1e-6
    );
    if (overlaps) {
      setOpeningError('Opening overlaps an existing opening on this wall.');
      return;
    }

    const next: WallOpening = {
      id: uuidv4(),
      offsetFt: Number(offVal.toFixed(4)),
      widthFt: Number(wVal.toFixed(4)),
      sillFt: Number(sillVal.toFixed(4)),
      heightFt: Number(hVal.toFixed(4)),
    };
    onUpdateWalls([singleWall.id], { wallOpenings: [...openings, next] });
    setShowOpeningForm(false);
    setOpeningError('');
  };

  return (
    <section
      aria-label="Foundation walls card"
      className="rounded-xl border border-slate-700/80 border-l-4 border-l-sky-400 bg-slate-950/60 overflow-hidden"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-slate-800/50 transition-colors"
      >
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100">
            Foundation Walls ({walls.length})
          </div>
          <div className="text-[11px] text-slate-400 font-mono truncate">
            {summaryText} · {materialSummary}
          </div>
        </div>
        {expanded ? (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="px-3 pb-3 pt-1 space-y-2.5 border-t border-slate-800">
          <label className="block space-y-1">
            <span className="text-[10px] text-slate-400">Wall Construction</span>
            <select
              aria-label="Wall construction"
              value={materialValue}
              onChange={(e) => {
                const nextMat = e.target.value;
                if (!nextMat) return;
                const patch: { material: string; widthFt?: number } = {
                  material: nextMat,
                };
                if (
                  isCmuWallMaterial(nextMat) &&
                  widthFt != null &&
                  widthFt < 7.9 / 12
                ) {
                  patch.widthFt = 8 / 12;
                }
                onUpdateWalls(wallIds, patch);
              }}
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            >
              {!allSameMaterial && <option value="">Mixed</option>}
              <option value="poured concrete">Poured Concrete</option>
              <option value="concrete block">Concrete Block (CMU)</option>
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[10px] text-slate-400">
                {materialValue === 'concrete block' ? 'Block Width' : 'Thickness'}
              </span>
              <select
                aria-label="Wall thickness"
                value={widthFt != null ? String(widthFt) : ''}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val) && val > 0) {
                    onUpdateWalls(wallIds, { widthFt: val });
                  }
                }}
                className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
              >
                {widthFt == null && <option value="">Mixed</option>}
                {widthFt != null && !hasMatchingPreset && (
                  <option value={String(widthFt)}>
                    {fmtSection(widthFt, metric)}
                  </option>
                )}
                {thicknessPresets.map((p) => (
                  <option key={p.imperial} value={String(p.ft)}>
                    {metric ? p.metric : p.imperial}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[10px] text-slate-400">
                Wall Height ({unitLabel})
              </span>
              <input
                type="number"
                aria-label="Wall height"
                min={0.5}
                step={metric ? 0.1 : 0.5}
                placeholder={heightFt == null ? 'Mixed' : undefined}
                value={
                  heightFt != null
                    ? Number((heightFt * unitFactor).toFixed(2))
                    : ''
                }
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  if (Number.isFinite(raw) && raw > 0) {
                    onUpdateWalls(wallIds, {
                      heightFt: raw / unitFactor,
                    });
                  }
                }}
                className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
              />
            </label>
          </div>

          {singleWall && (
            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Wall Openings ({openings.length})
                </span>
                {!showOpeningForm && (
                  <button
                    type="button"
                    onClick={handleOpenForm}
                    disabled={singleWallLen <= 1}
                    className="inline-flex items-center gap-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 px-2 py-0.5 text-[10px] text-sky-300 border border-slate-600"
                  >
                    <Plus className="w-3 h-3" />
                    Add Opening
                  </button>
                )}
              </div>

              {showOpeningForm && (
                <div
                  aria-label="Add wall opening form"
                  className="rounded-lg border border-sky-700/60 bg-slate-900/90 p-2.5 space-y-2"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-slate-400">Width ({unitLabel})</span>
                      <input
                        type="number"
                        aria-label="Opening width"
                        min={0.1}
                        step={0.1}
                        value={draftWidth}
                        onChange={(e) => setDraftWidth(e.target.value)}
                        className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                      />
                    </label>
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-slate-400">Height ({unitLabel})</span>
                      <input
                        type="number"
                        aria-label="Opening height"
                        min={0.1}
                        step={0.1}
                        value={draftHeight}
                        onChange={(e) => setDraftHeight(e.target.value)}
                        className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                      />
                    </label>
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-slate-400">Offset ({unitLabel})</span>
                      <input
                        type="number"
                        aria-label="Opening offset"
                        min={0.1}
                        step={0.1}
                        value={draftOffset}
                        onChange={(e) => setDraftOffset(e.target.value)}
                        className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                      />
                    </label>
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-slate-400">Sill ({unitLabel})</span>
                      <input
                        type="number"
                        aria-label="Opening sill"
                        min={0}
                        step={0.1}
                        value={draftSill}
                        onChange={(e) => setDraftSill(e.target.value)}
                        className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                      />
                    </label>
                  </div>
                  {openingError && (
                    <p role="alert" className="text-[10px] text-amber-300">
                      {openingError}
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowOpeningForm(false);
                        setOpeningError('');
                      }}
                      className="rounded bg-slate-800 hover:bg-slate-700 px-2 py-1 text-[11px] text-slate-300 border border-slate-600"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveOpening}
                      className="rounded bg-sky-700 hover:bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      Save Opening
                    </button>
                  </div>
                </div>
              )}

              {openings.map((o, idx) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between gap-2 rounded bg-slate-900 px-2 py-1 text-[11px] border border-slate-800"
                >
                  <span className="text-slate-300 font-mono">
                    #{idx + 1}: {(o.widthFt * unitFactor).toFixed(2)} ×{' '}
                    {(o.heightFt * unitFactor).toFixed(2)} {unitLabel} @{' '}
                    {(o.offsetFt * unitFactor).toFixed(2)}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove wall opening ${idx + 1}`}
                    onClick={() =>
                      onUpdateWalls([singleWall.id], {
                        wallOpenings: openings.filter((item) => item.id !== o.id),
                      })
                    }
                    className="text-rose-400 hover:text-rose-300"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
