import React, { useMemo, useState } from 'react';
import {
  ActiveTool,
  DEFAULT_FLOOR_PLATFORM,
  FloorPlatformSpec,
  FloorPlatformSystem,
  FloorplanState,
  SelectionState,
} from '../types';
import {
  calculateSignedPolygonArea,
  classifyWalls,
  getNetInteriorPolygon,
  getWallGeometry,
  getWallThickness,
} from '../engine/cadMath';
import { measureFloor } from '../engine/measurements/floor/measureFloor';
import {
  resolveShellPlatformSpec,
  type FloorExteriorShell,
} from '../engine/measurements/floorShell';
import type { FloorQuantityScope } from '../engine/measurements/floor/floorMeasurementTypes';
import { FloorQuantitiesPanel } from './floor/FloorQuantitiesPanel';
import { FloorAssembliesOverviewCard } from './floor/FloorAssembliesOverviewCard';
import { FloorPlatformCard } from './floor/FloorPlatformCard';
import { FloorWallCard } from './floor/FloorWallCard';
import { FloorRoomCard } from './floor/FloorRoomCard';
import { Trash2, X } from 'lucide-react';

type FloorInspectorTab = 'Construction' | 'Geometry' | 'Quantities';

interface FloorInspectorProps {
  workspaceId: string;
  state: FloorplanState;
  onChange: (newState: FloorplanState) => void;
  selection: SelectionState;
  onSelect?: (selection: SelectionState) => void;
  onCloseSelection: () => void;
  onDelete: () => void;
  onToolChange?: (tool: ActiveTool) => void;
}

