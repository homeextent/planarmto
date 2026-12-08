import React, { useEffect, useState } from 'react';
import type {
  Aperture,
  ApertureType,
  CadNode,
  CadWall,
  FloorOpeningHeaderSpec,
  FloorplanState,
} from '../../types';
import { classifyWalls } from '../../engine/cadMath';
import {
  DOOR_TYPE_LABELS,
  EXTERIOR_TRIM_LABELS,
  HEADER_SPEC_DEFS,
  WINDOW_INTERIOR_TRIM_LABELS,
  formatOpeningSizeInches,
  formatOpeningTypeLabel,
  isWindowAperture,
  resolveDoorHanding,
  resolveOpeningHostContext,
} from '../../engine/measurements/floor/openingMeasurements';
import { FlipHorizontal, Trash2, X } from 'lucide-react';

interface FloorOpeningCardProps {
  apertures: Aperture[];
  state: FloorplanState;
  metric: boolean;
  defaultOpen?: boolean;
  onChange: (newState: FloorplanState) => void;
  onCloseSelection: () => void;
  onDelete: () => void;
}

const WINDOW_TYPE_LABELS: Record<Extract<ApertureType, `window_${string}`>, string> = {
  window_standard: 'Standard Window',
  window_slider: 'Slider Window',
  window_picture: 'Picture Window',
};

const HEADER_SPEC_ORDER: readonly FloorOpeningHeaderSpec[] = [
  '2ply_2x6',
  '2ply_2x8',
  '2ply_2x10',
  '2ply_2x12',
  '2ply_lvl',
  '3ply_lvl',
  'span_only',
];

function uniformOrMixed<T>(values: T[]): T | '__mixed__' {
  if (values.length === 0) return '__mixed__';
  const first = values[0];
  return values.every((v) => v === first) ? first : '__mixed__';
}

function fmtSizeSummary(ap: Aperture, metric: boolean): string {
  if (!metric) return formatOpeningSizeInches(ap);
  const wMm = Math.round(ap.width * 304.8);
  const hMm = Math.round(ap.height * 304.8);
  return `${wMm} × ${hMm} mm`;
}

