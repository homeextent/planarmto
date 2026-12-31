import React, { useMemo, useState } from 'react';
import type { CeilingType, FloorFinish, FloorplanState, RoomPolygon, TileUnderlaymentMode } from '../../types';
import {
  calculateSignedPolygonArea,
  distance,
  getNetInteriorPolygon,
  getWallThickness,
} from '../../engine/cadMath';
import { computeCustomShowerFootprintByRoomId } from '../../engine/measurements/floor/roomFinishMeasurements';
import { isFloorLevelBaseboardOpening } from '../../engine/measurements/floor/wallMeasurements';
import { X } from 'lucide-react';

const FLOOR_FINISH_LABELS: Record<FloorFinish, string> = {
  hardwood: 'Hardwood',
  engineered_wood: 'Engineered Wood',
  porcelain_tile: 'Porcelain Tile',
  carpet: 'Carpet',
  luxury_vinyl_plank: 'Luxury Vinyl Plank (LVP)',
  polished_concrete: 'Polished Concrete',
  osb_subfloor_only: 'OSB Subfloor Only',
};

const ROOM_NAME_PRESETS = [
  'Living Room',
  'Kitchen',
  'Dining Room',
  'Kitchen & Dining',
  'Primary Bedroom',
  'Bedroom',
  'Bathroom',
  'Ensuite',
  'Powder Room',
  'Walk-In Closet',
  'Closet',
  'Mudroom',
  'Laundry Room',
  'Office / Den',
  'Foyer / Entry',
  'Hallway',
  'Utility / Mechanical',
  'Garage',
] as const;

const ROOM_NAME_PRESET_SET = new Set<string>(ROOM_NAME_PRESETS);

const WALL_HEIGHT_PRESETS = [
  { value: 8, label: '8\'-0"' },
  { value: 9, label: '9\'-0"' },
  { value: 10, label: '10\'-0"' },
  { value: 12, label: '12\'-0"' },
] as const;

const PRESET_HEIGHT_VALUES = new Set<number>(WALL_HEIGHT_PRESETS.map((p) => p.value));

const fmtLen = (feet: number, metric: boolean) =>
  metric ? `${(feet * 0.3048).toFixed(2)} m` : `${feet.toFixed(2)} LF`;

const fmtArea = (sf: number, metric: boolean) =>
  metric ? `${(sf * 0.092903).toFixed(2)} m²` : `${sf.toFixed(2)} SF`;

function fmtFeetInches(feet: number): string {
  const wholeFt = Math.floor(feet + 1e-6);
  const remIn = Math.round((feet - wholeFt) * 12);
  if (remIn === 12) return `${wholeFt + 1}'-0"`;
  return `${wholeFt}'-${remIn}"`;
}

function uniformOrMixed<T>(values: T[]): T | '__mixed__' {
  if (values.length === 0) return '__mixed__';
  const first = values[0];
  return values.every((v) => v === first) ? first : '__mixed__';
}

function computeRoomNetArea(room: RoomPolygon, state: FloorplanState): number {
  const thicknesses = (room.wallIds || []).map((wid) => {
    const w = state.walls.find((wall) => wall.id === wid);
    return w ? getWallThickness(w) : state.settings.defaultWallThickness || 0.375;
  });
  const netPoly = getNetInteriorPolygon(room.points, thicknesses);
  return Math.abs(calculateSignedPolygonArea(netPoly));
}

interface FloorRoomCardProps {
  rooms: RoomPolygon[];
  state: FloorplanState;
  metric: boolean;
  /** Render bounding-wall height preset ONLY when FloorWallCard is not already on screen. */
  showBoundingWallHeight?: boolean;
  defaultOpen?: boolean;
  onChange: (newState: FloorplanState) => void;
  onCloseSelection: () => void;
}

