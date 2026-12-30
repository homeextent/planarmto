import React, { useMemo, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { SelectionState } from '../../types';
import type { FoundationEntity, Point, WallOpening } from '../../engine/measurements/measurementTypes';
import { formatFoundationQuantity } from '../../engine/measurements/foundationUnits';
import { projectedArea } from '../../engine/measurements/roofMeasurements';
import {
  detectClosedWallLoops,
  type PadFootingEntity,
  type SlabEntity,
  type WallEntity,
} from '../../engine/measurements/foundation/foundationWallGraph';
import type { PierEntity } from '../../engine/measurements/foundation/foundationGraphController';
import { isCmuWallMaterial } from '../../engine/measurements/foundationMaterialCatalogue';
import { FoundationAssembliesOverviewCard } from './FoundationAssembliesOverviewCard';
import { FoundationWallsCard } from './FoundationWallsCard';
import { FoundationFootingCard } from './FoundationFootingCard';
import { FoundationExteriorCard } from './FoundationExteriorCard';
import { FoundationDrainageCard } from './FoundationDrainageCard';
import { FoundationSlabCard } from './FoundationSlabCard';
import { FoundationPierCard } from './FoundationPierCard';
import { FoundationSpecialistCard, foundationEntityLabel } from './FoundationSpecialistCard';
import { FoundationQuantitiesPanel } from './FoundationQuantitiesPanel';

type FoundationInspectorTab = 'Construction' | 'Geometry' | 'Quantities';

interface FoundationInspectorProps {
  workspaceId: string;
  entities: readonly FoundationEntity[];
  selection: SelectionState;
  metric: boolean;
  onSelect: (selection: SelectionState) => void;
  onDelete: () => void;
  onUpdateWalls: (
    wallIds: string[],
    patch: {
      widthFt?: number | null;
      heightFt?: number | null;
      material?: string;
      wallOpenings?: WallOpening[];
    }
  ) => void;
  onToggleWallStripFooting: (
    wallIds: string[],
    config: {
      enabled: boolean;
      widthFt: number;
      depthFt: number;
      material?: string;
      stepDropFt?: number | null;
    }
  ) => void;
  onToggleWallExterior: (
    wallIds: string[],
    purpose: 'waterproofing' | 'verticalInsulation',
    config: {
      enabled: boolean;
      material: string;
      thicknessFt?: number;
      heightFt?: number;
    }
  ) => void;
  onToggleWallDrainage: (
    wallIds: string[],
    config: {
      enabled: boolean;
      material: string;
      diameterFt?: number | null;
      pipeMaterial?: string;
      perforation?: 'perforated' | 'solid';
    }
  ) => void;
  onCreateInteriorSlab: (polygon: readonly Point[]) => void;
  onToggleSlabUnderLayer: (
    slabId: string,
    purpose: 'insulation' | 'granular',
    config: { enabled: boolean; material: string; depthFt: number }
  ) => void;
  onUpdateEntities: (
    entityIds: string[],
    updater: (entity: FoundationEntity) => FoundationEntity
  ) => void;
}

export const FoundationInspector: React.FC<FoundationInspectorProps> = ({
  workspaceId,
  entities,
  selection,
  metric,
  onSelect,
  onDelete,
  onUpdateWalls,
  onToggleWallStripFooting,
  onToggleWallExterior,
  onToggleWallDrainage,
  onCreateInteriorSlab,
  onToggleSlabUnderLayer,
  onUpdateEntities,
}) => {
  const [tab, setTab] = useState<FoundationInspectorTab>('Construction');

  const selectedIds = useMemo(() => {
    if (selection.type !== 'foundation') return [];
    return selection.ids ?? (selection.id ? [selection.id] : []);
  }, [selection]);

  const selectedEntities = useMemo(() => {
    const idSet = new Set(selectedIds);
    return entities.filter((e) => idSet.has(e.id));
  }, [entities, selectedIds]);

  const allWalls = useMemo(
    () => entities.filter((e): e is WallEntity => e.kind === 'foundationWall'),
    [entities]
  );

  const detectedLoops = useMemo(() => detectClosedWallLoops(allWalls), [allWalls]);

  const selectedWalls = useMemo(
    () => selectedEntities.filter((e): e is WallEntity => e.kind === 'foundationWall'),
    [selectedEntities]
  );

  const selectedSlabs = useMemo(
    () => selectedEntities.filter((e): e is SlabEntity => e.kind === 'slab'),
    [selectedEntities]
  );

  const selectedPads = useMemo(
    () =>
      selectedEntities.filter((e): e is PadFootingEntity => e.kind === 'padFooting'),
    [selectedEntities]
  );

  const selectedPiers = useMemo(
    () =>
      selectedEntities.filter((e): e is PierEntity => e.kind === 'foundationPier'),
    [selectedEntities]
  );

  const selectedSpecialists = useMemo(
    () =>
      selectedEntities.filter(
        (e) =>
          e.kind !== 'foundationWall' &&
          e.kind !== 'slab' &&
          e.kind !== 'padFooting' &&
          e.kind !== 'foundationPier'
      ),
    [selectedEntities]
  );

  const headerTitle =
    selectedEntities.length === 0
      ? 'Foundation Workspace'
      : selectedEntities.length === 1
        ? foundationEntityLabel(selectedEntities[0])
        : `${selectedEntities.length} Foundation Components`;

  return (
    <aside
      aria-label="Foundation inspector"
      className="w-80 bg-slate-900 border-l border-slate-700/80 flex flex-col h-full shrink-0 text-slate-100 text-xs select-none"
    >
      {/* Header */}
      <div className="px-3.5 py-3 border-b border-slate-700/80 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
            Foundation Inspector
          </div>
          <div className="text-sm font-semibold text-slate-100 truncate">
            {headerTitle}
          </div>
        </div>
        {selectedIds.length > 0 && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              aria-label="Delete selected foundation components"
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
              onClick={() => onSelect({ type: null, id: null })}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div role="tablist" aria-label="Foundation inspector tabs" className="grid grid-cols-3 border-b border-slate-700/80 bg-slate-950/40">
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
              <FoundationAssembliesOverviewCard
                workspaceId={workspaceId}
                entities={entities}
                detectedLoops={detectedLoops}
                metric={metric}
                onSelectIds={(ids) => onSelect({ type: 'foundation', id: ids[0] ?? null, ids })}
                onCreateInteriorSlab={onCreateInteriorSlab}
              />
            ) : (
              <>
                {selectedWalls.length > 0 && (
                  <>
                    <FoundationWallsCard
                      walls={selectedWalls}
                      metric={metric}
                      onUpdateWalls={onUpdateWalls}
                    />
                    <FoundationFootingCard
                      walls={selectedWalls}
                      pads={selectedPads}
                      allEntities={entities}
                      metric={metric}
                      onToggleWallStripFooting={onToggleWallStripFooting}
                      onUpdateEntities={onUpdateEntities}
                    />
                    <FoundationExteriorCard
                      walls={selectedWalls}
                      allEntities={entities}
                      metric={metric}
                      onToggleWallExterior={onToggleWallExterior}
                    />
                    <FoundationDrainageCard
                      walls={selectedWalls}
                      allEntities={entities}
                      metric={metric}
                      onToggleWallDrainage={onToggleWallDrainage}
                    />
                  </>
                )}

                {selectedWalls.length === 0 && selectedPads.length > 0 && (
                  <FoundationFootingCard
                    walls={[]}
                    pads={selectedPads}
                    allEntities={entities}
                    metric={metric}
                    onToggleWallStripFooting={onToggleWallStripFooting}
                    onUpdateEntities={onUpdateEntities}
                  />
                )}

                {selectedSlabs.length > 0 && (
                  <FoundationSlabCard
                    slabs={selectedSlabs}
                    allEntities={entities}
                    detectedLoops={detectedLoops}
                    metric={metric}
                    onUpdateEntities={onUpdateEntities}
                    onToggleSlabUnderLayer={onToggleSlabUnderLayer}
                    onCreateInteriorSlab={onCreateInteriorSlab}
                  />
                )}

                {selectedPiers.length > 0 && (
                  <FoundationPierCard
                    piers={selectedPiers}
                    onUpdateEntities={onUpdateEntities}
                  />
                )}

                {selectedSpecialists.length > 0 && (
                  <FoundationSpecialistCard
                    entities={selectedSpecialists}
                    metric={metric}
                    onUpdateEntities={onUpdateEntities}
                  />
                )}
              </>
            )}
          </>
        )}

        {tab === 'Geometry' && (
          <div className="space-y-2">
            {selectedEntities.length === 0 ? (
              <div className="rounded-lg border border-slate-700/80 bg-slate-950/60 p-3 text-slate-400">
                Select any foundation wall, slab, pad footing, or granular base shape to inspect traced geometry.
              </div>
            ) : (
              selectedEntities.map((entity) => {
                const isPoly = 'polygon' in entity;
                const areaSF = isPoly ? projectedArea(entity.polygon) : null;
                const lengthFt =
                  'start' in entity
                    ? Math.hypot(
                        entity.end.x - entity.start.x,
                        entity.end.y - entity.start.y
                      )
                    : null;

                return (
                  <div
                    key={entity.id}
                    className="rounded-lg border border-slate-700/80 bg-slate-950/60 p-3 space-y-1.5"
                  >
                    <div className="font-semibold text-slate-100">
                      {foundationEntityLabel(entity)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Source: {entity.source.reference}
                    </div>
                    {areaSF !== null && (
                      <div className="flex justify-between text-xs pt-1 border-t border-slate-800">
                        <span className="text-slate-400">Traced Area</span>
                        <span className="font-mono text-sky-300">
                          {formatFoundationQuantity(areaSF, 'SF', metric)}
                        </span>
                      </div>
                    )}
                    {lengthFt !== null && (
                      <div className="flex justify-between text-xs pt-1 border-t border-slate-800">
                        <span className="text-slate-400">Traced Length</span>
                        <span className="font-mono text-sky-300">
                          {formatFoundationQuantity(lengthFt, 'LF', metric)}
                        </span>
                      </div>
                    )}
                    {'widthFt' in entity && entity.widthFt !== null && (
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Width</span>
                        <span className="font-mono text-slate-200">
                          {metric
                            ? `${Math.round(entity.widthFt * 304.8)} mm`
                            : `${(entity.widthFt * 12).toFixed(1)}"`}
                        </span>
                      </div>
                    )}
                    {'heightFt' in entity && entity.heightFt !== null && (
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Height / Depth</span>
                        <span className="font-mono text-slate-200">
                          {formatFoundationQuantity(entity.heightFt, 'LF', metric)}
                        </span>
                      </div>
                    )}
                    {entity.kind === 'foundationWall' && (() => {
                      const wallOps = entity.foundation?.wallOpenings ?? [];
                      const deductedSF = wallOps.reduce(
                        (sum, o) => sum + o.widthFt * o.heightFt,
                        0
                      );
                      const isCmu = isCmuWallMaterial(entity.foundation?.material);
                      const grossFaceSF =
                        lengthFt !== null && entity.heightFt !== null
                          ? lengthFt * entity.heightFt
                          : null;
                      return (
                        <>
                          {isCmu && grossFaceSF !== null && (
                            <div className="flex justify-between text-xs">
                              <span className="text-slate-400">Net Block Face</span>
                              <span className="font-mono text-indigo-300">
                                {formatFoundationQuantity(
                                  Math.max(0, grossFaceSF - deductedSF),
                                  'SF',
                                  metric
                                )}
                              </span>
                            </div>
                          )}
                          <div className="flex justify-between text-xs">
                            <span className="text-slate-400">Openings</span>
                            <span className="font-mono text-slate-200">
                              {wallOps.length > 0
                                ? `${wallOps.length} (${formatFoundationQuantity(deductedSF, 'SF', metric)} deducted)`
                                : '0'}
                            </span>
                          </div>
                        </>
                      );
                    })()}
                    {entity.kind === 'foundationPier' && (
                      <>
                        <div className="flex justify-between text-xs pt-1 border-t border-slate-800">
                          <span className="text-slate-400">Location (X, Y)</span>
                          <span className="font-mono text-sky-300">
                            {metric
                              ? `${(entity.point.x * 0.3048).toFixed(2)} m, ${(entity.point.y * 0.3048).toFixed(2)} m`
                              : `${entity.point.x.toFixed(2)}', ${entity.point.y.toFixed(2)}'`}
                          </span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400">Pier Count</span>
                          <span className="font-mono text-amber-300">
                            {entity.count} EA
                          </span>
                        </div>
                      </>
                    )}
                    {'depthFt' in entity && entity.depthFt !== null && (
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Thickness / Depth</span>
                        <span className="font-mono text-slate-200">
                          {metric
                            ? `${Math.round(entity.depthFt * 304.8)} mm`
                            : `${(entity.depthFt * 12).toFixed(1)}"`}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'Quantities' && (
          <FoundationQuantitiesPanel
            workspaceId={workspaceId}
            entities={entities}
            selectedIds={selectedIds}
            metric={metric}
          />
        )}
      </div>
    </aside>
  );
};
