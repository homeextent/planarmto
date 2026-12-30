import React, { useState } from 'react';
import type {
  CadStamp,
  FloorBeamSpec,
  FloorColumnSpec,
  FloorplanState,
} from '../../types';
import {
  BEAM_SPEC_DEFS,
  COLUMN_SPEC_DEFS,
  WATER_HEATER_LABELS,
  formatHeightFeetInches,
  formatStampTypeLabel,
} from '../../engine/measurements/floor/fixtureMeasurements';
import { RotateCw, Trash2, X } from 'lucide-react';

interface FloorFixtureCardProps {
  stamps: CadStamp[];
  state: FloorplanState;
  metric: boolean;
  defaultOpen?: boolean;
  onChange: (newState: FloorplanState) => void;
  onCloseSelection: () => void;
  onDelete: () => void;
}

const BEAM_SPEC_ORDER: readonly FloorBeamSpec[] = [
  'unspecified',
  '3ply_2x10',
  '3ply_2x12',
  '2ply_lvl',
  '3ply_lvl',
  'steel_w8',
  'glulam',
];

const COLUMN_SPEC_ORDER: readonly FloorColumnSpec[] = [
  'telepost_steel',
  'wood_4x4',
  'wood_6x6',
];

const COLUMN_HEIGHT_PRESETS = [
  { value: 8, label: '8\'-0"' },
  { value: 9, label: '9\'-0"' },
  { value: 10, label: '10\'-0"' },
  { value: 12, label: '12\'-0"' },
] as const;
const COLUMN_HEIGHT_PRESET_SET = new Set<number>(COLUMN_HEIGHT_PRESETS.map((p) => p.value));

const STAIR_WIDTH_PRESETS = [36, 42, 48] as const;
const STAIR_WIDTH_PRESET_SET = new Set<number>(STAIR_WIDTH_PRESETS);

const PANEL_AMPERAGES: readonly NonNullable<CadStamp['panelAmperage']>[] = [
  '60A',
  '100A',
  '125A',
  '200A',
  '400A',
];

function uniformOrMixed<T>(values: T[]): T | '__mixed__' {
  if (values.length === 0) return '__mixed__';
  const first = values[0];
  return values.every((v) => v === first) ? first : '__mixed__';
}

const fmtLen = (feet: number, metric: boolean) =>
  metric ? `${(feet * 0.3048).toFixed(2)} m` : `${feet.toFixed(2)} LF`;

