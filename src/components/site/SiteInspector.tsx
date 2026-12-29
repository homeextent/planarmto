import React, { useMemo, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { SelectionState } from '../../types';
import type { SiteEntity } from '../../engine/measurements/measurementTypes';
import { projectedArea } from '../../engine/measurements/roofMeasurements';
import {
  siteEntityLabel,
  siteRegionDepthUsesShallowUnits,
} from '../../engine/measurements/site/siteController';
import {
  formatSiteDepthDisplay,
  formatSiteQuantity,
} from '../../engine/measurements/site/siteTakeoff';
import { SiteOverviewCard } from './SiteOverviewCard';
import { SiteEarthworksCard } from './SiteEarthworksCard';
import { SiteHardscapeCard } from './SiteHardscapeCard';
import { SiteLandscapeCard } from './SiteLandscapeCard';
import { SiteQuantitiesPanel } from './SiteQuantitiesPanel';

type SiteInspectorTab = 'Construction' | 'Geometry' | 'Quantities';

interface SiteInspectorProps {
  workspaceId: string;
  entities: readonly SiteEntity[];
  selection: SelectionState;
  metric: boolean;
  onSelect: (selection: SelectionState) => void;
  onDelete: () => void;
  onUpdateEntities: (
    entityIds: string[],
    updater: (entity: SiteEntity) => SiteEntity
  ) => void;
}

function polygonPerimeter(pts: ReadonlyArray<{ x: number; y: number }>): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return sum;
}

export const SiteInspector: React.FC<SiteInspectorProps> = ({
  workspaceId,
  entities,
  selection,
  metric,
  onSelect,
  onDelete,
  onUpdateEntities,
}) => {
  const [tab, setTab] = useState<SiteInspectorTab>('Construction');

  const selectedIds = useMemo(() => {
    if (selection.type !== 'site') return [];
    return selection.ids ?? (selection.id ? [selection.id] : []);
  }, [selection]);

  const selectedEntities = useMemo(() => {
    const idSet = new Set(selectedIds);
    return entities.filter((e) => idSet.has(e.id));
  }, [entities, selectedIds]);

  const selectedEarthworks = useMemo(
    () =>
      selectedEntities.filter(
        (e) =>
          (e.kind === 'siteRegion' && (e.purpose === 'excavation' || e.purpose === 'fill')) ||
          (e.kind === 'siteLine' && e.purpose === 'trench')
      ),
    [selectedEntities]
  );

  const selectedHardscapes = useMemo(
    () =>
      selectedEntities.filter(
        (e): e is Extract<SiteEntity, { kind: 'siteRegion' }> =>
          e.kind === 'siteRegion' && e.purpose === 'hardscape'
      ),
    [selectedEntities]
  );

  const selectedLandscapes = useMemo(
    () =>
      selectedEntities.filter(
        (e): e is Extract<SiteEntity, { kind: 'siteRegion' }> =>
          e.kind === 'siteRegion' && e.purpose === 'landscape'
      ),
    [selectedEntities]
  );

  const headerTitle =
    selectedEntities.length === 0
      ? 'Site Workspace'
      : selectedEntities.length === 1
        ? siteEntityLabel(selectedEntities[0])
        : `${selectedEntities.length} Site Components`;

  return (
    <aside
      aria-label="Site inspector"
      className="w-80 bg-slate-900 border-l border-slate-700/80 flex flex-col h-full shrink-0 text-slate-100 text-xs select-none"
    >
      {/* Header */}
      <div className="px-3.5 py-3 border-b border-slate-700/80 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-wider text-sky-400 font-semibold">
            Site Inspector
          </div>
          <div className="text-sm font-semibold text-slate-100 truncate">
            {headerTitle}
          </div>
        </div>
        {selectedIds.length > 0 && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              aria-label="Delete selected site components"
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

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Site inspector tabs"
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
              <SiteOverviewCard
                entities={entities}
                metric={metric}
                onSelectIds={(ids) =>
                  onSelect(
                    ids.length === 1
                      ? { type: 'site', id: ids[0] }
                      : { type: 'site', ids }
                  )
                }
              />
            ) : (
              <>
                {selectedEarthworks.length > 0 && (
                  <SiteEarthworksCard
                    entities={selectedEarthworks}
                    metric={metric}
                    onUpdateEntities={onUpdateEntities}
                  />
                )}
                {selectedHardscapes.length > 0 && (
                  <SiteHardscapeCard
                    entities={selectedHardscapes}
                    metric={metric}
                    onUpdateEntities={onUpdateEntities}
                  />
                )}
                {selectedLandscapes.length > 0 && (
                  <SiteLandscapeCard
                    entities={selectedLandscapes}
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
                Select any site region or utility trench to inspect traced area, perimeter, length, or vertices. Drag corner/endpoint handles directly in Select &amp; Move [V].
              </div>
            ) : (
              selectedEntities.map((entity) => {
                const areaSF =
                  entity.kind === 'siteRegion' ? projectedArea(entity.polygon) : null;
                const perimLF =
                  entity.kind === 'siteRegion' ? polygonPerimeter(entity.polygon) : null;
                const lengthFt =
                  entity.kind === 'siteLine'
                    ? Math.hypot(
                        entity.end.x - entity.start.x,
                        entity.end.y - entity.start.y
                      )
                    : null;
                const shallow =
                  entity.kind === 'siteRegion' &&
                  siteRegionDepthUsesShallowUnits(entity.purpose, entity.site?.preset);

                return (
                  <div
                    key={entity.id}
                    className="rounded-lg border border-slate-700/80 bg-slate-950/60 p-3 space-y-1.5"
                  >
                    <div className="font-semibold text-slate-100">
                      {siteEntityLabel(entity)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Source: {entity.source.reference}
                    </div>
                    {areaSF !== null && (
                      <div className="flex justify-between text-xs pt-1 border-t border-slate-800">
                        <span className="text-slate-400">Traced Area</span>
                        <span className="font-mono text-sky-300">
                          {formatSiteQuantity(areaSF, 'SF', metric)}
                        </span>
                      </div>
                    )}
                    {perimLF !== null && (
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Perimeter</span>
                        <span className="font-mono text-slate-200">
                          {formatSiteQuantity(perimLF, 'LF', metric)}
                        </span>
                      </div>
                    )}
                    {entity.kind === 'siteRegion' && (
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Vertices</span>
                        <span className="font-mono text-slate-200">
                          {entity.polygon.length}
                        </span>
                      </div>
                    )}
                    {lengthFt !== null && (
                      <div className="flex justify-between text-xs pt-1 border-t border-slate-800">
                        <span className="text-slate-400">Traced Length</span>
                        <span className="font-mono text-sky-300">
                          {formatSiteQuantity(lengthFt, 'LF', metric)}
                        </span>
                      </div>
                    )}
                    {entity.kind === 'siteLine' && entity.purpose === 'trench' && (
                      <>
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400">Trench Width</span>
                          <span className="font-mono text-slate-200">
                            {formatSiteDepthDisplay(entity.widthFt, false, metric)}
                          </span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400">Trench Depth</span>
                          <span className="font-mono text-slate-200">
                            {formatSiteDepthDisplay(entity.depthFt, false, metric)}
                          </span>
                        </div>
                      </>
                    )}
                    {entity.kind === 'siteRegion' && entity.depthFt !== null && (
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Depth / Thickness</span>
                        <span className="font-mono text-slate-200">
                          {formatSiteDepthDisplay(entity.depthFt, shallow, metric)}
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
          <SiteQuantitiesPanel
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
