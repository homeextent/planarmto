import React, { useEffect, useState } from 'react';
import type {
  CadStamp,
  FloorBeamSpec,
  FloorColumnSpec,
  FloorplanState,
  RoomPolygon,
  ShowerBenchType,
  ShowerCurbType,
  ShowerDrainType,
  ShowerGlassType,
  ShowerMode,
  ShowerPanType,
  ShowerWallCount,
  ShowerWaterproofingType,
} from '../../types';
import {
  BEAM_SPEC_DEFS,
  COLUMN_SPEC_DEFS,
  SHOWER_BENCH_LABELS,
  SHOWER_DRAIN_LABELS,
  SHOWER_GLASS_LABELS,
  SHOWER_WATERPROOFING_LABELS,
  WATER_HEATER_LABELS,
  formatHeightFeetInches,
  formatStampTypeLabel,
  resolveCustomShowerParams,
  resolveStampLocation,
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

const fmtArea = (sf: number, metric: boolean) =>
  metric ? `${(sf * 0.092903).toFixed(2)} m²` : `${sf.toFixed(2)} SF`;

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

  const selectionKey = stamps.map((s) => s.id).join(',');
  const showers = stamps.filter((s) => s.type === 'plumbing_shower');
  const showerWidthInVal = uniformOrMixed(showers.map((s) => Math.round((s.showerWidth ?? 5.0) * 12)));
  const showerDepthInVal = uniformOrMixed(showers.map((s) => Math.round((s.showerDepth ?? 3.0) * 12)));
  const showerTileHeightVal = uniformOrMixed(showers.map((s) => s.showerTileHeight ?? 8.0));
  const showerGlassHeightInVal = uniformOrMixed(
    showers.map((s) => Math.round((s.showerGlassHeight ?? 6.5) * 12))
  );

  const committedShowerWidthStr = showerWidthInVal === '__mixed__' ? '' : String(showerWidthInVal);
  const committedShowerDepthStr = showerDepthInVal === '__mixed__' ? '' : String(showerDepthInVal);
  const committedShowerTileHeightStr =
    showerTileHeightVal === '__mixed__' ? '' : String(showerTileHeightVal);
  const committedShowerGlassHeightStr =
    showerGlassHeightInVal === '__mixed__' ? '' : String(showerGlassHeightInVal);

  const [showerWidthDraft, setShowerWidthDraft] = useState<string>(committedShowerWidthStr);
  const [showerDepthDraft, setShowerDepthDraft] = useState<string>(committedShowerDepthStr);
  const [showerTileHeightDraft, setShowerTileHeightDraft] = useState<string>(
    committedShowerTileHeightStr
  );
  const [showerGlassHeightDraft, setShowerGlassHeightDraft] = useState<string>(
    committedShowerGlassHeightStr
  );

  useEffect(() => {
    setShowerWidthDraft(committedShowerWidthStr);
  }, [selectionKey, committedShowerWidthStr]);

  useEffect(() => {
    setShowerDepthDraft(committedShowerDepthStr);
  }, [selectionKey, committedShowerDepthStr]);

  useEffect(() => {
    setShowerTileHeightDraft(committedShowerTileHeightStr);
  }, [selectionKey, committedShowerTileHeightStr]);

  useEffect(() => {
    setShowerGlassHeightDraft(committedShowerGlassHeightStr);
  }, [selectionKey, committedShowerGlassHeightStr]);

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

  const showerModeVal = uniformOrMixed(showers.map((s) => s.showerMode ?? 'prefab'));
  const showerWallCountVal = uniformOrMixed(showers.map((s) => s.showerWallCount ?? 3));
  const showerTileCeilingVal = uniformOrMixed(showers.map((s) => Boolean(s.showerTileCeiling)));
  const showerPanTypeVal = uniformOrMixed(showers.map((s) => s.showerPanType ?? 'custom_tiled'));
  const showerDrainTypeVal = uniformOrMixed(showers.map((s) => s.showerDrainType ?? 'kerdi_square'));
  const showerCurbTypeVal = uniformOrMixed(showers.map((s) => s.showerCurbType ?? 'curbed'));
  const showerWaterproofingVal = uniformOrMixed(
    showers.map((s) => s.showerWaterproofing ?? 'kerdi_sheet')
  );
  const showerIncludeTileEdgeVal = uniformOrMixed(
    showers.map((s) => s.showerIncludeTileEdge !== false)
  );
  const showerGlassTypeVal = uniformOrMixed(showers.map((s) => s.showerGlassType ?? 'door_inline'));
  const showerNicheCountVal = uniformOrMixed(showers.map((s) => s.showerNicheCount ?? 0));
  const showerCornerShelfCountVal = uniformOrMixed(
    showers.map((s) => s.showerCornerShelfCount ?? 0)
  );
  const showerBenchTypeVal = uniformOrMixed(showers.map((s) => s.showerBenchType ?? 'none'));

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
      if (single.type === 'plumbing_shower' && single.showerMode === 'custom_tiled') {
        const sp = resolveCustomShowerParams(single);
        return `Custom Tiled · ${Math.round(sp.widthFt * 12)}"×${Math.round(sp.depthFt * 12)}" · ${sp.wallCount} Walls`;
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

        {/* Parametric Walk-In / Custom Tiled Shower Controls */}
        {showers.length > 0 && (() => {
          const showerIds = new Set<string>(showers.map((s) => s.id));
          const getParentRoom = (s: CadStamp): RoomPolygon | undefined => {
            const { roomId } = resolveStampLocation(s, state, []);
            return roomId ? state.rooms.find((r) => r.id === roomId) : undefined;
          };
          const isFlatRoomCeiling = (r?: RoomPolygon): boolean =>
            !r?.ceilingType || r.ceilingType === 'flat';
          const singleShowerParentRoom =
            single && single.type === 'plumbing_shower' ? getParentRoom(single) : undefined;
          const singleFlatCeilingLimit =
            singleShowerParentRoom &&
            isFlatRoomCeiling(singleShowerParentRoom) &&
            Number.isFinite(singleShowerParentRoom.ceilingHeight) &&
            singleShowerParentRoom.ceilingHeight > 0
              ? singleShowerParentRoom.ceilingHeight
              : null;
          const singleNonFlatCeilingNominal =
            singleShowerParentRoom &&
            !isFlatRoomCeiling(singleShowerParentRoom) &&
            Number.isFinite(singleShowerParentRoom.ceilingHeight) &&
            singleShowerParentRoom.ceilingHeight > 0
              ? singleShowerParentRoom.ceilingHeight
              : null;
          const singleCustomShower =
            single && single.type === 'plumbing_shower' && single.showerMode === 'custom_tiled'
              ? resolveCustomShowerParams(single)
              : null;
          const showNonFlatCeilingWarning =
            singleCustomShower !== null &&
            singleNonFlatCeilingNominal !== null &&
            singleCustomShower.tileHeightFt > singleNonFlatCeilingNominal + 1e-6;
          return (
            <div className="space-y-2 rounded-lg bg-slate-950/50 border border-cyan-900/50 p-2">
              <div>
                <label className="text-[10px] uppercase font-bold text-cyan-300/90 block mb-1">
                  Shower Assembly Mode
                </label>
                <select
                  aria-label="Shower mode"
                  value={showerModeVal}
                  onChange={(e) => {
                    if (e.target.value === '__mixed__') return;
                    const showerMode = e.target.value as ShowerMode;
                    updateStamps(
                      (s) => {
                        const parentRoom = getParentRoom(s);
                        const defaultTileHeight =
                          parentRoom &&
                          Number.isFinite(parentRoom.ceilingHeight) &&
                          parentRoom.ceilingHeight > 0
                            ? parentRoom.ceilingHeight
                            : 8.0;
                        return {
                          ...s,
                          showerMode,
                          ...(showerMode === 'custom_tiled'
                            ? {
                                showerWidth: s.showerWidth ?? 5.0,
                                showerDepth: s.showerDepth ?? 3.0,
                                showerWallCount: s.showerWallCount ?? 3,
                                showerTileHeight: s.showerTileHeight ?? defaultTileHeight,
                                showerTileCeiling: s.showerTileCeiling ?? false,
                                showerPanType: s.showerPanType ?? 'custom_tiled',
                                showerDrainType: s.showerDrainType ?? 'kerdi_square',
                                showerCurbType: s.showerCurbType ?? 'curbed',
                                showerWaterproofing: s.showerWaterproofing ?? 'kerdi_sheet',
                                showerIncludeTileEdge: s.showerIncludeTileEdge ?? true,
                                showerGlassType: s.showerGlassType ?? 'door_inline',
                                showerGlassHeight: s.showerGlassHeight ?? 6.5,
                                showerNicheCount: s.showerNicheCount ?? 0,
                                showerCornerShelfCount: s.showerCornerShelfCount ?? 0,
                                showerBenchType: s.showerBenchType ?? 'none',
                              }
                            : {}),
                        };
                      },
                      showerIds
                    );
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                >
                  {showerModeVal === '__mixed__' && <option value="__mixed__">Mixed shower modes</option>}
                  <option value="prefab">Prefab Shower Unit</option>
                  <option value="custom_tiled">Custom Tiled Shower</option>
                </select>
              </div>

              {showerModeVal === 'custom_tiled' && (
                <div className="space-y-2 pt-0.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                        Width (in)
                      </label>
                      <input
                        type="number"
                        aria-label="Shower width inches"
                        step="1"
                        min="24"
                        max="144"
                        placeholder={showerWidthInVal === '__mixed__' ? 'Mixed' : '60'}
                        value={showerWidthDraft}
                        onChange={(e) => setShowerWidthDraft(e.target.value)}
                        onBlur={() => {
                          const raw = showerWidthDraft.trim();
                          const parsed = parseFloat(raw);
                          if (raw !== '' && Number.isFinite(parsed)) {
                            const clamped = Math.min(144, Math.max(24, Math.round(parsed)));
                            updateStamps((s) => ({ ...s, showerWidth: clamped / 12 }), showerIds);
                            setShowerWidthDraft(String(clamped));
                          } else {
                            setShowerWidthDraft(committedShowerWidthStr);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            setShowerWidthDraft(committedShowerWidthStr);
                            e.currentTarget.blur();
                          }
                        }}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                        Depth (in)
                      </label>
                      <input
                        type="number"
                        aria-label="Shower depth inches"
                        step="1"
                        min="24"
                        max="120"
                        placeholder={showerDepthInVal === '__mixed__' ? 'Mixed' : '36'}
                        value={showerDepthDraft}
                        onChange={(e) => setShowerDepthDraft(e.target.value)}
                        onBlur={() => {
                          const raw = showerDepthDraft.trim();
                          const parsed = parseFloat(raw);
                          if (raw !== '' && Number.isFinite(parsed)) {
                            const clamped = Math.min(120, Math.max(24, Math.round(parsed)));
                            updateStamps((s) => ({ ...s, showerDepth: clamped / 12 }), showerIds);
                            setShowerDepthDraft(String(clamped));
                          } else {
                            setShowerDepthDraft(committedShowerDepthStr);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            setShowerDepthDraft(committedShowerDepthStr);
                            e.currentTarget.blur();
                          }
                        }}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                        Tiled Walls
                      </label>
                      <select
                        aria-label="Shower wall count"
                        value={showerWallCountVal === '__mixed__' ? '__mixed__' : String(showerWallCountVal)}
                        onChange={(e) => {
                          if (e.target.value === '__mixed__') return;
                          const showerWallCount = Number(e.target.value) as ShowerWallCount;
                          updateStamps((s) => {
                            const currentGlass = s.showerGlassType ?? 'door_inline';
                            let nextGlass = s.showerGlassType;
                            if (showerWallCount === 2 && currentGlass !== 'none') {
                              nextGlass = 'corner_90';
                            } else if (showerWallCount === 3 && currentGlass === 'corner_90') {
                              nextGlass = 'door_inline';
                            }
                            return {
                              ...s,
                              showerWallCount,
                              ...(nextGlass !== undefined ? { showerGlassType: nextGlass } : {}),
                            };
                          }, showerIds);
                        }}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                      >
                        {showerWallCountVal === '__mixed__' && <option value="__mixed__">Mixed</option>}
                        <option value="3">3-Wall Alcove</option>
                        <option value="2">2-Wall Corner</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                        Tile Height (ft)
                      </label>
                      <input
                        type="number"
                        aria-label="Shower tile height"
                        step="0.5"
                        min="4"
                        max={singleFlatCeilingLimit !== null ? String(singleFlatCeilingLimit) : '16'}
                        placeholder={showerTileHeightVal === '__mixed__' ? 'Mixed' : '8'}
                        value={showerTileHeightDraft}
                        onChange={(e) => setShowerTileHeightDraft(e.target.value)}
                        onBlur={() => {
                          const raw = showerTileHeightDraft.trim();
                          const parsed = parseFloat(raw);
                          if (raw !== '' && Number.isFinite(parsed)) {
                            const baseClamped = Math.min(16, Math.max(4, parsed));
                            updateStamps((s) => {
                              const parentRoom = getParentRoom(s);
                              const maxFlat =
                                parentRoom &&
                                isFlatRoomCeiling(parentRoom) &&
                                Number.isFinite(parentRoom.ceilingHeight) &&
                                parentRoom.ceilingHeight > 0
                                  ? parentRoom.ceilingHeight
                                  : null;
                              const effectiveH =
                                maxFlat !== null ? Math.min(baseClamped, maxFlat) : baseClamped;
                              return { ...s, showerTileHeight: effectiveH };
                            }, showerIds);
                            const displayH =
                              singleFlatCeilingLimit !== null
                                ? Math.min(baseClamped, singleFlatCeilingLimit)
                                : baseClamped;
                            setShowerTileHeightDraft(String(displayH));
                          } else {
                            setShowerTileHeightDraft(committedShowerTileHeightStr);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            setShowerTileHeightDraft(committedShowerTileHeightStr);
                            e.currentTarget.blur();
                          }
                        }}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                      />
                      {singleFlatCeilingLimit !== null && (
                        <div
                          data-testid="shower-tile-height-max-hint"
                          className="text-[10px] text-slate-400 mt-0.5"
                        >
                          Max {formatHeightFeetInches(singleFlatCeilingLimit)} (flat ceiling)
                        </div>
                      )}
                      {showNonFlatCeilingWarning && singleNonFlatCeilingNominal !== null && (
                        <div
                          data-testid="shower-tile-height-vault-warning"
                          className="text-[10px] text-amber-300/90 mt-0.5"
                        >
                          Exceeds {formatHeightFeetInches(singleNonFlatCeilingNominal)} wall height ({singleShowerParentRoom?.ceilingType})
                        </div>
                      )}
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      aria-label="Tile shower ceiling"
                      checked={showerTileCeilingVal === true}
                      onChange={(e) => {
                        const showerTileCeiling = e.target.checked;
                        updateStamps((s) => ({ ...s, showerTileCeiling }), showerIds);
                      }}
                      className="rounded bg-slate-950 border-slate-700 text-cyan-500"
                    />
                    <span>Tile Shower Ceiling (+ W × D SF)</span>
                  </label>

                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                      Shower Base / Pan
                    </label>
                    <select
                      aria-label="Shower pan type"
                      value={showerPanTypeVal}
                      onChange={(e) => {
                        if (e.target.value === '__mixed__') return;
                        const showerPanType = e.target.value as ShowerPanType;
                        updateStamps((s) => ({ ...s, showerPanType }), showerIds);
                      }}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                    >
                      {showerPanTypeVal === '__mixed__' && <option value="__mixed__">Mixed pan types</option>}
                      <option value="custom_tiled">Custom Tiled Mosaic Pan</option>
                      <option value="prefab_pan">Prefab Shower Base / Pan</option>
                    </select>
                  </div>

                  {showerPanTypeVal === 'custom_tiled' && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                          Shower Drain
                        </label>
                        <select
                          aria-label="Shower drain type"
                          value={showerDrainTypeVal}
                          onChange={(e) => {
                            if (e.target.value === '__mixed__') return;
                            const showerDrainType = e.target.value as ShowerDrainType;
                            updateStamps((s) => ({ ...s, showerDrainType }), showerIds);
                          }}
                          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                        >
                          {showerDrainTypeVal === '__mixed__' && <option value="__mixed__">Mixed</option>}
                          {(Object.keys(SHOWER_DRAIN_LABELS) as ShowerDrainType[]).map((key) => (
                            <option key={key} value={key}>
                              {SHOWER_DRAIN_LABELS[key]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                          Curb Style
                        </label>
                        <select
                          aria-label="Shower curb style"
                          value={showerCurbTypeVal}
                          onChange={(e) => {
                            if (e.target.value === '__mixed__') return;
                            const showerCurbType = e.target.value as ShowerCurbType;
                            updateStamps((s) => ({ ...s, showerCurbType }), showerIds);
                          }}
                          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                        >
                          {showerCurbTypeVal === '__mixed__' && <option value="__mixed__">Mixed</option>}
                          <option value="curbed">Curbed (KERDI-BOARD-SC)</option>
                          <option value="barrier_free">Barrier-Free (Recessed)</option>
                        </select>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                      Waterproofing System
                    </label>
                    <select
                      aria-label="Shower waterproofing"
                      value={showerWaterproofingVal}
                      onChange={(e) => {
                        if (e.target.value === '__mixed__') return;
                        const showerWaterproofing = e.target.value as ShowerWaterproofingType;
                        updateStamps((s) => ({ ...s, showerWaterproofing }), showerIds);
                      }}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                    >
                      {showerWaterproofingVal === '__mixed__' && (
                        <option value="__mixed__">Mixed waterproofing</option>
                      )}
                      {(Object.keys(SHOWER_WATERPROOFING_LABELS) as ShowerWaterproofingType[]).map(
                        (key) => (
                          <option key={key} value={key}>
                            {SHOWER_WATERPROOFING_LABELS[key]}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      aria-label="Include metal tile edge trim"
                      checked={showerIncludeTileEdgeVal === true}
                      onChange={(e) => {
                        const showerIncludeTileEdge = e.target.checked;
                        updateStamps((s) => ({ ...s, showerIncludeTileEdge }), showerIds);
                      }}
                      className="rounded bg-slate-950 border-slate-700 text-cyan-500"
                    />
                    <span>Include Metal Tile Edge Trim (2 × H)</span>
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <div className={showerGlassTypeVal === 'none' ? 'col-span-2' : ''}>
                      <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                        Frameless 10mm Glass
                      </label>
                      <select
                        aria-label="Shower glass type"
                        value={showerGlassTypeVal}
                        onChange={(e) => {
                          if (e.target.value === '__mixed__') return;
                          const showerGlassType = e.target.value as ShowerGlassType;
                          updateStamps((s) => ({ ...s, showerGlassType }), showerIds);
                        }}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                      >
                        {showerGlassTypeVal === '__mixed__' && <option value="__mixed__">Mixed</option>}
                        <option value="none">None / Curtain</option>
                        {(
                          Object.keys(SHOWER_GLASS_LABELS) as Array<keyof typeof SHOWER_GLASS_LABELS>
                        ).map((key) => (
                          <option key={key} value={key}>
                            {SHOWER_GLASS_LABELS[key]}
                          </option>
                        ))}
                      </select>
                    </div>
                    {showerGlassTypeVal !== 'none' && (
                      <div>
                        <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                          Glass Height (in)
                        </label>
                        <input
                          type="number"
                          aria-label="Shower glass height inches"
                          step="1"
                          min="48"
                          max="120"
                          placeholder={showerGlassHeightInVal === '__mixed__' ? 'Mixed' : '78'}
                          value={showerGlassHeightDraft}
                          onChange={(e) => setShowerGlassHeightDraft(e.target.value)}
                          onBlur={() => {
                            const raw = showerGlassHeightDraft.trim();
                            const parsed = parseFloat(raw);
                            if (raw !== '' && Number.isFinite(parsed)) {
                              const clamped = Math.min(120, Math.max(48, Math.round(parsed)));
                              updateStamps(
                                (s) => ({ ...s, showerGlassHeight: clamped / 12 }),
                                showerIds
                              );
                              setShowerGlassHeightDraft(String(clamped));
                            } else {
                              setShowerGlassHeightDraft(committedShowerGlassHeightStr);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.currentTarget.blur();
                            } else if (e.key === 'Escape') {
                              setShowerGlassHeightDraft(committedShowerGlassHeightStr);
                              e.currentTarget.blur();
                            }
                          }}
                          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                        Recessed Niches
                      </label>
                      <input
                        type="number"
                        aria-label="Shower niche count"
                        step="1"
                        min="0"
                        max="10"
                        placeholder={showerNicheCountVal === '__mixed__' ? 'Mixed' : '0'}
                        value={showerNicheCountVal === '__mixed__' ? '' : showerNicheCountVal}
                        onChange={(e) => {
                          const parsed = parseInt(e.target.value, 10);
                          if (!Number.isFinite(parsed) || parsed < 0) return;
                          updateStamps((s) => ({ ...s, showerNicheCount: parsed }), showerIds);
                        }}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                        Corner Shelves
                      </label>
                      <input
                        type="number"
                        aria-label="Shower corner shelf count"
                        step="1"
                        min="0"
                        max="10"
                        placeholder={showerCornerShelfCountVal === '__mixed__' ? 'Mixed' : '0'}
                        value={showerCornerShelfCountVal === '__mixed__' ? '' : showerCornerShelfCountVal}
                        onChange={(e) => {
                          const parsed = parseInt(e.target.value, 10);
                          if (!Number.isFinite(parsed) || parsed < 0) return;
                          updateStamps((s) => ({ ...s, showerCornerShelfCount: parsed }), showerIds);
                        }}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                      Shower Bench
                    </label>
                    <select
                      aria-label="Shower bench type"
                      value={showerBenchTypeVal}
                      onChange={(e) => {
                        if (e.target.value === '__mixed__') return;
                        const showerBenchType = e.target.value as ShowerBenchType;
                        updateStamps((s) => ({ ...s, showerBenchType }), showerIds);
                      }}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                    >
                      {showerBenchTypeVal === '__mixed__' && <option value="__mixed__">Mixed benches</option>}
                      {(Object.keys(SHOWER_BENCH_LABELS) as ShowerBenchType[]).map((key) => (
                        <option key={key} value={key}>
                          {SHOWER_BENCH_LABELS[key]}
                        </option>
                      ))}
                    </select>
                  </div>

                  {singleCustomShower && (
                    <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-2 text-[11px] text-slate-300 space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-400">
                          Wall Tile{singleCustomShower.tileCeiling ? ' (+ Ceiling)' : ''}
                        </span>
                        <span className="font-mono">{fmtArea(singleCustomShower.wallTileSf, metric)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Shower Pan</span>
                        <span className="font-mono">
                          {singleCustomShower.panType === 'custom_tiled'
                            ? fmtArea(singleCustomShower.footprintSf, metric)
                            : '1 EA Prefab'}
                        </span>
                      </div>
                      {singleCustomShower.waterproofing !== 'none' && (
                        <div className="flex justify-between">
                          <span className="text-slate-400">Waterproofing</span>
                          <span className="font-mono">
                            {fmtArea(singleCustomShower.waterproofingSf, metric)}
                          </span>
                        </div>
                      )}
                      {singleCustomShower.includeTileEdge && (
                        <div className="flex justify-between">
                          <span className="text-slate-400">Metal Tile Edge</span>
                          <span className="font-mono">
                            {fmtLen(singleCustomShower.tileEdgeLf, metric)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}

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
