import React, { useMemo, useState } from 'react';
import {
  ActiveTool,
  CeilingType,
  DEFAULT_FLOOR_PLATFORM,
  FloorFinish,
  FloorJoistSpacing,
  FloorPlatformSystem,
  FloorSubfloorMaterial,
  FloorplanState,
  SelectionState,
  WallType,
} from '../types';
import {
  calculatePolygonPerimeter,
  calculateSignedPolygonArea,
  getNetInteriorPolygon,
  getWallGeometry,
  getWallThickness,
} from '../engine/cadMath';
import { parseDimension } from '../engine/precisionDrafting';
import { resizeWallSegment } from '../engine/floorPrecision';
import { measureFloor } from '../engine/measurements/floor/measureFloor';
import { resolveShellPlatformSpec } from '../engine/measurements/floorShell';
import { resolveStudLengthSpec } from '../engine/measurements/floor/wallMeasurements';
import { FloorQuantitiesPanel } from './floor/FloorQuantitiesPanel';
import { Trash2, X } from 'lucide-react';

type FloorInspectorTab = 'Construction' | 'Geometry' | 'Quantities';

interface FloorInspectorProps {
  workspaceId: string;
  state: FloorplanState;
  onChange: (newState: FloorplanState) => void;
  selection: SelectionState;
  onCloseSelection: () => void;
  onDelete: () => void;
  onToolChange?: (tool: ActiveTool) => void;
}

const WALL_TYPE_LABELS: Record<Exclude<WallType, 'foundation_wall'>, string> = {
  exterior_2x6: 'Exterior 2x6 Envelope (R-22 + 7/16" OSB + Housewrap)',
  interior_2x4: 'Interior 2x4 Partition (Double 1/2" Drywall)',
  partition_2x4: 'Partition 2x4',
  plumbing_2x6: '2x6 Plumbing Wet Wall',
  bearing_2x6: '2x6 Load-Bearing Wall',
  garage_separation: 'Garage Separation (5/8" Type X)',
};

const PLATFORM_LABELS: Record<FloorPlatformSystem, string> = {
  '2x10_spf': '2x10 SPF (Default)',
  '2x12_spf': '2x12 SPF',
  i_joist: 'Engineered I-Joist',
  floor_truss: 'Floor Truss',
  slab_on_grade: 'Slab-on-Grade (Foundation-owned)',
};