export const FloorRoomCard: React.FC<FloorRoomCardProps> = ({
  rooms,
  state,
  metric,
  showBoundingWallHeight = true,
  defaultOpen = false,
  onChange,
  onCloseSelection,
}) => {
  const [customWallHeightOpen, setCustomWallHeightOpen] = useState(false);
  const [targetRoomId, setTargetRoomId] = useState<string>('__all__');

  // Resolve active rooms based on Multi-Room Target Switcher
  const activeRooms = useMemo(() => {
    if (rooms.length <= 1 || targetRoomId === '__all__') return rooms;
    const match = rooms.find((r) => r.id === targetRoomId);
    return match ? [match] : rooms;
  }, [rooms, targetRoomId]);

  if (rooms.length === 0) return null;

  const isBulk = activeRooms.length > 1;
  const singleRoom = activeRooms.length === 1 ? activeRooms[0] : null;
  const roomIdSet = new Set(activeRooms.map((r) => r.id));

  // Bounding walls of the active room(s)
  const boundingWallIdSet = new Set<string>();
  activeRooms.forEach((r) => (r.wallIds || []).forEach((wid) => boundingWallIdSet.add(wid)));
  const boundingWalls = state.walls.filter((w) => boundingWallIdSet.has(w.id));
  const boundingWallHeightVal = uniformOrMixed(boundingWalls.map((w) => w.height));

  const isPresetWallHeight =
    typeof boundingWallHeightVal === 'number' && PRESET_HEIGHT_VALUES.has(boundingWallHeightVal);
  const showCustomWallInput =
    customWallHeightOpen || (typeof boundingWallHeightVal === 'number' && !isPresetWallHeight);
  const wallHeightSelectVal =
    boundingWallHeightVal === '__mixed__'
      ? customWallHeightOpen
        ? '__custom__'
        : '__mixed__'
      : showCustomWallInput
      ? '__custom__'
      : String(boundingWallHeightVal);

  const floorFinishVal = uniformOrMixed(activeRooms.map((r) => r.floorFinish));
  const tileUnderlaymentVal = uniformOrMixed(
    activeRooms.map((r) => r.tileUnderlaymentMode ?? 'none')
  );
  const heatedCoverageVal = uniformOrMixed(
    activeRooms.map((r) => r.heatedFloorCoveragePct ?? 80)
  );
  const heated240vVal = uniformOrMixed(
    activeRooms.map((r) => Boolean(r.heatedFloorDedicated240v))
  );
  const wallDrywallVal = uniformOrMixed(activeRooms.map((r) => r.wallDrywallType ?? 'drywall_12'));
  const includeCeilingVal = uniformOrMixed(activeRooms.map((r) => r.includeCeilingDrywall !== false));
  const ceilingDrywallVal = uniformOrMixed(activeRooms.map((r) => r.ceilingDrywallType ?? 'drywall_12'));
  const ceilingTypeVal = uniformOrMixed(activeRooms.map((r) => r.ceilingType ?? 'flat'));
  const ceilingModeVal = uniformOrMixed(activeRooms.map((r) => r.ceilingHeightMode ?? 'match_walls'));
  const ceilingHeightVal = uniformOrMixed(activeRooms.map((r) => r.ceilingHeight));
  const floorInsVal = uniformOrMixed(activeRooms.map((r) => r.floorInsulationType ?? 'none'));
  const isFloorSprayFoam =
    typeof floorInsVal === 'string' &&
    floorInsVal !== '__mixed__' &&
    (floorInsVal.includes('foam') || floorInsVal.includes('cell'));
  const floorSprayDepthVal = uniformOrMixed(
    activeRooms.map((r) => r.floorInsulationDepthInches ?? (floorInsVal === 'open_cell_foam' ? 3.5 : 5.5))
  );
  const resilientVal = uniformOrMixed(activeRooms.map((r) => Boolean(r.includeResilientChannel)));

  const isFlatSynced = ceilingTypeVal === 'flat' && ceilingModeVal !== 'custom';
  const matchWallsLabel =
    typeof boundingWallHeightVal === 'number'
      ? `Match Walls (${fmtFeetInches(boundingWallHeightVal)})`
      : 'Match Walls (Mixed)';

  const rcSpacingLabel =
    ceilingDrywallVal === 'drywall_58'
      ? '24" O.C.'
      : ceilingDrywallVal === 'drywall_12'
      ? '16" O.C.'
      : 'Board-Tied';

  const updateSelectedRooms = (updater: (r: RoomPolygon) => RoomPolygon) => {
    onChange({
      ...state,
      rooms: state.rooms.map((r) => (roomIdSet.has(r.id) ? updater(r) : r)),
    });
  };

  const applyBoundingWallHeight = (nextH: number) => {
    onChange({
      ...state,
      walls: state.walls.map((w) => (boundingWallIdSet.has(w.id) ? { ...w, height: nextH } : w)),
      rooms: state.rooms.map((r) => {
        if (r.ceilingHeightMode === 'custom') return r;
        const touches = roomIdSet.has(r.id) || (r.wallIds || []).some((wid) => boundingWallIdSet.has(wid));
        return touches ? { ...r, ceilingHeight: nextH } : r;
      }),
    });
  };

  // Compute exact net interior floor area & per-wall-clamped net baseboard (1:1 with Family 15 & Family 16)
  const customShowerDeductByRoom = computeCustomShowerFootprintByRoomId(state);
  let netArea = 0;
  let customShowerDeductArea = 0;
  let netBaseboardLf = 0;
  for (const room of activeRooms) {
    const thicknesses = (room.wallIds || []).map((wid) => {
      const w = state.walls.find((wall) => wall.id === wid);
      return w ? getWallThickness(w) : state.settings.defaultWallThickness || 0.375;
    });
    const netPoly = getNetInteriorPolygon(room.points, thicknesses);
    const roomNetArea = Math.abs(calculateSignedPolygonArea(netPoly));
    netArea += roomNetArea;
    customShowerDeductArea += Math.min(roomNetArea, customShowerDeductByRoom.get(room.id) ?? 0);
    if (room.wallIds && room.wallIds.length === netPoly.length) {
      for (let i = 0; i < netPoly.length; i++) {
        const edgeLen = distance(netPoly[i], netPoly[(i + 1) % netPoly.length]);
        const wid = room.wallIds[i];
        const deduct = state.apertures
          .filter((a) => a.wallId === wid && isFloorLevelBaseboardOpening(a))
          .reduce((sum, a) => sum + a.width, 0);
        netBaseboardLf += Math.max(0, edgeLen - deduct);
      }
    }
  }
  const netTileableFloorArea = Math.max(0, netArea - customShowerDeductArea);

  const singleRoomPresetVal = singleRoom
    ? ROOM_NAME_PRESET_SET.has(singleRoom.name)
      ? singleRoom.name
      : '__custom__'
    : '__custom__';

  return (
    <details
      open={defaultOpen}
      className="rounded-xl border border-slate-700 border-l-4 border-l-emerald-400 bg-slate-900/70"
    >
      <summary className="cursor-pointer p-2.5 flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold text-slate-100">
            {isBulk ? `Room Finishes (${activeRooms.length} selected)` : `Room Finishes · ${singleRoom!.name}`}
          </div>
          <div className="text-[11px] text-slate-400">{fmtArea(netArea, metric)} net interior</div>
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
        {/* Multi-Room Target Switcher */}
        {rooms.length >= 2 && (
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Target Room
            </label>
            <select
              aria-label="Target room"
              value={rooms.some((r) => r.id === targetRoomId) ? targetRoomId : '__all__'}
              onChange={(e) => setTargetRoomId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              <option value="__all__">All Selected Rooms ({rooms.length})</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} · {fmtArea(computeRoomNetArea(r, state), metric)}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Room / Space Name Preset Dropdown + Manual Override */}
        {singleRoom && (
          <div className="space-y-1.5">
            <label className="text-[10px] uppercase font-bold text-slate-400 block">
              Room / Space Name
            </label>
            <select
              aria-label="Room name preset"
              value={singleRoomPresetVal}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '__custom__') return;
                updateSelectedRooms((r) => ({ ...r, name: val }));
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              <option value="__custom__">Custom / Neutral ({singleRoom.name})</option>
              {ROOM_NAME_PRESETS.map((preset) => (
                <option key={preset} value={preset}>
                  {preset}
                </option>
              ))}
            </select>
            {singleRoomPresetVal === '__custom__' && (
              <input
                type="text"
                aria-label="Room name"
                value={singleRoom.name}
                onChange={(e) => {
                  const name = e.target.value;
                  updateSelectedRooms((r) => ({ ...r, name }));
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
              />
            )}
          </div>
        )}

        {/* Single-source Wall Height preset: shown ONLY when FloorWallCard is not already visible */}
        {showBoundingWallHeight && boundingWalls.length > 0 && (
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Wall Height · {boundingWalls.length} bounding walls
            </label>
            <div className="space-y-1.5">
              <select
                aria-label="Room bounding wall height"
                value={wallHeightSelectVal}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__mixed__') return;
                  if (val === '__custom__') {
                    setCustomWallHeightOpen(true);
                    return;
                  }
                  const parsed = parseFloat(val);
                  if (Number.isFinite(parsed) && parsed > 0) {
                    setCustomWallHeightOpen(false);
                    applyBoundingWallHeight(parsed);
                  }
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
              >
                {boundingWallHeightVal === '__mixed__' && <option value="__mixed__">Mixed heights</option>}
                {WALL_HEIGHT_PRESETS.map((p) => (
                  <option key={p.value} value={String(p.value)}>
                    {p.label}
                  </option>
                ))}
                <option value="__custom__">Custom...</option>
              </select>
              {showCustomWallInput && (
                <input
                  type="number"
                  aria-label="Custom room wall height"
                  step="0.5"
                  min="6"
                  max="24"
                  placeholder={boundingWallHeightVal === '__mixed__' ? 'Mixed (ft)' : 'Feet'}
                  value={boundingWallHeightVal === '__mixed__' ? '' : boundingWallHeightVal}
                  onChange={(e) => {
                    const nextH = parseFloat(e.target.value);
                    if (!Number.isFinite(nextH) || nextH <= 0) return;
                    applyBoundingWallHeight(nextH);
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                />
              )}
            </div>
          </div>
        )}

        <div>
          <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
            Finish Flooring
          </label>
          <select
            aria-label="Room floor finish"
            value={floorFinishVal}
            onChange={(e) => {
              if (e.target.value === '__mixed__') return;
              const floorFinish = e.target.value as FloorFinish;
              updateSelectedRooms((r) => ({
                ...r,
                floorFinish,
                ...(floorFinish === 'porcelain_tile' && r.tileUnderlaymentMode === undefined
                  ? { tileUnderlaymentMode: 'ditra_uncoupling' as TileUnderlaymentMode }
                  : {}),
              }));
            }}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
          >
            {floorFinishVal === '__mixed__' && <option value="__mixed__">Mixed flooring</option>}
            {(Object.keys(FLOOR_FINISH_LABELS) as FloorFinish[]).map((k) => (
              <option key={k} value={k}>
                {FLOOR_FINISH_LABELS[k]}
              </option>
            ))}
          </select>
        </div>

        {floorFinishVal === 'porcelain_tile' && (
          <div className="space-y-2 rounded-lg bg-slate-950/50 border border-cyan-900/50 p-2">
            <div>
              <label className="text-[10px] uppercase font-bold text-cyan-300/90 block mb-1">
                Tile Underlayment & Radiant Heat
              </label>
              <select
                aria-label="Tile underlayment mode"
                value={tileUnderlaymentVal}
                onChange={(e) => {
                  if (e.target.value === '__mixed__') return;
                  const tileUnderlaymentMode = e.target.value as TileUnderlaymentMode;
                  updateSelectedRooms((r) => ({
                    ...r,
                    tileUnderlaymentMode,
                    ...(tileUnderlaymentMode === 'ditra_heat'
                      ? {
                          ...(r.heatedFloorCoveragePct === undefined
                            ? { heatedFloorCoveragePct: 80 }
                            : {}),
                          ...(!r.heatedFloorDedicated240v
                            ? { heatedFloorDedicated240v: true }
                            : {}),
                        }
                      : {}),
                  }));
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
              >
                {tileUnderlaymentVal === '__mixed__' && (
                  <option value="__mixed__">Mixed underlayment</option>
                )}
                <option value="ditra_uncoupling">Schluter-DITRA Uncoupling Membrane</option>
                <option value="ditra_heat">Schluter-DITRA-HEAT Heated Floor</option>
                <option value="none">Direct-Bond / None</option>
              </select>
            </div>

            {tileUnderlaymentVal === 'ditra_heat' && (
              <div className="space-y-2 pt-0.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">
                      Heated Coverage (%)
                    </label>
                    {typeof heatedCoverageVal === 'number' && (
                      <span
                        data-testid="heated-floor-area-readout"
                        className="text-[10px] font-mono text-cyan-300"
                      >
                        {fmtArea(netTileableFloorArea * (Math.min(100, Math.max(1, heatedCoverageVal)) / 100), metric)}
                      </span>
                    )}
                  </div>
                  <input
                    type="number"
                    aria-label="Heated floor coverage percent"
                    min="1"
                    max="100"
                    step="5"
                    placeholder={heatedCoverageVal === '__mixed__' ? 'Mixed' : '80'}
                    value={heatedCoverageVal === '__mixed__' ? '' : heatedCoverageVal}
                    onChange={(e) => {
                      const parsed = parseFloat(e.target.value);
                      if (!Number.isFinite(parsed)) return;
                      const clamped = Math.min(100, Math.max(1, parsed));
                      updateSelectedRooms((r) => ({ ...r, heatedFloorCoveragePct: clamped }));
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    aria-label="Include dedicated 240V heated floor circuit"
                    checked={heated240vVal === true}
                    onChange={(e) => {
                      const heatedFloorDedicated240v = e.target.checked;
                      updateSelectedRooms((r) => ({ ...r, heatedFloorDedicated240v }));
                    }}
                    className="rounded bg-slate-950 border-slate-700 text-cyan-500"
                  />
                  <span>Include Dedicated 240V Circuit Callout</span>
                </label>
              </div>
            )}
          </div>
        )}

        <div>
          <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
            Wall Drywall Spec
          </label>
          <select
            aria-label="Room wall drywall"
            value={wallDrywallVal}
            onChange={(e) => {
              if (e.target.value === '__mixed__') return;
              const wallDrywallType = e.target.value as NonNullable<RoomPolygon['wallDrywallType']>;
              updateSelectedRooms((r) => ({ ...r, wallDrywallType }));
            }}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
          >
            {wallDrywallVal === '__mixed__' && <option value="__mixed__">Mixed wall drywall</option>}
            <option value="drywall_12">1/2" Standard Gypsum Board</option>
            <option value="drywall_greenboard_12">1/2" Moisture-Resistant Greenboard</option>
            <option value="drywall_58">5/8" Type X Fire-Rated</option>
          </select>
        </div>

        {/* Ceiling Finish & Match Walls Sync */}
        <div className="space-y-2 rounded-lg bg-slate-950/50 border border-slate-800 p-2">
          <label className="flex items-center gap-2 text-xs text-slate-200 font-medium cursor-pointer">
            <input
              type="checkbox"
              aria-label="Include ceiling drywall"
              checked={includeCeilingVal === true}
              onChange={(e) => {
                const includeCeilingDrywall = e.target.checked;
                updateSelectedRooms((r) => ({ ...r, includeCeilingDrywall }));
              }}
              className="rounded bg-slate-950 border-slate-700 text-emerald-500"
            />
            <span>Include Ceiling Drywall</span>
          </label>

          {includeCeilingVal !== false && (
            <div className="space-y-2 pt-1">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Ceiling Board
                  </label>
                  <select
                    aria-label="Room ceiling drywall"
                    value={ceilingDrywallVal}
                    onChange={(e) => {
                      if (e.target.value === '__mixed__') return;
                      const ceilingDrywallType = e.target.value as NonNullable<RoomPolygon['ceilingDrywallType']>;
                      updateSelectedRooms((r) => ({ ...r, ceilingDrywallType }));
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                  >
                    {ceilingDrywallVal === '__mixed__' && <option value="__mixed__">Mixed</option>}
                    <option value="drywall_12">1/2" Standard</option>
                    <option value="drywall_58">5/8" Type X</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Ceiling Type
                  </label>
                  <select
                    aria-label="Room ceiling type"
                    value={ceilingTypeVal}
                    onChange={(e) => {
                      if (e.target.value === '__mixed__') return;
                      const ceilingType = e.target.value as CeilingType;
                      updateSelectedRooms((r) => ({
                        ...r,
                        ceilingType,
                        ceilingHeightMode: ceilingType === 'flat' ? (r.ceilingHeightMode ?? 'match_walls') : 'custom',
                      }));
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                  >
                    {ceilingTypeVal === '__mixed__' && <option value="__mixed__">Mixed</option>}
                    <option value="flat">Flat (1.00×)</option>
                    <option value="vaulted">Vaulted (1.18×)</option>
                    <option value="tray">Tray (1.25×)</option>
                    <option value="coffered">Coffered (1.45×)</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400">
                    Ceiling Height
                  </label>
                  {isFlatSynced ? (
                    <button
                      type="button"
                      onClick={() => updateSelectedRooms((r) => ({ ...r, ceilingHeightMode: 'custom' }))}
                      className="text-[10px] text-sky-400 hover:text-sky-300 cursor-pointer"
                    >
                      Drop / Override
                    </button>
                  ) : ceilingTypeVal === 'flat' ? (
                    <button
                      type="button"
                      onClick={() => {
                        const syncedH =
                          typeof boundingWallHeightVal === 'number'
                            ? boundingWallHeightVal
                            : state.settings.defaultWallHeight;
                        updateSelectedRooms((r) => ({
                          ...r,
                          ceilingHeightMode: 'match_walls',
                          ceilingHeight: syncedH,
                        }));
                      }}
                      className="text-[10px] text-emerald-400 hover:text-emerald-300 cursor-pointer"
                    >
                      Match Walls
                    </button>
                  ) : null}
                </div>
                {isFlatSynced ? (
                  <div
                    data-testid="ceiling-height-sync"
                    className="w-full bg-slate-900/80 border border-slate-800 rounded-lg px-2 py-1 text-xs text-emerald-300 font-mono"
                  >
                    {matchWallsLabel}
                  </div>
                ) : (
                  <input
                    type="number"
                    aria-label="Room ceiling height"
                    step="0.5"
                    min="7"
                    max="24"
                    placeholder={ceilingHeightVal === '__mixed__' ? 'Mixed' : undefined}
                    value={ceilingHeightVal === '__mixed__' ? '' : ceilingHeightVal}
                    onChange={(e) => {
                      const ceilingHeight = parseFloat(e.target.value);
                      if (!Number.isFinite(ceilingHeight) || ceilingHeight <= 0) return;
                      updateSelectedRooms((r) => ({
                        ...r,
                        ceilingHeightMode: 'custom',
                        ceilingHeight,
                      }));
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                  />
                )}
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-0.5">
                <input
                  type="checkbox"
                  aria-label="Include resilient channel"
                  checked={resilientVal === true}
                  onChange={(e) => {
                    const includeResilientChannel = e.target.checked;
                    updateSelectedRooms((r) => ({ ...r, includeResilientChannel }));
                  }}
                  className="rounded bg-slate-950 border-slate-700 text-emerald-500"
                />
                <span>Resilient Channel ({rcSpacingLabel})</span>
              </label>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Floor Cavity Insulation (Elevated / Cantilever)
            </label>
            <select
              aria-label="Room floor insulation"
              value={floorInsVal}
              onChange={(e) => {
                if (e.target.value === '__mixed__') return;
                const floorInsulationType = e.target.value;
                const isFoam = floorInsulationType.includes('foam') || floorInsulationType.includes('cell');
                const defaultDepth = floorInsulationType === 'open_cell_foam' ? 3.5 : 5.5;
                updateSelectedRooms((r) => ({
                  ...r,
                  floorInsulationType,
                  ...(isFoam ? { floorInsulationDepthInches: r.floorInsulationDepthInches ?? defaultDepth } : {}),
                }));
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              {floorInsVal === '__mixed__' && <option value="__mixed__">Mixed</option>}
              <option value="none">None / Conditioned Below</option>
              <option value="closed_cell_foam_floor_r31">Closed-Cell Spray Foam (R-31)</option>
              <option value="open_cell_foam">Open-Cell Spray Foam</option>
              <option value="fiberglass_floor_batt_r30">Fiberglass Batt (R-30)</option>
              <option value="mineral_wool_batt_r22">Mineral Wool Batt (R-22)</option>
            </select>
          </div>
          {isFloorSprayFoam && (
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Spray Depth (in)
              </label>
              <input
                type="number"
                aria-label="Floor spray foam depth"
                step="0.5"
                min="0.5"
                max="16"
                placeholder={floorSprayDepthVal === '__mixed__' ? 'Mixed' : '5.5'}
                value={floorSprayDepthVal === '__mixed__' ? '' : floorSprayDepthVal}
                onChange={(e) => {
                  const depth = parseFloat(e.target.value);
                  if (!Number.isFinite(depth) || depth <= 0) return;
                  updateSelectedRooms((r) => ({ ...r, floorInsulationDepthInches: depth }));
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
              />
            </div>
          )}
        </div>

        <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2 text-[11px] text-slate-300 space-y-1">
          <div className="flex justify-between">
            <span className="text-slate-400">Net Floor Area</span>
            <span className="font-mono">{fmtArea(netArea, metric)}</span>
          </div>
          {customShowerDeductArea > 1e-6 && (
            <div className="flex justify-between">
              <span className="text-cyan-300/90">Net Finish Floor (less shower)</span>
              <span className="font-mono text-cyan-200">{fmtArea(netTileableFloorArea, metric)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-400">Net Baseboard (deducting doors)</span>
            <span className="font-mono">{fmtLen(netBaseboardLf, metric)}</span>
          </div>
        </div>
      </div>
    </details>
  );
};
