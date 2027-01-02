import React, { useMemo, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { SelectionState } from '../../types';
import {
  getSiteLinePoints,
  type SiteDeckFramingSpec,
  type SiteEntity,
} from '../../engine/measurements/measurementTypes';
import { projectedArea } from '../../engine/measurements/roofMeasurements';
import {
  SITE_DECK_FOOTING_MODE_LABELS,
  SITE_UTILITY_SERVICE_LABELS,
  computeDeckFramingGeometry,
  getEnabledTrenchServices,
  getSiteUtilityMaterialLabel,
  siteLineLength,
} from '../../engine/measurements/site/siteMeasurements';
import {
  getDeckChildEdges,
  siteEntityLabel,
  siteRegionDepthUsesShallowUnits,
} from '../../engine/measurements/site/siteController';
import {
  formatSiteDepthDisplay,
  formatSiteFeetInches,
  formatSiteQuantity,
} from '../../engine/measurements/site/siteTakeoff';
import type { DimensionalJoistMaxStockFt } from '../../engine/measurements/joistSpanRules';
import { SiteOverviewCard } from './SiteOverviewCard';
import { SiteEarthworksCard } from './SiteEarthworksCard';
import { SiteHardscapeCard } from './SiteHardscapeCard';
import { SiteLandscapeCard } from './SiteLandscapeCard';
import { SiteLinearStructureCard } from './SiteLinearStructureCard';
import { SitePointFeatureCard } from './SitePointFeatureCard';
import { SiteDeckCard } from './SiteDeckCard';
import { SiteQuantitiesPanel } from './SiteQuantitiesPanel';

type SiteInspectorTab = 'Construction' | 'Geometry' | 'Quantities';

interface SiteInspectorProps {
  workspaceId: string;
  entities: readonly SiteEntity[];
  selection: SelectionState;
  metric: boolean;
  maxDimensionalJoistStockFt?: DimensionalJoistMaxStockFt;
  onSelect: (selection: SelectionState) => void;
  onDelete: () => void;
  onUpdateEntities: (
    entityIds: string[],
    updater: (entity: SiteEntity) => SiteEntity
  ) => void;
  onUpdateDeckFraming: (
    deckIds: string[],
    patch: Partial<SiteDeckFramingSpec>
  ) => number;
  onMarkOpenDeckEdgesAsRailing: (deckIds: string[]) => void;
  onIdentifyEdges?: (edgeIds: string[]) => void;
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
  maxDimensionalJoistStockFt,
  onSelect,
  onDelete,
  onUpdateEntities,
  onUpdateDeckFraming,
  onMarkOpenDeckEdgesAsRailing,
  onIdentifyEdges,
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

  const selectedExcavations = useMemo(
    () =>
      selectedEntities.filter(
        (e): e is Extract<SiteEntity, { kind: 'siteRegion' }> =>
          e.kind === 'siteRegion' && e.purpose === 'excavation'
      ),
    [selectedEntities]
  );

  const selectedTrenches = useMemo(
    () =>
      selectedEntities.filter(
        (e): e is Extract<SiteEntity, { kind: 'siteLine' }> =>
          e.kind === 'siteLine' && e.purpose === 'trench'
      ),
    [selectedEntities]
  );

  const selectedFills = useMemo(
    () =>
      selectedEntities.filter(
        (e): e is Extract<SiteEntity, { kind: 'siteRegion' }> =>
          e.kind === 'siteRegion' && e.purpose === 'fill'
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

  const selectedRetainingWalls = useMemo(
    () =>
      selectedEntities.filter(
        (e): e is Extract<SiteEntity, { kind: 'siteLine' }> =>
          e.kind === 'siteLine' && e.purpose === 'retainingWall'
      ),
    [selectedEntities]
  );

  const selectedFences = useMemo(
    () =>
      selectedEntities.filter(
        (e): e is Extract<SiteEntity, { kind: 'siteLine' }> =>
          e.kind === 'siteLine' && e.purpose === 'fence'
      ),
    [selectedEntities]
  );

  const selectedCurbs = useMemo(
    () =>
      selectedEntities.filter(
        (e): e is Extract<SiteEntity, { kind: 'siteLine' }> =>
          e.kind === 'siteLine' && e.purpose === 'curb'
      ),
    [selectedEntities]
  );

  const selectedDrainage = useMemo(
    () =>
      selectedEntities.filter(
        (e): e is Extract<SiteEntity, { kind: 'siteLine' }> =>
          e.kind === 'siteLine' && e.purpose === 'drainage'
      ),
    [selectedEntities]
  );

  const selectedPointFeatures = useMemo(
    () =>
      selectedEntities.filter(
        (e): e is Extract<SiteEntity, { kind: 'siteCount' }> => e.kind === 'siteCount'
      ),
    [selectedEntities]
  );

  const selectedDecks = useMemo(
    () =>
      selectedEntities.filter(
        (e): e is Extract<SiteEntity, { kind: 'siteRegion' }> =>
          e.kind === 'siteRegion' && e.purpose === 'deck'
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
            onClick={() => {
              setTab(t);
              if (t !== 'Construction') onIdentifyEdges?.([]);
            }}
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
                {selectedExcavations.length > 0 && (
                  <SiteEarthworksCard
                    entities={selectedExcavations}
                    metric={metric}
                    onUpdateEntities={onUpdateEntities}
                  />
                )}
                {selectedTrenches.length > 0 && (
                  <SiteEarthworksCard
                    entities={selectedTrenches}
                    metric={metric}
                    onUpdateEntities={onUpdateEntities}
                  />
                )}
                {selectedFills.length > 0 && (
                  <SiteEarthworksCard
                    entities={selectedFills}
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
                {selectedRetainingWalls.length > 0 && (
                  <SiteLinearStructureCard
                    entities={selectedRetainingWalls}
                    metric={metric}
                    onUpdateEntities={onUpdateEntities}
                  />
                )}
                {selectedFences.length > 0 && (
                  <SiteLinearStructureCard
                    entities={selectedFences}
                    metric={metric}
                    onUpdateEntities={onUpdateEntities}
                  />
                )}
                {selectedCurbs.length > 0 && (
                  <SiteLinearStructureCard
                    entities={selectedCurbs}
                    metric={metric}
                    onUpdateEntities={onUpdateEntities}
                  />
                )}
                {selectedDrainage.length > 0 && (
                  <SiteLinearStructureCard
                    entities={selectedDrainage}
                    metric={metric}
                    onUpdateEntities={onUpdateEntities}
                  />
                )}
                {selectedPointFeatures.length > 0 && (
                  <SitePointFeatureCard
                    entities={selectedPointFeatures}
                    onUpdateEntities={onUpdateEntities}
                  />
                )}
                {selectedDecks.length > 0 && (
                  <SiteDeckCard
                    decks={selectedDecks}
                    allEntities={entities}
                    metric={metric}
                    maxDimensionalJoistStockFt={maxDimensionalJoistStockFt}
                    onUpdateEntities={onUpdateEntities}
                    onUpdateDeckFraming={onUpdateDeckFraming}
                    onMarkOpenAsRailing={onMarkOpenDeckEdgesAsRailing}
                    onIdentifyEdges={onIdentifyEdges}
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
                Select any site region, linear run, deck, or point feature to inspect traced area, perimeter, length, or coordinates. Drag corner/endpoint handles directly in Select &amp; Move [V].
              </div>
            ) : (
              selectedEntities.map((entity) => {
                const areaSF =
                  entity.kind === 'siteRegion' ? projectedArea(entity.polygon) : null;
                const perimLF =
                  entity.kind === 'siteRegion' ? polygonPerimeter(entity.polygon) : null;
                const lengthFt =
                  entity.kind === 'siteLine' ? siteLineLength(entity) : null;
                const linePts =
                  entity.kind === 'siteLine' ? getSiteLinePoints(entity) : null;
                const shallow =
                  entity.kind === 'siteRegion' &&
                  siteRegionDepthUsesShallowUnits(entity.purpose, entity.site?.preset);
                const deckEdges =
                  entity.kind === 'siteRegion' && entity.purpose === 'deck'
                    ? getDeckChildEdges(entities, entity.id)
                    : [];
                const deckLedgerLf = deckEdges
                  .filter((ed) => ed.purpose === 'ledger')
                  .reduce((s, ed) => s + Math.hypot(ed.end.x - ed.start.x, ed.end.y - ed.start.y), 0);
                const deckRailingLf = deckEdges
                  .filter((ed) => ed.purpose === 'railing')
                  .reduce((s, ed) => s + Math.hypot(ed.end.x - ed.start.x, ed.end.y - ed.start.y), 0);
                const deckOpenLf = deckEdges
                  .filter((ed) => ed.purpose === 'open')
                  .reduce((s, ed) => s + Math.hypot(ed.end.x - ed.start.x, ed.end.y - ed.start.y), 0);
                const deckFramingCalc =
                  entity.kind === 'siteRegion' &&
                  entity.purpose === 'deck' &&
                  entity.site?.deckFraming?.includeFraming
                    ? computeDeckFramingGeometry(entity, entities, entity.site.deckFraming, {
                        maxDimensionalJoistStockFt,
                      })
                    : null;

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
                    {entity.kind === 'siteRegion' && entity.purpose === 'deck' && deckEdges.length > 0 && (
                      <>
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400">Ledger Run</span>
                          <span className="font-mono text-rose-300">
                            {formatSiteQuantity(deckLedgerLf, 'LF', metric)}
                          </span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400">Railing Run</span>
                          <span className="font-mono text-teal-300">
                            {formatSiteQuantity(deckRailingLf, 'LF', metric)}
                          </span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400">Open Perimeter</span>
                          <span className="font-mono text-slate-300">
                            {formatSiteQuantity(deckOpenLf, 'LF', metric)}
                          </span>
                        </div>
                        {deckFramingCalc && entity.site?.deckFraming && (
                          <>
                            <div className="flex justify-between text-xs pt-1 border-t border-slate-800">
                              <span className="text-slate-400">Deck Height Above Grade</span>
                              <span className="font-mono text-slate-200">
                                {entity.site.deckFraming.heightAboveGroundFt !== null &&
                                entity.site.deckFraming.heightAboveGroundFt !== undefined &&
                                Number.isFinite(entity.site.deckFraming.heightAboveGroundFt)
                                  ? metric
                                    ? formatSiteDepthDisplay(entity.site.deckFraming.heightAboveGroundFt, false, true)
                                    : `${formatSiteFeetInches(entity.site.deckFraming.heightAboveGroundFt)} (${formatSiteDepthDisplay(entity.site.deckFraming.heightAboveGroundFt, false, false)})`
                                  : 'Unspecified'}
                              </span>
                            </div>
                            <div className="flex justify-between text-xs">
                              <span className="text-slate-400">Joist Span ({deckFramingCalc.orientationSummary})</span>
                              <span className="font-mono text-amber-300">
                                {formatSiteDepthDisplay(deckFramingCalc.spanDepthFt, false, metric)} → {deckFramingCalc.stockLengthFt}&apos; stock
                              </span>
                            </div>
                            <div className="flex justify-between text-xs">
                              <span className="text-slate-400">Beam Run Width</span>
                              <span className="font-mono text-slate-200">
                                {formatSiteQuantity(deckFramingCalc.runWidthFt, 'LF', metric)}
                              </span>
                            </div>
                            <div className="flex justify-between text-xs">
                              <span className="text-slate-400">Rim / Band Run</span>
                              <span className="font-mono text-slate-200">
                                {formatSiteQuantity(deckFramingCalc.rimBandLf, 'LF', metric)}
                              </span>
                            </div>
                            <div className="flex justify-between text-xs">
                              <span className="text-slate-400">Footings / Piers</span>
                              <span className="font-mono text-slate-200 truncate max-w-[160px]">
                                {SITE_DECK_FOOTING_MODE_LABELS[entity.site.deckFraming.footingMode]}
                              </span>
                            </div>
                          </>
                        )}
                      </>
                    )}
                    {lengthFt !== null && (
                      <div className="flex justify-between text-xs pt-1 border-t border-slate-800">
                        <span className="text-slate-400">Traced Length</span>
                        <span className="font-mono text-sky-300">
                          {formatSiteQuantity(lengthFt, 'LF', metric)}
                        </span>
                      </div>
                    )}
                    {linePts && linePts.length > 2 && (
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Segments / Vertices</span>
                        <span className="font-mono text-slate-200">
                          {linePts.length - 1} segments · {linePts.length} vertices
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
                        {entity.depthMode === 'sloped' ? (
                          <>
                            <div className="flex justify-between text-xs">
                              <span className="text-slate-400">Depth Mode</span>
                              <span className="font-mono text-amber-300">Sloped</span>
                            </div>
                            <div className="flex justify-between text-xs">
                              <span className="text-slate-400">Start → End Depth</span>
                              <span className="font-mono text-slate-200">
                                {formatSiteDepthDisplay(entity.startDepthFt, false, metric)} →{' '}
                                {formatSiteDepthDisplay(entity.endDepthFt, false, metric)}
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="flex justify-between text-xs">
                            <span className="text-slate-400">Trench Depth</span>
                            <span className="font-mono text-slate-200">
                              {formatSiteDepthDisplay(entity.depthFt, false, metric)}
                            </span>
                          </div>
                        )}
                        {(() => {
                          const enabledSvcs = getEnabledTrenchServices(entity);
                          if (enabledSvcs.length === 0) return null;
                          return (
                            <div className="pt-1 border-t border-slate-800 space-y-1">
                              <div className="text-[11px] font-medium text-teal-300">
                                {enabledSvcs.length >= 2
                                  ? `Shared Utility Services (${enabledSvcs.length})`
                                  : 'Utility Service Line'}
                              </div>
                              {enabledSvcs.map(({ service, material }) => (
                                <div key={service} className="flex justify-between gap-2 text-[11px]">
                                  <span className="text-slate-400 shrink-0">
                                    {SITE_UTILITY_SERVICE_LABELS[service].short}
                                  </span>
                                  <span
                                    className={`truncate text-right ${
                                      material === null ? 'text-amber-300' : 'text-slate-200'
                                    }`}
                                  >
                                    {getSiteUtilityMaterialLabel(service, material)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                      </>
                    )}
                    {entity.kind === 'siteLine' && entity.purpose === 'retainingWall' && (
                      <>
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400">Wall Height</span>
                          <span className="font-mono text-slate-200">
                            {formatSiteDepthDisplay(entity.heightFt, false, metric)}
                          </span>
                        </div>
                        {lengthFt !== null && entity.heightFt && entity.heightFt > 0 && (
                          <div className="flex justify-between text-xs">
                            <span className="text-slate-400">Face Area</span>
                            <span className="font-mono text-orange-300">
                              {formatSiteQuantity(lengthFt * entity.heightFt, 'SF', metric)}
                            </span>
                          </div>
                        )}
                      </>
                    )}
                    {entity.kind === 'siteLine' && entity.purpose === 'fence' && (
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Fence Height</span>
                        <span className="font-mono text-slate-200">
                          {formatSiteDepthDisplay(entity.heightFt, false, metric)}
                        </span>
                      </div>
                    )}
                    {entity.kind === 'siteCount' && (
                      <>
                        <div className="flex justify-between text-xs pt-1 border-t border-slate-800">
                          <span className="text-slate-400">Count</span>
                          <span className="font-mono text-sky-300">{entity.count} EA</span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400">Position</span>
                          <span className="font-mono text-slate-200">
                            ({formatSiteDepthDisplay(entity.point.x, false, metric)},{' '}
                            {formatSiteDepthDisplay(entity.point.y, false, metric)})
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
            maxDimensionalJoistStockFt={maxDimensionalJoistStockFt}
          />
        )}
      </div>
    </aside>
  );
};