const PLATFORM_SHORT: Record<FloorPlatformSystem, string> = {
  '2x10_spf': '2x10 SPF',
  '2x12_spf': '2x12 SPF',
  i_joist: 'Engineered I-Joist',
  floor_truss: 'Floor Truss',
  slab_on_grade: 'Slab-on-Grade',
};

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
  onSelect,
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

  // Partition single or multi-selection ('multiple') into typed entity buckets
  const {
    selectedWalls,
    selectedRooms,
    selectedNodeIds,
    selectedAperture,
    selectedStamp,
    selectedDeck,
    selectedAnnotation,
    selectedElementIds,
    owningShellsInSelection,
  } = useMemo(() => {
    const ids = new Set<string>(
      selection.type === 'none'
        ? []
        : selection.ids && selection.ids.length > 0
        ? selection.ids
        : selection.id
        ? [selection.id]
        : []
    );

    const walls =
      selection.type === 'wall'
        ? state.walls.filter((w) => w.id === selection.id)
        : selection.type === 'multiple'
        ? state.walls.filter((w) => ids.has(w.id))
        : [];

    const rooms =
      selection.type === 'room'
        ? state.rooms.filter((r) => r.id === selection.id)
        : selection.type === 'multiple'
        ? state.rooms.filter((r) => ids.has(r.id))
        : [];

    const nodes =
      selection.type === 'node' && selection.id
        ? [selection.id]
        : selection.type === 'multiple'
        ? state.nodes.filter((n) => ids.has(n.id)).map((n) => n.id)
        : [];

    const aperture =
      selection.type === 'aperture'
        ? state.apertures.find((a) => a.id === selection.id)
        : undefined;
    const stamp =
      selection.type === 'stamp'
        ? state.stamps.find((s) => s.id === selection.id)
        : undefined;
    const deck =
      selection.type === 'deck'
        ? state.decks.find((d) => d.id === selection.id)
        : undefined;
    const annotation =
      selection.type === 'annotation'
        ? (state.annotations || []).find((a) => a.id === selection.id)
        : undefined;

    const wallIdSet = new Set(walls.map((w) => w.id));
    const roomIdSet = new Set(rooms.map((r) => r.id));

    const owningShells = closedShells.filter(
      (s) =>
        s.roomIds.some((rid) => roomIdSet.has(rid)) ||
        (selection.type === 'multiple' && s.wallIds.some((wid) => wallIdSet.has(wid)))
    );

    return {
      selectedWalls: walls,
      selectedRooms: rooms,
      selectedNodeIds: nodes,
      selectedAperture: aperture,
      selectedStamp: stamp,
      selectedDeck: deck,
      selectedAnnotation: annotation,
      selectedElementIds: Array.from(ids),
      owningShellsInSelection: owningShells,
    };
  }, [selection, state, closedShells]);

  // Active target shell for FloorPlatformCard
  const activeShell: FloorExteriorShell | null = useMemo(() => {
    if (owningShellsInSelection.length === 1) {
      return owningShellsInSelection[0];
    }
    if (owningShellsInSelection.length >= 2) {
      return (
        owningShellsInSelection.find((s) => s.id === selectedShellId) ??
        owningShellsInSelection[0]
      );
    }
    if (selectedShellId) {
      const byId = closedShells.find((s) => s.id === selectedShellId);
      if (byId) return byId;
    }
    return closedShells[0] ?? shells[0] ?? null;
  }, [owningShellsInSelection, selectedShellId, closedShells, shells]);

  const platform = useMemo(
    () =>
      activeShell && activeShell.status !== 'empty'
        ? resolveShellPlatformSpec(activeShell, state)
        : state.floorPlatform ?? DEFAULT_FLOOR_PLATFORM,
    [activeShell, state]
  );

  const upsertAssemblyEntry = (
    targetShell: FloorExteriorShell,
    patch: { platform?: Partial<FloorPlatformSpec>; name?: string }
  ) => {
    const currentPlatform = resolveShellPlatformSpec(targetShell, state);
    const nextPlatform = patch.platform ? { ...currentPlatform, ...patch.platform } : currentPlatform;
    const activeNodes = new Set(targetShell.componentNodeIds);
    const validShellNodeSets = shells.map((s) => new Set(s.componentNodeIds));

    const prevEntry = (state.floorPlatformAssemblies ?? []).find(
      (entry) => entry.id === targetShell.id || entry.anchorNodeIds.some((nid) => activeNodes.has(nid))
    );
    const nextName = patch.name !== undefined ? patch.name : prevEntry?.name;

    const remaining = (state.floorPlatformAssemblies ?? []).filter((entry) => {
      if (entry.id === targetShell.id || entry.anchorNodeIds.some((nid) => activeNodes.has(nid))) {
        return false;
      }
      return validShellNodeSets.some((ns) => entry.anchorNodeIds.some((nid) => ns.has(nid)));
    });
    const anchorNodeIds =
      targetShell.nodeIds.length > 0 ? targetShell.nodeIds : targetShell.componentNodeIds;
    onChange({
      ...state,
      floorPlatformAssemblies: [
        ...remaining,
        {
          id: targetShell.id,
          ...(nextName !== undefined ? { name: nextName } : {}),
          anchorNodeIds,
          platform: nextPlatform,
        },
      ],
    });
  };

  const updatePlatform = (patch: Partial<FloorPlatformSpec>) => {
    if (!activeShell || activeShell.status === 'empty' || activeShell.componentNodeIds.length === 0) {
      onChange({
        ...state,
        floorPlatform: { ...platform, ...patch },
      });
      return;
    }
    upsertAssemblyEntry(activeShell, { platform: patch });
  };

  const renameActiveAssembly = (name: string) => {
    if (!activeShell || activeShell.status !== 'closed') return;
    upsertAssemblyEntry(activeShell, { name });
  };

  const handleSelectAssembly = (target: FloorExteriorShell) => {
    setSelectedShellId(target.id);
    if (!onSelect) return;
    const ids = Array.from(
      new Set([...target.roomIds, ...target.componentWallIds, ...target.componentNodeIds])
    );
    if (ids.length > 0) {
      onSelect({ type: 'multiple', ids });
    }
  };

  // Live selection scope for FloorQuantitiesPanel
  const selectionScope: Extract<FloorQuantityScope, { kind: 'selection' }> | null = useMemo(() => {
    if (selection.type === 'none' || selectedElementIds.length === 0) return null;

    const includeOwningShellPlatform =
      selectedRooms.length > 0 ||
      (selection.type === 'multiple' && owningShellsInSelection.length > 0);

    let label = 'Selected Entities';
    if (selection.type === 'wall' && selectedWalls.length === 1) {
      label = '1 Wall';
    } else if (selection.type === 'room' && selectedRooms.length === 1) {
      label = selectedRooms[0].name;
    } else if (selection.type === 'multiple') {
      if (owningShellsInSelection.length === 1 && selectedWalls.length >= 3) {
        label = owningShellsInSelection[0].label;
      } else {
        const parts: string[] = [];
        if (selectedWalls.length > 0) parts.push(`${selectedWalls.length}W`);
        if (selectedRooms.length > 0) parts.push(`${selectedRooms.length}R`);
        label = parts.length > 0 ? parts.join(' + ') : `${selectedElementIds.length} items`;
      }
    }

    return {
      kind: 'selection',
      label,
      selectedWallIds: selectedWalls.map((w) => w.id),
      selectedRoomIds: selectedRooms.map((r) => r.id),
      selectedNodeIds,
      selectedElementIds,
      owningShellIds: owningShellsInSelection.map((s) => s.id),
      includeOwningShellPlatform,
    };
  }, [
    selection.type,
    selectedElementIds,
    selectedWalls,
    selectedRooms,
    selectedNodeIds,
    owningShellsInSelection,
  ]);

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

  // Reserved extension slots for FLR-06 (FloorOpeningCard) & FLR-07 (FloorFixtureCard)
  const renderApertureCard = () => {
    if (!selectedAperture) return null;
    const isWindow = selectedAperture.type.startsWith('window_');
    return (
      <details open className="rounded-xl border border-slate-700 border-l-4 border-l-teal-400 bg-slate-900/70">
        <summary className="cursor-pointer p-2.5 flex items-start justify-between gap-2">
          <div>
            <div className="font-semibold text-slate-100">{isWindow ? 'Window' : 'Door / Opening'}</div>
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
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Width (in)</label>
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
                    apertures: state.apertures.map((a) => (a.id === selectedAperture.id ? { ...a, width } : a)),
                  });
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Height (in)</label>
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
                    apertures: state.apertures.map((a) => (a.id === selectedAperture.id ? { ...a, height } : a)),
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
        <details open className="rounded-xl border border-slate-700 border-l-4 border-l-violet-400 bg-slate-900/70">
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
        <details open className="rounded-xl border border-slate-700 border-l-4 border-l-amber-400 bg-slate-900/70">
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
        <details open className="rounded-xl border border-slate-700 border-l-4 border-l-slate-400 bg-slate-900/70">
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

  const showPlatformCard =
    (selection.type === 'room' && owningShellsInSelection.length > 0) ||
    (selection.type === 'multiple' && owningShellsInSelection.length > 0) ||
    (selection.type === 'none' && showPlatformBeforeClose && closedShells.length === 0);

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
            {/* Unselected State: Floor Assemblies Overview */}
            {selection.type === 'none' && closedShells.length > 0 && (
              <FloorAssembliesOverviewCard
                shells={closedShells}
                state={state}
                metric={metric}
                onSelectAssembly={handleSelectAssembly}
              />
            )}

            {/* Selected Room or Marquee Assembly: Parent Floor Platform Card */}
            {showPlatformCard && (
              <FloorPlatformCard
                activeShell={activeShell}
                selectableShells={owningShellsInSelection}
                multiShellSelectionCount={owningShellsInSelection.length}
                platform={platform}
                metric={metric}
                defaultOpen
                onSelectTargetShell={setSelectedShellId}
                onUpdatePlatform={updatePlatform}
                onRenameAssembly={renameActiveAssembly}
              />
            )}

            {/* Split Exterior Walls & Interior Partitions Cards */}
            {(() => {
              if (selectedWalls.length === 0) return null;
              const classes = classifyWalls(state.walls, state.rooms);
              const isExt = (w: (typeof selectedWalls)[number]) =>
                w.wallType === 'exterior_2x6' ||
                Boolean(w.isExteriorManualOverride) ||
                classes.get(w.id)?.classification === 'exterior';
              const extWalls = selectedWalls.filter(isExt);
              const intWalls = selectedWalls.filter((w) => !isExt(w));
              const isMultiCardSelection =
                (extWalls.length > 0 && intWalls.length > 0) || selectedRooms.length > 0;
              return (
                <>
                  {extWalls.length > 0 && (
                    <FloorWallCard
                      key={`ext-${isMultiCardSelection ? 'multi' : 'single'}`}
                      walls={extWalls}
                      mode="exterior"
                      defaultOpen={!isMultiCardSelection}
                      state={state}
                      nodeMap={nodeMap}
                      metric={metric}
                      onChange={onChange}
                      onCloseSelection={onCloseSelection}
                      onDelete={onDelete}
                    />
                  )}
                  {intWalls.length > 0 && (
                    <FloorWallCard
                      key={`int-${isMultiCardSelection ? 'multi' : 'single'}`}
                      walls={intWalls}
                      mode="interior"
                      defaultOpen={!isMultiCardSelection}
                      state={state}
                      nodeMap={nodeMap}
                      metric={metric}
                      onChange={onChange}
                      onCloseSelection={onCloseSelection}
                      onDelete={onDelete}
                    />
                  )}
                </>
              );
            })()}

            {/* Single Room or Bulk Marquee Rooms Card */}
            {selectedRooms.length > 0 && (
              <FloorRoomCard
                key={`rooms-${selection.type}-${showPlatformCard || selectedWalls.length > 0 ? 'multi' : 'single'}`}
                rooms={selectedRooms}
                state={state}
                metric={metric}
                showBoundingWallHeight={selectedWalls.length === 0}
                defaultOpen={!(showPlatformCard || selectedWalls.length > 0)}
                onChange={onChange}
                onCloseSelection={onCloseSelection}
              />
            )}

            {renderApertureCard()}
            {renderGenericSelectionCard()}

            {selection.type === 'none' && closedShells.length === 0 && !showPlatformBeforeClose && (
              <p className="text-[11px] text-slate-400 px-1">
                {hasClosedShellOrRoom
                  ? 'Select an assembly, wall, space, window/door, or fixture on the canvas to edit its construction specifications.'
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
                    <span className="text-slate-400">Assembly</span>
                    <span className="font-semibold text-slate-100">{closedShells[0].label}</span>
                  </div>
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
                  {closedShells.map((s) => {
                    const spec = resolveShellPlatformSpec(s, state);
                    return (
                      <div key={s.id} className="rounded-lg bg-slate-900/80 border border-slate-800 p-2 space-y-0.5">
                        <div className="flex items-center justify-between font-semibold text-slate-100">
                          <span className="truncate">{s.label}</span>
                          <span className="text-[10px] text-amber-300 font-normal">
                            {PLATFORM_SHORT[spec.system]}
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
            selectionScope={selectionScope}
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
