import React, { useMemo, useState } from 'react';
import { Layers, Trash2, X } from 'lucide-react';
import type { SelectionState } from '../../types';
import type { Point, RoofEntity } from '../../engine/measurements/measurementTypes';
import { edgeLength, projectedArea } from '../../engine/measurements/roofMeasurements';
import { resizeRoofRectangle } from '../../engine/measurements/roofEditing';
import { resizeRectangle } from '../../engine/precisionDrafting';
import {
  roofAssemblyMembers,
  roofConstructionScope,
} from '../../engine/measurements/roofSelection';
import { formatRoofQuantity } from '../roofQuantityPresentation';
import { RoofOverviewCard } from './RoofOverviewCard';
import { RoofPlanesCard } from './RoofPlanesCard';
import { RoofPerimeterCard } from './RoofPerimeterCard';
import { RoofSoffitCard } from './RoofSoffitCard';
import { RoofInsulationCard } from './RoofInsulationCard';
import { RoofQuantitiesPanel } from './RoofQuantitiesPanel';

type RoofInspectorTab = 'Construction' | 'Geometry' | 'Quantities';

export interface RoofInspectorProps {
  workspaceId: string;
  entities: readonly RoofEntity[];
  selection: SelectionState;
  metric: boolean;
  onChange: (next: RoofEntity[]) => boolean;
  onSelect: (selection: SelectionState) => void;
  onDelete: () => void;
  onIdentifyEdges: (ids: string[]) => void;
  onIdentifySegment?: (
    segment: { start: Point; end: Point; label?: string } | null
  ) => void;
}