export const FloorFixtureCard: React.FC<FloorFixtureCardProps> = ({
  stamps,
  state,
  metric,
  defaultOpen = false,
  onChange,
  onCloseSelection,
  onDelete,
}) => {
  const [customColHeightOpen, setCustomColHeightOpen] = useState(false);
  const [customStairWidthOpen, setCustomStairWidthOpen] = useState(false);

  if (stamps.length === 0) return null;

  const isBulk = stamps.length > 1;
  const single = !isBulk ? stamps[0] : null;
  const stampIdSet = new Set<string>(stamps.map((s) => s.id));
  const hideRotate = stamps.every((s) => s.type === 'column_post');

  const beams = stamps.filter((s) => s.type === 'beam_segment');
  const columns = stamps.filter((s) => s.type === 'column_post');
  const legacyPiers = stamps.filter((s) => s.type === 'helical_pier');
  const stairs = stamps.filter((s) => s.type === 'stair_run');
  const panels = stamps.filter((s) => s.type === 'electrical_panel');
  const waterHeaters = stamps.filter((s) => s.type === 'plumbing_water_heater');

  const beamLengthVal = uniformOrMixed(beams.map((b) => b.length ?? 12));
  const beamSpecVal = uniformOrMixed(beams.map((b) => b.beamSpec ?? 'unspecified'));
  const colSpecVal = uniformOrMixed(columns.map((c) => c.columnSpec ?? 'telepost_steel'));
  const colHeightVal = uniformOrMixed(columns.map((c) => c.columnHeight ?? 9.0));
  const isPresetColHeight = typeof colHeightVal === 'number' && COLUMN_HEIGHT_PRESET_SET.has(colHeightVal);
  const showCustomColHeight = customColHeightOpen || (typeof colHeightVal === 'number' && !isPresetColHeight);
  const colHeightSelectVal =
    colHeightVal === '__mixed__'
      ? customColHeightOpen
        ? '__custom__'
        : '__mixed__'
      : showCustomColHeight
      ? '__custom__'
      : String(colHeightVal);

  const stairRisersVal = uniformOrMixed(stairs.map((s) => s.stairRisers ?? 14));
  const stairWidthInVal = uniformOrMixed(
    stairs.map((s) => Math.round((s.stairWidth ?? 3.0) * 12))
  );
  const isPresetStairWidth =
    typeof stairWidthInVal === 'number' && STAIR_WIDTH_PRESET_SET.has(stairWidthInVal);
  const showCustomStairWidth =
    customStairWidthOpen || (typeof stairWidthInVal === 'number' && !isPresetStairWidth);
  const stairWidthSelectVal =
    stairWidthInVal === '__mixed__'
      ? customStairWidthOpen
        ? '__custom__'
        : '__mixed__'
      : showCustomStairWidth
      ? '__custom__'
      : String(stairWidthInVal);
  const stairTreadRunVal = uniformOrMixed(stairs.map((s) => s.stairTreadRunInches ?? 10));
  const panelTypeVal = uniformOrMixed(panels.map((p) => p.panelType ?? 'main'));
  const panelAmpVal = uniformOrMixed(panels.map((p) => p.panelAmperage ?? '200A'));
  const heaterTypeVal = uniformOrMixed(waterHeaters.map((h) => h.heaterType ?? 'tank_50'));

  const updateStamps = (
    updater: (s: CadStamp) => CadStamp,
    filterIds?: Set<string>
  ) => {
    const targetIds = filterIds ?? stampIdSet;
    onChange({
      ...state,
      stamps: state.stamps.map((s) => (targetIds.has(s.id) ? updater(s) : s)),
    });
  };

  const title = single
    ? formatStampTypeLabel(single)
    : `Fixtures & Structural (${stamps.length} selected)`;

  const subtitle = (() => {
    if (single) {
      if (single.type === 'beam_segment') {
        const specDef = BEAM_SPEC_DEFS[single.beamSpec ?? 'unspecified'];
        return `${fmtLen(single.length ?? 12, metric)} · ${specDef.uiLabel}`;
      }
      if (single.type === 'column_post') {
        const hStr = formatHeightFeetInches(single.columnHeight ?? 9.0);
        return `${COLUMN_SPEC_DEFS[single.columnSpec ?? 'telepost_steel'].specification} · ${hStr} H`;
      }
      if (single.type === 'stair_run') {
        const r = single.stairRisers ?? 14;
        const w = Math.round((single.stairWidth ?? 3.0) * 12);
        const tread = single.stairTreadRunInches ?? 10;
        return `${r} Risers · ${w}" W · ${tread}" Tread`;
      }
      if (single.type === 'electrical_panel') {
        return `${single.panelAmperage ?? '200A'} ${single.panelType === 'subpanel' ? 'Subpanel' : 'Main Panel'}`;
      }
      if (single.type === 'plumbing_water_heater') {
        return WATER_HEATER_LABELS[single.heaterType ?? 'tank_50'];
      }
      return single.label ? `${single.label} · ${single.rotation ?? 0}°` : `Rotation ${single.rotation ?? 0}°`;
    }

    const structCount = stamps.filter(
      (s) => s.type === 'beam_segment' || s.type === 'column_post' || s.type === 'stair_run'
    ).length;
    const plumbCount = stamps.filter((s) => s.type.startsWith('plumbing_')).length;
    const hvacCount = stamps.filter((s) => s.type.startsWith('hvac_')).length;
    const elecCount = stamps.length - structCount - plumbCount - hvacCount;
    return [
      structCount > 0 ? `${structCount} structural` : null,
      elecCount > 0 ? `${elecCount} electrical` : null,
      plumbCount > 0 ? `${plumbCount} plumbing` : null,
      hvacCount > 0 ? `${hvacCount} hvac` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  })();

  return (
    <details
      open={defaultOpen}
      className="rounded-xl border border-slate-700 border-l-4 border-l-violet-400 bg-slate-900/70"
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

      <div className="px-2.5 pb-3 space-y-2.5 border-t border-slate-800 pt-2.5">
        {legacyPiers.length > 0 && (
          <p
            role="status"
            className="rounded-lg border border-amber-700/60 bg-amber-950/35 px-2.5 py-2 text-[11px] text-amber-200 leading-relaxed"
          >
            Helical piers are now measured in the Foundation workspace to prevent double-counting. Delete this legacy Floor stamp and place helical piers in a Foundation workspace.
          </p>
        )}
        {/* Structural Beam Controls */}
        {beams.length > 0 && (
          <div className="space-y-2">
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Beam Span Length (ft)
              </label>
              <input
                type="number"
                aria-label="Beam length"
                step="0.5"
                min="1"
                placeholder={beamLengthVal === '__mixed__' ? 'Mixed' : undefined}
                value={beamLengthVal === '__mixed__' ? '' : beamLengthVal}
                onChange={(e) => {
                  const parsed = parseFloat(e.target.value);
                  if (!Number.isFinite(parsed) || parsed < 1) return;
                  const beamIds = new Set<string>(beams.map((b) => b.id));
                  updateStamps((s) => ({ ...s, length: parsed }), beamIds);
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Beam Specification
              </label>
              <select
                aria-label="Beam specification"
                value={beamSpecVal}
                onChange={(e) => {
                  if (e.target.value === '__mixed__') return;
                  const beamSpec = e.target.value as FloorBeamSpec;
                  const beamIds = new Set<string>(beams.map((b) => b.id));
                  updateStamps((s) => ({ ...s, beamSpec }), beamIds);
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
              >
                {beamSpecVal === '__mixed__' && <option value="__mixed__">Mixed beam specs</option>}
                {BEAM_SPEC_ORDER.map((key) => (
                  <option key={key} value={key}>
                    {BEAM_SPEC_DEFS[key].uiLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Support Column Controls (Spec + Post Height preset; Rotate 90° hidden) */}
        {columns.length > 0 && (
          <div className="space-y-2">
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Column Specification
              </label>
              <select
                aria-label="Column specification"
                value={colSpecVal}
                onChange={(e) => {
                  if (e.target.value === '__mixed__') return;
                  const columnSpec = e.target.value as FloorColumnSpec;
                  const colIds = new Set<string>(columns.map((c) => c.id));
                  updateStamps((s) => ({ ...s, columnSpec }), colIds);
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
              >
                {colSpecVal === '__mixed__' && <option value="__mixed__">Mixed column specs</option>}
                {COLUMN_SPEC_ORDER.map((key) => (
                  <option key={key} value={key}>
                    {COLUMN_SPEC_DEFS[key].uiLabel}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Post Height
              </label>
              <select
                aria-label="Column height"
                value={colHeightSelectVal}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__mixed__') return;
                  if (val === '__custom__') {
                    setCustomColHeightOpen(true);
                    return;
                  }
                  setCustomColHeightOpen(false);
                  const columnHeight = Number(val);
                  const colIds = new Set<string>(columns.map((c) => c.id));
                  updateStamps((s) => ({ ...s, columnHeight }), colIds);
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
              >
                {colHeightSelectVal === '__mixed__' && <option value="__mixed__">Mixed heights</option>}
                {COLUMN_HEIGHT_PRESETS.map((p) => (
                  <option key={p.value} value={String(p.value)}>
                    {p.label}
                  </option>
                ))}
                <option value="__custom__">Custom...</option>
              </select>
              {showCustomColHeight && (
                <input
                  type="number"
                  aria-label="Custom column height"
                  step="0.5"
                  min="4"
                  max="24"
                  placeholder="Height (ft)"
                  value={typeof colHeightVal === 'number' ? colHeightVal : ''}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value);
                    if (!Number.isFinite(parsed) || parsed < 4) return;
                    const colIds = new Set<string>(columns.map((c) => c.id));
                    updateStamps((s) => ({ ...s, columnHeight: parsed }), colIds);
                  }}
                  className="mt-1.5 w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                />
              )}
            </div>
          </div>
        )}

        {/* Stair Run Controls (Width Preset + Risers + Tread Run) */}
        {stairs.length > 0 && (
          <div className="space-y-2">
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Stair Width
              </label>
              <select
                aria-label="Stair width"
                value={stairWidthSelectVal}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__mixed__') return;
                  if (val === '__custom__') {
                    setCustomStairWidthOpen(true);
                    return;
                  }
                  setCustomStairWidthOpen(false);
                  const stairWidth = Number(val) / 12;
                  const stairIds = new Set<string>(stairs.map((s) => s.id));
                  updateStamps((s) => ({ ...s, stairWidth }), stairIds);
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
              >
                {stairWidthSelectVal === '__mixed__' && <option value="__mixed__">Mixed widths</option>}
                {STAIR_WIDTH_PRESETS.map((w) => (
                  <option key={w} value={String(w)}>
                    {w}" ({(w / 12).toFixed(w % 12 === 0 ? 0 : 1)}')
                  </option>
                ))}
                <option value="__custom__">Custom...</option>
              </select>
              {showCustomStairWidth && (
                <input
                  type="number"
                  aria-label="Custom stair width"
                  step="1"
                  min="24"
                  max="72"
                  placeholder="Width (in)"
                  value={typeof stairWidthInVal === 'number' ? stairWidthInVal : ''}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value);
                    if (!Number.isFinite(parsed) || parsed < 24) return;
                    const stairIds = new Set<string>(stairs.map((s) => s.id));
                    updateStamps((s) => ({ ...s, stairWidth: parsed / 12 }), stairIds);
                  }}
                  className="mt-1.5 w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                />
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Riser Count
                </label>
                <input
                  type="number"
                  aria-label="Stair risers"
                  step="1"
                  min="2"
                  max="30"
                  placeholder={stairRisersVal === '__mixed__' ? 'Mixed' : undefined}
                  value={stairRisersVal === '__mixed__' ? '' : stairRisersVal}
                  onChange={(e) => {
                    const parsed = parseInt(e.target.value, 10);
                    if (!Number.isFinite(parsed) || parsed < 2) return;
                    const stairIds = new Set<string>(stairs.map((s) => s.id));
                    updateStamps((s) => ({ ...s, stairRisers: parsed }), stairIds);
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Tread Run (in)
                </label>
                <input
                  type="number"
                  aria-label="Stair tread run"
                  step="0.5"
                  min="8"
                  max="16"
                  placeholder={stairTreadRunVal === '__mixed__' ? 'Mixed' : undefined}
                  value={stairTreadRunVal === '__mixed__' ? '' : stairTreadRunVal}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value);
                    if (!Number.isFinite(parsed) || parsed < 8) return;
                    const stairIds = new Set<string>(stairs.map((s) => s.id));
                    updateStamps((s) => ({ ...s, stairTreadRunInches: parsed }), stairIds);
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {/* Electrical Panel Controls */}
        {panels.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Panel Type
              </label>
              <select
                aria-label="Panel type"
                value={panelTypeVal}
                onChange={(e) => {
                  if (e.target.value === '__mixed__') return;
                  const panelType = e.target.value as NonNullable<CadStamp['panelType']>;
                  const panelIds = new Set<string>(panels.map((p) => p.id));
                  updateStamps((s) => ({ ...s, panelType }), panelIds);
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
              >
                {panelTypeVal === '__mixed__' && <option value="__mixed__">Mixed</option>}
                <option value="main">Main Panel</option>
                <option value="subpanel">Subpanel</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Amperage
              </label>
              <select
                aria-label="Panel amperage"
                value={panelAmpVal}
                onChange={(e) => {
                  if (e.target.value === '__mixed__') return;
                  const panelAmperage = e.target.value as NonNullable<CadStamp['panelAmperage']>;
                  const panelIds = new Set<string>(panels.map((p) => p.id));
                  updateStamps((s) => ({ ...s, panelAmperage }), panelIds);
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
              >
                {panelAmpVal === '__mixed__' && <option value="__mixed__">Mixed</option>}
                {PANEL_AMPERAGES.map((amp) => (
                  <option key={amp} value={amp}>
                    {amp}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Water Heater Controls */}
        {waterHeaters.length > 0 && (
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Water Heater Type
            </label>
            <select
              aria-label="Water heater type"
              value={heaterTypeVal}
              onChange={(e) => {
                if (e.target.value === '__mixed__') return;
                const heaterType = e.target.value as NonNullable<CadStamp['heaterType']>;
                const whIds = new Set<string>(waterHeaters.map((h) => h.id));
                updateStamps((s) => ({ ...s, heaterType }), whIds);
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              {heaterTypeVal === '__mixed__' && <option value="__mixed__">Mixed heater types</option>}
              {(Object.keys(WATER_HEATER_LABELS) as Array<keyof typeof WATER_HEATER_LABELS>).map(
                (key) => (
                  <option key={key} value={key}>
                    {WATER_HEATER_LABELS[key]}
                  </option>
                )
              )}
            </select>
          </div>
        )}

        {/* Single-Fixture Label */}
        {single && (
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Label
            </label>
            <input
              type="text"
              aria-label="Fixture label"
              value={single.label ?? ''}
              onChange={(e) => {
                const label = e.target.value;
                updateStamps((s) => ({ ...s, label }));
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
            />
          </div>
        )}

        {/* Rotate 90° (hidden for column_post) & Delete */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800">
          {hideRotate ? (
            <span />
          ) : (
            <button
              type="button"
              onClick={() =>
                updateStamps((s) => ({ ...s, rotation: ((s.rotation || 0) + 90) % 360 }))
              }
              className="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded text-xs flex items-center gap-1 cursor-pointer"
            >
              <RotateCw className="w-3 h-3" />
              Rotate 90°
            </button>
          )}

          <button
            type="button"
            onClick={onDelete}
            className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            {isBulk ? `Delete Elements (${stamps.length})` : 'Delete Element'}
          </button>
        </div>
      </div>
    </details>
  );
};
