import React, { useMemo, useState } from 'react';
import { getUnderlayCalibrationDisplay } from '../engine/pdfScaleCalibration';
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
import { isExteriorEnvelopeWall } from '../engine/measurements/floor/exteriorEnvelope';
import {
  resolveShellPlatformSpec,
  type FloorExteriorShell,
} from '../engine/measurements/floorShell';
import type { FloorQuantityScope } from '../engine/measurements/floor/floorMeasurementTypes';
import { FloorQuantitiesPanel } from './floor/FloorQuantitiesPanel';
import { ExteriorEnvelopeAuthorityBanner } from './ExteriorEnvelopeAuthorityBanner';
import type { ProjectExteriorEnvelopeLedger } from '../engine/measurements/exteriorEnvelopeAuthority';
import { FloorAssembliesOverviewCard } from './floor/FloorAssembliesOverviewCard';
import { FloorPlatformCard } from './floor/FloorPlatformCard';
import { FloorWallCard } from './floor/FloorWallCard';
import { FloorRoomCard } from './floor/FloorRoomCard';
import { FloorOpeningCard } from './floor/FloorOpeningCard';
import { FloorFixtureCard } from './floor/FloorFixtureCard';
import {
  formatOpeningSizeInches,
  formatOpeningTypeLabel,
} from '../engine/measurements/floor/openingMeasurements';
import {
  formatStampTypeLabel,
  resolveStampLocation,
} from '../engine/measurements/floor/fixtureMeasurements';
import { Trash2, X } from 'lucide-react';

type FloorInspectorTab = 'Construction' | 'Geometry' | 'Quantities';

interface FloorInspectorProps {
  workspaceId: string;
  state: FloorplanState;
  onChange: (newState: FloorplanState) => void;
  selection: SelectionState;
  onSelect?: (selection: SelectionState) => void;
  onHoverGable?: (gableId: string | null) => void;
  onCloseSelection: () => void;
  onDelete: () => void;
  onToolChange?: (tool: ActiveTool) => void;
  exteriorAuthorityLedger?: ProjectExteriorEnvelopeLedger;
  onOpenExteriorAuthorityModal?: () => void;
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
  onHoverGable,
  onCloseSelection,
  onDelete,
  onToolChange,
  exteriorAuthorityLedger,
  onOpenExteriorAuthorityModal,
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
    selectedApertures,
    selectedStamps,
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