export const FloorOpeningCard: React.FC<FloorOpeningCardProps> = ({
  apertures,
  state,
  metric,
  defaultOpen = false,
  onChange,
  onCloseSelection,
  onDelete,
}) => {
  const selectionKey = apertures.map((a) => a.id).join(',');
  const widthInVal = uniformOrMixed(apertures.map((a) => Math.round(a.width * 12)));
  const heightInVal = uniformOrMixed(apertures.map((a) => Math.round(a.height * 12)));
  const committedWidthStr = widthInVal === '__mixed__' ? '' : String(widthInVal);
  const committedHeightStr = heightInVal === '__mixed__' ? '' : String(heightInVal);

  const [widthDraft, setWidthDraft] = useState<string>(committedWidthStr);
  const [heightDraft, setHeightDraft] = useState<string>(committedHeightStr);

  useEffect(() => {
    setWidthDraft(committedWidthStr);
  }, [selectionKey, committedWidthStr]);

  useEffect(() => {
    setHeightDraft(committedHeightStr);
  }, [selectionKey, committedHeightStr]);

  if (apertures.length === 0) return null;

  const wallById = new Map<string, CadWall>();
  state.walls.forEach((w) => wallById.set(w.id, w));
  const wallClassification = classifyWalls(state.walls, state.rooms);

  const hostContexts = apertures.map((ap) => ({
    ap,
    ctx: resolveOpeningHostContext(wallById.get(ap.wallId), wallClassification),
  }));

  const exteriorHosted = hostContexts.filter((h) => h.ctx.isExterior);
  const headerEligible = hostContexts.filter((h) => h.ctx.requiresStructuralHeader);
  const hasExteriorHosted = exteriorHosted.length > 0;
  const hasHeaderEligible = headerEligible.length > 0;

  const isBulk = apertures.length > 1;
  const singleAp = !isBulk ? apertures[0] : null;
  const singleCtx = !isBulk ? hostContexts[0].ctx : null;
  const nodeById = new Map<string, CadNode>();
  state.nodes.forEach((n) => nodeById.set(n.id, n));
  const singleHanding =
    singleAp && singleCtx
      ? resolveDoorHanding(
          singleAp,
          wallById.get(singleAp.wallId),
          nodeById,
          state.rooms,
          singleCtx.isExterior
        )
      : null;
  const apertureIdSet = new Set(apertures.map((a) => a.id));

  const allWindows = apertures.every(isWindowAperture);
  const hasWindows = apertures.some(isWindowAperture);
  const hasDoors = apertures.some((a) => !isWindowAperture(a));
  const windowCount = apertures.filter(isWindowAperture).length;
  const doorCount = apertures.length - windowCount;

  const typeVal = uniformOrMixed(apertures.map((a) => a.type));
  const windowStyleVal = uniformOrMixed(apertures.map((a) => a.windowStyle ?? 'slider'));
  const windowInteriorTrimVal = uniformOrMixed(
    apertures
      .filter(isWindowAperture)
      .map((a) => a.windowInteriorTrim ?? 'picture_frame')
  );
  const casingSidesVal = uniformOrMixed(
    apertures
      .filter((a) => !isWindowAperture(a))
      .map((a) => (a.casingSides ? String(a.casingSides) : 'auto'))
  );
  const exteriorTrimVal = uniformOrMixed(
    exteriorHosted.map((h) => h.ap.exteriorTrim ?? 'fin')
  );
  const headerSpecVal = uniformOrMixed(
    headerEligible.map((h) => h.ap.headerSpec ?? '2ply_2x8')
  );

  const updateApertures = (
    updater: (ap: Aperture) => Aperture,
    filterIds?: Set<string>
  ) => {
    const targetIds = filterIds ?? apertureIdSet;
    onChange({
      ...state,
      apertures: state.apertures.map((a) => (targetIds.has(a.id) ? updater(a) : a)),
    });
  };

  const title = singleAp
    ? formatOpeningTypeLabel(singleAp)
    : `Openings (${apertures.length} selected)`;

  const subtitle = singleAp && singleCtx
    ? `${fmtSizeSummary(singleAp, metric)} · ${singleCtx.isExterior ? 'Exterior Host' : 'Interior Host'}`
    : [
        doorCount > 0 ? `${doorCount} ${doorCount === 1 ? 'door' : 'doors'}` : null,
        windowCount > 0 ? `${windowCount} ${windowCount === 1 ? 'window' : 'windows'}` : null,
      ]
        .filter(Boolean)
        .join(' · ');

  const canFlipSwing =
    singleAp &&
    (singleAp.type === 'door_passage' ||
      singleAp.type === 'door_exterior' ||
      singleAp.type === 'door_bifold_single' ||
      singleAp.type === 'door_bifold_double');
  const canFlipPocket = singleAp && singleAp.type === 'door_pocket';

  return (
    <details
      open={defaultOpen}
      className="rounded-xl border border-slate-700 border-l-4 border-l-teal-400 bg-slate-900/70"
    >
      <summary className="cursor-pointer p-2.5 flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold text-slate-100">{title}</div>
          <div className="text-[11px] text-slate-400">{subtitle}</div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            onCloseSelection();
          }}
          aria-label="Clear selection"
          className="p-1 text-slate-400 hover:text-white rounded cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </summary>

      <div className="px-2.5 pb-3 space-y-3 border-t border-slate-800 pt-2.5">
        {/* Opening Type */}
        <div>
          <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
            Opening Type
          </label>
          <select
            aria-label="Opening type"
            value={typeVal}
            onChange={(e) => {
              if (e.target.value === '__mixed__') return;
              const nextType = e.target.value as ApertureType;
              updateApertures((a) => ({ ...a, type: nextType }));
            }}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
          >
            {typeVal === '__mixed__' && <option value="__mixed__">Mixed opening types</option>}
            <optgroup label="Doors & Openings">
              {(Object.keys(DOOR_TYPE_LABELS) as Array<keyof typeof DOOR_TYPE_LABELS>).map((key) => (
                <option key={key} value={key}>
                  {DOOR_TYPE_LABELS[key]}
                </option>
              ))}
            </optgroup>
            <optgroup label="Windows">
              {(Object.keys(WINDOW_TYPE_LABELS) as Array<keyof typeof WINDOW_TYPE_LABELS>).map((key) => (
                <option key={key} value={key}>
                  {WINDOW_TYPE_LABELS[key]}
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        {/* Width & Height (inches) */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Width (in)
            </label>
            <input
              type="number"
              aria-label="Opening width"
              step="1"
              min="12"
              max="240"
              placeholder={widthInVal === '__mixed__' ? 'Mixed' : undefined}
              value={widthDraft}
              onChange={(e) => {
                const raw = e.target.value;
                setWidthDraft(raw);
                if (raw.trim() === '') return;
                const parsed = parseFloat(raw);
                if (!Number.isFinite(parsed) || parsed < 12 || parsed > 240) return;
                const width = parsed / 12;
                updateApertures((a) => ({ ...a, width }));
              }}
              onBlur={() => {
                const parsed = parseFloat(widthDraft);
                if (widthDraft.trim() !== '' && Number.isFinite(parsed) && parsed >= 12 && parsed <= 240) {
                  const width = parsed / 12;
                  updateApertures((a) => ({ ...a, width }));
                  setWidthDraft(String(Math.round(parsed)));
                } else {
                  setWidthDraft(committedWidthStr);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  setWidthDraft(committedWidthStr);
                  e.currentTarget.blur();
                }
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
            />
          </div>
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Height (in)
            </label>
            <input
              type="number"
              aria-label="Opening height"
              step="1"
              min="12"
              max="144"
              placeholder={heightInVal === '__mixed__' ? 'Mixed' : undefined}
              value={heightDraft}
              onChange={(e) => {
                const raw = e.target.value;
                setHeightDraft(raw);
                if (raw.trim() === '') return;
                const parsed = parseFloat(raw);
                if (!Number.isFinite(parsed) || parsed < 12 || parsed > 144) return;
                const height = parsed / 12;
                updateApertures((a) => ({ ...a, height }));
              }}
              onBlur={() => {
                const parsed = parseFloat(heightDraft);
                if (heightDraft.trim() !== '' && Number.isFinite(parsed) && parsed >= 12 && parsed <= 144) {
                  const height = parsed / 12;
                  updateApertures((a) => ({ ...a, height }));
                  setHeightDraft(String(Math.round(parsed)));
                } else {
                  setHeightDraft(committedHeightStr);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  setHeightDraft(committedHeightStr);
                  e.currentTarget.blur();
                }
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
            />
          </div>
        </div>

        {/* Window Style (Windows only) */}
        {allWindows && (
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Window Style
            </label>
            <select
              aria-label="Window style"
              value={windowStyleVal}
              onChange={(e) => {
                if (e.target.value === '__mixed__') return;
                const windowStyle = e.target.value as NonNullable<Aperture['windowStyle']>;
                updateApertures((a) => ({ ...a, windowStyle }));
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              {windowStyleVal === '__mixed__' && <option value="__mixed__">Mixed styles</option>}
              <option value="slider">Slider</option>
              <option value="single_hung">Single-Hung</option>
              <option value="double_hung">Double-Hung</option>
              <option value="casement">Casement</option>
              <option value="awning">Awning</option>
              <option value="fixed">Fixed / Picture</option>
            </select>
          </div>
        )}

        {/* Interior Trim (Windows only; applies only to selected windows) */}
        {hasWindows && (
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Interior Trim
            </label>
            <select
              aria-label="Window interior trim"
              value={windowInteriorTrimVal}
              onChange={(e) => {
                if (e.target.value === '__mixed__') return;
                const windowInteriorTrim = e.target.value as NonNullable<Aperture['windowInteriorTrim']>;
                const windowIds = new Set<string>(
                  apertures.filter(isWindowAperture).map((a) => a.id)
                );
                updateApertures((a) => ({ ...a, windowInteriorTrim }), windowIds);
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              {windowInteriorTrimVal === '__mixed__' && (
                <option value="__mixed__">Mixed interior trim</option>
              )}
              {(
                Object.keys(WINDOW_INTERIOR_TRIM_LABELS) as Array<
                  keyof typeof WINDOW_INTERIOR_TRIM_LABELS
                >
              ).map((key) => (
                <option key={key} value={key}>
                  {WINDOW_INTERIOR_TRIM_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Interior Casing Sides (Doors & Cased Openings) */}
        {hasDoors && (
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Interior Casing
            </label>
            <select
              aria-label="Interior casing sides"
              value={casingSidesVal}
              onChange={(e) => {
                if (e.target.value === '__mixed__') return;
                const val = e.target.value;
                const doorIds = new Set<string>(
                  apertures.filter((a) => !isWindowAperture(a)).map((a) => a.id)
                );
                updateApertures(
                  (a) => ({
                    ...a,
                    casingSides: val === 'auto' ? undefined : (Number(val) as 1 | 2),
                  }),
                  doorIds
                );
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              {casingSidesVal === '__mixed__' && <option value="__mixed__">Mixed casing</option>}
              <option value="auto">Auto (1 Side Ext / 2 Sides Int)</option>
              <option value="1">1 Side</option>
              <option value="2">2 Sides</option>
            </select>
          </div>
        )}

        {/* Header / Lintel Specification — Strictly Exterior, Load-Bearing & Garage Separation Walls Only */}
        {hasHeaderEligible && (
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Header / Lintel
            </label>
            <select
              aria-label="Header specification"
              value={headerSpecVal}
              onChange={(e) => {
                if (e.target.value === '__mixed__') return;
                const headerSpec = e.target.value as FloorOpeningHeaderSpec;
                const eligibleIds = new Set<string>(headerEligible.map((h) => h.ap.id));
                updateApertures((a) => ({ ...a, headerSpec }), eligibleIds);
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              {headerSpecVal === '__mixed__' && <option value="__mixed__">Mixed header specs</option>}
              {HEADER_SPEC_ORDER.map((key) => (
                <option key={key} value={key}>
                  {HEADER_SPEC_DEFS[key].uiLabel}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Exterior Trim Specification — Strictly Exterior-Hosted Openings Only */}
        {hasExteriorHosted && (
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Exterior Trim Specification
            </label>
            <select
              aria-label="Exterior trim specification"
              value={exteriorTrimVal}
              onChange={(e) => {
                if (e.target.value === '__mixed__') return;
                const exteriorTrim = e.target.value as NonNullable<Aperture['exteriorTrim']>;
                const extIds = new Set<string>(exteriorHosted.map((h) => h.ap.id));
                updateApertures((a) => ({ ...a, exteriorTrim }), extIds);
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              {exteriorTrimVal === '__mixed__' && <option value="__mixed__">Mixed exterior trim</option>}
              {(Object.keys(EXTERIOR_TRIM_LABELS) as Array<keyof typeof EXTERIOR_TRIM_LABELS>).map((key) => (
                <option key={key} value={key}>
                  {EXTERIOR_TRIM_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Swing / Hinge / Pocket Direction & Delete */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800">
          {canFlipSwing && singleAp ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  updateApertures((a) => ({
                    ...a,
                    swingSide: a.swingSide === 'outward' ? 'inward' : 'outward',
                  }))
                }
                className="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded text-xs flex items-center gap-1 cursor-pointer"
              >
                <FlipHorizontal className="w-3 h-3 text-sky-400" />
                Flip Swing
              </button>
              {(singleAp.type === 'door_passage' || singleAp.type === 'door_exterior') && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      updateApertures((a) => ({
                        ...a,
                        hingeSide: a.hingeSide === 'right' ? 'left' : 'right',
                      }))
                    }
                    className="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <FlipHorizontal className="w-3 h-3 text-emerald-400" />
                    Flip Hinge
                  </button>
                  {singleHanding && (
                    <span
                      data-testid="door-handing-readout"
                      className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-[10px] font-mono font-semibold text-cyan-200"
                    >
                      {singleHanding}
                    </span>
                  )}
                </>
              )}
            </div>
          ) : canFlipPocket && singleAp ? (
            <button
              type="button"
              onClick={() =>
                updateApertures((a) => ({
                  ...a,
                  pocketDirection: a.pocketDirection === 'right' ? 'left' : 'right',
                }))
              }
              className="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded text-xs flex items-center gap-1 cursor-pointer"
            >
              <FlipHorizontal className="w-3 h-3" />
              Flip Pocket
            </button>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={onDelete}
            className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            {isBulk ? `Delete Openings (${apertures.length})` : 'Delete Opening'}
          </button>
        </div>
      </div>
    </details>
  );
};
