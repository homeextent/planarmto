import React, { useState } from 'react';
import type { CadNode, CadWall, FloorplanState, WallType } from '../../types';
import { getWallGeometry, getWallThickness } from '../../engine/cadMath';
import { parseDimension } from '../../engine/precisionDrafting';
import { resizeWallSegment } from '../../engine/floorPrecision';
import { resolveStudLengthSpec } from '../../engine/measurements/floor/wallMeasurements';
import { Trash2, X } from 'lucide-react';

const WALL_TYPE_LABELS: Record<Exclude<WallType, 'foundation_wall'>, string> = {
  exterior_2x6: 'Exterior 2x6 Envelope (R-22 + 7/16" OSB + Housewrap)',
  interior_2x4: 'Interior 2x4 Partition (Double 1/2" Drywall)',
  partition_2x4: 'Partition 2x4',
  plumbing_2x6: '2x6 Plumbing Wet Wall',
  bearing_2x6: '2x6 Load-Bearing Wall',
  garage_separation: 'Garage Separation (5/8" Type X)',
};

const CLADDING_LABELS: Record<string, string> = {
  vinyl_siding: 'Vinyl / Lap Siding',
  brick_veneer: 'Brick / Stone Veneer',
  fiber_cement: 'Fiber Cement Siding',
  stucco: 'Cement Stucco',
  none: 'None (Interior)',
};

const INSULATION_LABELS: Record<string, string> = {
  mineral_wool_batt_r22: 'R-22 Cavity Batt (Standard)',
  fiberglass_batt_r20: 'Fiberglass Batt R-20',
  closed_cell_foam_wall_r22: 'Closed-Cell Spray Foam R-22',
  open_cell_foam: 'Open-Cell Spray Foam',
  sound_batt: 'Acoustic Sound Batt',
  none: 'Uninsulated',
};

const STUD_LENGTH_PRESETS = [
  '92-5/8" Precut',
  '104-5/8" Precut',
  '116-5/8" Precut',
  "10' Stock",
  "12' Stock",
] as const;

const WALL_HEIGHT_PRESETS = [
  { value: 8, label: '8\'-0"' },
  { value: 9, label: '9\'-0"' },
  { value: 10, label: '10\'-0"' },
  { value: 12, label: '12\'-0"' },
] as const;

const PRESET_HEIGHT_VALUES = new Set<number>(WALL_HEIGHT_PRESETS.map((p) => p.value));

const fmtLen = (feet: number, metric: boolean) =>
  metric ? `${(feet * 0.3048).toFixed(2)} m` : `${feet.toFixed(2)} LF`;

const fmtSection = (feet: number, metric: boolean) =>
  metric ? `${(feet * 304.8).toFixed(0)} mm` : `${(feet * 12).toFixed(1)}"`;

function uniformOrMixed<T>(values: T[]): T | '__mixed__' {
  if (values.length === 0) return '__mixed__';
  const first = values[0];
  return values.every((v) => v === first) ? first : '__mixed__';
}

function applyWallPreset(wall: CadWall, wallType: Exclude<WallType, 'foundation_wall'>): CadWall {
  if (wallType === 'exterior_2x6') {
    return {
      ...wall,
      wallType,
      thickness: 6.5 / 12,
      customStudSpacing: 16 as const,
      finishExterior: wall.finishExterior && wall.finishExterior !== 'none' ? wall.finishExterior : ('vinyl_siding' as const),
      insulationType: 'mineral_wool_batt_r22',
    };
  }
  if (wallType === 'plumbing_2x6' || wallType === 'bearing_2x6') {
    return {
      ...wall,
      wallType,
      thickness: 6.5 / 12,
      finishExterior: 'none' as const,
    };
  }
  if (wallType === 'garage_separation') {
    return {
      ...wall,
      wallType,
      thickness: 6.5 / 12,
      finishExterior: 'none' as const,
      insulationType: 'mineral_wool_batt_r22',
    };
  }
  return {
    ...wall,
    wallType,
    thickness: 4.5 / 12,
    finishExterior: 'none' as const,
    insulationType: wall.insulationType === 'sound_batt' ? 'sound_batt' : 'none',
  };
}

