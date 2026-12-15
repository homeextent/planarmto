import React, { useMemo, useState } from 'react';
import type {
  ActiveTool,
  ExteriorCladdingMaterial,
  ExteriorSheathingMaterial,
  ExteriorWrbMode,
  FloorplanState,
  SelectionState,
} from '../types';
import {
  DEFAULT_ELEVATION_ASSEMBLY_ENVELOPE,
  ELEVATION_LINEAR_CATEGORY_LABELS,
  ELEVATION_OPENING_TYPE_LABELS,
  FULL_ENVELOPE_ELEVATION_DEFAULTS,
  computeElevationGeometryBounds,
  divideElevationSurfaceRegion,
  isElevationDivisionRemovable,
  moveElevationSurfaceDivision,
  polygonArea,
  polygonBounds,
  polygonPerimeter,
  polylineLength,
  pruneEmptyElevationAssemblies,
  qualifyOpeningRectangle,
  removeElevationSurfaceDivision,
  resolveElevationDeletion,
  type ElevationAssemblyRecord,
  type ElevationEntity,
  type ElevationLinearCategory,
  type ElevationLinearEntity,
  type ElevationMaterialRegion,
  type ElevationOpeningEntity,
  type ElevationOpeningTrimProfile,
  type ElevationOpeningType,
  type ElevationSurfaceEntity,
} from '../engine/measurements/elevationModel';
import { measureElevationWorkspace } from '../engine/measurements/elevationMeasurements';
import {
  EXTERIOR_CLADDING_LABELS,
  EXTERIOR_SHEATHING_LABELS,
  EXTERIOR_WRB_LABELS,
  isIntegratedWrbSheathing,
} from '../engine/measurements/floor/exteriorEnvelope';
import { getUnderlayCalibrationDisplay } from '../engine/pdfScaleCalibration';
import { nextElevationAssemblyName } from './elevationCanvasHelpers';
import { ExteriorEnvelopeAuthorityBanner } from './ExteriorEnvelopeAuthorityBanner';
import type { ProjectExteriorEnvelopeLedger } from '../engine/measurements/exteriorEnvelopeAuthority';
import {
  AlertTriangle,
  ArrowLeft,
  Crosshair,
  Ruler,
  Scissors,
  Trash2,
} from 'lucide-react';

type ElevationInspectorTab = 'Construction' | 'Geometry' | 'Quantities';

const FT_TO_M = 0.3048;
const FT_TO_MM = 304.8;
const SF_TO_M2 = 0.09290304;

export const OPENING_TRIM_MATERIAL_PRESETS = [
  'J-Channel',
  '1x4 PVC Casing',
  '1x4 SmartSide / Composite Trim',
  '1x6 PVC / Composite Trim',
  'Brickmold',
  'Aluminum Capping / Coil',
] as const;

const DEFAULT_OPENING_TRIM_MATERIAL = '1x4 PVC Casing';

function formatArea(sf: number, metric: boolean): string {
  if (metric) return `${(sf * SF_TO_M2).toFixed(2)} m²`;
  return `${sf.toFixed(2)} SF`;
}

function formatLength(ft: number, metric: boolean): string {
  if (metric) return `${(ft * FT_TO_M).toFixed(2)} m`;
  return `${ft.toFixed(2)} LF`;
}

function formatFeetInches(ft: number): string {
  if (!Number.isFinite(ft) || ft <= 0) return `0'-0"`;
  const totalInches = Math.round(ft * 12 * 10) / 10;
  const feet = Math.floor(totalInches / 12);
  const remInches = Math.round((totalInches - feet * 12) * 10) / 10;
  return `${feet}'-${remInches}"`;
}

interface ElevationInspectorProps {
  workspaceId: string;
  workspaceName: string;
  state: FloorplanState;
  assemblies?: ElevationAssemblyRecord[];
  entities?: ElevationEntity[];
  selection: SelectionState;
  onChange: (newState: FloorplanState) => void;
  onElevationChange: (
    nextAssemblies: ElevationAssemblyRecord[],
    nextEntities: ElevationEntity[],
    nextSelection?: SelectionState
  ) => void;
  onSelect: (selection: SelectionState) => void;
  onHoverEntity?: (id: string | null) => void;
  onLocateBounds?: (bounds: { minX: number; minY: number; maxX: number; maxY: number }) => void;
  onDelete: () => void;
  onToolChange: (tool: ActiveTool) => void;
  exteriorAuthorityLedger?: ProjectExteriorEnvelopeLedger;
  onOpenExteriorAuthorityModal?: () => void;
  onApplyRecommendedExteriorAuthority?: () => void;
}

