import React from 'react';
import type { CeilingType, FloorFinish, FloorplanState, RoomPolygon } from '../../types';
import {
  calculatePolygonPerimeter,
  calculateSignedPolygonArea,
  getNetInteriorPolygon,
  getWallThickness,
} from '../../engine/cadMath';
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

const fmtLen = (feet: number, metric: boolean) =>
  metric ? `${(feet * 0.3048).toFixed(2)} m` : `${feet.toFixed(2)} LF`;

const fmtArea = (sf: number, metric: boolean) =>
  metric ? `${(sf * 0.092903).toFixed(2)} m²` : `${sf.toFixed(2)} SF`;

function uniformOrMixed<T>(values: T[]): T | '__mixed__' {
  if (values.length === 0) return '__mixed__';
  const first = values[0];
  return values.every((v) => v === first) ? first : '__mixed__';
}

interface FloorRoomCardProps {
  rooms: RoomPolygon[];
  state: FloorplanState;
  metric: boolean;
  onChange: (newState: FloorplanState) => void;
  onCloseSelection: () => void;
}

export const FloorRoomCard: React.FC<FloorRoomCardProps> = ({
  rooms,
  state,
  metric,
  onChange,
  onCloseSelection,
}) => {
  if (rooms.length === 0) return null;

  const isBulk = rooms.length > 1;
  const singleRoom = rooms.length === 1 ? rooms[0] : null;
  const roomIdSet = new Set(rooms.map((r) => r.id));

  // Bounding walls of the selected room(s) for bulk Wall Height editing in 1 Undo step
  const boundingWallIdSet = new Set<string>();
  rooms.forEach((r) => (r.wallIds || []).forEach((wid) => boundingWallIdSet.add(wid)));
  const boundingWalls = state.walls.filter((w) => boundingWallIdSet.has(w.id));
  const boundingWallHeightVal = uniformOrMixed(boundingWalls.map((w) => w.height));

  const floorFinishVal = uniformOrMixed(rooms.map((r) => r.floorFinish));
  const ceilingTypeVal = uniformOrMixed(rooms.map((r) => r.ceilingType ?? 'flat'));
  const ceilingHeightVal = uniformOrMixed(rooms.map((r) => r.ceilingHeight));
  const floorInsVal = uniformOrMixed(rooms.map((r) => r.floorInsulationType ?? 'none'));
  const vaporBarrierVal = uniformOrMixed(rooms.map((r) => Boolean(r.hasVaporBarrier)));
  const resilientVal = uniformOrMixed(rooms.map((r) => Boolean(r.hasResilientChannel)));

  const updateSelectedRooms = (updater: (r: RoomPolygon) => RoomPolygon) => {
    onChange({
      ...state,
      rooms: state.rooms.map((r) => (roomIdSet.has(r.id) ? updater(r) : r)),
    });
  };

  let netArea = 0;
  let netBaseboardLf = 0;
  for (const room of rooms) {
    const thicknesses = (room.wallIds || []).map((wid) => {
      const w = state.walls.find((wall) => wall.id === wid);
      return w ? getWallThickness(w) : state.settings.defaultWallThickness || 0.375;
    });
    const netPoly = getNetInteriorPolygon(room.points, thicknesses);
    netArea += Math.abs(calculateSignedPolygonArea(netPoly));
    const roomPerim = calculatePolygonPerimeter(netPoly);
    const doorDeduct = state.apertures
      .filter((a) => (room.wallIds || []).includes(a.wallId) && a.type.startsWith('door_'))
      .reduce((sum, a) => sum + a.width, 0);
    netBaseboardLf += Math.max(0, roomPerim - doorDeduct);
  }

  return (
    <details
      open
      className="rounded-xl border border-slate-700 border-l-4 border-l-emerald-400 bg-slate-900/70"
    >
      <summary className="cursor-pointer p-2.5 flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold text-slate-100">
            {isBulk ? `Room Finishes (${rooms.length} selected)` : `Room Finishes · ${singleRoom!.name}`}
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
        {singleRoom && (
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Room / Space Name
            </label>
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
          </div>
        )}

        {boundingWalls.length > 0 && (
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Wall Height (ft) · {boundingWalls.length} bounding walls
            </label>
            <input
              type="number"
              aria-label="Room bounding wall height"
              step="0.5"
              min="6"
              max="24"
              placeholder={boundingWallHeightVal === '__mixed__' ? 'Mixed' : undefined}
              value={boundingWallHeightVal === '__mixed__' ? '' : boundingWallHeightVal}
              onChange={(e) => {
                const nextH = parseFloat(e.target.value);
                if (!Number.isFinite(nextH) || nextH <= 0) return;
                onChange({
                  ...state,
                  walls: state.walls.map((w) => (boundingWallIdSet.has(w.id) ? { ...w, height: nextH } : w)),
                  rooms: state.rooms.map((r) => (roomIdSet.has(r.id) ? { ...r, ceilingHeight: nextH } : r)),
                });
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
            />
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
              updateSelectedRooms((r) => ({ ...r, floorFinish }));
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

        <div className="grid grid-cols-2 gap-2">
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
                updateSelectedRooms((r) => ({ ...r, ceilingType }));
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
            >
              {ceilingTypeVal === '__mixed__' && <option value="__mixed__">Mixed</option>}
              <option value="flat">Flat</option>
              <option value="cathedral">Cathedral</option>
              <option value="vaulted">Vaulted</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Ceiling Height (ft)
            </label>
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
                updateSelectedRooms((r) => ({ ...r, ceilingHeight }));
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
            />
          </div>
        </div>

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
              updateSelectedRooms((r) => ({ ...r, floorInsulationType }));
            }}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
          >
            {floorInsVal === '__mixed__' && <option value="__mixed__">Mixed</option>}
            <option value="none">None / Conditioned Below</option>
            <option value="closed_cell_foam_floor_r31">Closed-Cell Spray Foam (R-31)</option>
            <option value="fiberglass_floor_batt_r30">Fiberglass Batt (R-30)</option>
            <option value="mineral_wool_batt_r22">Mineral Wool Batt (R-22)</option>
          </select>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-300">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={vaporBarrierVal === true}
              onChange={(e) => {
                const hasVaporBarrier = e.target.checked;
                updateSelectedRooms((r) => ({ ...r, hasVaporBarrier }));
              }}
              className="rounded bg-slate-950 border-slate-700 text-emerald-500"
            />
            <span>6-Mil Poly Vapor</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={resilientVal === true}
              onChange={(e) => {
                const hasResilientChannel = e.target.checked;
                updateSelectedRooms((r) => ({ ...r, hasResilientChannel }));
              }}
              className="rounded bg-slate-950 border-slate-700 text-emerald-500"
            />
            <span>Resilient Channel</span>
          </label>
        </div>

        <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2 text-[11px] text-slate-300 space-y-1">
          <div className="flex justify-between">
            <span className="text-slate-400">Net Floor Area</span>
            <span className="font-mono">{fmtArea(netArea, metric)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Net Baseboard (deducting doors)</span>
            <span className="font-mono">{fmtLen(netBaseboardLf, metric)}</span>
          </div>
        </div>
      </div>
    </details>
  );
};
