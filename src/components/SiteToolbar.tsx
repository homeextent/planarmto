import React, { useState } from 'react';
import type { ActiveTool } from '../types';
import type {
  SiteCurbPreset,
  SiteDeckPreset,
  SiteDrainagePreset,
  SiteExcavationPreset,
  SiteFencePreset,
  SiteFillPreset,
  SiteHardscapePreset,
  SiteLandscapePreset,
  SiteRetainingWallPreset,
  SiteSubBaseMaterial,
  SiteTrenchDepthMode,
  SiteTrenchPreset,
} from '../engine/measurements/measurementTypes';
import {
  DEFAULT_SITE_DRAFT_OPTIONS,
  isSiteAreaTool,
  type SiteDeckEdgeClickMode,
  type SiteDraftOptions,
  type SiteRegionTool,
} from '../engine/measurements/site/siteController';
import {
  SITE_COUNT_PURPOSE_LABELS,
  SITE_CURB_PRESET_LABELS,
  SITE_DECK_PRESET_LABELS,
  SITE_DRAINAGE_PRESET_LABELS,
  SITE_EXCAVATION_PRESET_LABELS,
  SITE_FENCE_PRESET_LABELS,
  SITE_FILL_PRESET_LABELS,
  SITE_HARDSCAPE_PRESET_LABELS,
  SITE_LANDSCAPE_PRESET_LABELS,
  SITE_RETAINING_WALL_PRESET_LABELS,
  SITE_TRENCH_PRESET_LABELS,
  type SiteCountPurpose,
} from '../engine/measurements/site/siteMeasurements';
import {
  isSiteDeckEdgeTool,
  isSiteDrawingTool,
  isSitePointTool,
} from './site/siteCanvasAdapter';
import { SiteDimensionInput } from './site/SiteDimensionInput';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Droplets,
  Fence,
  Grid2x2,
  Layers,
  MapPin,
  Minus,
  MousePointer,
  PenTool,
  Pentagon,
  Ruler,
  Shield,
  Shovel,
  SlidersHorizontal,
  Square,
  Trees,
  Type,
  Waves,
} from 'lucide-react';
import {
  PALETTE_ACCENTS,
  PALETTE_BODY_CLASS,
  PALETTE_DIVIDER_CLASS,
  PALETTE_HEADER_TITLE_CLASS,
  PALETTE_HEADER_WRAPPER_CLASS,
  PALETTE_SHELL_CLASS,
  paletteGroupHeaderClass,
  paletteKbdClass,
  paletteToolButtonClass,
} from './paletteStyles';

export { DEFAULT_SITE_DRAFT_OPTIONS, type SiteDraftOptions };

interface SiteToolbarProps {
  activeTool: ActiveTool;
  areaMode: 'rectangle' | 'polygon';
  metric: boolean;
  draftOptions: SiteDraftOptions;
  onDraftOptionsChange: (next: SiteDraftOptions) => void;
  onSelectTool: (t: ActiveTool) => void;
  onSelectAreaTool: (tool: SiteRegionTool, mode: 'rectangle' | 'polygon') => void;
  onSelectCountTool: (purpose: SiteCountPurpose) => void;
  onAreaModeChange: (mode: 'rectangle' | 'polygon') => void;
}