interface FloorWallCardProps {
  walls: CadWall[];
  mode?: 'exterior' | 'interior' | 'mixed';
  defaultOpen?: boolean;
  state: FloorplanState;
  nodeMap: Map<string, CadNode>;
  metric: boolean;
  onChange: (newState: FloorplanState) => void;
  onCloseSelection: () => void;
  onDelete: () => void;
}

export const FloorWallCard: React.FC<FloorWallCardProps> = ({
  walls,
  mode = 'mixed',
  defaultOpen = false,
  state,
  nodeMap,
  metric,
  onChange,
  onCloseSelection,
  onDelete,
}) => {
  const [customHeightOpen, setCustomHeightOpen] = useState(false);

  if (walls.length === 0) return null;

  const isBulk = walls.length > 1;
  const singleWall = walls.length === 1 ? walls[0] : null;
  const wallIdSet = new Set(walls.map((w) => w.id));

  const singleGeom = singleWall ? getWallGeometry(singleWall, nodeMap) : null;
  const totalSelectedLen = walls.reduce((sum, w) => sum + (getWallGeometry(w, nodeMap)?.length ?? 0), 0);

  const wallTypeVal = uniformOrMixed(
    walls.map((w) => (w.wallType === 'foundation_wall' ? 'exterior_2x6' : w.wallType))
  );
  const heightVal = uniformOrMixed(walls.map((w) => w.height));
  const isPresetHeight = typeof heightVal === 'number' && PRESET_HEIGHT_VALUES.has(heightVal);
  const showCustomHeightInput =
    customHeightOpen || (typeof heightVal === 'number' && !isPresetHeight);
  const heightSelectValue =
    heightVal === '__mixed__'
      ? customHeightOpen
        ? '__custom__'
        : '__mixed__'
      : showCustomHeightInput
      ? '__custom__'
      : String(heightVal);

  const claddingVal = uniformOrMixed(walls.map((w) => w.finishExterior || 'none'));
  const insulationVal = uniformOrMixed(walls.map((w) => w.insulationType || 'none'));
  const isSprayFoam =
    typeof insulationVal === 'string' &&
    insulationVal !== '__mixed__' &&
    (insulationVal.includes('foam') || insulationVal.includes('cell'));
  const sprayDepthVal = uniformOrMixed(walls.map((w) => w.insulationDepthInches ?? 3.5));
  const soundVal = uniformOrMixed(walls.map((w) => Boolean(w.soundInsulated)));
  const isInteriorOnly = mode === 'interior';
  const cardTitle =
    mode === 'exterior'
      ? isBulk
        ? `Exterior Walls (${walls.length} selected)`
        : 'Exterior Wall'
      : mode === 'interior'
      ? isBulk
        ? `Interior Partitions (${walls.length} selected)`
        : 'Interior Partition'
      : isBulk
      ? `Walls (${walls.length} selected)`
      : 'Wall Assembly';

  const updateSelectedWalls = (updater: (w: CadWall) => CadWall) => {
    onChange({
      ...state,
      walls: state.walls.map((w) => (wallIdSet.has(w.id) ? updater(w) : w)),
    });
  };

  // Atomically update selected wall heights AND sync any bounded room in Match Walls mode (1 Undo step)
  const applyWallHeight = (nextHeight: number) => {
    onChange({
      ...state,
      walls: state.walls.map((w) => (wallIdSet.has(w.id) ? { ...w, height: nextHeight } : w)),
      rooms: state.rooms.map((r) => {
        if (r.ceilingHeightMode === 'custom') return r;
        const touchesSelected = (r.wallIds || []).some((wid) => wallIdSet.has(wid));
        return touchesSelected ? { ...r, ceilingHeight: nextHeight } : r;
      }),
    });
  };

  return (
    <details
      open={defaultOpen}
      className="rounded-xl border border-slate-700 border-l-4 border-l-sky-400 bg-slate-900/70"
    >
      <summary className="cursor-pointer p-2.5 flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold text-slate-100">{cardTitle}</div>
          <div className="text-[11px] text-slate-400">
            {singleWall && singleGeom
              ? `${fmtLen(singleGeom.length, metric)} · ${
                  metric
                    ? `${(singleWall.height * 0.3048).toFixed(2)} m`
                    : `${Math.floor(singleWall.height)}'-${Math.round((singleWall.height - Math.floor(singleWall.height)) * 12)}"`
                } H`
              : `${fmtLen(totalSelectedLen, metric)} · ${
                  typeof heightVal !== 'number'
                    ? 'Mixed heights'
                    : metric
                    ? `${(heightVal * 0.3048).toFixed(2)} m H`
                    : `${Math.floor(heightVal)}'-${Math.round((heightVal - Math.floor(heightVal)) * 12)}" H`
                }`}
          </div>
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
        <div>
          <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
            Assembly Preset
          </label>
          <select
            aria-label="Wall assembly preset"
            value={wallTypeVal}
            onChange={(e) => {
              if (e.target.value === '__mixed__') return;
              const nextType = e.target.value as Exclude<WallType, 'foundation_wall'>;
              updateSelectedWalls((w) => applyWallPreset(w, nextType));
            }}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
          >
            {wallTypeVal === '__mixed__' && <option value="__mixed__">Mixed wall types</option>}
            {(Object.keys(WALL_TYPE_LABELS) as Array<Exclude<WallType, 'foundation_wall'>>).map((key) => (
              <option key={key} value={key}>
                {WALL_TYPE_LABELS[key]}
              </option>
            ))}
          </select>
        </div>

        <div className={singleWall ? 'grid grid-cols-2 gap-2' : ''}>
          {singleWall && singleGeom && (
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Length (centerline)
              </label>
              <input
                key={singleWall.id + '-' + singleGeom.length}
                aria-label="Wall centerline length"
                defaultValue={String(Number((metric ? singleGeom.length * 0.3048 : singleGeom.length).toFixed(6)))}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                onBlur={(e) => {
                  const n = parseDimension(e.target.value, metric);
                  if (n !== null && Math.abs(n - singleGeom.length) < 1e-6) return;
                  try {
                    if (n === null) throw Error('Enter a positive dimension.');
                    onChange(resizeWallSegment(state, singleWall.id, n));
                  } catch (err) {
                    e.target.value = String(
                      Number((metric ? singleGeom.length * 0.3048 : singleGeom.length).toFixed(6))
                    );
                    alert(err instanceof Error ? err.message : String(err));
                  }
                }}
              />
            </div>
          )}
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Wall Height
            </label>
            <div className="space-y-1.5">
              <select
                aria-label="Wall height"
                value={heightSelectValue}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__mixed__') return;
                  if (val === '__custom__') {
                    setCustomHeightOpen(true);
                    return;
                  }
                  const parsed = parseFloat(val);
                  if (Number.isFinite(parsed) && parsed > 0) {
                    setCustomHeightOpen(false);
                    applyWallHeight(parsed);
                  }
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
              >
                {heightVal === '__mixed__' && <option value="__mixed__">Mixed heights</option>}
                {WALL_HEIGHT_PRESETS.map((p) => (
                  <option key={p.value} value={String(p.value)}>
                    {p.label}
                  </option>
                ))}
                <option value="__custom__">Custom...</option>
              </select>
              {showCustomHeightInput && (
                <input
                  type="number"
                  aria-label="Custom wall height"
                  step="0.5"
                  min="6"
                  max="24"
                  placeholder={heightVal === '__mixed__' ? 'Mixed (ft)' : 'Feet'}
                  value={heightVal === '__mixed__' ? '' : heightVal}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value);
                    if (!Number.isFinite(parsed) || parsed <= 0) return;
                    applyWallHeight(parsed);
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                />
              )}
            </div>
          </div>
        </div>

        {singleWall && (
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Stud Length
            </label>
            {(() => {
              const autoResolved = resolveStudLengthSpec(singleWall.height);
              const rawOverride = singleWall.studLengthOverride;
              const isPreset = rawOverride !== undefined && (STUD_LENGTH_PRESETS as readonly string[]).includes(rawOverride);
              const isCustom = rawOverride !== undefined && rawOverride !== '' && !isPreset;
              const selectValue = !rawOverride ? '' : isPreset ? rawOverride : '__custom__';
              return (
                <div className="space-y-1.5">
                  <select
                    aria-label="Stud length"
                    value={selectValue}
                    onChange={(e) => {
                      const val = e.target.value;
                      const studLengthOverride =
                        val === ''
                          ? undefined
                          : val === '__custom__'
                          ? isCustom
                            ? rawOverride
                            : `${Math.max(12, Math.round(singleWall.height * 12 - 4.5))}" Custom`
                          : val;
                      updateSelectedWalls((w) => ({ ...w, studLengthOverride }));
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                  >
                    <option value="">Auto ({autoResolved})</option>
                    {STUD_LENGTH_PRESETS.map((preset) => (
                      <option key={preset} value={preset}>
                        {preset}
                      </option>
                    ))}
                    <option value="__custom__">Custom</option>
                  </select>
                  {isCustom && (
                    <input
                      type="text"
                      aria-label="Custom stud length"
                      value={rawOverride}
                      onChange={(e) => {
                        const studLengthOverride = e.target.value;
                        updateSelectedWalls((w) => ({ ...w, studLengthOverride }));
                      }}
                      placeholder={'e.g. 112" Cut'}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                    />
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {!isInteriorOnly && (
          <>
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Exterior Cladding
              </label>
              <select
                aria-label="Exterior cladding"
                value={claddingVal}
                onChange={(e) => {
                  if (e.target.value === '__mixed__') return;
                  const finishExterior = e.target.value as CadWall['finishExterior'];
                  updateSelectedWalls((w) => ({ ...w, finishExterior }));
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
              >
                {claddingVal === '__mixed__' && <option value="__mixed__">Mixed cladding</option>}
                {Object.entries(CLADDING_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Cavity Insulation
                </label>
                <select
                  aria-label="Wall insulation"
                  value={insulationVal}
                  onChange={(e) => {
                    if (e.target.value === '__mixed__') return;
                    const insulationType = e.target.value;
                    const isFoam = insulationType.includes('foam') || insulationType.includes('cell');
                    updateSelectedWalls((w) => ({
                      ...w,
                      insulationType,
                      ...(isFoam ? { insulationDepthInches: w.insulationDepthInches ?? 3.5 } : {}),
                    }));
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                >
                  {insulationVal === '__mixed__' && <option value="__mixed__">Mixed insulation</option>}
                  {Object.entries(INSULATION_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              {isSprayFoam && (
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Spray Depth (in)
                  </label>
                  <input
                    type="number"
                    aria-label="Wall spray foam depth"
                    step="0.5"
                    min="0.5"
                    max="16"
                    placeholder={sprayDepthVal === '__mixed__' ? 'Mixed' : '3.5'}
                    value={sprayDepthVal === '__mixed__' ? '' : sprayDepthVal}
                    onChange={(e) => {
                      const depth = parseFloat(e.target.value);
                      if (!Number.isFinite(depth) || depth <= 0) return;
                      updateSelectedWalls((w) => ({ ...w, insulationDepthInches: depth }));
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                  />
                </div>
              )}
            </div>
          </>
        )}

        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={soundVal === true}
            onChange={(e) => {
              const soundInsulated = e.target.checked;
              updateSelectedWalls((w) => ({ ...w, soundInsulated }));
            }}
            className="rounded bg-slate-950 border-slate-700 text-sky-500"
          />
          <span>Acoustic Sound Batt {soundVal === '__mixed__' ? '(Mixed)' : ''}</span>
        </label>

        <div className="flex justify-end pt-1 border-t border-slate-800">
          <button
            type="button"
            onClick={onDelete}
            className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            {isBulk ? `Delete ${walls.length} Walls` : 'Delete Wall'}
          </button>
        </div>
      </div>
    </details>
  );
};