    const apertures =
      selection.type === 'aperture'
        ? state.apertures.filter((a) => a.id === selection.id)
        : selection.type === 'multiple'
        ? state.apertures.filter((a) => ids.has(a.id))
        : [];
    const stamps =
      selection.type === 'stamp'
        ? state.stamps.filter((s) => s.id === selection.id)
        : selection.type === 'multiple'
        ? state.stamps.filter((s) => ids.has(s.id))
        : [];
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
      selectedApertures: apertures,
      selectedStamps: stamps,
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
    const wallIdSet = new Set(target.componentWallIds);
    const hostedApertureIds = state.apertures
      .filter((a) => wallIdSet.has(a.wallId))
      .map((a) => a.id);
    const hostedStampIds = state.stamps
      .filter((st) => resolveStampLocation(st, state, shells).shellId === target.id)
      .map((st) => st.id);
    const ids = Array.from(
      new Set([
        ...target.roomIds,
        ...target.componentWallIds,
        ...target.componentNodeIds,
        ...hostedApertureIds,
        ...hostedStampIds,
      ])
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
    } else if (selection.type === 'aperture' && selectedApertures.length === 1) {
      label = `${formatOpeningTypeLabel(selectedApertures[0])} ${formatOpeningSizeInches(selectedApertures[0])}`;
    } else if (selection.type === 'stamp' && selectedStamps.length === 1) {
      label = formatStampTypeLabel(selectedStamps[0]);
    } else if (selection.type === 'multiple') {
      if (owningShellsInSelection.length === 1 && selectedWalls.length >= 3) {
        label = owningShellsInSelection[0].label;
      } else {
        const parts: string[] = [];
        if (selectedWalls.length > 0) parts.push(`${selectedWalls.length}W`);
        if (selectedRooms.length > 0) parts.push(`${selectedRooms.length}R`);
        if (selectedApertures.length > 0) parts.push(`${selectedApertures.length}O`);
        if (selectedStamps.length > 0) parts.push(`${selectedStamps.length}F`);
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
    selectedApertures,
    selectedStamps,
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

  const renderGenericSelectionCard = () => {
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

  const selectionCardKey = `${selection.type}:${selectedElementIds.join(',')}`;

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

            {/* Selected Room or Marquee Assembly: Parent Floor Platform Card (Collapsed by default) */}
            {showPlatformCard && (
              <FloorPlatformCard
                key={`platform-${selectionCardKey}`}
                activeShell={activeShell}
                selectableShells={owningShellsInSelection}
                multiShellSelectionCount={owningShellsInSelection.length}
                platform={platform}
                walls={state.walls}
                metric={metric}
                defaultOpen={false}
                onSelectTargetShell={setSelectedShellId}
                onUpdatePlatform={updatePlatform}
                onRenameAssembly={renameActiveAssembly}
              />
            )}

            {/* Split Exterior Walls & Interior Partitions Cards (Collapsed by default) */}
            {(() => {
              if (selectedWalls.length === 0) return null;
              const extWalls = selectedWalls.filter((w) => isExteriorEnvelopeWall(w));
              const intWalls = selectedWalls.filter((w) => !isExteriorEnvelopeWall(w));
              return (
                <>
                  {extWalls.length > 0 && (
                    <FloorWallCard
                      key={`ext-${selectionCardKey}`}
                      walls={extWalls}
                      mode="exterior"
                      defaultOpen={false}
                      state={state}
                      shells={shells}
                      nodeMap={nodeMap}
                      metric={metric}
                      onChange={onChange}
                      onSelect={onSelect}
                      onHoverGable={onHoverGable}
                      onCloseSelection={onCloseSelection}
                      onDelete={onDelete}
                    />
                  )}
                  {intWalls.length > 0 && (
                    <FloorWallCard
                      key={`int-${selectionCardKey}`}
                      walls={intWalls}
                      mode="interior"
                      defaultOpen={false}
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

            {/* Single Room or Bulk Marquee Rooms Card (Collapsed by default) */}
            {selectedRooms.length > 0 && (
              <FloorRoomCard
                key={`rooms-${selectionCardKey}`}
                rooms={selectedRooms}
                state={state}
                metric={metric}
                showBoundingWallHeight={selectedWalls.length === 0}
                defaultOpen={false}
                onChange={onChange}
                onCloseSelection={onCloseSelection}
              />
            )}

            {/* Single or Bulk Hosted Openings Card (Collapsed by default) */}
            {selectedApertures.length > 0 && (
              <FloorOpeningCard
                key={`openings-${selectionCardKey}`}
                apertures={selectedApertures}
                state={state}
                metric={metric}
                defaultOpen={false}
                onChange={onChange}
                onCloseSelection={onCloseSelection}
                onDelete={onDelete}
              />
            )}

            {/* Single or Bulk MEP & Structural Stamps Card (Collapsed by default) */}
            {selectedStamps.length > 0 && (
              <FloorFixtureCard
                key={`fixtures-${selectionCardKey}`}
                stamps={selectedStamps}
                state={state}
                metric={metric}
                defaultOpen={false}
                onChange={onChange}
                onCloseSelection={onCloseSelection}
                onDelete={onDelete}
              />
            )}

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

            {state.underlay && (() => {
              const calInfo = getUnderlayCalibrationDisplay(state.underlay);
              return (
                <div className="rounded-xl border border-slate-700 bg-slate-950/60 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-slate-100">Blueprint Underlay</div>
                    {calInfo && (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                          calInfo.needsVerification
                            ? 'bg-amber-950/70 text-amber-200 border border-amber-600/50'
                            : 'bg-emerald-950/60 text-emerald-200 border border-emerald-600/40'
                        }`}
                      >
                        {calInfo.shortLabel}
                      </span>
                    )}
                  </div>
                  {state.underlay.pdfSource && (
                    <div className="text-[11px] text-slate-400 truncate">
                      {state.underlay.pdfSource.filename} · Page {state.underlay.pdfSource.page}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => onToolChange?.('calibrate_scale')}
                    className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-semibold cursor-pointer"
                  >
                    {calInfo?.needsVerification ? 'Verify / Calibrate Scale' : 'Re-Calibrate Scale'}
                  </button>
                </div>
              );
            })()}
          </>
        )}

        {tab === 'Quantities' && (
          <>
            {exteriorAuthorityLedger && onOpenExteriorAuthorityModal && (
              <ExteriorEnvelopeAuthorityBanner
                workspaceFamily="floor"
                ledger={exteriorAuthorityLedger}
                onOpenModal={onOpenExteriorAuthorityModal}
              />
            )}
            {(() => {
              const calInfo = getUnderlayCalibrationDisplay(state.underlay);
              if (!calInfo || !calInfo.needsVerification) return null;
              return (
                <div role="note" className="rounded-lg border border-amber-600/50 bg-amber-950/35 px-2.5 py-2 text-[11px] text-amber-200 flex items-center justify-between gap-2">
                  <span>{calInfo.shortLabel} — verify drawing scale with Tape Measure.</span>
                  <button
                    type="button"
                    onClick={() => onToolChange?.('calibrate_scale')}
                    className="shrink-0 px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-100 font-semibold cursor-pointer"
                  >
                    Verify
                  </button>
                </div>
              );
            })()}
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
          </>
        )}
      </div>
    </aside>
  );
};