export const SiteToolbar: React.FC<SiteToolbarProps> = ({
  activeTool,
  areaMode,
  metric,
  draftOptions,
  onDraftOptionsChange,
  onSelectTool,
  onSelectAreaTool,
  onSelectCountTool,
  onAreaModeChange,
}) => {
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({
    hardscape_paving: true,
    grading_landscape: true,
    structures_drainage: true,
    decks_railings: true,
    features_points: true,
  });

  const toggleGroup = (id: string) =>
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));

  const draftingCollapsed = !!collapsedGroups['drafting_geometry'];
  const hardscapeCollapsed = !!collapsedGroups['hardscape_paving'];
  const landscapeCollapsed = !!collapsedGroups['grading_landscape'];
  const structuresCollapsed = !!collapsedGroups['structures_drainage'];
  const decksCollapsed = !!collapsedGroups['decks_railings'];
  const pointsCollapsed = !!collapsedGroups['features_points'];

  const showToolOptions =
    isSiteDrawingTool(activeTool) ||
    isSitePointTool(activeTool) ||
    isSiteDeckEdgeTool(activeTool);
  const isAreaTool = isSiteAreaTool(activeTool);

  const structuresActive =
    activeTool === 'site_retaining_wall' ||
    activeTool === 'site_fence' ||
    activeTool === 'site_curb' ||
    activeTool === 'site_drainage';
  const decksActive = activeTool === 'site_deck' || activeTool === 'site_deck_edge';
  const pointsActive = activeTool === 'site_count';

  const renderToolButton = (
    key: string,
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    isActive: boolean,
    shortcut?: string
  ) => (
    <button
      key={key}
      type="button"
      aria-label={label}
      aria-pressed={isActive}
      title={shortcut ? `${label} [${shortcut}]` : label}
      onClick={onClick}
      className={paletteToolButtonClass(isActive)}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <span className="shrink-0">{icon}</span>
        <span className="truncate">{label}</span>
      </span>
      {shortcut && (
        <kbd aria-hidden="true" className={paletteKbdClass(isActive)}>
          {shortcut}
        </kbd>
      )}
    </button>
  );

  const toolOptionsPanel = showToolOptions && (
    <div
      aria-label="Site tool options"
      className="mt-1 rounded-lg border border-slate-700/80 bg-slate-950/70 p-2.5 space-y-2"
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
          Tool Options
        </span>
        <span className="text-[10px] text-slate-400">
          {activeTool === 'site_deck_edge' ? 'Click Edge' : 'Direct Commit'}
        </span>
      </div>

      {isAreaTool && (
        <div className="grid grid-cols-2 gap-1" role="group" aria-label="Site trace shape">
          <button
            type="button"
            aria-pressed={areaMode === 'rectangle'}
            onClick={() => onAreaModeChange('rectangle')}
            className={`rounded px-2 py-1 text-[11px] font-medium border transition-colors ${
              areaMode === 'rectangle'
                ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Rectangle
          </button>
          <button
            type="button"
            aria-pressed={areaMode === 'polygon'}
            onClick={() => onAreaModeChange('polygon')}
            className={`rounded px-2 py-1 text-[11px] font-medium border transition-colors ${
              areaMode === 'polygon'
                ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Polygon
          </button>
        </div>
      )}

      {activeTool === 'site_excavation' && (
        <>
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Excavation Type</span>
            <select
              aria-label="Default excavation preset"
              value={draftOptions.excavationPreset}
              onChange={(e) =>
                onDraftOptionsChange({
                  ...draftOptions,
                  excavationPreset: e.target.value as SiteExcavationPreset,
                })
              }
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            >
              {(Object.entries(SITE_EXCAVATION_PRESET_LABELS) as [SiteExcavationPreset, string][]).map(
                ([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                )
              )}
            </select>
          </label>
          {draftOptions.excavationPreset === 'topsoil_strip' ? (
            <SiteDimensionInput
              label="Strip Depth"
              ariaLabel="Default topsoil strip depth"
              valueFt={draftOptions.excavationTopsoilStripDepthFt}
              shallowSection={true}
              metric={metric}
              onChangeFt={(nextFt) =>
                onDraftOptionsChange({
                  ...draftOptions,
                  excavationTopsoilStripDepthFt: nextFt,
                })
              }
            />
          ) : (
            <SiteDimensionInput
              label="Excavation Depth"
              ariaLabel="Default bulk excavation depth"
              valueFt={draftOptions.excavationBulkDepthFt}
              shallowSection={false}
              metric={metric}
              onChangeFt={(nextFt) =>
                onDraftOptionsChange({
                  ...draftOptions,
                  excavationBulkDepthFt: nextFt,
                })
              }
            />
          )}
        </>
      )}

      {activeTool === 'site_trench' && (
        <>
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Trench Type</span>
            <select
              aria-label="Default trench preset"
              value={draftOptions.trenchPreset}
              onChange={(e) =>
                onDraftOptionsChange({
                  ...draftOptions,
                  trenchPreset: e.target.value as SiteTrenchPreset,
                })
              }
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            >
              {(Object.entries(SITE_TRENCH_PRESET_LABELS) as [SiteTrenchPreset, { short: string }][]).map(
                ([k, v]) => (
                  <option key={k} value={k}>
                    {v.short}
                  </option>
                )
              )}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-1" role="group" aria-label="Default trench depth mode">
            {(['uniform', 'sloped'] as const).map((mode: SiteTrenchDepthMode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={draftOptions.trenchDepthMode === mode}
                onClick={() =>
                  onDraftOptionsChange({
                    ...draftOptions,
                    trenchDepthMode: mode,
                  })
                }
                className={`rounded px-2 py-1 text-[11px] font-medium border transition-colors ${
                  draftOptions.trenchDepthMode === mode
                    ? 'bg-amber-600/30 border-amber-400 text-amber-200'
                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {mode === 'uniform' ? 'Uniform' : 'Sloped'}
              </button>
            ))}
          </div>
          {draftOptions.trenchDepthMode === 'sloped' ? (
            <>
              <SiteDimensionInput
                label="Width"
                ariaLabel="Default trench width"
                valueFt={draftOptions.trenchWidthFt}
                shallowSection={false}
                metric={metric}
                onChangeFt={(nextFt) =>
                  onDraftOptionsChange({ ...draftOptions, trenchWidthFt: nextFt })
                }
              />
              <div className="grid grid-cols-2 gap-1.5">
                <SiteDimensionInput
                  label="Start Depth"
                  ariaLabel="Default trench start depth"
                  valueFt={draftOptions.trenchStartDepthFt}
                  shallowSection={false}
                  metric={metric}
                  onChangeFt={(nextFt) =>
                    onDraftOptionsChange({ ...draftOptions, trenchStartDepthFt: nextFt })
                  }
                />
                <SiteDimensionInput
                  label="End Depth"
                  ariaLabel="Default trench end depth"
                  valueFt={draftOptions.trenchEndDepthFt}
                  shallowSection={false}
                  metric={metric}
                  onChangeFt={(nextFt) =>
                    onDraftOptionsChange({ ...draftOptions, trenchEndDepthFt: nextFt })
                  }
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  onDraftOptionsChange({
                    ...draftOptions,
                    trenchStartDepthFt: draftOptions.trenchEndDepthFt,
                    trenchEndDepthFt: draftOptions.trenchStartDepthFt,
                  })
                }
                className="w-full flex items-center justify-center gap-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 py-1 text-[11px] text-slate-200"
              >
                <ArrowLeftRight className="w-3 h-3" />
                Swap Start ↔ End
              </button>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              <SiteDimensionInput
                label="Width"
                ariaLabel="Default trench width"
                valueFt={draftOptions.trenchWidthFt}
                shallowSection={false}
                metric={metric}
                onChangeFt={(nextFt) =>
                  onDraftOptionsChange({ ...draftOptions, trenchWidthFt: nextFt })
                }
              />
              <SiteDimensionInput
                label="Depth"
                ariaLabel="Default trench depth"
                valueFt={draftOptions.trenchDepthFt}
                shallowSection={false}
                metric={metric}
                onChangeFt={(nextFt) =>
                  onDraftOptionsChange({ ...draftOptions, trenchDepthFt: nextFt })
                }
              />
            </div>
          )}
          <div className="text-[10px] text-slate-400 leading-snug pt-0.5">
            Defaults to General Utility Trench. Enable shared utility service lines in the Inspector after tracing.
          </div>
        </>
      )}

      {activeTool === 'site_fill' && (
        <>
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Fill Material</span>
            <select
              aria-label="Default fill preset"
              value={draftOptions.fillPreset}
              onChange={(e) =>
                onDraftOptionsChange({
                  ...draftOptions,
                  fillPreset: e.target.value as SiteFillPreset,
                })
              }
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            >
              {(Object.entries(SITE_FILL_PRESET_LABELS) as [SiteFillPreset, string][]).map(
                ([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                )
              )}
            </select>
          </label>
          <SiteDimensionInput
            label="Fill Depth"
            ariaLabel="Default fill depth"
            valueFt={draftOptions.fillDepthFt}
            shallowSection={false}
            metric={metric}
            onChangeFt={(nextFt) =>
              onDraftOptionsChange({ ...draftOptions, fillDepthFt: nextFt })
            }
          />
        </>
      )}

      {activeTool === 'site_hardscape' && (
        <>
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Hardscape Surface</span>
            <select
              aria-label="Default hardscape preset"
              value={draftOptions.hardscapePreset}
              onChange={(e) =>
                onDraftOptionsChange({
                  ...draftOptions,
                  hardscapePreset: e.target.value as SiteHardscapePreset,
                })
              }
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            >
              {(Object.entries(SITE_HARDSCAPE_PRESET_LABELS) as [SiteHardscapePreset, string][]).map(
                ([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                )
              )}
            </select>
          </label>

          {draftOptions.hardscapePreset === 'concrete_driveway_walkway' && (
            <>
              <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  aria-label="Default include concrete volume"
                  checked={draftOptions.hardscapeIncludeConcreteVolume}
                  onChange={(e) =>
                    onDraftOptionsChange({
                      ...draftOptions,
                      hardscapeIncludeConcreteVolume: e.target.checked,
                    })
                  }
                  className="rounded border-slate-600 bg-slate-800 text-sky-500"
                />
                <span>Calculate concrete volume (CY)</span>
              </label>
              {draftOptions.hardscapeIncludeConcreteVolume && (
                <SiteDimensionInput
                  label="Slab Thickness"
                  ariaLabel="Default concrete slab thickness"
                  valueFt={draftOptions.hardscapeConcreteThicknessFt}
                  shallowSection={true}
                  metric={metric}
                  onChangeFt={(nextFt) =>
                    onDraftOptionsChange({
                      ...draftOptions,
                      hardscapeConcreteThicknessFt: nextFt,
                    })
                  }
                />
              )}
            </>
          )}

          {draftOptions.hardscapePreset === 'gravel_driveway' && (
            <SiteDimensionInput
              label="Gravel Depth"
              ariaLabel="Default gravel driveway depth"
              valueFt={draftOptions.hardscapeGravelDepthFt}
              shallowSection={true}
              metric={metric}
              onChangeFt={(nextFt) =>
                onDraftOptionsChange({
                  ...draftOptions,
                  hardscapeGravelDepthFt: nextFt,
                })
              }
            />
          )}

          <label className="flex items-center gap-2 pt-0.5 text-[11px] text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              aria-label="Default include sub-base granular"
              checked={draftOptions.hardscapeIncludeSubBase}
              onChange={(e) =>
                onDraftOptionsChange({
                  ...draftOptions,
                  hardscapeIncludeSubBase: e.target.checked,
                })
              }
              className="rounded border-slate-600 bg-slate-800 text-sky-500"
            />
            <span>Include derived sub-base granular</span>
          </label>

          {draftOptions.hardscapeIncludeSubBase && (
            <div className="space-y-1.5 pl-2 border-l border-slate-700">
              <label className="block space-y-0.5">
                <span className="text-[10px] text-slate-400">Sub-Base Material</span>
                <select
                  aria-label="Default sub-base material"
                  value={draftOptions.hardscapeSubBaseMaterial}
                  onChange={(e) =>
                    onDraftOptionsChange({
                      ...draftOptions,
                      hardscapeSubBaseMaterial: e.target.value as SiteSubBaseMaterial,
                    })
                  }
                  className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                >
                  <option value="granular_a">Granular &apos;A&apos;</option>
                  <option value="granular_b">Granular &apos;B&apos;</option>
                </select>
              </label>
              <SiteDimensionInput
                label="Sub-Base Depth"
                ariaLabel="Default sub-base depth"
                valueFt={draftOptions.hardscapeSubBaseDepthFt}
                shallowSection={true}
                metric={metric}
                onChangeFt={(nextFt) =>
                  onDraftOptionsChange({
                    ...draftOptions,
                    hardscapeSubBaseDepthFt: nextFt,
                  })
                }
              />
            </div>
          )}
        </>
      )}

      {activeTool === 'site_landscape' && (
        <>
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Landscape Surface</span>
            <select
              aria-label="Default landscape preset"
              value={draftOptions.landscapePreset}
              onChange={(e) =>
                onDraftOptionsChange({
                  ...draftOptions,
                  landscapePreset: e.target.value as SiteLandscapePreset,
                })
              }
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            >
              {(Object.entries(SITE_LANDSCAPE_PRESET_LABELS) as [SiteLandscapePreset, string][]).map(
                ([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                )
              )}
            </select>
          </label>
          <label className="flex items-center gap-2 pt-0.5 text-[11px] text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              aria-label="Default include derived topsoil"
              checked={draftOptions.landscapeIncludeTopsoil}
              onChange={(e) =>
                onDraftOptionsChange({
                  ...draftOptions,
                  landscapeIncludeTopsoil: e.target.checked,
                })
              }
              className="rounded border-slate-600 bg-slate-800 text-sky-500"
            />
            <span>Include derived topsoil</span>
          </label>
          {draftOptions.landscapeIncludeTopsoil && (
            <div className="pl-2 border-l border-slate-700">
              <SiteDimensionInput
                label="Topsoil Depth"
                ariaLabel="Default topsoil depth"
                valueFt={draftOptions.landscapeTopsoilDepthFt}
                shallowSection={true}
                metric={metric}
                onChangeFt={(nextFt) =>
                  onDraftOptionsChange({
                    ...draftOptions,
                    landscapeTopsoilDepthFt: nextFt,
                  })
                }
              />
            </div>
          )}
        </>
      )}

      {activeTool === 'site_retaining_wall' && (
        <>
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Retaining Wall Type</span>
            <select
              aria-label="Default retaining wall preset"
              value={draftOptions.retainingWallPreset}
              onChange={(e) =>
                onDraftOptionsChange({
                  ...draftOptions,
                  retainingWallPreset: e.target.value as SiteRetainingWallPreset,
                })
              }
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            >
              {(Object.entries(SITE_RETAINING_WALL_PRESET_LABELS) as [SiteRetainingWallPreset, string][]).map(
                ([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                )
              )}
            </select>
          </label>
          <SiteDimensionInput
            label="Wall Height"
            ariaLabel="Default retaining wall height"
            valueFt={draftOptions.retainingWallHeightFt}
            shallowSection={false}
            metric={metric}
            onChangeFt={(nextFt) =>
              onDraftOptionsChange({ ...draftOptions, retainingWallHeightFt: nextFt })
            }
          />
        </>
      )}

      {activeTool === 'site_fence' && (
        <>
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Fence Type</span>
            <select
              aria-label="Default fence preset"
              value={draftOptions.fencePreset}
              onChange={(e) =>
                onDraftOptionsChange({
                  ...draftOptions,
                  fencePreset: e.target.value as SiteFencePreset,
                })
              }
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            >
              {(Object.entries(SITE_FENCE_PRESET_LABELS) as [SiteFencePreset, string][]).map(
                ([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                )
              )}
            </select>
          </label>
          <SiteDimensionInput
            label="Fence Height (Optional)"
            ariaLabel="Default fence height"
            valueFt={draftOptions.fenceHeightFt}
            shallowSection={false}
            metric={metric}
            placeholder="Optional"
            onChangeFt={(nextFt) =>
              onDraftOptionsChange({ ...draftOptions, fenceHeightFt: nextFt })
            }
          />
        </>
      )}

      {activeTool === 'site_curb' && (
        <label className="block space-y-0.5">
          <span className="text-[10px] text-slate-400">Curb / Edging Type</span>
          <select
            aria-label="Default curb preset"
            value={draftOptions.curbPreset}
            onChange={(e) =>
              onDraftOptionsChange({
                ...draftOptions,
                curbPreset: e.target.value as SiteCurbPreset,
              })
            }
            className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
          >
            {(Object.entries(SITE_CURB_PRESET_LABELS) as [SiteCurbPreset, string][]).map(
              ([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              )
            )}
          </select>
        </label>
      )}

      {activeTool === 'site_drainage' && (
        <label className="block space-y-0.5">
          <span className="text-[10px] text-slate-400">Drainage / Swale Type</span>
          <select
            aria-label="Default site drainage preset"
            value={draftOptions.drainagePreset}
            onChange={(e) =>
              onDraftOptionsChange({
                ...draftOptions,
                drainagePreset: e.target.value as SiteDrainagePreset,
              })
            }
            className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
          >
            {(Object.entries(SITE_DRAINAGE_PRESET_LABELS) as [SiteDrainagePreset, string][]).map(
              ([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              )
            )}
          </select>
        </label>
      )}

      {activeTool === 'site_deck' && (
        <label className="block space-y-0.5">
          <span className="text-[10px] text-slate-400">Decking Surface</span>
          <select
            aria-label="Default deck preset"
            value={draftOptions.deckPreset}
            onChange={(e) =>
              onDraftOptionsChange({
                ...draftOptions,
                deckPreset: e.target.value as SiteDeckPreset,
              })
            }
            className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
          >
            {(Object.entries(SITE_DECK_PRESET_LABELS) as [SiteDeckPreset, string][]).map(
              ([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              )
            )}
          </select>
        </label>
      )}

      {activeTool === 'site_deck_edge' && (
        <label className="block space-y-0.5">
          <span className="text-[10px] text-slate-400">Edge Click Action</span>
          <select
            aria-label="Deck edge click mode"
            value={draftOptions.deckEdgeClickMode}
            onChange={(e) =>
              onDraftOptionsChange({
                ...draftOptions,
                deckEdgeClickMode: e.target.value as SiteDeckEdgeClickMode,
              })
            }
            className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
          >
            <option value="cycle">Cycle (Open → Railing → Ledger)</option>
            <option value="railing">Set to Guardrail / Railing</option>
            <option value="ledger">Set to Ledger (House Attachment)</option>
            <option value="open">Set to Open Edge (No Railing)</option>
          </select>
        </label>
      )}

      {activeTool === 'site_count' && (
        <>
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Point Feature Type</span>
            <select
              aria-label="Default point feature type"
              value={draftOptions.countPurpose}
              onChange={(e) =>
                onDraftOptionsChange({
                  ...draftOptions,
                  countPurpose: e.target.value as SiteCountPurpose,
                })
              }
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            >
              {(Object.entries(SITE_COUNT_PURPOSE_LABELS) as [SiteCountPurpose, string][]).map(
                ([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                )
              )}
            </select>
          </label>
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Default Count (EA)</span>
            <input
              type="number"
              aria-label="Default point feature count"
              min={1}
              step={1}
              value={draftOptions.countQuantity}
              onChange={(e) => {
                const parsed = Math.floor(Number(e.target.value));
                if (!Number.isSafeInteger(parsed) || parsed < 1) return;
                onDraftOptionsChange({ ...draftOptions, countQuantity: parsed });
              }}
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            />
          </label>
        </>
      )}
    </div>
  );

  return (
    <aside aria-label="Site tool palette" className={PALETTE_SHELL_CLASS}>
      <div className={PALETTE_HEADER_WRAPPER_CLASS}>
        <h2 className={PALETTE_HEADER_TITLE_CLASS}>Site Tool Palette</h2>
      </div>

      <div className={PALETTE_BODY_CLASS}>
        {/* Group 1: DRAFTING & GEOMETRY (always first, sky accent, expanded by default) */}
        <div data-palette-group="drafting_geometry" className="space-y-1">
          <button
            type="button"
            aria-expanded={!draftingCollapsed}
            onClick={() => toggleGroup('drafting_geometry')}
            className={paletteGroupHeaderClass(PALETTE_ACCENTS.sky)}
          >
            <span>DRAFTING &amp; GEOMETRY</span>
            {draftingCollapsed ? (
              <ChevronRight className={`w-3 h-3 ${PALETTE_ACCENTS.sky.chevronText} opacity-75 shrink-0`} />
            ) : (
              <ChevronDown className={`w-3 h-3 ${PALETTE_ACCENTS.sky.chevronText} shrink-0`} />
            )}
          </button>

          {!draftingCollapsed && (
            <div className="grid grid-cols-1 gap-1">
              {renderToolButton(
                'site_excavation',
                'Area Excavation',
                <Shovel className="w-4 h-4 text-rose-400" />,
                () => onSelectTool('site_excavation'),
                activeTool === 'site_excavation'
              )}
              {renderToolButton(
                'site_trench',
                'Trench Excavation',
                <PenTool className="w-4 h-4 text-amber-400" />,
                () => onSelectTool('site_trench'),
                activeTool === 'site_trench'
              )}
              {renderToolButton(
                'site_fill',
                'Backfill & Fill',
                <Layers className="w-4 h-4 text-yellow-400" />,
                () => onSelectTool('site_fill'),
                activeTool === 'site_fill'
              )}

              {toolOptionsPanel}

              <div className={PALETTE_DIVIDER_CLASS} />

              {renderToolButton(
                'select',
                'Select & Move',
                <MousePointer className="w-4 h-4 text-sky-400" />,
                () => onSelectTool('select'),
                activeTool === 'select',
                'V'
              )}
              {renderToolButton(
                'ruler_measure',
                'Tape Measure',
                <Ruler className="w-4 h-4 text-amber-400" />,
                () => onSelectTool('ruler_measure'),
                activeTool === 'ruler_measure',
                'M'
              )}
              {renderToolButton(
                'text_label',
                'Text Label / Note',
                <Type className="w-4 h-4 text-violet-400" />,
                () => onSelectTool('text_label'),
                activeTool === 'text_label',
                'T'
              )}
            </div>
          )}

          {draftingCollapsed && toolOptionsPanel}
        </div>

        <div className={PALETTE_DIVIDER_CLASS} />

        {/* Group 2: HARDSCAPE & PAVING (collapsed by default) */}
        <div data-palette-group="hardscape_paving" className="space-y-1">
          <button
            type="button"
            aria-expanded={!hardscapeCollapsed}
            onClick={() => toggleGroup('hardscape_paving')}
            className={paletteGroupHeaderClass(PALETTE_ACCENTS.amber)}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <span className="truncate">HARDSCAPE &amp; PAVING</span>
              {hardscapeCollapsed && activeTool === 'site_hardscape' && (
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" aria-label="Active tool in group" />
              )}
            </span>
            {hardscapeCollapsed ? (
              <ChevronRight className={`w-3 h-3 ${PALETTE_ACCENTS.amber.chevronText} opacity-75 shrink-0`} />
            ) : (
              <ChevronDown className={`w-3 h-3 ${PALETTE_ACCENTS.amber.chevronText} shrink-0`} />
            )}
          </button>
          {!hardscapeCollapsed && (
            <div className="grid grid-cols-1 gap-1">
              {renderToolButton(
                'hardscape_rect',
                'Rectangular Hardscape / Paving',
                <Square className="w-4 h-4 text-amber-400" />,
                () => onSelectAreaTool('site_hardscape', 'rectangle'),
                activeTool === 'site_hardscape' && areaMode === 'rectangle'
              )}
              {renderToolButton(
                'hardscape_poly',
                'Polygon Hardscape / Paving',
                <Pentagon className="w-4 h-4 text-amber-300" />,
                () => onSelectAreaTool('site_hardscape', 'polygon'),
                activeTool === 'site_hardscape' && areaMode === 'polygon'
              )}
            </div>
          )}
        </div>

        <div className={PALETTE_DIVIDER_CLASS} />

        {/* Group 3: GRADING & LANDSCAPE (collapsed by default) */}
        <div data-palette-group="grading_landscape" className="space-y-1">
          <button
            type="button"
            aria-expanded={!landscapeCollapsed}
            onClick={() => toggleGroup('grading_landscape')}
            className={paletteGroupHeaderClass(PALETTE_ACCENTS.emerald)}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <span className="truncate">GRADING &amp; LANDSCAPE</span>
              {landscapeCollapsed && activeTool === 'site_landscape' && (
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" aria-label="Active tool in group" />
              )}
            </span>
            {landscapeCollapsed ? (
              <ChevronRight className={`w-3 h-3 ${PALETTE_ACCENTS.emerald.chevronText} opacity-75 shrink-0`} />
            ) : (
              <ChevronDown className={`w-3 h-3 ${PALETTE_ACCENTS.emerald.chevronText} shrink-0`} />
            )}
          </button>
          {!landscapeCollapsed && (
            <div className="grid grid-cols-1 gap-1">
              {renderToolButton(
                'landscape_rect',
                'Rectangular Grading / Landscape',
                <Trees className="w-4 h-4 text-emerald-400" />,
                () => onSelectAreaTool('site_landscape', 'rectangle'),
                activeTool === 'site_landscape' && areaMode === 'rectangle'
              )}
              {renderToolButton(
                'landscape_poly',
                'Polygon Grading / Landscape',
                <Pentagon className="w-4 h-4 text-emerald-300" />,
                () => onSelectAreaTool('site_landscape', 'polygon'),
                activeTool === 'site_landscape' && areaMode === 'polygon'
              )}
            </div>
          )}
        </div>

        <div className={PALETTE_DIVIDER_CLASS} />

        {/* Group 4: SITE STRUCTURES & DRAINAGE (Phase 2 — collapsed by default) */}
        <div data-palette-group="structures_drainage" className="space-y-1">
          <button
            type="button"
            aria-expanded={!structuresCollapsed}
            onClick={() => toggleGroup('structures_drainage')}
            className={paletteGroupHeaderClass(PALETTE_ACCENTS.orange)}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <span className="truncate">SITE STRUCTURES &amp; DRAINAGE</span>
              {structuresCollapsed && structuresActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" aria-label="Active tool in group" />
              )}
            </span>
            {structuresCollapsed ? (
              <ChevronRight className={`w-3 h-3 ${PALETTE_ACCENTS.orange.chevronText} opacity-75 shrink-0`} />
            ) : (
              <ChevronDown className={`w-3 h-3 ${PALETTE_ACCENTS.orange.chevronText} shrink-0`} />
            )}
          </button>
          {!structuresCollapsed && (
            <div className="grid grid-cols-1 gap-1">
              {renderToolButton(
                'site_retaining_wall',
                'Retaining Wall',
                <Shield className="w-4 h-4 text-orange-400" />,
                () => onSelectTool('site_retaining_wall'),
                activeTool === 'site_retaining_wall'
              )}
              {renderToolButton(
                'site_fence',
                'Fencing',
                <Fence className="w-4 h-4 text-lime-400" />,
                () => onSelectTool('site_fence'),
                activeTool === 'site_fence'
              )}
              {renderToolButton(
                'site_curb',
                'Curb & Edging',
                <Minus className="w-4 h-4 text-slate-300" />,
                () => onSelectTool('site_curb'),
                activeTool === 'site_curb'
              )}
              {renderToolButton(
                'site_drainage',
                'Site Drainage & Swale',
                <Waves className="w-4 h-4 text-cyan-400" />,
                () => onSelectTool('site_drainage'),
                activeTool === 'site_drainage'
              )}
            </div>
          )}
        </div>

        <div className={PALETTE_DIVIDER_CLASS} />

        {/* Group 5: DECKS & RAILINGS (Phase 2 — collapsed by default) */}
        <div data-palette-group="decks_railings" className="space-y-1">
          <button
            type="button"
            aria-expanded={!decksCollapsed}
            onClick={() => toggleGroup('decks_railings')}
            className={paletteGroupHeaderClass(PALETTE_ACCENTS.violet)}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <span className="truncate">DECKS &amp; RAILINGS</span>
              {decksCollapsed && decksActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" aria-label="Active tool in group" />
              )}
            </span>
            {decksCollapsed ? (
              <ChevronRight className={`w-3 h-3 ${PALETTE_ACCENTS.violet.chevronText} opacity-75 shrink-0`} />
            ) : (
              <ChevronDown className={`w-3 h-3 ${PALETTE_ACCENTS.violet.chevronText} shrink-0`} />
            )}
          </button>
          {!decksCollapsed && (
            <div className="grid grid-cols-1 gap-1">
              {renderToolButton(
                'deck_rect',
                'Rectangular Deck',
                <Grid2x2 className="w-4 h-4 text-violet-400" />,
                () => onSelectAreaTool('site_deck', 'rectangle'),
                activeTool === 'site_deck' && areaMode === 'rectangle'
              )}
              {renderToolButton(
                'deck_poly',
                'Polygon Deck',
                <Pentagon className="w-4 h-4 text-violet-300" />,
                () => onSelectAreaTool('site_deck', 'polygon'),
                activeTool === 'site_deck' && areaMode === 'polygon'
              )}
              {renderToolButton(
                'site_deck_edge',
                'Classify Deck Edge',
                <SlidersHorizontal className="w-4 h-4 text-teal-300" />,
                () => onSelectTool('site_deck_edge'),
                activeTool === 'site_deck_edge'
              )}
            </div>
          )}
        </div>

        <div className={PALETTE_DIVIDER_CLASS} />

        {/* Group 6: SITE FEATURES & POINTS (Phase 2 — collapsed by default) */}
        <div data-palette-group="features_points" className="space-y-1">
          <button
            type="button"
            aria-expanded={!pointsCollapsed}
            onClick={() => toggleGroup('features_points')}
            className={paletteGroupHeaderClass(PALETTE_ACCENTS.cyan)}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <span className="truncate">SITE FEATURES &amp; POINTS</span>
              {pointsCollapsed && pointsActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" aria-label="Active tool in group" />
              )}
            </span>
            {pointsCollapsed ? (
              <ChevronRight className={`w-3 h-3 ${PALETTE_ACCENTS.cyan.chevronText} opacity-75 shrink-0`} />
            ) : (
              <ChevronDown className={`w-3 h-3 ${PALETTE_ACCENTS.cyan.chevronText} shrink-0`} />
            )}
          </button>
          {!pointsCollapsed && (
            <div className="grid grid-cols-1 gap-1">
              {renderToolButton(
                'site_catch_basin',
                'Catch Basin / Yard Drain',
                <Droplets className="w-4 h-4 text-cyan-400" />,
                () => onSelectCountTool('catchBasin'),
                activeTool === 'site_count' && draftOptions.countPurpose === 'catchBasin'
              )}
              {renderToolButton(
                'site_post',
                'Fence / Gate / Site Post',
                <MapPin className="w-4 h-4 text-violet-400" />,
                () => onSelectCountTool('post'),
                activeTool === 'site_count' && draftOptions.countPurpose === 'post'
              )}
              {renderToolButton(
                'site_bollard',
                'Bollard',
                <CircleDot className="w-4 h-4 text-orange-400" />,
                () => onSelectCountTool('bollard'),
                activeTool === 'site_count' && draftOptions.countPurpose === 'bollard'
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
