import React, { useState } from 'react';
import type { ActiveTool } from '../types';
import {
  DEFAULT_FOUNDATION_DRAFT_OPTIONS,
  type FoundationDraftOptions,
  type WallPlacementReference,
} from '../engine/measurements/foundation/foundationGraphController';
import {
  foundationMaterialCatalogue,
  isCmuWallMaterial,
  type FoundationPierMaterialId,
} from '../engine/measurements/foundationMaterialCatalogue';
import {
  MousePointer,
  Ruler,
  Type,
  Square,
  Pentagon,
  PenTool,
  Layout,
  Layers,
  Crosshair,
  ChevronDown,
  ChevronRight,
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

export { DEFAULT_FOUNDATION_DRAFT_OPTIONS, type FoundationDraftOptions };

function foundationToolIcon(tool: ActiveTool): React.ReactNode {
  switch (tool) {
    case 'foundation_rectangle':
      return <Square className="w-4 h-4 text-sky-400" />;
    case 'foundation_perimeter':
      return <Pentagon className="w-4 h-4 text-sky-400" />;
    case 'foundation_wall':
      return <PenTool className="w-4 h-4 text-sky-300" />;
    case 'foundation_pad':
      return <Square className="w-4 h-4 text-emerald-400" />;
    case 'foundation_slab':
      return <Layout className="w-4 h-4 text-teal-400" />;
    case 'foundation_pier':
      return <Crosshair className="w-4 h-4 text-amber-400" />;
    case 'foundation_granular':
      return <Layers className="w-4 h-4 text-amber-400" />;
    case 'select':
      return <MousePointer className="w-4 h-4 text-sky-400" />;
    case 'ruler_measure':
      return <Ruler className="w-4 h-4 text-amber-400" />;
    case 'text_label':
      return <Type className="w-4 h-4 text-violet-400" />;
    default:
      return <Square className="w-4 h-4 text-slate-400" />;
  }
}

const WALL_THICKNESS_PRESETS = [
  { ft: 6 / 12, imperial: '6"', metric: '150 mm' },
  { ft: 8 / 12, imperial: '8"', metric: '200 mm' },
  { ft: 10 / 12, imperial: '10"', metric: '250 mm' },
  { ft: 12 / 12, imperial: '12"', metric: '300 mm' },
] as const;

const CMU_WALL_THICKNESS_PRESETS = [
  { ft: 8 / 12, imperial: '8" (200 mm)', metric: '200 mm (8")' },
  { ft: 10 / 12, imperial: '10" (250 mm)', metric: '250 mm (10")' },
  { ft: 12 / 12, imperial: '12" (300 mm)', metric: '300 mm (12")' },
] as const;

const SLAB_THICKNESS_PRESETS = [
  { ft: 4 / 12, imperial: '4"', metric: '100 mm' },
  { ft: 5 / 12, imperial: '5"', metric: '125 mm' },
  { ft: 6 / 12, imperial: '6"', metric: '150 mm' },
  { ft: 8 / 12, imperial: '8"', metric: '200 mm' },
] as const;

const PAD_THICKNESS_PRESETS = [
  { ft: 8 / 12, imperial: '8"', metric: '200 mm' },
  { ft: 10 / 12, imperial: '10"', metric: '250 mm' },
  { ft: 12 / 12, imperial: '12"', metric: '300 mm' },
  { ft: 16 / 12, imperial: '16"', metric: '400 mm' },
] as const;

/** Standalone under-slab / foundation granular specialist tool (earthworks live in Site). */
const SPECIALIST_TOOLS: ReadonlyArray<readonly [ActiveTool, string]> = [
  ['foundation_granular', 'Granular base'],
];

interface FoundationToolbarProps {
  activeTool: ActiveTool;
  areaMode?: 'rectangle' | 'polygon';
  metric?: boolean;
  draftOptions: FoundationDraftOptions;
  onDraftOptionsChange: (next: FoundationDraftOptions) => void;
  onSelectTool: (t: ActiveTool) => void;
  onSelectAreaTool: (
    tool: 'foundation_slab' | 'foundation_pad',
    mode: 'rectangle' | 'polygon'
  ) => void;
}

export const FoundationToolbar: React.FC<FoundationToolbarProps> = ({
  activeTool,
  areaMode = 'rectangle',
  metric = false,
  draftOptions,
  onDraftOptionsChange,
  onSelectTool,
  onSelectAreaTool,
}) => {
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({
    foundation_components: true,
    specialist: true,
  });

  const toggleGroup = (id: string) =>
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));

  const renderTool = ([tool, label]: readonly [ActiveTool, string], shortcut?: string) => {
    const isActive = activeTool === tool;
    return (
      <button
        key={tool}
        type="button"
        aria-label={label}
        aria-pressed={isActive}
        title={shortcut ? `${label} [${shortcut}]` : label}
        onClick={() => onSelectTool(tool)}
        className={paletteToolButtonClass(isActive)}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="shrink-0">{foundationToolIcon(tool)}</span>
          <span className="truncate">{label}</span>
        </span>
        {shortcut && (
          <kbd aria-hidden="true" className={paletteKbdClass(isActive)}>
            {shortcut}
          </kbd>
        )}
      </button>
    );
  };

  const renderActionButton = (
    key: string,
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    isActive = false,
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

  const draftingCollapsed = !!collapsedGroups['drafting_geometry'];
  const componentsCollapsed = !!collapsedGroups['foundation_components'];
  const specialistCollapsed = !!collapsedGroups['specialist'];

  const isPerimeterTool =
    activeTool === 'foundation_rectangle' || activeTool === 'foundation_perimeter';
  const isWallTool = activeTool === 'foundation_wall';
  const isSlabTool = activeTool === 'foundation_slab';
  const isPadTool = activeTool === 'foundation_pad';
  const isPierTool = activeTool === 'foundation_pier';
  const showToolOptions =
    isPerimeterTool || isWallTool || isSlabTool || isPadTool || isPierTool;
  const isCmuSelected = isCmuWallMaterial(draftOptions.wallMaterial);
  const activeWallPresets = isCmuSelected
    ? CMU_WALL_THICKNESS_PRESETS
    : WALL_THICKNESS_PRESETS;
  const componentsActive = isSlabTool || isPadTool || isPierTool;

  const heightDisplay = metric
    ? Number((draftOptions.wallHeightFt * 0.3048).toFixed(2))
    : Number(draftOptions.wallHeightFt.toFixed(2));

  return (
    <aside aria-label="Foundation tool palette" className={PALETTE_SHELL_CLASS}>
      <div className={PALETTE_HEADER_WRAPPER_CLASS}>
        <h2 className={PALETTE_HEADER_TITLE_CLASS}>Foundation Tool Palette</h2>
      </div>

      <div className={PALETTE_BODY_CLASS}>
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
              {renderTool(['foundation_rectangle', 'Rectangle foundation'], 'R')}
              {renderTool(['foundation_perimeter', 'Polygon foundation perimeter'], 'P')}
              {renderTool(['foundation_wall', 'Draw foundation wall'], 'W')}

              {showToolOptions && (
                <div
                  aria-label="Foundation tool options"
                  className="mt-1 rounded-lg border border-slate-700/80 bg-slate-950/70 p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                      Tool Options
                    </span>
                    <span className="text-[10px] text-slate-400">Direct Commit</span>
                  </div>

                  {(isPerimeterTool || isWallTool) && (
                    <>
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-slate-400">Wall Construction</span>
                        <select
                          aria-label="Default wall construction"
                          value={isCmuSelected ? 'concrete block' : 'poured concrete'}
                          onChange={(e) => {
                            const nextMat = e.target.value;
                            const switchingToCmu = isCmuWallMaterial(nextMat);
                            const nextWidth =
                              switchingToCmu && draftOptions.wallWidthFt < 7.9 / 12
                                ? 8 / 12
                                : draftOptions.wallWidthFt;
                            onDraftOptionsChange({
                              ...draftOptions,
                              wallMaterial: nextMat,
                              wallWidthFt: nextWidth,
                            });
                          }}
                          className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                        >
                          <option value="poured concrete">Poured Concrete</option>
                          <option value="concrete block">Concrete Block (CMU)</option>
                        </select>
                      </label>

                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-slate-400">
                          {isCmuSelected ? 'Block Nominal Width' : 'Wall Thickness'}
                        </span>
                        <select
                          aria-label="Default wall thickness"
                          value={String(draftOptions.wallWidthFt)}
                          onChange={(e) =>
                            onDraftOptionsChange({
                              ...draftOptions,
                              wallWidthFt: Number(e.target.value),
                            })
                          }
                          className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                        >
                          {activeWallPresets.map((p) => (
                            <option key={p.imperial} value={String(p.ft)}>
                              {metric ? p.metric : p.imperial}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-slate-400">
                          Wall Height ({metric ? 'm' : 'ft'})
                        </span>
                        <input
                          type="number"
                          aria-label="Default wall height"
                          min={0.5}
                          step={metric ? 0.1 : 0.5}
                          value={heightDisplay}
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            if (Number.isFinite(raw) && raw > 0) {
                              onDraftOptionsChange({
                                ...draftOptions,
                                wallHeightFt: metric ? raw / 0.3048 : raw,
                              });
                            }
                          }}
                          className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                        />
                      </label>

                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-slate-400">Trace Justification</span>
                        <select
                          aria-label="Default trace justification"
                          value={draftOptions.wallReference}
                          onChange={(e) =>
                            onDraftOptionsChange({
                              ...draftOptions,
                              wallReference: e.target.value as WallPlacementReference,
                            })
                          }
                          className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                        >
                          <option value="exterior">Exterior face</option>
                          <option value="centreline">Centreline</option>
                          <option value="interior">Interior face</option>
                        </select>
                      </label>

                      <label className="flex items-center gap-2 pt-0.5 text-[11px] text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          aria-label="Include strip footing"
                          checked={draftOptions.includeStripFooting}
                          onChange={(e) =>
                            onDraftOptionsChange({
                              ...draftOptions,
                              includeStripFooting: e.target.checked,
                            })
                          }
                          className="rounded border-slate-600 bg-slate-800 text-sky-500"
                        />
                        <span>Include strip footing ({metric ? '500×200 mm' : '20"×8"'})</span>
                      </label>
                    </>
                  )}

                  {isSlabTool && (
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-slate-400">Slab Thickness</span>
                      <select
                        aria-label="Default slab thickness"
                        value={String(draftOptions.slabDepthFt)}
                        onChange={(e) =>
                          onDraftOptionsChange({
                            ...draftOptions,
                            slabDepthFt: Number(e.target.value),
                          })
                        }
                        className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                      >
                        {SLAB_THICKNESS_PRESETS.map((p) => (
                          <option key={p.imperial} value={String(p.ft)}>
                            {metric ? p.metric : p.imperial}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {isPadTool && (
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-slate-400">Pad Thickness</span>
                      <select
                        aria-label="Default pad thickness"
                        value={String(draftOptions.padDepthFt)}
                        onChange={(e) =>
                          onDraftOptionsChange({
                            ...draftOptions,
                            padDepthFt: Number(e.target.value),
                          })
                        }
                        className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                      >
                        {PAD_THICKNESS_PRESETS.map((p) => (
                          <option key={p.imperial} value={String(p.ft)}>
                            {metric ? p.metric : p.imperial}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {isPierTool && (
                    <>
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-slate-400">Pier Specification</span>
                        <select
                          aria-label="Default helical pier specification"
                          value={draftOptions.pierMaterial}
                          onChange={(e) =>
                            onDraftOptionsChange({
                              ...draftOptions,
                              pierMaterial: e.target.value as FoundationPierMaterialId,
                            })
                          }
                          className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                        >
                          {foundationMaterialCatalogue.pier.map(([id, label]) => (
                            <option key={id} value={id}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-slate-400">Count per Click (EA)</span>
                        <input
                          type="number"
                          aria-label="Default helical pier count"
                          min={1}
                          step={1}
                          value={draftOptions.pierCount}
                          onChange={(e) => {
                            const parsed = Math.floor(Number(e.target.value));
                            if (Number.isSafeInteger(parsed) && parsed >= 1) {
                              onDraftOptionsChange({
                                ...draftOptions,
                                pierCount: parsed,
                              });
                            }
                          }}
                          className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                        />
                      </label>
                    </>
                  )}
                </div>
              )}

              {renderTool(['select', 'Select & Move'], 'V')}
              {renderTool(['ruler_measure', 'Tape Measure'], 'M')}
              {renderTool(['text_label', 'Text Label / Note'], 'T')}
            </div>
          )}
        </div>

        <div className={PALETTE_DIVIDER_CLASS} />

        <div data-palette-group="foundation_components" className="space-y-1">
          <button
            type="button"
            aria-expanded={!componentsCollapsed}
            onClick={() => toggleGroup('foundation_components')}
            className={paletteGroupHeaderClass(PALETTE_ACCENTS.emerald)}
          >
            <span className="flex items-center gap-1.5">
              <span>FOUNDATION COMPONENTS</span>
              {componentsCollapsed && componentsActive && (
                <span
                  aria-label="Active tool in group"
                  className="w-2 h-2 rounded-full bg-sky-400 inline-block"
                />
              )}
            </span>
            {componentsCollapsed ? (
              <ChevronRight className={`w-3 h-3 ${PALETTE_ACCENTS.emerald.chevronText} opacity-75 shrink-0`} />
            ) : (
              <ChevronDown className={`w-3 h-3 ${PALETTE_ACCENTS.emerald.chevronText} shrink-0`} />
            )}
          </button>
          {!componentsCollapsed && (
            <div className="grid grid-cols-1 gap-1">
              {renderActionButton(
                'slab_rect',
                'Draw rectangular slab',
                <Layout className="w-4 h-4 text-teal-400" />,
                () => onSelectAreaTool('foundation_slab', 'rectangle'),
                activeTool === 'foundation_slab' && areaMode === 'rectangle'
              )}
              {renderActionButton(
                'slab_poly',
                'Draw polygon slab',
                <Pentagon className="w-4 h-4 text-teal-400" />,
                () => onSelectAreaTool('foundation_slab', 'polygon'),
                activeTool === 'foundation_slab' && areaMode === 'polygon'
              )}
              {renderActionButton(
                'pad_rect',
                'Draw rectangular pad footing',
                <Square className="w-4 h-4 text-emerald-400" />,
                () => onSelectAreaTool('foundation_pad', 'rectangle'),
                activeTool === 'foundation_pad' && areaMode === 'rectangle'
              )}
              {renderActionButton(
                'pad_poly',
                'Draw polygon pad footing',
                <Pentagon className="w-4 h-4 text-emerald-400" />,
                () => onSelectAreaTool('foundation_pad', 'polygon'),
                activeTool === 'foundation_pad' && areaMode === 'polygon'
              )}
              {renderTool(['foundation_pier', 'Place helical pier'])}
            </div>
          )}
        </div>

        <div className={PALETTE_DIVIDER_CLASS} />

        <div data-palette-group="specialist" className="space-y-1">
          <button
            type="button"
            aria-expanded={!specialistCollapsed}
            onClick={() => toggleGroup('specialist')}
            className={paletteGroupHeaderClass(PALETTE_ACCENTS.amber)}
          >
            <span>Specialist drawing tools</span>
            {specialistCollapsed ? (
              <ChevronRight className={`w-3 h-3 ${PALETTE_ACCENTS.amber.chevronText} opacity-75 shrink-0`} />
            ) : (
              <ChevronDown className={`w-3 h-3 ${PALETTE_ACCENTS.amber.chevronText} shrink-0`} />
            )}
          </button>
          {!specialistCollapsed && (
            <div className="grid grid-cols-1 gap-1">
              {SPECIALIST_TOOLS.map((entry) => renderTool(entry))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