const SUBFLOOR_LABELS: Record<FloorSubfloorMaterial, string> = {
  osb_34_tg: '3/4" T&G OSB (Default)',
  osb_58_tg: '5/8" T&G OSB',
  plywood_34_tg: '3/4" T&G Plywood',
  plywood_58_tg: '5/8" T&G Plywood',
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

const FLOOR_FINISH_LABELS: Record<FloorFinish, string> = {
  hardwood: 'Hardwood',
  engineered_wood: 'Engineered Wood',
  porcelain_tile: 'Porcelain Tile',
  carpet: 'Carpet',
  luxury_vinyl_plank: 'Luxury Vinyl Plank (LVP)',
  polished_concrete: 'Polished Concrete',
  osb_subfloor_only: 'OSB Subfloor Only',
};

const STUD_LENGTH_PRESETS = [
  '92-5/8" Precut',
  '104-5/8" Precut',
  '116-5/8" Precut',
  "10' Stock",
  "12' Stock",
] as const;

const fmtLen = (feet: number, metric: boolean) =>
  metric ? `${(feet * 0.3048).toFixed(2)} m` : `${feet.toFixed(2)} LF`;

const fmtArea = (sf: number, metric: boolean) =>
  metric ? `${(sf * 0.092903).toFixed(2)} m²` : `${sf.toFixed(2)} SF`;

const fmtSection = (feet: number, metric: boolean) =>
  metric ? `${(feet * 304.8).toFixed(0)} mm` : `${(feet * 12).toFixed(1)}"`;

export const FloorInspector: React.FC<FloorInspectorProps> = ({
  workspaceId,
  state,
  onChange,
  selection,
  onCloseSelection,
  onDelete,
  onToolChange,
}) => {
  const [tab, setTab] = useState<FloorInspectorTab>('Construction');
  const [showPlatformBeforeClose, setShowPlatformBeforeClose] = useState(false);
  const [selectedShellId, setSelectedShellId] = useState<string | null>(null);
  const metric = state.settings.unitSystem === 'metric';

  const nodeMap = useMemo(() => {
    const map = new Map<string, (typeof state.nodes)[number]>();
    state.nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [state.nodes]);

  const measurementResult = useMemo(
    () => measureFloor(workspaceId, state),
    [workspaceId, state]
  );
  const shell = measurementResult.shell;
  const shells = measurementResult.shells;
  const closedShells = useMemo(() => shells.filter((s) => s.status === 'closed'), [shells]);
  const hasClosedShellOrRoom = closedShells.length > 0 || state.rooms.length > 0;

  const selectedWall = selection.type === 'wall' ? state.walls.find((w) => w.id === selection.id) : undefined;
  const selectedRoom = selection.type === 'room' ? state.rooms.find((r) => r.id === selection.id) : undefined;
  const selectedAperture = selection.type === 'aperture' ? state.apertures.find((a) => a.id === selection.id) : undefined;
  const selectedStamp = selection.type === 'stamp' ? state.stamps.find((s) => s.id === selection.id) : undefined;
  const selectedDeck = selection.type === 'deck' ? state.decks.find((d) => d.id === selection.id) : undefined;
  const selectedAnnotation =
    selection.type === 'annotation' ? (state.annotations || []).find((a) => a.id === selection.id) : undefined;

  const activeShell = useMemo(() => {
    if (selectedRoom) {
      const byRoom = closedShells.find((s) => s.roomIds.includes(selectedRoom.id));
      if (byRoom) return byRoom;
    }
    if (selectedWall) {
      const byWall = shells.find((s) => s.componentWallIds.includes(selectedWall.id));
      if (byWall) return byWall;
    }
    if (selectedShellId) {
      const byId = closedShells.find((s) => s.id === selectedShellId);
      if (byId) return byId;
    }
    return closedShells[0] ?? shells[0] ?? shell;
  }, [selectedRoom, selectedWall, selectedShellId, closedShells, shells, shell]);

  const platform = useMemo(
    () => (activeShell && activeShell.status !== 'empty' ? resolveShellPlatformSpec(activeShell, state) : state.floorPlatform ?? DEFAULT_FLOOR_PLATFORM),
    [activeShell, state]
  );

  const updatePlatform = (patch: Partial<typeof DEFAULT_FLOOR_PLATFORM>) => {
    const nextPlatform = { ...platform, ...patch };
    if (!activeShell || activeShell.status === 'empty' || activeShell.componentNodeIds.length === 0) {
      onChange({
        ...state,
        floorPlatform: nextPlatform,
      });
      return;
    }
    const activeNodes = new Set(activeShell.componentNodeIds);
    const validShellNodeSets = shells.map((s) => new Set(s.componentNodeIds));
    const existing = (state.floorPlatformAssemblies ?? []).filter((entry) => {
      // Remove the entry for the currently edited shell (we replace it below)
      if (entry.id === activeShell.id || entry.anchorNodeIds.some((nid) => activeNodes.has(nid))) {
        return false;
      }
      // Prune orphaned entries whose walls have been completely deleted
      return validShellNodeSets.some((ns) => entry.anchorNodeIds.some((nid) => ns.has(nid)));
    });
    const anchorNodeIds = activeShell.nodeIds.length > 0 ? activeShell.nodeIds : activeShell.componentNodeIds;
    onChange({
      ...state,
      floorPlatformAssemblies: [
        ...existing,
        {
          id: activeShell.id,
          anchorNodeIds,
          platform: nextPlatform,
        },
      ],
    });
  };

  const totalWallLengthLf = useMemo(() => {
    return state.walls.reduce((sum, w) => {
      const g = getWallGeometry(w, nodeMap);
      return sum + (g ? g.length : 0);
    }, 0);
  }, [state.walls, nodeMap]);

  const totalNetRoomAreaSf = useMemo(() => {
    return state.rooms.reduce((sum, room) => {
      const thicknesses = (room.wallIds || []).map((wid) => {
        const w = state.walls.find((wall) => wall.id === wid);
        return w ? getWallThickness(w) : state.settings.defaultWallThickness || 0.375;
      });
      const netPoly = getNetInteriorPolygon(room.points, thicknesses);
      return sum + Math.abs(calculateSignedPolygonArea(netPoly));
    }, 0);
  }, [state.rooms, state.walls, state.settings.defaultWallThickness]);

  const electricalCount = useMemo(
    () =>
      state.stamps.filter(
        (s) =>
          s.type.startsWith('switch_') ||
          s.type === 'electrical_panel' ||
          s.type.startsWith('outlet_') ||
          s.type.startsWith('light_') ||
          s.type.startsWith('fan_') ||
          s.type === 'alarm_smoke_co'
      ).length,
    [state.stamps]
  );

  const plumbingCount = useMemo(
    () => state.stamps.filter((s) => s.type.startsWith('plumbing_')).length,
    [state.stamps]
  );

  const handleWallPresetChange = (wallId: string, wallType: Exclude<WallType, 'foundation_wall'>) => {
    const updatedWalls = state.walls.map((w) => {
      if (w.id !== wallId) return w;
      if (wallType === 'exterior_2x6') {
        return {
          ...w,
          wallType,
          thickness: 6.5 / 12,
          customStudSpacing: 16 as const,
          finishExterior: w.finishExterior && w.finishExterior !== 'none' ? w.finishExterior : ('vinyl_siding' as const),
          insulationType: 'mineral_wool_batt_r22',
        };
      }
      if (wallType === 'plumbing_2x6' || wallType === 'bearing_2x6') {
        return {
          ...w,
          wallType,
          thickness: 6.5 / 12,
          finishExterior: 'none' as const,
        };
      }
      if (wallType === 'garage_separation') {
        return {
          ...w,
          wallType,
          thickness: 6.5 / 12,
          finishExterior: 'none' as const,
          insulationType: 'mineral_wool_batt_r22',
        };
      }
      return {
        ...w,
        wallType,
        thickness: 4.5 / 12,
        finishExterior: 'none' as const,
        insulationType: 'none',
      };
    });
    onChange({ ...state, walls: updatedWalls });
  };

  const renderWallCard = () => {
    if (!selectedWall) return null;
    const geom = getWallGeometry(selectedWall, nodeMap);
    const effectiveType: Exclude<WallType, 'foundation_wall'> =
      selectedWall.wallType === 'foundation_wall' ? 'interior_2x4' : selectedWall.wallType;
    const claddingLabel = CLADDING_LABELS[selectedWall.finishExterior || 'none'] || 'None';
    const insKey = selectedWall.insulationType ?? (effectiveType === 'exterior_2x6' ? 'mineral_wool_batt_r22' : 'none');
    const insLabel = INSULATION_LABELS[insKey] || insKey;
    const isFoam = insKey.includes('foam') || insKey.includes('cell');

    return (
      <details
        open
        className="rounded-xl border border-slate-700 border-l-4 border-l-sky-400 bg-slate-900/70"
      >
        <summary className="cursor-pointer p-2.5 flex items-start justify-between gap-2">
          <div>
            <div className="font-semibold text-slate-100">Wall Assembly</div>
            <div className="text-[11px] text-slate-400">
              {fmtSection(getWallThickness(selectedWall), metric)} · {fmtLen(selectedWall.height, metric)} H ·{' '}
              {claddingLabel} · {insLabel}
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
              value={effectiveType}
              onChange={(e) =>
                handleWallPresetChange(selectedWall.id, e.target.value as Exclude<WallType, 'foundation_wall'>)
              }
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              {(Object.keys(WALL_TYPE_LABELS) as Array<Exclude<WallType, 'foundation_wall'>>).map((key) => (
                <option key={key} value={key}>
                  {WALL_TYPE_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Length (centerline)
              </label>
              <input
                key={selectedWall.id + '-' + geom?.length}
                aria-label="Wall centerline length"
                defaultValue={
                  geom
                    ? String(Number((metric ? geom.length * 0.3048 : geom.length).toFixed(6)))
                    : ''
                }
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                onBlur={(e) => {
                  const n = parseDimension(e.target.value, metric);
                  if (n !== null && geom && Math.abs(n - geom.length) < 1e-6) return;
                  try {
                    if (n === null) throw Error('Enter a positive dimension.');
                    onChange(resizeWallSegment(state, selectedWall.id, n));
                  } catch (err) {
                    e.target.value = geom
                      ? String(Number((metric ? geom.length * 0.3048 : geom.length).toFixed(6)))
                      : '';
                    alert(err instanceof Error ? err.message : String(err));
                  }
                }}
              />
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Wall Height (ft)
              </label>
              <input
                type="number"
                aria-label="Wall height"
                step="0.5"
                min="6"
                max="24"
                value={selectedWall.height}
                onChange={(e) => {
                  const height = parseFloat(e.target.value) || 8;
                  onChange({
                    ...state,
                    walls: state.walls.map((w) => (w.id === selectedWall.id ? { ...w, height } : w)),
                  });
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Stud Length
            </label>
            {(() => {
              const autoResolved = resolveStudLengthSpec(selectedWall.height);
              const rawOverride = selectedWall.studLengthOverride;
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
                        val === '' ? undefined : val === '__custom__' ? (isCustom ? rawOverride : `${Math.max(12, Math.round(selectedWall.height * 12 - 4.5))}" Custom`) : val;
                      onChange({
                        ...state,
                        walls: state.walls.map((w) =>
                          w.id === selectedWall.id ? { ...w, studLengthOverride } : w
                        ),
                      });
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
                        onChange({
                          ...state,
                          walls: state.walls.map((w) =>
                            w.id === selectedWall.id ? { ...w, studLengthOverride } : w
                          ),
                        });
                      }}
                      placeholder={'e.g. 112" Cut'}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                    />
                  )}
                </div>
              );
            })()}
          </div>

          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Exterior Cladding
            </label>
            <select
              aria-label="Exterior cladding"
              value={selectedWall.finishExterior || 'none'}
              onChange={(e) => {
                const finishExterior = e.target.value as NonNullable<typeof selectedWall.finishExterior>;
                onChange({
                  ...state,
                  walls: state.walls.map((w) => (w.id === selectedWall.id ? { ...w, finishExterior } : w)),
                });
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              <option value="vinyl_siding">Vinyl / Lap Siding</option>
              <option value="brick_veneer">Brick / Stone Veneer</option>
              <option value="fiber_cement">Fiber Cement Siding</option>
              <option value="stucco">Cement Stucco</option>
              <option value="none">None (Interior)</option>
            </select>
          </div>

          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Cavity Insulation
            </label>
            <select
              aria-label="Cavity insulation"
              value={insKey}
              onChange={(e) => {
                const insulationType = e.target.value;
                onChange({
                  ...state,
                  walls: state.walls.map((w) => (w.id === selectedWall.id ? { ...w, insulationType } : w)),
                });
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              <option value="mineral_wool_batt_r22">R-22 Cavity Batt (Standard)</option>
              <option value="fiberglass_batt_r20">Fiberglass Batt R-20</option>
              <option value="closed_cell_foam_wall_r22">Closed-Cell Spray Foam R-22</option>
              <option value="open_cell_foam">Open-Cell Spray Foam</option>
              <option value="sound_batt">Acoustic Sound Batt</option>
              <option value="none">Uninsulated</option>
            </select>
          </div>

          {isFoam && (
            <div>
              <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                <span className="uppercase font-bold">Spray Foam Depth</span>
                <span className="font-mono text-sky-400">
                  {(selectedWall.insulationDepthInches ?? (insKey.includes('open') ? 3.5 : 3.67)).toFixed(2)}"
                </span>
              </div>
              <input
                type="range"
                min="0.5"
                max="12"
                step="0.25"
                value={selectedWall.insulationDepthInches ?? (insKey.includes('open') ? 3.5 : 3.67)}
                onChange={(e) => {
                  const insulationDepthInches = parseFloat(e.target.value);
                  onChange({
                    ...state,
                    walls: state.walls.map((w) =>
                      w.id === selectedWall.id ? { ...w, insulationDepthInches } : w
                    ),
                  });
                }}
                className="w-full accent-sky-500 cursor-pointer"
              />
            </div>
          )}

          <label className="flex items-center gap-2 cursor-pointer text-slate-300 text-xs">
            <input
              type="checkbox"
              checked={Boolean(selectedWall.soundInsulated)}
              onChange={(e) => {
                onChange({
                  ...state,
                  walls: state.walls.map((w) =>
                    w.id === selectedWall.id ? { ...w, soundInsulated: e.target.checked } : w
                  ),
                });
              }}
              className="rounded bg-slate-950 border-slate-700 text-sky-500"
            />
            <span>Acoustic Sound Batt</span>
          </label>

          <details className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
            <summary className="cursor-pointer text-[11px] font-semibold text-slate-300">
              Advanced Framing & Thickness
            </summary>
            <div className="mt-2 space-y-2">
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Stud Spacing (O.C.)
                </label>
                <select
                  value={selectedWall.customStudSpacing ?? 16}
                  onChange={(e) => {
                    const customStudSpacing = Number(e.target.value) as 16 | 24;
                    onChange({
                      ...state,
                      walls: state.walls.map((w) =>
                        w.id === selectedWall.id ? { ...w, customStudSpacing } : w
                      ),
                    });
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
                >
                  <option value={16}>16" O.C. (Standard)</option>
                  <option value={24}>24" O.C.</option>
                </select>
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                  <span className="uppercase font-bold">Assembly Thickness</span>
                  <span className="font-mono text-sky-400">
                    {fmtSection(getWallThickness(selectedWall), metric)}
                  </span>
                </div>
                <div className="flex gap-1">
                  {[
                    { label: '4.5" (2x4)', val: 4.5 / 12 },
                    { label: '6.5" (2x6)', val: 6.5 / 12 },
                    { label: '8"', val: 8 / 12 },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...state,
                          walls: state.walls.map((w) =>
                            w.id === selectedWall.id ? { ...w, thickness: p.val } : w
                          ),
                        })
                      }
                      className="flex-1 py-1 rounded text-[10px] font-mono border border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-500 cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </details>

          <div className="flex justify-end pt-1 border-t border-slate-800">
            <button
              type="button"
              onClick={onDelete}
              className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Delete Wall
            </button>
          </div>
        </div>
      </details>
    );
  };

  const renderRoomCard = () => {
    if (!selectedRoom) return null;
    const wallThicknesses = (selectedRoom.wallIds || []).map((wid) => {
      const w = state.walls.find((wall) => wall.id === wid);
      return w ? getWallThickness(w) : state.settings.defaultWallThickness || 0.375;
    });
    const netPolygon = getNetInteriorPolygon(selectedRoom.points, wallThicknesses);
    const netArea = Math.abs(calculateSignedPolygonArea(netPolygon));
    const netPerimeter = calculatePolygonPerimeter(netPolygon);

    const doorDeductionLf = state.apertures
      .filter(
        (ap) =>
          selectedRoom.wallIds.includes(ap.wallId) &&
          (ap.type.startsWith('door_') || ap.type === 'cased_opening')
      )
      .reduce((sum, ap) => sum + ap.width, 0);
    const netBaseboardLf = Math.max(0, netPerimeter - doorDeductionLf);

    return (
      <details
        open
        className="rounded-xl border border-slate-700 border-l-4 border-l-emerald-400 bg-slate-900/70"
      >
        <summary className="cursor-pointer p-2.5 flex items-start justify-between gap-2">
          <div>
            <div className="font-semibold text-slate-100">{selectedRoom.name || 'Room'}</div>
            <div className="text-[11px] text-slate-400">
              {fmtArea(netArea, metric)} · {FLOOR_FINISH_LABELS[selectedRoom.floorFinish] || selectedRoom.floorFinish} ·{' '}
              {selectedRoom.ceilingDrywallType === 'drywall_58' ? '5/8" Type X' : '1/2"'} Ceiling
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
              Room Name
            </label>
            <input
              type="text"
              value={selectedRoom.name}
              onChange={(e) => {
                const name = e.target.value;
                onChange({
                  ...state,
                  rooms: state.rooms.map((r) => (r.id === selectedRoom.id ? { ...r, name } : r)),
                });
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
            />
          </div>

          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Finish Flooring
            </label>
            <select
              aria-label="Finish flooring"
              value={selectedRoom.floorFinish}
              onChange={(e) => {
                const floorFinish = e.target.value as FloorFinish;
                onChange({
                  ...state,
                  rooms: state.rooms.map((r) => (r.id === selectedRoom.id ? { ...r, floorFinish } : r)),
                });
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              {(Object.keys(FLOOR_FINISH_LABELS) as FloorFinish[]).map((key) => (
                <option key={key} value={key}>
                  {FLOOR_FINISH_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Ceiling Drywall
              </label>
              <select
                aria-label="Ceiling drywall"
                value={selectedRoom.ceilingDrywallType ?? 'drywall_12'}
                onChange={(e) => {
                  const ceilingDrywallType = e.target.value as 'drywall_12' | 'drywall_58';
                  onChange({
                    ...state,
                    rooms: state.rooms.map((r) =>
                      r.id === selectedRoom.id ? { ...r, ceilingDrywallType } : r
                    ),
                  });
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
              >
                <option value="drywall_12">1/2" Standard</option>
                <option value="drywall_58">5/8" Type X</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Ceiling Type
              </label>
              <select
                aria-label="Ceiling type"
                value={selectedRoom.ceilingType ?? 'flat'}
                onChange={(e) => {
                  const ceilingType = e.target.value as CeilingType;
                  onChange({
                    ...state,
                    rooms: state.rooms.map((r) =>
                      r.id === selectedRoom.id ? { ...r, ceilingType } : r
                    ),
                  });
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
              >
                <option value="flat">Flat</option>
                <option value="vaulted">Vaulted</option>
                <option value="tray">Tray</option>
                <option value="coffered">Coffered</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-2 cursor-pointer text-slate-300 text-xs">
              <input
                type="checkbox"
                checked={selectedRoom.includeCeilingDrywall !== false}
                onChange={(e) =>
                  onChange({
                    ...state,
                    rooms: state.rooms.map((r) =>
                      r.id === selectedRoom.id ? { ...r, includeCeilingDrywall: e.target.checked } : r
                    ),
                  })
                }
                className="rounded bg-slate-950 border-slate-700 text-emerald-500"
              />
              <span>Include Ceiling Drywall</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-slate-300 text-xs">
              <input
                type="checkbox"
                checked={Boolean(selectedRoom.includeResilientChannel)}
                onChange={(e) =>
                  onChange({
                    ...state,
                    rooms: state.rooms.map((r) =>
                      r.id === selectedRoom.id
                        ? { ...r, includeResilientChannel: e.target.checked }
                        : r
                    ),
                  })
                }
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

  const renderApertureCard = () => {
    if (!selectedAperture) return null;
    const isWindow = selectedAperture.type.startsWith('window_');
    return (
      <details
        open
        className="rounded-xl border border-slate-700 border-l-4 border-l-teal-400 bg-slate-900/70"
      >
        <summary className="cursor-pointer p-2.5 flex items-start justify-between gap-2">
          <div>
            <div className="font-semibold text-slate-100">
              {isWindow ? 'Window' : 'Door / Opening'}
            </div>
            <div className="text-[11px] text-slate-400">
              {fmtSection(selectedAperture.width, metric)} W × {fmtSection(selectedAperture.height, metric)} H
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
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Width (in)
              </label>
              <input
                type="number"
                step="1"
                min="12"
                max="240"
                value={Math.round(selectedAperture.width * 12)}
                onChange={(e) => {
                  const width = (parseFloat(e.target.value) || 36) / 12;
                  onChange({
                    ...state,
                    apertures: state.apertures.map((a) =>
                      a.id === selectedAperture.id ? { ...a, width } : a
                    ),
                  });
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
                step="1"
                min="12"
                max="144"
                value={Math.round(selectedAperture.height * 12)}
                onChange={(e) => {
                  const height = (parseFloat(e.target.value) || 80) / 12;
                  onChange({
                    ...state,
                    apertures: state.apertures.map((a) =>
                      a.id === selectedAperture.id ? { ...a, height } : a
                    ),
                  });
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Exterior Trim Specification
            </label>
            <select
              aria-label="Exterior trim specification"
              value={selectedAperture.exteriorTrim ?? 'fin'}
              onChange={(e) => {
                const exteriorTrim = e.target.value as NonNullable<typeof selectedAperture.exteriorTrim>;
                onChange({
                  ...state,
                  apertures: state.apertures.map((a) =>
                    a.id === selectedAperture.id ? { ...a, exteriorTrim } : a
                  ),
                });
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              <option value="fin">Standard Nailing Fin</option>
              <option value="brickmold">Exterior Brickmold</option>
              <option value="capping">Aluminum Capping</option>
              <option value="brickmold_subsill">Brickmold + Subsill</option>
            </select>
          </div>

          <div className="flex justify-end pt-1 border-t border-slate-800">
            <button
              type="button"
              onClick={onDelete}
              className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Delete Opening
            </button>
          </div>
        </div>
      </details>
    );
  };

  const renderGenericSelectionCard = () => {
    if (selectedStamp) {
      return (
        <details
          open
          className="rounded-xl border border-slate-700 border-l-4 border-l-violet-400 bg-slate-900/70"
        >
          <summary className="cursor-pointer p-2.5 flex items-start justify-between gap-2">
            <div>
              <div className="font-semibold text-slate-100">Fixture / Structural Element</div>
              <div className="text-[11px] text-slate-400">{selectedStamp.type.replace(/_/g, ' ')}</div>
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
            {selectedStamp.type === 'beam_segment' && (
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Beam Length (ft)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  value={selectedStamp.length ?? 12}
                  onChange={(e) => {
                    const length = parseFloat(e.target.value) || 12;
                    onChange({
                      ...state,
                      stamps: state.stamps.map((s) => (s.id === selectedStamp.id ? { ...s, length } : s)),
                    });
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                />
              </div>
            )}
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Label</label>
              <input
                type="text"
                value={selectedStamp.label ?? ''}
                onChange={(e) => {
                  const label = e.target.value;
                  onChange({
                    ...state,
                    stamps: state.stamps.map((s) => (s.id === selectedStamp.id ? { ...s, label } : s)),
                  });
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
              />
            </div>
            <div className="flex justify-end pt-1 border-t border-slate-800">
              <button
                type="button"
                onClick={onDelete}
                className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Delete Element
              </button>
            </div>
          </div>
        </details>
      );
    }

    if (selectedDeck) {
      return (
        <details
          open
          className="rounded-xl border border-slate-700 border-l-4 border-l-amber-400 bg-slate-900/70"
        >
          <summary className="cursor-pointer p-2.5 flex items-start justify-between gap-2">
            <div>
              <div className="font-semibold text-slate-100">{selectedDeck.name}</div>
              <div className="text-[11px] text-slate-400">{fmtArea(selectedDeck.area, metric)}</div>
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
          <div className="px-2.5 pb-3 space-y-2 border-t border-slate-800 pt-2.5">
            <p className="text-[11px] text-slate-400">
              Drag deck on canvas to reposition. Ledger length: {fmtLen(selectedDeck.ledgerLengthLf ?? 0, metric)}.
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onDelete}
                className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Delete Deck
              </button>
            </div>
          </div>
        </details>
      );
    }

    if (selectedAnnotation) {
      return (
        <details
          open
          className="rounded-xl border border-slate-700 border-l-4 border-l-slate-400 bg-slate-900/70"
        >
          <summary className="cursor-pointer p-2.5 font-semibold text-slate-100">Plan Note</summary>
          <div className="px-2.5 pb-3 space-y-2 border-t border-slate-800 pt-2.5">
            <input
              type="text"
              value={selectedAnnotation.text}
              onChange={(e) =>
                onChange({
                  ...state,
                  annotations: (state.annotations || []).map((a) =>
                    a.id === selectedAnnotation.id ? { ...a, text: e.target.value } : a
                  ),
                })
              }
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onDelete}
                className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Delete Note
              </button>
            </div>
          </div>
        </details>
      );
    }

    return null;
  };

  return (
    <aside
      aria-label="Floor workspace inspector"
      className="w-80 shrink-0 bg-slate-900 border-l border-slate-800 flex flex-col h-full text-xs text-slate-200 select-none"
    >
      <div className="px-3 py-2.5 border-b border-slate-800 bg-slate-950/70">
        <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
          Floor Workspace
        </div>
        <div role="tablist" aria-label="Floor inspector views" className="grid grid-cols-3 gap-1 mt-2">
          {(['Construction', 'Geometry', 'Quantities'] as const).map((view) => (
            <button
              key={view}
              type="button"
              role="tab"
              aria-selected={tab === view}
              onClick={() => setTab(view)}
              className={`py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                tab === view
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
              }`}
            >
              {view}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {tab === 'Construction' && (
          <>
            {/* Contextual Floor Platform Card — revealed once a closed exterior shell or room exists (or via Geometry pre-config link) */}
            {(hasClosedShellOrRoom || showPlatformBeforeClose) && (
            <details
              open={!selectedWall && !selectedAperture && !selectedStamp}
              className="rounded-xl border border-slate-700 border-l-4 border-l-amber-400 bg-slate-900/70"
            >
              <summary className="cursor-pointer p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-100">Floor Platform</span>
                  {activeShell && activeShell.status === 'closed' && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 truncate max-w-[165px]">
                      {activeShell.label}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400">
                  {platform.system === 'slab_on_grade'
                    ? 'Slab-on-Grade (Foundation-owned — Joists Excluded)'
                    : `${PLATFORM_LABELS[platform.system]} @ ${platform.joistSpacingInches ?? 16}" O.C. · ${SUBFLOOR_LABELS[platform.subfloor ?? 'osb_34_tg']}`}
                </div>
              </summary>
              <div className="px-2.5 pb-3 space-y-2.5 border-t border-slate-800 pt-2.5">
                {closedShells.length > 1 && !selectedRoom && !selectedWall && (
                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                      Target Assembly ({closedShells.length} independent)
                    </label>
                    <select
                      aria-label="Target floor assembly"
                      value={activeShell?.id ?? ''}
                      onChange={(e) => setSelectedShellId(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                    >
                      {closedShells.map((s, idx) => (
                        <option key={s.id} value={s.id}>
                          Assembly {idx + 1}: {s.label} ({fmtArea(s.grossFootprintAreaSf, metric)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {closedShells.length > 1 && (selectedRoom || selectedWall) && activeShell && (
                  <div className="text-[11px] text-amber-200/90 bg-slate-950/70 border border-slate-800 rounded-lg px-2 py-1.5 flex justify-between">
                    <span className="text-slate-400">Editing Assembly</span>
                    <span className="font-semibold truncate max-w-[160px]">{activeShell.label}</span>
                  </div>
                )}
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Framing System
                  </label>
                  <select
                    aria-label="Framing system"
                    value={platform.system}
                    onChange={(e) => updatePlatform({ system: e.target.value as FloorPlatformSystem })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                  >
                    <option value="2x10_spf">2x10 SPF (Default)</option>
                    <option value="2x12_spf">2x12 SPF</option>
                    <option value="i_joist">Engineered I-Joist</option>
                    <option value="floor_truss">Floor Truss</option>
                    <option value="slab_on_grade">Slab-on-Grade (Foundation-owned)</option>
                  </select>
                </div>

                {platform.system === 'slab_on_grade' ? (
                  <p className="text-[11px] text-amber-300/90 bg-amber-950/30 border border-amber-500/30 rounded-lg p-2">
                    Wood floor joists and subfloor are explicitly excluded on this level; slab concrete is owned by the Foundation workspace.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                        Spacing
                      </label>
                      <select
                        aria-label="Joist spacing"
                        value={platform.joistSpacingInches ?? 16}
                        onChange={(e) =>
                          updatePlatform({ joistSpacingInches: Number(e.target.value) as FloorJoistSpacing })
                        }
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                      >
                        <option value={12}>12" O.C.</option>
                        <option value={16}>16" O.C.</option>
                        <option value={19.2}>19.2" O.C.</option>
                        <option value={24}>24" O.C.</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                        Subfloor
                      </label>
                      <select
                        aria-label="Subfloor material"
                        value={platform.subfloor ?? 'osb_34_tg'}
                        onChange={(e) =>
                          updatePlatform({ subfloor: e.target.value as FloorSubfloorMaterial })
                        }
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                      >
                        <option value="osb_34_tg">3/4" T&amp;G OSB (Default)</option>
                        <option value="osb_58_tg">5/8" T&amp;G OSB</option>
                        <option value="plywood_34_tg">3/4" T&amp;G Plywood</option>
                        <option value="plywood_58_tg">5/8" T&amp;G Plywood</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </details>
            )}

            {renderWallCard()}
            {renderRoomCard()}
            {renderApertureCard()}
            {renderGenericSelectionCard()}

            {selection.type === 'none' && (
              <p className="text-[11px] text-slate-400 px-1">
                {hasClosedShellOrRoom
                  ? 'Select a wall, room, window/door, or fixture on the canvas to edit its construction specifications.'
                  : 'Trace a closed exterior shell or room to configure Floor Platform, or select a wall/fixture to edit.'}
              </p>
            )}
          </>
        )}

        {tab === 'Geometry' && (
          <>
            <div className="rounded-xl border border-slate-700 border-l-4 border-l-cyan-400 bg-slate-950/60 p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-100">
                  {closedShells.length > 1 ? `Closed Exterior Shells (${closedShells.length})` : 'Closed Exterior Shell'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    closedShells.length > 0
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {closedShells.length > 0 ? 'closed' : shell.status}
                </span>
              </div>
              {closedShells.length === 1 ? (
                <div className="space-y-1 text-[11px] text-slate-300">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Exterior Perimeter</span>
                    <span className="font-mono">{fmtLen(closedShells[0].exteriorPerimeterLf, metric)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Gross Footprint</span>
                    <span className="font-mono">{fmtArea(closedShells[0].grossFootprintAreaSf, metric)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Shell Walls</span>
                    <span className="font-mono">{closedShells[0].wallIds.length}</span>
                  </div>
                </div>
              ) : closedShells.length > 1 ? (
                <div className="space-y-2 text-[11px] text-slate-300">
                  {closedShells.map((s, idx) => {
                    const spec = resolveShellPlatformSpec(s, state);
                    return (
                      <div key={s.id} className="rounded-lg bg-slate-900/80 border border-slate-800 p-2 space-y-0.5">
                        <div className="flex items-center justify-between font-semibold text-slate-100">
                          <span className="truncate">{idx + 1}. {s.label}</span>
                          <span className="text-[10px] text-amber-300 font-normal">
                            {spec.system === 'slab_on_grade' ? 'Slab-on-Grade' : PLATFORM_LABELS[spec.system].replace(' (Default)', '')}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>Footprint</span>
                          <span className="font-mono text-slate-200">{fmtArea(s.grossFootprintAreaSf, metric)}</span>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>Perimeter</span>
                          <span className="font-mono text-slate-200">{fmtLen(s.exteriorPerimeterLf, metric)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-[11px] text-slate-400">
                    Trace a closed exterior wall loop to establish the Floor exterior shell footprint.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPlatformBeforeClose(true);
                      setTab('Construction');
                    }}
                    className="text-[11px] text-sky-400 hover:text-sky-300 underline cursor-pointer"
                  >
                    Configure Floor Platform before closing shell
                  </button>
                </div>
              )}
            </div>

            {state.underlay && (
              <div className="rounded-xl border border-slate-700 bg-slate-950/60 p-3 space-y-2">
                <div className="font-semibold text-slate-100">Blueprint Underlay</div>
                <button
                  type="button"
                  onClick={() => onToolChange?.('calibrate_scale')}
                  className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-semibold cursor-pointer"
                >
                  Re-Calibrate Scale
                </button>
              </div>
            )}
          </>
        )}

        {tab === 'Quantities' && (
          <FloorQuantitiesPanel
            result={measurementResult}
            metric={metric}
            wallCount={state.walls.length}
            totalWallLengthLf={totalWallLengthLf}
            roomCount={state.rooms.length}
            totalNetRoomAreaSf={totalNetRoomAreaSf}
            platformLabel={(() => {
              if (closedShells.length <= 1) {
                return platform.system === 'slab_on_grade' ? 'Excluded (Foundation)' : platform.system;
              }
              const systems = new Set(closedShells.map((s) => resolveShellPlatformSpec(s, state).system));
              if (systems.size === 1) {
                const only = Array.from(systems)[0];
                return only === 'slab_on_grade' ? 'Excluded (Foundation)' : only;
              }
              return `Mixed (${closedShells.length} assemblies)`;
            })()}
            apertureCount={state.apertures.length}
            electricalCount={electricalCount}
            plumbingCount={plumbingCount}
          />
        )}
      </div>
    </aside>
  );
};