export const RoofInspector: React.FC<RoofInspectorProps> = ({
  workspaceId,
  entities,
  selection,
  metric,
  onChange,
  onSelect,
  onDelete,
  onIdentifyEdges,
  onIdentifySegment,
}) => {
  const [tab, setTab] = useState<RoofInspectorTab>('Construction');
  const [resizeError, setResizeError] = useState<string | null>(null);

  const entityList = useMemo(() => [...entities], [entities]);
  const byId = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);

  const names = useMemo(
    () =>
      new Map(
        entities.map((q, i) => [
          q.id,
          `${
            q.kind === 'roofPlane'
              ? 'Roof plane'
              : q.kind === 'roofEdge'
                ? 'Roof edge'
                : q.kind === 'roofOpening'
                  ? 'Roof opening'
                  : q.purpose === 'soffit'
                    ? 'Soffit area'
                    : 'Insulation area'
          } ${i + 1}`,
        ])
      ),
    [entities]
  );

  const selectedIds = useMemo(() => {
    if (selection.type !== 'roof') return [];
    const raw = selection.ids ?? (selection.id ? [selection.id] : []);
    return raw.filter((id) => byId.has(id));
  }, [selection, byId]);

  const selectedEntities = useMemo(
    () => selectedIds.map((id) => byId.get(id)!).filter(Boolean),
    [selectedIds, byId]
  );

  const singleSelected = selectedEntities.length === 1 ? selectedEntities[0] : null;
  const selectedPlanes = useMemo(
    () =>
      selectedEntities.filter(
        (e): e is Extract<RoofEntity, { kind: 'roofPlane' }> => e.kind === 'roofPlane'
      ),
    [selectedEntities]
  );
  const selectedOpenings = useMemo(
    () =>
      selectedEntities.filter(
        (e): e is Extract<RoofEntity, { kind: 'roofOpening' }> => e.kind === 'roofOpening'
      ),
    [selectedEntities]
  );
  const selectedEdge =
    singleSelected?.kind === 'roofEdge' ? singleSelected : null;
  const selectedManualSoffit =
    singleSelected?.kind === 'roofSurface' &&
    singleSelected.purpose === 'soffit' &&
    !singleSelected.derivation
      ? singleSelected
      : null;
  const selectedManualInsulation =
    singleSelected?.kind === 'roofSurface' &&
    singleSelected.purpose === 'insulation' &&
    !singleSelected.derivation
      ? singleSelected
      : null;

  const constructionScope = useMemo(
    () => roofConstructionScope(entityList, selectedIds),
    [entityList, selectedIds]
  );

  const derivedFromSelection =
    singleSelected?.kind === 'roofSurface' ? singleSelected.derivation : undefined;

  const sourcePlaneIds = useMemo(() => {
    if (derivedFromSelection) return derivedFromSelection.planeIds;
    if (constructionScope?.kind === 'assembly') return constructionScope.planeIds;
    if (singleSelected?.kind === 'roofPlane' && !singleSelected.roofGroupId) {
      return [singleSelected.id];
    }
    return [];
  }, [derivedFromSelection, constructionScope, singleSelected]);

  // Assembly shortcut when a member of a roofGroupId is selected
  const assemblyMemberTarget = useMemo(() => {
    const member = selectedEntities.find(
      (e) => (e.kind === 'roofPlane' || e.kind === 'roofEdge') && Boolean(e.roofGroupId)
    );
    if (!member) return null;
    try {
      const members = roofAssemblyMembers(entityList, member.id);
      const selectedSet = new Set(selectedIds);
      const alreadyAllSelected = members.every((id) => selectedSet.has(id));
      return alreadyAllSelected ? null : members;
    } catch {
      return null;
    }
  }, [selectedEntities, entityList, selectedIds]);

  const headerTitle =
    selectedEntities.length === 0
      ? 'Roof Workspace'
      : constructionScope?.kind === 'assembly'
        ? 'Roof Assembly'
        : selectedEntities.length === 1
          ? names.get(selectedEntities[0].id) ?? 'Roof Entity'
          : `${selectedEntities.length} Roof Components`;

  const updatePlanes = (
    planeIds: string[],
    patch: Partial<Pick<Extract<RoofEntity, { kind: 'roofPlane' }>, 'pitchRise' | 'slopeDegrees'>>
  ): boolean => {
    const idSet = new Set(planeIds);
    return onChange(
      entityList.map((entity) =>
        entity.kind === 'roofPlane' && idSet.has(entity.id)
          ? { ...entity, ...patch }
          : entity
      )
    );
  };

  const updateOpenings = (
    openingIds: string[],
    patch: Partial<Pick<Extract<RoofEntity, { kind: 'roofOpening' }>, 'deduction'>>
  ): boolean => {
    const idSet = new Set(openingIds);
    return onChange(
      entityList.map((entity) =>
        entity.kind === 'roofOpening' && idSet.has(entity.id)
          ? { ...entity, ...patch }
          : entity
      )
    );
  };

  const singleRectangleDims = useMemo(() => {
    if (
      !singleSelected ||
      !('polygon' in singleSelected) ||
      singleSelected.polygon.length !== 4 ||
      (singleSelected.kind === 'roofSurface' && singleSelected.derivation)
    ) {
      return null;
    }
    const a = singleSelected.polygon[0];
    const b = singleSelected.polygon[2];
    const width = Math.abs(b.x - a.x);
    const depth = Math.abs(b.y - a.y);
    try {
      resizeRectangle(singleSelected.polygon, width, depth);
      return { width, depth };
    } catch {
      return null;
    }
  }, [singleSelected]);

  const lengthFactor = metric ? 0.3048 : 1;
  const lengthUnit = metric ? 'm' : 'ft';

  return (
    <aside
      aria-label="Roof inspector"
      className="w-80 bg-slate-900 border-l border-slate-700/80 flex flex-col h-full shrink-0 text-slate-100 text-xs select-none"
    >
      {/* Header */}
      <div className="px-3.5 py-3 border-b border-slate-700/80 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Roof Inspector
            </div>
            <div className="text-sm font-semibold text-slate-100 truncate">{headerTitle}</div>
          </div>
          {selectedIds.length > 0 && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="Delete selected"
                title="Delete selected"
                onClick={onDelete}
                className="p-1.5 rounded bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800/70"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Clear selection"
                title="Clear selection"
                onClick={() => onSelect({ type: 'none' })}
                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {assemblyMemberTarget && (
          <button
            type="button"
            onClick={() => onSelect({ type: 'roof', ids: assemblyMemberTarget })}
            className="w-full flex items-center justify-center gap-1.5 rounded bg-sky-900/60 hover:bg-sky-800/80 border border-sky-700/70 px-2.5 py-1.5 text-[11px] font-medium text-sky-200 transition-colors"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Select entire roof assembly</span>
          </button>
        )}
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Roof inspector tabs"
        className="grid grid-cols-3 border-b border-slate-700/80 bg-slate-950/40"
      >
        {(['Construction', 'Geometry', 'Quantities'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`py-2 text-[11px] font-semibold border-b-2 transition-colors ${
              tab === t
                ? 'border-sky-400 text-sky-300 bg-slate-900/70'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {tab === 'Construction' && (
          <>
            {selectedEntities.length === 0 ? (
              <RoofOverviewCard
                entities={entities}
                names={names}
                metric={metric}
                onSelectIds={(ids) =>
                  onSelect(
                    ids.length === 0
                      ? { type: 'none' }
                      : ids.length === 1
                        ? { type: 'roof', id: ids[0] }
                        : { type: 'roof', ids }
                  )
                }
              />
            ) : (
              <>
                <RoofPlanesCard
                  planes={selectedPlanes}
                  openings={selectedOpenings}
                  onUpdatePlanes={updatePlanes}
                  onUpdateOpenings={updateOpenings}
                />

                <RoofPerimeterCard
                  entities={entities}
                  selectedEdge={selectedEdge}
                  selectedStandalonePlane={
                    singleSelected?.kind === 'roofPlane' && !singleSelected.roofGroupId
                      ? singleSelected
                      : null
                  }
                  constructionScope={constructionScope}
                  metric={metric}
                  onChange={onChange}
                  onIdentifyEdges={onIdentifyEdges}
                  onIdentifySegment={onIdentifySegment}
                />

                {(!derivedFromSelection || derivedFromSelection.purpose === 'soffit') && (
                  <RoofSoffitCard
                    entities={entities}
                    sourcePlaneIds={sourcePlaneIds}
                    selectedManualSoffit={selectedManualSoffit}
                    selectedStandalonePlane={
                      singleSelected?.kind === 'roofPlane' && !singleSelected.roofGroupId
                        ? singleSelected
                        : null
                    }
                    names={names}
                    metric={metric}
                    onChange={onChange}
                    onIdentifyEdges={onIdentifyEdges}
                  />
                )}

                {(!derivedFromSelection || derivedFromSelection.purpose === 'insulation') && (
                  <RoofInsulationCard
                    entities={entities}
                    sourcePlaneIds={sourcePlaneIds}
                    selectedManualInsulation={selectedManualInsulation}
                    names={names}
                    metric={metric}
                    onChange={onChange}
                    onIdentifyEdges={onIdentifyEdges}
                  />
                )}

                {derivedFromSelection && (
                  <div className="rounded-lg border border-sky-700/70 bg-sky-950/30 p-2.5 text-[11px] text-sky-200 space-y-1">
                    <div className="font-semibold">Derived surface — group controlled</div>
                    <p className="text-slate-300">
                      Revise dimensions, basis, material, or thickness using the derivation card
                      above. Individual geometry edits are unavailable.
                    </p>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {tab === 'Geometry' && (
          <div className="space-y-2">
            {selectedEntities.length === 0 ? (
              <div className="rounded-lg border border-slate-700/80 bg-slate-950/60 p-3 text-slate-400">
                Select any roof plane, edge, opening, or surface to inspect traced geometry.
              </div>
            ) : (
              <>
                {singleSelected && singleRectangleDims && (
                  <div className="rounded-lg border border-slate-700/80 bg-slate-950/60 p-3 space-y-2">
                    <div className="text-[11px] font-semibold text-slate-200">
                      Resize Rectangular Footprint ({lengthUnit})
                    </div>
                    {resizeError && (
                      <div role="alert" className="text-[11px] text-amber-300">
                        {resizeError}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-slate-400">
                          Projected width ({lengthUnit})
                        </span>
                        <input
                          type="number"
                          aria-label={`Projected width (${lengthUnit})`}
                          step="any"
                          min={0.1}
                          defaultValue={Number((singleRectangleDims.width * lengthFactor).toFixed(4))}
                          key={`${singleSelected.id}:w:${singleRectangleDims.width}:${lengthUnit}`}
                          onBlur={(ev) => {
                            const raw = Number(ev.target.value);
                            if (!Number.isFinite(raw) || raw <= 0) return;
                            try {
                              const next = resizeRoofRectangle(
                                entityList,
                                singleSelected.id,
                                raw / lengthFactor,
                                singleRectangleDims.depth
                              );
                              onChange(next);
                              setResizeError(null);
                            } catch (err) {
                              setResizeError(err instanceof Error ? err.message : String(err));
                            }
                          }}
                          className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                        />
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-slate-400">
                          Projected depth ({lengthUnit})
                        </span>
                        <input
                          type="number"
                          aria-label={`Projected depth (${lengthUnit})`}
                          step="any"
                          min={0.1}
                          defaultValue={Number((singleRectangleDims.depth * lengthFactor).toFixed(4))}
                          key={`${singleSelected.id}:d:${singleRectangleDims.depth}:${lengthUnit}`}
                          onBlur={(ev) => {
                            const raw = Number(ev.target.value);
                            if (!Number.isFinite(raw) || raw <= 0) return;
                            try {
                              const next = resizeRoofRectangle(
                                entityList,
                                singleSelected.id,
                                singleRectangleDims.width,
                                raw / lengthFactor
                              );
                              onChange(next);
                              setResizeError(null);
                            } catch (err) {
                              setResizeError(err instanceof Error ? err.message : String(err));
                            }
                          }}
                          className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {selectedEntities.map((entity) => {
                  const isPoly = 'polygon' in entity;
                  const areaSF = isPoly ? projectedArea(entity.polygon) : null;
                  const planLenFt =
                    entity.kind === 'roofEdge'
                      ? Math.hypot(
                          entity.end.x - entity.start.x,
                          entity.end.y - entity.start.y
                        )
                      : null;
                  const slopedLenFt =
                    entity.kind === 'roofEdge'
                      ? (() => {
                          const parent = entities.find(
                            (p): p is Extract<RoofEntity, { kind: 'roofPlane' }> =>
                              p.kind === 'roofPlane' && entity.planeIds.includes(p.id)
                          );
                          return parent
                            ? edgeLength(
                                entity.start,
                                entity.end,
                                parent.pitchRise,
                                parent.slopeDegrees
                              )
                            : null;
                        })()
                      : null;

                  return (
                    <div
                      key={entity.id}
                      className="rounded-lg border border-slate-700/80 bg-slate-950/60 p-3 space-y-1.5"
                    >
                      <div className="font-semibold text-slate-100">
                        {names.get(entity.id) ?? entity.kind}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Source: {entity.source.reference}
                      </div>
                      {areaSF !== null && (
                        <div className="flex justify-between text-xs pt-1 border-t border-slate-800">
                          <span className="text-slate-400">Projected polygon</span>
                          <span className="font-mono text-sky-300">
                            {formatRoofQuantity(areaSF, 'SF', metric)}
                          </span>
                        </div>
                      )}
                      {entity.kind === 'roofPlane' && (
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400">Pitch</span>
                          <span className="font-mono text-slate-200">
                            {entity.pitchRise === null ? 'Pending' : `${entity.pitchRise}:12`}
                          </span>
                        </div>
                      )}
                      {planLenFt !== null && (
                        <div className="flex justify-between text-xs pt-1 border-t border-slate-800">
                          <span className="text-slate-400">Plan length</span>
                          <span className="font-mono text-sky-300">
                            {formatRoofQuantity(planLenFt, 'LF', metric)}
                          </span>
                        </div>
                      )}
                      {slopedLenFt !== null && (
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400">Actual sloped length</span>
                          <span className="font-mono text-emerald-300">
                            {formatRoofQuantity(slopedLenFt, 'LF', metric)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            )}
          </div>
        )}

        {tab === 'Quantities' && (
          <RoofQuantitiesPanel
            workspaceId={workspaceId}
            entities={entities}
            selectedIds={selectedIds}
            selectionHasMultiIds={selection.type === 'roof' && Boolean(selection.ids)}
            names={names}
            metric={metric}
            onSelect={onSelect}
          />
        )}
      </div>
    </aside>
  );
};