export const ElevationInspector: React.FC<ElevationInspectorProps> = ({
  workspaceId,
  workspaceName,
  state,
  assemblies = [],
  entities = [],
  selection,
  onChange,
  onElevationChange,
  onSelect,
  onHoverEntity,
  onLocateBounds,
  onDelete,
  onToolChange,
  exteriorAuthorityLedger,
  onOpenExteriorAuthorityModal,
  onApplyRecommendedExteriorAuthority,
}) => {
  const metric = state.settings.unitSystem === 'metric';
  const [tab, setTab] = useState<ElevationInspectorTab>('Construction');
  const [quickDivideHeight, setQuickDivideHeight] = useState(metric ? '1200' : '48');
  const [quickDivideCladding, setQuickDivideCladding] =
    useState<ExteriorCladdingMaterial>('brick_veneer');
  const [divisionFeedback, setDivisionFeedback] = useState<string | null>(null);
  const [quantitiesAssemblyScope, setQuantitiesAssemblyScope] = useState<string>('all');
  const [customTrimOpeningIds, setCustomTrimOpeningIds] = useState<Record<string, boolean>>({});
  const [pendingDeleteConfirm, setPendingDeleteConfirm] = useState<
    | { kind: 'assembly'; id: string; summary: string }
    | { kind: 'surface'; id: string; summary: string }
    | null
  >(null);

  const hasActiveElevationSelection =
    selection.type === 'elevation' && (!!selection.id || (selection.ids?.length ?? 0) > 0);

  const calibration = useMemo(
    () => (state.underlay ? getUnderlayCalibrationDisplay(state.underlay) : null),
    [state.underlay]
  );

  const effectiveQuantitiesScope = useMemo(
    () =>
      quantitiesAssemblyScope !== 'all' &&
      assemblies.some((a) => a.id === quantitiesAssemblyScope)
        ? quantitiesAssemblyScope
        : 'all',
    [quantitiesAssemblyScope, assemblies]
  );

  const ledger = useMemo(
    () => measureElevationWorkspace(workspaceId, assemblies, entities, state.underlay),
    [workspaceId, assemblies, entities, state.underlay]
  );

  const quantitiesLedger = useMemo(() => {
    if (effectiveQuantitiesScope === 'all') return ledger;
    const filteredAssemblies = assemblies.filter((a) => a.id === effectiveQuantitiesScope);
    const filteredEntities = entities.filter((e) => e.assemblyId === effectiveQuantitiesScope);
    return measureElevationWorkspace(
      workspaceId,
      filteredAssemblies,
      filteredEntities,
      state.underlay
    );
  }, [effectiveQuantitiesScope, ledger, workspaceId, assemblies, entities, state.underlay]);

  const selectedEntity = useMemo(() => {
    if (selection.type !== 'elevation' || !selection.id) return undefined;
    return entities.find((e) => e.id === selection.id);
  }, [selection, entities]);

  const selectedSurface =
    selectedEntity?.kind === 'elevationSurface' ? selectedEntity : undefined;
  const selectedOpening =
    selectedEntity?.kind === 'elevationOpening' ? selectedEntity : undefined;
  const selectedLinear =
    selectedEntity?.kind === 'elevationLinear' ? selectedEntity : undefined;

  const activeRegion: ElevationMaterialRegion | undefined = useMemo(() => {
    if (!selectedSurface) return undefined;
    if (selection.regionId) {
      const found = selectedSurface.regions.find((r) => r.id === selection.regionId);
      if (found) return found;
    }
    return selectedSurface.regions[0];
  }, [selectedSurface, selection.regionId]);

  const surfaces = useMemo(
    () => entities.filter((e): e is ElevationSurfaceEntity => e.kind === 'elevationSurface'),
    [entities]
  );
  const openings = useMemo(
    () => entities.filter((e): e is ElevationOpeningEntity => e.kind === 'elevationOpening'),
    [entities]
  );
  const linearFeatures = useMemo(
    () => entities.filter((e): e is ElevationLinearEntity => e.kind === 'elevationLinear'),
    [entities]
  );

  const updateSurface = (surfaceId: string, updater: (s: ElevationSurfaceEntity) => ElevationSurfaceEntity) => {
    const nextEntities = entities.map((e) =>
      e.kind === 'elevationSurface' && e.id === surfaceId ? updater(e) : e
    );
    onElevationChange(assemblies, nextEntities);
  };

  const updateOpening = (openingId: string, updater: (o: ElevationOpeningEntity) => ElevationOpeningEntity) => {
    const nextEntities = entities.map((e) =>
      e.kind === 'elevationOpening' && e.id === openingId ? updater(e) : e
    );
    onElevationChange(assemblies, nextEntities);
  };

  const updateLinear = (linearId: string, updater: (l: ElevationLinearEntity) => ElevationLinearEntity) => {
    const nextEntities = entities.map((e) =>
      e.kind === 'elevationLinear' && e.id === linearId ? updater(e) : e
    );
    onElevationChange(assemblies, nextEntities);
  };

  const updateAssembly = (assemblyId: string, updater: (a: ElevationAssemblyRecord) => ElevationAssemblyRecord) => {
    const nextAssemblies = assemblies.map((a) => (a.id === assemblyId ? updater(a) : a));
    onElevationChange(nextAssemblies, entities);
  };

  const handleReassignSurfaceAssembly = (surfaceId: string, targetValue: string) => {
    let nextAssemblies = assemblies;
    let targetAssemblyId = targetValue;
    if (targetValue === '__new__') {
      targetAssemblyId = `elev_asm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      nextAssemblies = [
        ...assemblies,
        {
          id: targetAssemblyId,
          name: nextElevationAssemblyName(assemblies),
          defaultEnvelope: { ...DEFAULT_ELEVATION_ASSEMBLY_ENVELOPE },
        },
      ];
    }
    const nextEntities = entities.map((e) => {
      if (e.id === surfaceId) {
        return { ...e, assemblyId: targetAssemblyId };
      }
      if (
        (e.kind === 'elevationOpening' && e.hostSurfaceId === surfaceId) ||
        (e.kind === 'elevationLinear' && e.hostSurfaceId === surfaceId)
      ) {
        return { ...e, assemblyId: targetAssemblyId };
      }
      return e;
    });
    onElevationChange(
      pruneEmptyElevationAssemblies(nextAssemblies, nextEntities),
      nextEntities
    );
  };

  const requestDeleteAssembly = (asm: ElevationAssemblyRecord) => {
    const ownedSurfaces = surfaces.filter((s) => s.assemblyId === asm.id);
    const ownedOpenings = openings.filter((o) => o.assemblyId === asm.id);
    const ownedLinear = linearFeatures.filter((l) => l.assemblyId === asm.id);
    const totalOwned = ownedSurfaces.length + ownedOpenings.length + ownedLinear.length;
    if (totalOwned === 0) {
      onElevationChange(
        assemblies.filter((a) => a.id !== asm.id),
        entities
      );
      return;
    }
    setPendingDeleteConfirm({
      kind: 'assembly',
      id: asm.id,
      summary: `Delete "${asm.name}" and its ${ownedSurfaces.length} surface(s), ${ownedOpenings.length} opening(s), and ${ownedLinear.length} linear feature(s)?`,
    });
  };

  const requestDeleteSurface = (surface: ElevationSurfaceEntity) => {
    const plan = resolveElevationDeletion(entities, [surface.id]);
    if (!plan.requiresReview) {
      const remaining = entities.filter((e) => !plan.removeIds.has(e.id));
      onElevationChange(
        pruneEmptyElevationAssemblies(assemblies, remaining),
        remaining,
        { type: 'none' }
      );
      return;
    }
    setPendingDeleteConfirm({
      kind: 'surface',
      id: surface.id,
      summary: `Delete "${surface.label || 'Elevation Surface'}" (${surface.regions.length} region(s)), ${plan.dependentOpeningCount} hosted opening(s), and ${plan.dependentLinearCount} hosted linear feature(s)?`,
    });
  };

  const confirmPendingDelete = () => {
    if (!pendingDeleteConfirm) return;
    if (pendingDeleteConfirm.kind === 'assembly') {
      const id = pendingDeleteConfirm.id;
      const remaining = entities.filter((e) => e.assemblyId !== id);
      onElevationChange(
        pruneEmptyElevationAssemblies(
          assemblies.filter((a) => a.id !== id),
          remaining
        ),
        remaining,
        { type: 'none' }
      );
    } else {
      const id = pendingDeleteConfirm.id;
      const plan = resolveElevationDeletion(entities, [id]);
      const remaining = entities.filter((e) => !plan.removeIds.has(e.id));
      onElevationChange(
        pruneEmptyElevationAssemblies(assemblies, remaining),
        remaining,
        { type: 'none' }
      );
    }
    setPendingDeleteConfirm(null);
  };

  const handleRemoveDivision = (divisionId: string) => {
    if (!selectedSurface) return;
    const res = removeElevationSurfaceDivision(selectedSurface, divisionId);
    if (res.ok === false) {
      setDivisionFeedback(res.reason);
      return;
    }
    setDivisionFeedback(null);
    const nextEntities = entities.map((e) =>
      e.kind === 'elevationSurface' && e.id === selectedSurface.id ? res.surface : e
    );
    const nextRegId = res.surface.regions.some((r) => r.id === selection.regionId)
      ? selection.regionId
      : res.surface.regions[0]?.id;
    onElevationChange(assemblies, nextEntities, {
      type: 'elevation',
      id: selectedSurface.id,
      regionId: nextRegId,
    });
  };

  const handleQuickHorizontalDivide = () => {
    if (!selectedSurface || !activeRegion) return;
    const rawVal = parseFloat(quickDivideHeight);
    if (!Number.isFinite(rawVal) || rawVal <= 0) {
      setDivisionFeedback(`Enter a positive height (${metric ? 'mm' : 'in'}) above the lower boundary.`);
      return;
    }
    const heightFt = metric ? rawVal / FT_TO_MM : rawVal / 12;
    const b = polygonBounds(selectedSurface.polygon);
    // In canvas Y-down coordinates, bottom is maxY, so height above lower boundary is maxY - heightFt
    const cutY = b.maxY - heightFt;
    const start = { x: b.minX - 1, y: cutY };
    const end = { x: b.maxX + 1, y: cutY };
    const stamp = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const res = divideElevationSurfaceRegion(
      selectedSurface,
      activeRegion.id,
      start,
      end,
      {
        divisionId: `elev_div_${stamp}`,
        newRegionId: `elev_reg_${stamp}`,
        newRegionPhysicalId: `phys_elev_reg_${stamp}`,
      },
      quickDivideCladding
    );
    if (res.ok === false) {
      setDivisionFeedback(res.reason);
      return;
    }
    setDivisionFeedback(null);
    updateSurface(selectedSurface.id, () => res.surface);
  };

  const handleMoveHorizontalDivision = (divisionId: string, rawInput: string) => {
    if (!selectedSurface) return;
    const rawVal = parseFloat(rawInput);
    if (!Number.isFinite(rawVal) || rawVal <= 0) return;
    const heightFt = metric ? rawVal / FT_TO_MM : rawVal / 12;
    const b = polygonBounds(selectedSurface.polygon);
    const cutY = b.maxY - heightFt;
    const res = moveElevationSurfaceDivision(
      selectedSurface,
      divisionId,
      { x: b.minX - 1, y: cutY },
      { x: b.maxX + 1, y: cutY }
    );
    if (res.ok === false) {
      setDivisionFeedback(res.reason);
      return;
    }
    setDivisionFeedback(null);
    updateSurface(selectedSurface.id, () => res.surface);
  };

  const handleLocate = (filter: { assemblyId?: string; entityId?: string }) => {
    if (!onLocateBounds) return;
    const bounds = computeElevationGeometryBounds(entities, filter);
    if (bounds) onLocateBounds(bounds);
  };

  const annotationCount = state.annotations?.length ?? 0;

  return (
    <aside
      aria-label="Elevation workspace inspector"
      className="w-80 shrink-0 bg-slate-900 border-l border-slate-800 flex flex-col h-full text-xs text-slate-200 select-none"
    >
      <div className="px-3 py-2.5 border-b border-slate-800 bg-slate-950/70">
        <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
          Elevation Workspace
        </div>
        <div className="text-[11px] text-slate-400 truncate mt-0.5">{workspaceName}</div>
        <div
          role="tablist"
          aria-label="Elevation inspector views"
          className="grid grid-cols-3 gap-1 mt-2"
        >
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
        {/* Reviewed Destructive Deletion Confirmation Banner (ELEV-B-C08) */}
        {pendingDeleteConfirm && (
          <div
            role="alertdialog"
            aria-label="Confirm elevation deletion"
            className="rounded-xl border border-red-500/50 bg-red-950/60 p-2.5 space-y-2 text-[11px]"
          >
            <div className="font-semibold text-red-200 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-400" />
              Confirm Dependent Deletion
            </div>
            <p className="text-red-100/90 leading-relaxed">{pendingDeleteConfirm.summary}</p>
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setPendingDeleteConfirm(null)}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmPendingDelete}
                className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        )}

        {tab === 'Construction' && (
          <>
            {/* Back to All Elevations overview when editing an active selection */}
            {hasActiveElevationSelection && (
              <button
                type="button"
                onClick={() => onSelect({ type: 'none' })}
                className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-sky-300 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>All Elevations</span>
              </button>
            )}

            {/* Expandable Multi-Item Marquee Selection Card */}
            {selection.type === 'elevation' && selection.ids && selection.ids.length > 1 && (
              <details
                open
                className="rounded-xl border border-slate-700 border-l-4 border-l-sky-400 bg-slate-900/70 text-[11px]"
              >
                <summary className="cursor-pointer p-2.5 font-semibold text-slate-100 flex items-center justify-between gap-2">
                  <span>{selection.ids.length} Elevation Items Selected</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onDelete();
                    }}
                    className="px-2 py-0.5 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-[10px] flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete Selected
                  </button>
                </summary>
                <div className="px-2.5 pb-2.5 space-y-1 border-t border-slate-800 pt-2">
                  {selection.ids.map((id) => {
                    const item = entities.find((e) => e.id === id);
                    if (!item) return null;
                    const kindLabel =
                      item.kind === 'elevationSurface'
                        ? 'Surface'
                        : item.kind === 'elevationOpening'
                        ? 'Opening'
                        : 'Linear';
                    const name =
                      item.kind === 'elevationSurface'
                        ? item.label || 'Elevation Surface'
                        : item.kind === 'elevationOpening'
                        ? item.label || ELEVATION_OPENING_TYPE_LABELS[item.openingType]
                        : item.label || ELEVATION_LINEAR_CATEGORY_LABELS[item.category];
                    const qty =
                      item.kind === 'elevationLinear'
                        ? formatLength(polylineLength(item.points), metric)
                        : formatArea(polygonArea(item.polygon), metric);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => onHoverEntity?.(item.id)}
                        onMouseLeave={() => onHoverEntity?.(null)}
                        onClick={() =>
                          onSelect({
                            type: 'elevation',
                            id: item.id,
                            ...(item.kind === 'elevationSurface'
                              ? { regionId: item.regions[0]?.id }
                              : {}),
                          })
                        }
                        className="w-full text-left rounded-lg bg-slate-950/70 hover:bg-slate-800/70 border border-slate-800 px-2 py-1 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="truncate text-slate-200">
                          <span className="text-[10px] text-sky-300 mr-1.5">{kindLabel}</span>
                          {name}
                        </span>
                        <span className="font-mono text-[10px] text-slate-300 shrink-0">{qty}</span>
                      </button>
                    );
                  })}
                </div>
              </details>
            )}

            {/* Selected Host Surface & Material Region Editor */}
            {selectedSurface && activeRegion && (() => {
              const parentAssembly = assemblies.find((a) => a.id === selectedSurface.assemblyId);
              const parentEnv =
                parentAssembly?.defaultEnvelope ?? DEFAULT_ELEVATION_ASSEMBLY_ENVELOPE;
              const parentIsFullEnvelope =
                parentEnv.sheathing !== 'none' || parentEnv.wrb !== 'none';
              const parentIntegratedWrb = isIntegratedWrbSheathing(parentEnv.sheathing);
              return (
              <details
                open
                className="rounded-xl border border-slate-700 border-l-4 border-l-emerald-400 bg-slate-900/70"
              >
                <summary className="cursor-pointer p-2.5 font-semibold text-slate-100 flex items-center justify-between gap-2">
                  <span className="truncate">
                    {parentAssembly?.name || selectedSurface.label || 'Elevation Surface'}
                  </span>
                  <span className="text-[10px] font-mono text-emerald-300 shrink-0">
                    {formatArea(polygonArea(selectedSurface.polygon), metric)}
                  </span>
                </summary>
                <div className="px-2.5 pb-3 space-y-2.5 border-t border-slate-800 pt-2.5 text-[11px]">
                  {parentAssembly && (
                    <label className="block space-y-1">
                      <span className="text-slate-400">Elevation Name</span>
                      <input
                        type="text"
                        aria-label="Elevation name"
                        value={parentAssembly.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val.trim()) {
                            updateAssembly(parentAssembly.id, (a) => ({ ...a, name: val }));
                          }
                        }}
                        placeholder="e.g. North Elevation"
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs font-medium text-slate-100"
                      />
                    </label>
                  )}

                  <label className="block space-y-1">
                    <span className="text-slate-400">Host Surface Label (Optional)</span>
                    <input
                      type="text"
                      aria-label="Host surface label"
                      value={selectedSurface.label ?? ''}
                      onChange={(e) =>
                        updateSurface(selectedSurface.id, (s) => ({
                          ...s,
                          label: e.target.value,
                        }))
                      }
                      placeholder="e.g. Main Wall Section"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-slate-400">Elevation Assembly</span>
                    <select
                      aria-label="Host surface elevation assembly"
                      value={selectedSurface.assemblyId}
                      onChange={(e) =>
                        handleReassignSurfaceAssembly(selectedSurface.id, e.target.value)
                      }
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                    >
                      {assemblies.map((asm) => (
                        <option key={asm.id} value={asm.id}>
                          {asm.name}
                        </option>
                      ))}
                      <option value="__new__">+ Move to New Assembly</option>
                    </select>
                  </label>

                  {/* Assembly-Level Cladding Only / Full Envelope Defaults (ELEV-B-C03, ELEV-B-C11) */}
                  {parentAssembly && (
                    <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                          Assembly Envelope
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateAssembly(parentAssembly.id, (a) => ({
                              ...a,
                              defaultEnvelope: parentIsFullEnvelope
                                ? { ...DEFAULT_ELEVATION_ASSEMBLY_ENVELOPE }
                                : { ...FULL_ENVELOPE_ELEVATION_DEFAULTS },
                            }))
                          }
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                            parentIsFullEnvelope
                              ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40'
                              : 'bg-slate-800 text-slate-300 border-slate-700'
                          }`}
                        >
                          {parentIsFullEnvelope ? 'Full Envelope' : 'Cladding Only'}
                        </button>
                      </div>

                      {parentIsFullEnvelope && (
                        <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
                          <label className="block space-y-0.5">
                            <span className="text-[10px] text-slate-400">
                              Shared Sheathing Default
                            </span>
                            <select
                              aria-label="Assembly shared sheathing default"
                              value={parentEnv.sheathing ?? 'none'}
                              onChange={(e) => {
                                const nextSheathing = e.target
                                  .value as ExteriorSheathingMaterial;
                                updateAssembly(parentAssembly.id, (a) => ({
                                  ...a,
                                  defaultEnvelope: {
                                    ...(a.defaultEnvelope ?? DEFAULT_ELEVATION_ASSEMBLY_ENVELOPE),
                                    sheathing: nextSheathing,
                                    wrb: isIntegratedWrbSheathing(nextSheathing)
                                      ? 'integrated'
                                      : a.defaultEnvelope?.wrb === 'integrated'
                                      ? 'separate_housewrap'
                                      : a.defaultEnvelope?.wrb ?? 'separate_housewrap',
                                  },
                                }));
                              }}
                              className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-slate-100"
                            >
                              {(
                                Object.keys(
                                  EXTERIOR_SHEATHING_LABELS
                                ) as ExteriorSheathingMaterial[]
                              ).map((key) => (
                                <option key={key} value={key}>
                                  {EXTERIOR_SHEATHING_LABELS[key]}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="block space-y-0.5">
                            <span className="text-[10px] text-slate-400">Shared WRB Default</span>
                            <select
                              aria-label="Assembly shared WRB default"
                              disabled={parentIntegratedWrb}
                              value={parentIntegratedWrb ? 'integrated' : parentEnv.wrb ?? 'none'}
                              onChange={(e) =>
                                updateAssembly(parentAssembly.id, (a) => ({
                                  ...a,
                                  defaultEnvelope: {
                                    ...(a.defaultEnvelope ?? DEFAULT_ELEVATION_ASSEMBLY_ENVELOPE),
                                    wrb: e.target.value as ExteriorWrbMode,
                                  },
                                }))
                              }
                              className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-slate-100 disabled:opacity-60"
                            >
                              {(Object.keys(EXTERIOR_WRB_LABELS) as ExteriorWrbMode[]).map(
                                (key) => (
                                  <option key={key} value={key}>
                                    {EXTERIOR_WRB_LABELS[key]}
                                  </option>
                                )
                              )}
                            </select>
                          </label>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!selectedSurface.excluded}
                        onChange={(e) =>
                          updateSurface(selectedSurface.id, (s) => ({
                            ...s,
                            excluded: e.target.checked,
                          }))
                        }
                      />
                      <span>Exclude host surface</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleLocate({ entityId: selectedSurface.id })}
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 flex items-center gap-1 cursor-pointer"
                    >
                      <Crosshair className="w-3 h-3" />
                      Locate
                    </button>
                  </div>

                  {/* Material Regions Selector & Subdivider */}
                  <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-200">
                        Material Regions ({selectedSurface.regions.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => onToolChange('elevation_divide_surface')}
                        className="px-2 py-0.5 rounded bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-200 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Scissors className="w-3 h-3" />
                        Divide Tool
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {selectedSurface.regions.map((reg, idx) => {
                        const isSel = reg.id === activeRegion.id;
                        return (
                          <button
                            key={reg.id}
                            type="button"
                            onClick={() =>
                              onSelect({
                                type: 'elevation',
                                id: selectedSurface.id,
                                regionId: reg.id,
                              })
                            }
                            className={`px-2 py-1 rounded text-[10px] font-medium cursor-pointer border ${
                              isSel
                                ? 'bg-sky-600 text-white border-sky-400'
                                : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                            }`}
                          >
                            {reg.label || `Region ${idx + 1}`} (
                            {formatArea(polygonArea(reg.polygon), metric)})
                          </button>
                        );
                      })}
                    </div>

                    {/* Active Region Cladding & Substrate Override */}
                    <div className="space-y-1.5 pt-1 border-t border-slate-800">
                      <label className="block space-y-1">
                        <span className="text-slate-400">Region Label</span>
                        <input
                          type="text"
                          aria-label="Material region label"
                          value={activeRegion.label ?? ''}
                          onChange={(e) =>
                            updateSurface(selectedSurface.id, (s) => ({
                              ...s,
                              regions: s.regions.map((r) =>
                                r.id === activeRegion.id ? { ...r, label: e.target.value } : r
                              ),
                            }))
                          }
                          placeholder="e.g. Upper Vinyl / Lower Brick"
                          className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-slate-400">Region Cladding</span>
                        <select
                          aria-label="Region cladding material"
                          value={activeRegion.cladding}
                          onChange={(e) =>
                            updateSurface(selectedSurface.id, (s) => ({
                              ...s,
                              regions: s.regions.map((r) =>
                                r.id === activeRegion.id
                                  ? {
                                      ...r,
                                      cladding: e.target.value as ExteriorCladdingMaterial,
                                    }
                                  : r
                              ),
                            }))
                          }
                          className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
                        >
                          {(Object.keys(EXTERIOR_CLADDING_LABELS) as ExteriorCladdingMaterial[]).map(
                            (key) => (
                              <option key={key} value={key}>
                                {EXTERIOR_CLADDING_LABELS[key]}
                              </option>
                            )
                          )}
                        </select>
                      </label>

                      <label className="block space-y-1">
                        <span className="text-slate-400">Cladding Product / Profile</span>
                        <input
                          type="text"
                          aria-label="Region cladding product"
                          value={activeRegion.claddingProduct ?? ''}
                          onChange={(e) =>
                            updateSurface(selectedSurface.id, (s) => ({
                              ...s,
                              regions: s.regions.map((r) =>
                                r.id === activeRegion.id
                                  ? { ...r, claddingProduct: e.target.value || undefined }
                                  : r
                              ),
                            }))
                          }
                          placeholder="Optional product specification"
                          className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
                        />
                      </label>

                      {/* Regional Sheathing & WRB Overrides (ELEV-B-C03, ELEV-B-C11) */}
                      <details className="rounded border border-slate-800 bg-slate-900/50 p-1.5">
                        <summary className="cursor-pointer text-[10px] font-semibold text-slate-300">
                          Regional Sheathing / WRB Override
                        </summary>
                        <div className="mt-1.5 space-y-1.5">
                          <label className="block space-y-0.5">
                            <span className="text-[10px] text-slate-400">Sheathing Override</span>
                            <select
                              aria-label="Region sheathing override"
                              value={activeRegion.envelopeOverride?.sheathing ?? '__inherit__'}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateSurface(selectedSurface.id, (s) => ({
                                  ...s,
                                  regions: s.regions.map((r) => {
                                    if (r.id !== activeRegion.id) return r;
                                    const nextOv = { ...(r.envelopeOverride ?? {}) };
                                    if (val === '__inherit__') {
                                      delete nextOv.sheathing;
                                    } else {
                                      nextOv.sheathing = val as ExteriorSheathingMaterial;
                                    }
                                    return {
                                      ...r,
                                      envelopeOverride:
                                        Object.keys(nextOv).length > 0 ? nextOv : undefined,
                                    };
                                  }),
                                }));
                              }}
                              className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-slate-100"
                            >
                              <option value="__inherit__">Inherit from Assembly</option>
                              {(
                                Object.keys(EXTERIOR_SHEATHING_LABELS) as ExteriorSheathingMaterial[]
                              ).map((key) => (
                                <option key={key} value={key}>
                                  {EXTERIOR_SHEATHING_LABELS[key]}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="block space-y-0.5">
                            <span className="text-[10px] text-slate-400">WRB Override</span>
                            <select
                              aria-label="Region WRB override"
                              value={activeRegion.envelopeOverride?.wrb ?? '__inherit__'}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateSurface(selectedSurface.id, (s) => ({
                                  ...s,
                                  regions: s.regions.map((r) => {
                                    if (r.id !== activeRegion.id) return r;
                                    const nextOv = { ...(r.envelopeOverride ?? {}) };
                                    if (val === '__inherit__') {
                                      delete nextOv.wrb;
                                    } else {
                                      nextOv.wrb = val as ExteriorWrbMode;
                                    }
                                    return {
                                      ...r,
                                      envelopeOverride:
                                        Object.keys(nextOv).length > 0 ? nextOv : undefined,
                                    };
                                  }),
                                }));
                              }}
                              className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-slate-100"
                            >
                              <option value="__inherit__">Inherit from Assembly</option>
                              {(Object.keys(EXTERIOR_WRB_LABELS) as ExteriorWrbMode[]).map((key) => (
                                <option key={key} value={key}>
                                  {EXTERIOR_WRB_LABELS[key]}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                      </details>
                    </div>

                    {/* Exact Horizontal Division Entry & Existing Division Height Editor (UWS-DRF-02: in / mm) */}
                    <div className="pt-1.5 border-t border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-semibold text-cyan-300">
                        <span>Horizontal Division ({metric ? 'mm' : 'in'} above bottom)</span>
                        {!metric && Number.isFinite(parseFloat(quickDivideHeight)) && parseFloat(quickDivideHeight) > 0 && (
                          <span className="font-mono text-slate-400 font-normal">
                            {formatFeetInches(parseFloat(quickDivideHeight) / 12)}
                          </span>
                        )}
                      </div>
                      <div className="flex gap-1">
                        <input
                          type="number"
                          step={metric ? '10' : '1'}
                          min="0"
                          aria-label="Horizontal division height"
                          value={quickDivideHeight}
                          onChange={(e) => setQuickDivideHeight(e.target.value)}
                          className="w-16 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-xs text-slate-100"
                        />
                        <select
                          aria-label="Lower split cladding"
                          value={quickDivideCladding}
                          onChange={(e) =>
                            setQuickDivideCladding(e.target.value as ExteriorCladdingMaterial)
                          }
                          className="flex-1 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-slate-100"
                        >
                          {(Object.keys(EXTERIOR_CLADDING_LABELS) as ExteriorCladdingMaterial[]).map(
                            (key) => (
                              <option key={key} value={key}>
                                {EXTERIOR_CLADDING_LABELS[key]}
                              </option>
                            )
                          )}
                        </select>
                        <button
                          type="button"
                          onClick={handleQuickHorizontalDivide}
                          className="px-2 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-[11px] cursor-pointer"
                        >
                          Split
                        </button>
                      </div>
                      {divisionFeedback && (
                        <p className="text-[10px] text-amber-300">{divisionFeedback}</p>
                      )}

                      {(selectedSurface.divisions ?? []).length > 0 && (
                        <div className="space-y-1 pt-1">
                          {(selectedSurface.divisions ?? []).map((div, idx) => {
                            const hostB = polygonBounds(selectedSurface.polygon);
                            const currentHeightFt = hostB.maxY - (div.start.y + div.end.y) / 2;
                            const displayVal = metric
                              ? String(Math.round(currentHeightFt * FT_TO_MM))
                              : String(Number((currentHeightFt * 12).toFixed(1)));
                            const removable = isElevationDivisionRemovable(selectedSurface, div.id);
                            return (
                              <div
                                key={div.id}
                                className="flex items-center justify-between gap-1.5 text-[10px] bg-slate-900/80 border border-slate-800 rounded px-2 py-1"
                              >
                                <span className="text-slate-300 truncate">
                                  Div {idx + 1} ({div.orientation})
                                  {!metric && div.orientation === 'horizontal' && (
                                    <span className="text-slate-400 font-mono ml-1">
                                      {formatFeetInches(currentHeightFt)}
                                    </span>
                                  )}
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  {div.orientation === 'horizontal' ? (
                                    <input
                                      type="number"
                                      step={metric ? '10' : '1'}
                                      min="0"
                                      aria-label={`Move division ${idx + 1} height`}
                                      defaultValue={displayVal}
                                      key={`${div.id}_${displayVal}`}
                                      onBlur={(e) =>
                                        handleMoveHorizontalDivision(div.id, e.target.value)
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          handleMoveHorizontalDivision(
                                            div.id,
                                            (e.target as HTMLInputElement).value
                                          );
                                        }
                                      }}
                                      className="w-16 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-cyan-200 text-right"
                                    />
                                  ) : (
                                    <span className="text-slate-400 font-mono">
                                      {formatLength(
                                        Math.hypot(div.end.x - div.start.x, div.end.y - div.start.y),
                                        metric
                                      )}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    disabled={!removable}
                                    aria-label={`Remove division ${idx + 1}`}
                                    title={
                                      removable
                                        ? 'Remove division & merge regions'
                                        : 'Remove later divisions inside these regions first'
                                    }
                                    onClick={() => handleRemoveDivision(div.id)}
                                    className="p-0.5 rounded bg-slate-800 hover:bg-red-900/70 text-slate-400 hover:text-red-300 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Hosted Openings & Hosted Linear Features (Click-to-Select) */}
                  {(() => {
                    const hostedOps = openings.filter((o) => o.hostSurfaceId === selectedSurface.id);
                    const hostedLins = linearFeatures.filter(
                      (l) => l.hostSurfaceId === selectedSurface.id
                    );
                    return (
                      <div className="space-y-1.5">
                        <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2 space-y-1">
                          <div className="text-[10px] font-semibold text-amber-300">
                            Hosted Openings ({hostedOps.length})
                          </div>
                          {hostedOps.length > 0 ? (
                            <div className="space-y-1">
                              {hostedOps.map((op) => (
                                <button
                                  key={op.id}
                                  type="button"
                                  onMouseEnter={() => onHoverEntity?.(op.id)}
                                  onMouseLeave={() => onHoverEntity?.(null)}
                                  onClick={() => onSelect({ type: 'elevation', id: op.id })}
                                  className="w-full text-left rounded bg-slate-900/80 hover:bg-slate-800 border border-slate-800 px-2 py-1 flex items-center justify-between gap-2 cursor-pointer"
                                >
                                  <span className="truncate text-slate-200">
                                    {op.label || ELEVATION_OPENING_TYPE_LABELS[op.openingType]}
                                  </span>
                                  <span className="font-mono text-[10px] text-amber-300 shrink-0">
                                    {formatArea(polygonArea(op.polygon), metric)}
                                  </span>
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div className="text-[10px] text-slate-500">None hosted</div>
                          )}
                        </div>

                        <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2 space-y-1">
                          <div className="text-[10px] font-semibold text-rose-300">
                            Hosted Linear Features ({hostedLins.length})
                          </div>
                          {hostedLins.length > 0 ? (
                            <div className="space-y-1">
                              {hostedLins.map((lf) => (
                                <button
                                  key={lf.id}
                                  type="button"
                                  onMouseEnter={() => onHoverEntity?.(lf.id)}
                                  onMouseLeave={() => onHoverEntity?.(null)}
                                  onClick={() => onSelect({ type: 'elevation', id: lf.id })}
                                  className="w-full text-left rounded bg-slate-900/80 hover:bg-slate-800 border border-slate-800 px-2 py-1 flex items-center justify-between gap-2 cursor-pointer"
                                >
                                  <span className="truncate text-slate-200">
                                    {lf.label || ELEVATION_LINEAR_CATEGORY_LABELS[lf.category]}
                                  </span>
                                  <span className="font-mono text-[10px] text-rose-300 shrink-0">
                                    {formatLength(polylineLength(lf.points), metric)}
                                  </span>
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div className="text-[10px] text-slate-500">None hosted</div>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => requestDeleteSurface(selectedSurface)}
                      className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Delete Surface
                    </button>
                  </div>
                </div>
              </details>
              );
            })()}

            {/* Selected Opening Cutout Editor */}
            {selectedOpening && (
              <details
                open
                className="rounded-xl border border-slate-700 border-l-4 border-l-amber-400 bg-slate-900/70"
              >
                <summary className="cursor-pointer p-2.5 font-semibold text-slate-100 flex items-center justify-between gap-2">
                  <span className="truncate">
                    {selectedOpening.label ||
                      ELEVATION_OPENING_TYPE_LABELS[selectedOpening.openingType]}
                  </span>
                  <span className="text-[10px] font-mono text-amber-300 shrink-0">
                    {formatArea(polygonArea(selectedOpening.polygon), metric)}
                  </span>
                </summary>
                <div className="px-2.5 pb-3 space-y-2 border-t border-slate-800 pt-2.5 text-[11px]">
                  <label className="block space-y-1">
                    <span className="text-slate-400">Opening Label</span>
                    <input
                      type="text"
                      aria-label="Opening label"
                      value={selectedOpening.label ?? ''}
                      onChange={(e) =>
                        updateOpening(selectedOpening.id, (o) => ({
                          ...o,
                          label: e.target.value,
                        }))
                      }
                      placeholder="e.g. Front Window W1"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-slate-400">Opening Type</span>
                    <select
                      aria-label="Opening type"
                      value={selectedOpening.openingType}
                      onChange={(e) =>
                        updateOpening(selectedOpening.id, (o) => ({
                          ...o,
                          openingType: e.target.value as ElevationOpeningType,
                        }))
                      }
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                    >
                      {(Object.keys(ELEVATION_OPENING_TYPE_LABELS) as ElevationOpeningType[]).map(
                        (key) => (
                          <option key={key} value={key}>
                            {ELEVATION_OPENING_TYPE_LABELS[key]}
                          </option>
                        )
                      )}
                    </select>
                  </label>

                  <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Opening Area</span>
                      <span className="font-mono text-slate-100">
                        {formatArea(polygonArea(selectedOpening.polygon), metric)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Informational Perimeter</span>
                      <span className="font-mono text-slate-300">
                        {formatLength(polygonPerimeter(selectedOpening.polygon), metric)}
                      </span>
                    </div>
                  </div>

                  {/* Per-Layer Deduction Applicability (ELEV-B-C07) */}
                  <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Layer Deductions
                    </div>
                    {(['cladding', 'sheathing', 'wrb'] as const).map((layer) => (
                      <label
                        key={layer}
                        className="flex items-center justify-between cursor-pointer"
                      >
                        <span className="capitalize text-slate-300">Deduct from {layer}</span>
                        <input
                          type="checkbox"
                          aria-label={`Deduct opening from ${layer}`}
                          checked={selectedOpening.deductions[layer] === 'included'}
                          onChange={(e) =>
                            updateOpening(selectedOpening.id, (o) => ({
                              ...o,
                              deductions: {
                                ...o.deductions,
                                [layer]: e.target.checked ? 'included' : 'excluded',
                              },
                            }))
                          }
                        />
                      </label>
                    ))}
                  </div>

                  {/* Opt-In Geometry-Derived Opening Trim (ELEV-B-C07, ELEV-B-C12) */}
                  <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2 space-y-1.5">
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="font-semibold text-slate-200">Include Exterior Trim</span>
                      <input
                        type="checkbox"
                        aria-label="Include opening exterior trim"
                        checked={selectedOpening.exteriorTrim?.applicability === 'included'}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          updateOpening(selectedOpening.id, (o) => ({
                            ...o,
                            exteriorTrim: {
                              applicability: checked ? 'included' : 'excluded',
                              profile: o.exteriorTrim?.profile ?? 'perimeter',
                              material:
                                checked && !o.exteriorTrim?.material?.trim()
                                  ? DEFAULT_OPENING_TRIM_MATERIAL
                                  : o.exteriorTrim?.material ?? '',
                            },
                          }));
                        }}
                      />
                    </label>
                    {selectedOpening.exteriorTrim?.applicability === 'included' && (() => {
                      const currentMat = selectedOpening.exteriorTrim.material ?? '';
                      const isKnownPreset = (
                        OPENING_TRIM_MATERIAL_PRESETS as readonly string[]
                      ).includes(currentMat);
                      const isCustomMode =
                        !!customTrimOpeningIds[selectedOpening.id] || !isKnownPreset;
                      return (
                        <>
                          <label className="block space-y-0.5">
                            <span className="text-[10px] text-slate-400">Trim Profile</span>
                            <select
                              aria-label="Opening trim profile"
                              value={selectedOpening.exteriorTrim.profile}
                              onChange={(e) =>
                                updateOpening(selectedOpening.id, (o) => ({
                                  ...o,
                                  exteriorTrim: {
                                    applicability: 'included',
                                    profile: e.target.value as ElevationOpeningTrimProfile,
                                    material: o.exteriorTrim?.material ?? DEFAULT_OPENING_TRIM_MATERIAL,
                                  },
                                }))
                              }
                              className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-slate-100"
                            >
                              <option value="perimeter">Full Perimeter</option>
                              <option value="head_and_jambs">
                                Head &amp; Jambs (Rectangular Only)
                              </option>
                            </select>
                          </label>
                          {selectedOpening.exteriorTrim.profile === 'head_and_jambs' &&
                            !qualifyOpeningRectangle(selectedOpening.polygon).qualified && (
                              <p className="text-[10px] text-amber-300">
                                Irregular opening: Head &amp; Jambs requires an axis-aligned rectangle.
                              </p>
                            )}
                          <label className="block space-y-0.5">
                            <span className="text-[10px] text-slate-400">Trim Material</span>
                            <select
                              aria-label="Opening trim material preset"
                              value={isCustomMode ? '__custom__' : currentMat}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === '__custom__') {
                                  setCustomTrimOpeningIds((prev) => ({
                                    ...prev,
                                    [selectedOpening.id]: true,
                                  }));
                                  updateOpening(selectedOpening.id, (o) => ({
                                    ...o,
                                    exteriorTrim: {
                                      applicability: 'included',
                                      profile: o.exteriorTrim?.profile ?? 'perimeter',
                                      material: isKnownPreset ? '' : currentMat,
                                    },
                                  }));
                                } else {
                                  setCustomTrimOpeningIds((prev) => ({
                                    ...prev,
                                    [selectedOpening.id]: false,
                                  }));
                                  updateOpening(selectedOpening.id, (o) => ({
                                    ...o,
                                    exteriorTrim: {
                                      applicability: 'included',
                                      profile: o.exteriorTrim?.profile ?? 'perimeter',
                                      material: val,
                                    },
                                  }));
                                }
                              }}
                              className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-slate-100"
                            >
                              {OPENING_TRIM_MATERIAL_PRESETS.map((preset) => (
                                <option key={preset} value={preset}>
                                  {preset}
                                </option>
                              ))}
                              <option value="__custom__">Custom...</option>
                            </select>
                          </label>
                          {isCustomMode && (
                            <label className="block space-y-0.5">
                              <span className="text-[10px] text-slate-400">
                                Custom Trim Material (Required)
                              </span>
                              <input
                                type="text"
                                aria-label="Opening trim material"
                                placeholder="Enter custom trim material"
                                value={currentMat}
                                onChange={(e) =>
                                  updateOpening(selectedOpening.id, (o) => ({
                                    ...o,
                                    exteriorTrim: {
                                      applicability: 'included',
                                      profile: o.exteriorTrim?.profile ?? 'perimeter',
                                      material: e.target.value,
                                    },
                                  }))
                                }
                                className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-slate-100"
                              />
                            </label>
                          )}
                        </>
                      );
                    })()}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const remaining = entities.filter((e) => e.id !== selectedOpening.id);
                        onElevationChange(
                          pruneEmptyElevationAssemblies(assemblies, remaining),
                          remaining,
                          { type: 'none' }
                        );
                      }}
                      className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Delete Opening
                    </button>
                  </div>
                </div>
              </details>
            )}

            {/* Selected Linear Feature Editor */}
            {selectedLinear && (
              <details
                open
                className="rounded-xl border border-slate-700 border-l-4 border-l-rose-400 bg-slate-900/70"
              >
                <summary className="cursor-pointer p-2.5 font-semibold text-slate-100 flex items-center justify-between gap-2">
                  <span className="truncate">
                    {selectedLinear.label ||
                      ELEVATION_LINEAR_CATEGORY_LABELS[selectedLinear.category]}
                  </span>
                  <span className="text-[10px] font-mono text-rose-300 shrink-0">
                    {formatLength(polylineLength(selectedLinear.points), metric)}
                  </span>
                </summary>
                <div className="px-2.5 pb-3 space-y-2 border-t border-slate-800 pt-2.5 text-[11px]">
                  <label className="block space-y-1">
                    <span className="text-slate-400">Label</span>
                    <input
                      type="text"
                      aria-label="Linear feature label"
                      value={selectedLinear.label ?? ''}
                      onChange={(e) =>
                        updateLinear(selectedLinear.id, (l) => ({ ...l, label: e.target.value }))
                      }
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-400">Category</span>
                    <select
                      aria-label="Linear feature category"
                      value={selectedLinear.category}
                      onChange={(e) =>
                        updateLinear(selectedLinear.id, (l) => ({
                          ...l,
                          category: e.target.value as ElevationLinearCategory,
                        }))
                      }
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                    >
                      {(Object.keys(ELEVATION_LINEAR_CATEGORY_LABELS) as ElevationLinearCategory[]).map(
                        (key) => (
                          <option key={key} value={key}>
                            {ELEVATION_LINEAR_CATEGORY_LABELS[key]}
                          </option>
                        )
                      )}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-400">Material / Profile</span>
                    <input
                      type="text"
                      aria-label="Linear feature material"
                      value={selectedLinear.material ?? ''}
                      onChange={(e) =>
                        updateLinear(selectedLinear.id, (l) => ({
                          ...l,
                          material: e.target.value || undefined,
                        }))
                      }
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!selectedLinear.excluded}
                      onChange={(e) =>
                        updateLinear(selectedLinear.id, (l) => ({
                          ...l,
                          excluded: e.target.checked,
                        }))
                      }
                    />
                    <span>Exclude linear feature</span>
                  </label>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const remaining = entities.filter((e) => e.id !== selectedLinear.id);
                        onElevationChange(
                          pruneEmptyElevationAssemblies(assemblies, remaining),
                          remaining,
                          { type: 'none' }
                        );
                      }}
                      className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Delete Linear
                    </button>
                  </div>
                </div>
              </details>
            )}

            {/* Elevation Assemblies Overview (hidden while editing an active selection; trace-first creation) */}
            {!hasActiveElevationSelection && (
              <details
                open
                className="rounded-xl border border-slate-700 border-l-4 border-l-indigo-400 bg-slate-900/70"
              >
                <summary className="cursor-pointer p-2.5 font-semibold text-slate-100 flex items-center justify-between gap-2">
                  <span>Elevation Assemblies</span>
                  <span className="text-[11px] font-normal text-slate-400">
                    {assemblies.length} recorded
                  </span>
                </summary>
                <div className="px-2.5 pb-3 space-y-2 border-t border-slate-800 pt-2.5">
                  {assemblies.length > 0 ? (
                    <div className="space-y-2">
                      {assemblies.map((asm) => {
                        const env = asm.defaultEnvelope ?? DEFAULT_ELEVATION_ASSEMBLY_ENVELOPE;
                        const isFullEnvelope = env.sheathing !== 'none' || env.wrb !== 'none';
                        const asmSurfaces = surfaces.filter((s) => s.assemblyId === asm.id);
                        const primarySurface = asmSurfaces[0];
                        const firstEntity =
                          primarySurface ?? entities.find((e) => e.assemblyId === asm.id);
                        const asmGrossSf = asmSurfaces.reduce(
                          (sum, s) => sum + polygonArea(s.polygon),
                          0
                        );
                        const asmBounds = computeElevationGeometryBounds(entities, {
                          assemblyId: asm.id,
                        });
                        return (
                          <div
                            key={asm.id}
                            className="rounded-lg bg-slate-950/75 border border-slate-800 hover:border-sky-500/50 transition-colors p-2 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <button
                                type="button"
                                aria-label={`Edit ${asm.name}`}
                                onClick={() => {
                                  if (primarySurface) {
                                    onSelect({
                                      type: 'elevation',
                                      id: primarySurface.id,
                                      regionId: primarySurface.regions[0]?.id,
                                    });
                                  } else if (firstEntity) {
                                    onSelect({ type: 'elevation', id: firstEntity.id });
                                  }
                                }}
                                onMouseEnter={() =>
                                  onHoverEntity?.(primarySurface?.id ?? firstEntity?.id ?? null)
                                }
                                onMouseLeave={() => onHoverEntity?.(null)}
                                className="flex-1 text-left font-semibold text-slate-100 hover:text-sky-300 text-xs truncate cursor-pointer"
                              >
                                {asm.name}
                              </button>
                              {asmBounds && (
                                <button
                                  type="button"
                                  title="Locate / Zoom to Elevation"
                                  aria-label={`Locate ${asm.name}`}
                                  onClick={() => handleLocate({ assemblyId: asm.id })}
                                  className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 cursor-pointer"
                                >
                                  <Crosshair className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                title="Delete Assembly"
                                aria-label={`Delete ${asm.name}`}
                                onClick={() => requestDeleteAssembly(asm)}
                                className="p-1 rounded bg-slate-800 hover:bg-red-900/70 text-slate-400 hover:text-red-300 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>

                            <div className="flex items-center justify-between text-[10px] text-slate-400">
                              <span>
                                {asmSurfaces.length} surface(s) · {formatArea(asmGrossSf, metric)}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded font-semibold border ${
                                  isFullEnvelope
                                    ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40'
                                    : 'bg-slate-800 text-slate-300 border-slate-700'
                                }`}
                              >
                                {isFullEnvelope ? 'Full Envelope' : 'Cladding Only'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Trace your first elevation surface to auto-create{' '}
                      <strong className="text-slate-200">Elevation 1</strong>. Use{' '}
                      <strong className="text-slate-200">Target Elevation</strong> in Tool Options
                      to start new elevations or add disconnected surfaces to an existing one.
                    </p>
                  )}
                </div>
              </details>
            )}

            {/* Elevation Sheet & Calibration Card */}
            <details
              open={!state.underlay || !!calibration?.needsVerification}
              className="rounded-xl border border-slate-700 border-l-4 border-l-sky-400 bg-slate-900/70"
            >
              <summary className="cursor-pointer p-2.5 font-semibold text-slate-100 flex items-center justify-between gap-2">
                <span>Elevation Sheet &amp; Calibration</span>
                {calibration && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                      !calibration.needsVerification
                        ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/30'
                        : calibration.kind === 'preset_unverified'
                        ? 'bg-amber-950/80 text-amber-300 border border-amber-500/30'
                        : 'bg-slate-800 text-slate-300 border border-slate-700'
                    }`}
                  >
                    {calibration.shortLabel}
                  </span>
                )}
              </summary>
              <div className="px-2.5 pb-3 space-y-2.5 border-t border-slate-800 pt-2.5">
                {state.underlay ? (
                  <>
                    <div className="space-y-1 text-[11px] text-slate-300">
                      {state.underlay.pdfSource && (
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-400">Source Sheet</span>
                          <span className="text-slate-100 truncate font-medium">
                            {state.underlay.pdfSource.filename} · p.{state.underlay.pdfSource.page}
                          </span>
                        </div>
                      )}
                      {state.underlay.photoSource && (
                        <div
                          data-testid="elevation-photo-provenance"
                          className="rounded-lg border border-sky-700/40 bg-sky-950/30 p-2 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                              Site Photo Underlay
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 font-semibold">
                              {state.underlay.photoSource.rectified ? 'Rectified' : 'Flat'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-100 truncate font-medium">
                            {state.underlay.photoSource.filename}
                          </div>
                          {state.underlay.photoSource.rectification && (
                            <div className="text-[10px] text-slate-300">
                              Ref:{' '}
                              {state.underlay.photoSource.rectification.referencePresetLabel ||
                                `${state.underlay.photoSource.rectification.referenceWidthFeet.toFixed(2)}' × ${state.underlay.photoSource.rectification.referenceHeightFeet.toFixed(2)}'`}
                              {state.underlay.photoSource.rectification.cropped ? ' · Cropped' : ''}
                            </div>
                          )}
                          <p className="text-[10px] text-slate-400 leading-relaxed">
                            Single-plane site photo: measurements assume features lie on the rectified wall plane (out-of-plane projections and lens distortion may affect accuracy).
                          </p>
                        </div>
                      )}
                      {calibration && (
                        <p className="text-[11px] text-slate-400 leading-relaxed pt-0.5">
                          {calibration.detailLabel}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onToolChange('calibrate_scale')}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Ruler className="w-3.5 h-3.5" />
                        {calibration?.kind === 'preset_unverified'
                          ? 'Verify Scale'
                          : 'Calibrate with Tape'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelect({ type: 'underlay', id: 'underlay_main' })}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-medium cursor-pointer"
                      >
                        Sheet Settings
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    No elevation drawing sheet assigned yet. Use <strong className="text-slate-200">Import Drawing / Photo</strong> in the top bar to assign a PDF elevation sheet or site photo and establish scale.
                  </p>
                )}
              </div>
            </details>
          </>
        )}

        {tab === 'Geometry' && (
          <>
            <div className="rounded-xl border border-slate-700 border-l-4 border-l-cyan-400 bg-slate-900/70 p-3 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                Vertical Drawing Plane
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-400">Plane Orientation</span>
                  <span className="text-slate-100 font-medium">Vertical Elevation (2D)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Display Units</span>
                  <span className="text-slate-100 font-medium">
                    {metric ? 'Metric (m / m²)' : 'Imperial (ft / in / SF)'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Host Surfaces</span>
                  <span className="text-slate-100 font-medium">{surfaces.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Openings</span>
                  <span className="text-slate-100 font-medium">{openings.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Linear Features</span>
                  <span className="text-slate-100 font-medium">{linearFeatures.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Drawing Notes</span>
                  <span className="text-slate-100 font-medium">{annotationCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Diagnostic Host Gross</span>
                  <span className="text-slate-100 font-mono">
                    {formatArea(ledger.totals.diagnosticHostGrossSf, metric)}
                  </span>
                </div>
              </div>
            </div>

            {surfaces.length > 0 && (
              <details
                open
                className="rounded-xl border border-slate-700 border-l-4 border-l-emerald-400 bg-slate-900/70"
              >
                <summary className="cursor-pointer p-2.5 font-semibold text-slate-100">
                  Elevation Surfaces ({surfaces.length})
                </summary>
                <div className="px-2.5 pb-2.5 space-y-1.5 border-t border-slate-800 pt-2">
                  {surfaces.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onMouseEnter={() => onHoverEntity?.(s.id)}
                      onMouseLeave={() => onHoverEntity?.(null)}
                      onClick={() => {
                        onSelect({ type: 'elevation', id: s.id, regionId: s.regions[0]?.id });
                        setTab('Construction');
                      }}
                      className="w-full text-left rounded-lg bg-slate-950/70 hover:bg-slate-800/70 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="truncate text-slate-200">
                        {s.label || 'Elevation Surface'} ({s.regions.length} reg)
                      </span>
                      <span className="font-mono text-[10px] text-emerald-300 shrink-0">
                        {formatArea(polygonArea(s.polygon), metric)}
                      </span>
                    </button>
                  ))}
                </div>
              </details>
            )}

            {openings.length > 0 && (
              <details className="rounded-xl border border-slate-700 border-l-4 border-l-amber-400 bg-slate-900/70">
                <summary className="cursor-pointer p-2.5 font-semibold text-slate-100">
                  Opening Cutouts ({openings.length})
                </summary>
                <div className="px-2.5 pb-2.5 space-y-1.5 border-t border-slate-800 pt-2">
                  {openings.map((op) => (
                    <button
                      key={op.id}
                      type="button"
                      onMouseEnter={() => onHoverEntity?.(op.id)}
                      onMouseLeave={() => onHoverEntity?.(null)}
                      onClick={() => {
                        onSelect({ type: 'elevation', id: op.id });
                        setTab('Construction');
                      }}
                      className="w-full text-left rounded-lg bg-slate-950/70 hover:bg-slate-800/70 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="truncate text-slate-200">
                        {op.label || ELEVATION_OPENING_TYPE_LABELS[op.openingType]}
                      </span>
                      <span className="font-mono text-[10px] text-amber-300 shrink-0">
                        {formatArea(polygonArea(op.polygon), metric)}
                      </span>
                    </button>
                  ))}
                </div>
              </details>
            )}

            {linearFeatures.length > 0 && (
              <details className="rounded-xl border border-slate-700 border-l-4 border-l-rose-400 bg-slate-900/70">
                <summary className="cursor-pointer p-2.5 font-semibold text-slate-100">
                  Linear Features ({linearFeatures.length})
                </summary>
                <div className="px-2.5 pb-2.5 space-y-1.5 border-t border-slate-800 pt-2">
                  {linearFeatures.map((lf) => (
                    <button
                      key={lf.id}
                      type="button"
                      onMouseEnter={() => onHoverEntity?.(lf.id)}
                      onMouseLeave={() => onHoverEntity?.(null)}
                      onClick={() => {
                        onSelect({ type: 'elevation', id: lf.id });
                        setTab('Construction');
                      }}
                      className="w-full text-left rounded-lg bg-slate-950/70 hover:bg-slate-800/70 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="truncate text-slate-200">
                        {lf.label || ELEVATION_LINEAR_CATEGORY_LABELS[lf.category]}
                      </span>
                      <span className="font-mono text-[10px] text-rose-300 shrink-0">
                        {formatLength(polylineLength(lf.points), metric)}
                      </span>
                    </button>
                  ))}
                </div>
              </details>
            )}
          </>
        )}

        {tab === 'Quantities' && (
          <>
            {exteriorAuthorityLedger && onOpenExteriorAuthorityModal && (
              <ExteriorEnvelopeAuthorityBanner
                workspaceFamily="elevation"
                ledger={exteriorAuthorityLedger}
                onOpenModal={onOpenExteriorAuthorityModal}
                onApplyRecommendedSplit={onApplyRecommendedExteriorAuthority}
              />
            )}
            {/* Per-Assembly Scope Selector */}
            <div className="rounded-xl border border-slate-700 bg-slate-900/70 p-2.5 space-y-1 text-[11px]">
              <label className="block space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Quantity Scope
                </span>
                <select
                  aria-label="Quantities elevation scope"
                  value={effectiveQuantitiesScope}
                  onChange={(e) => setQuantitiesAssemblyScope(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                >
                  <option value="all">All Elevations (Sheet Total)</option>
                  {assemblies.map((asm) => (
                    <option key={asm.id} value={asm.id}>
                      {asm.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {quantitiesLedger.issues.length > 0 && (
              <div
                aria-label="Elevation measurement diagnostics"
                className="rounded-xl border border-amber-500/40 bg-amber-950/40 p-2.5 space-y-1.5 text-[11px]"
              >
                <div className="font-bold text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Measurement Diagnostics ({quantitiesLedger.issues.length})
                </div>
                <ul className="space-y-1 text-amber-100/90 list-disc pl-4">
                  {quantitiesLedger.issues.map((issue, idx) => (
                    <li key={`${issue.entityId}_${idx}`}>{issue.message}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Exterior Cladding */}
            <details
              open
              className="rounded-xl border border-slate-700 border-l-4 border-l-emerald-400 bg-slate-900/70"
            >
              <summary className="cursor-pointer p-2.5 font-semibold text-slate-100 flex items-center justify-between gap-2">
                <span>Exterior Cladding</span>
                <span className="font-mono text-emerald-300 text-[11px]">
                  {formatArea(quantitiesLedger.totals.measuredCladdingNetSf, metric)}
                </span>
              </summary>
              <div className="px-2.5 pb-2.5 space-y-2 border-t border-slate-800 pt-2">
                {quantitiesLedger.claddingRows.length > 0 ? (
                  quantitiesLedger.claddingRows.map((row) => (
                    <div
                      key={`${row.code}_${row.specification}`}
                      className="rounded-lg bg-slate-950/70 border border-slate-800 p-2 space-y-1"
                    >
                      <div className="flex justify-between gap-2">
                        <span className="font-medium text-slate-100">{row.specification}</span>
                        <span className="font-mono font-semibold text-emerald-300 shrink-0">
                          {formatArea(row.netAreaSf, metric)}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 flex justify-between">
                        <span>
                          Gross {formatArea(row.grossAreaSf, metric)} − Openings{' '}
                          {formatArea(row.deductedAreaSf, metric)}
                        </span>
                        <span>{row.regionCount} reg</span>
                      </div>
                      {effectiveQuantitiesScope === 'all' && row.byAssembly.length > 1 && (
                        <div className="pt-1 mt-1 border-t border-slate-800/80 space-y-0.5 text-[10px] text-slate-400">
                          {row.byAssembly.map((sub) => (
                            <div key={sub.assemblyId} className="flex justify-between gap-2">
                              <span className="truncate">{sub.assemblyName}</span>
                              <span className="font-mono text-slate-300 shrink-0">
                                {formatArea(sub.netAreaSf, metric)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-[11px] text-slate-400">
                    No measured exterior cladding recorded yet.
                  </p>
                )}
              </div>
            </details>

            {/* Exterior Sheathing */}
            <details
              open={quantitiesLedger.sheathingRows.length > 0}
              className="rounded-xl border border-slate-700 border-l-4 border-l-sky-400 bg-slate-900/70"
            >
              <summary className="cursor-pointer p-2.5 font-semibold text-slate-100 flex items-center justify-between gap-2">
                <span>Exterior Sheathing</span>
                <span className="font-mono text-sky-300 text-[11px]">
                  {formatArea(quantitiesLedger.totals.measuredSheathingNetSf, metric)}
                </span>
              </summary>
              <div className="px-2.5 pb-2.5 space-y-2 border-t border-slate-800 pt-2">
                {quantitiesLedger.sheathingRows.length > 0 ? (
                  quantitiesLedger.sheathingRows.map((row) => (
                    <div
                      key={`${row.code}_${row.specification}`}
                      className="rounded-lg bg-slate-950/70 border border-slate-800 p-2 space-y-1"
                    >
                      <div className="flex justify-between gap-2">
                        <span className="font-medium text-slate-100">{row.specification}</span>
                        <span className="font-mono font-semibold text-sky-300 shrink-0">
                          {formatArea(row.netAreaSf, metric)}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Gross {formatArea(row.grossAreaSf, metric)} − Openings{' '}
                        {formatArea(row.deductedAreaSf, metric)}
                      </div>
                      {effectiveQuantitiesScope === 'all' && row.byAssembly.length > 1 && (
                        <div className="pt-1 mt-1 border-t border-slate-800/80 space-y-0.5 text-[10px] text-slate-400">
                          {row.byAssembly.map((sub) => (
                            <div key={sub.assemblyId} className="flex justify-between gap-2">
                              <span className="truncate">{sub.assemblyName}</span>
                              <span className="font-mono text-slate-300 shrink-0">
                                {formatArea(sub.netAreaSf, metric)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Cladding Only mode active (sheathing excluded at assembly default).
                  </p>
                )}
              </div>
            </details>

            {/* Weather-Resistive Barrier (WRB) */}
            <details
              open={quantitiesLedger.wrbRows.length > 0 || quantitiesLedger.integratedWrbCount > 0}
              className="rounded-xl border border-slate-700 border-l-4 border-l-cyan-400 bg-slate-900/70"
            >
              <summary className="cursor-pointer p-2.5 font-semibold text-slate-100 flex items-center justify-between gap-2">
                <span>Weather-Resistive Barrier</span>
                <span className="font-mono text-cyan-300 text-[11px]">
                  {formatArea(quantitiesLedger.totals.measuredWrbNetSf, metric)}
                </span>
              </summary>
              <div className="px-2.5 pb-2.5 space-y-2 border-t border-slate-800 pt-2">
                {quantitiesLedger.wrbRows.map((row) => (
                  <div
                    key={`${row.code}_${row.specification}`}
                    className="rounded-lg bg-slate-950/70 border border-slate-800 p-2 space-y-1"
                  >
                    <div className="flex justify-between gap-2">
                      <span className="font-medium text-slate-100">{row.specification}</span>
                      <span className="font-mono font-semibold text-cyan-300 shrink-0">
                        {formatArea(row.netAreaSf, metric)}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Gross {formatArea(row.grossAreaSf, metric)} − Openings{' '}
                      {formatArea(row.deductedAreaSf, metric)}
                    </div>
                    {effectiveQuantitiesScope === 'all' && row.byAssembly.length > 1 && (
                      <div className="pt-1 mt-1 border-t border-slate-800/80 space-y-0.5 text-[10px] text-slate-400">
                        {row.byAssembly.map((sub) => (
                          <div key={sub.assemblyId} className="flex justify-between gap-2">
                            <span className="truncate">{sub.assemblyName}</span>
                            <span className="font-mono text-slate-300 shrink-0">
                              {formatArea(sub.netAreaSf, metric)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {quantitiesLedger.integratedWrbCount > 0 && (
                  <p className="text-[10px] text-cyan-300/90">
                    Integrated WRB sheathing active on {quantitiesLedger.integratedWrbCount} region(s) —
                    duplicate standalone housewrap suppressed.
                  </p>
                )}
                {quantitiesLedger.wrbRows.length === 0 && quantitiesLedger.integratedWrbCount === 0 && (
                  <p className="text-[11px] text-slate-400">
                    No standalone WRB measured.
                  </p>
                )}
              </div>
            </details>

            {/* Exterior Linear Trim & Flashing */}
            <details
              open={quantitiesLedger.linearRows.length > 0}
              className="rounded-xl border border-slate-700 border-l-4 border-l-rose-400 bg-slate-900/70"
            >
              <summary className="cursor-pointer p-2.5 font-semibold text-slate-100 flex items-center justify-between gap-2">
                <span>Exterior Trim &amp; Linear</span>
                <span className="font-mono text-rose-300 text-[11px]">
                  {formatLength(quantitiesLedger.totals.measuredLinearFt, metric)}
                </span>
              </summary>
              <div className="px-2.5 pb-2.5 space-y-1.5 border-t border-slate-800 pt-2">
                {quantitiesLedger.linearRows.length > 0 ? (
                  quantitiesLedger.linearRows.map((row) => (
                    <div
                      key={`${row.code}_${row.specification}`}
                      className="rounded-lg bg-slate-950/70 border border-slate-800 p-2 flex justify-between gap-2"
                    >
                      <span className="text-slate-100">{row.specification}</span>
                      <span className="font-mono font-semibold text-rose-300 shrink-0">
                        {formatLength(row.totalLengthFt, metric)}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-[11px] text-slate-400">
                    No explicit linear features or opt-in opening trim recorded.
                  </p>
                )}
              </div>
            </details>

            {/* Openings Summary (Informational Reference Only — ELEV-B-C07) */}
            <details className="rounded-xl border border-slate-700 border-l-4 border-l-amber-400 bg-slate-900/70">
              <summary className="cursor-pointer p-2.5 font-semibold text-slate-100 flex items-center justify-between gap-2">
                <span>Openings Reference</span>
                <span className="text-[10px] text-amber-300 font-normal">
                  {quantitiesLedger.openingSummary.count} item(s) · Info
                </span>
              </summary>
              <div className="px-2.5 pb-2.5 space-y-1.5 border-t border-slate-800 pt-2 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-400">Total Opening Area</span>
                  <span className="font-mono text-slate-100">
                    {formatArea(quantitiesLedger.openingSummary.totalAreaSf, metric)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Informational Perimeter</span>
                  <span className="font-mono text-slate-300">
                    {formatLength(quantitiesLedger.openingSummary.totalPerimeterFt, metric)}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 pt-0.5">
                  Informational only (non-additive). Enable Exterior Trim on individual openings or trace Linear Features to emit additive trim LF.
                </p>
              </div>
            </details>

            <p className="text-[10px] text-slate-500 leading-relaxed px-1">
              Elevation quantities remain workspace-local and independent from Floor, Roof, and Foundation totals.
            </p>
          </>
        )}
      </div>
    </aside>
  );
};
