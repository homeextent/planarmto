import React, { useState } from 'react';
import type { ActiveTool } from '../types';
import {
  DEFAULT_ROOF_DRAFT_OPTIONS,
  type RoofDraftOptions,
} from './roof/roofDirectController';
import type { RoofConfig } from '../engine/measurements/roofGenerator';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  Grid2x2,
  Layers,
  MousePointer,
  PenTool,
  Pentagon,
  Ruler,
  Scissors,
  Square,
  Thermometer,
  Type,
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

export { DEFAULT_ROOF_DRAFT_OPTIONS, type RoofDraftOptions };

type PlaneMode = 'rectangle' | 'polygon';

interface RoofToolEntry {
  tool: ActiveTool;
  label: string;
  icon: React.ReactNode;
  mode?: PlaneMode;
  shortcut?: string;
}

const ASSEMBLY_PITCH_PRESETS = [0, 4, 6, 8, 10, 12] as const;
const PLANE_PITCH_PRESETS = [4, 6, 8, 12] as const;

export interface RoofToolbarProps {
  activeTool: ActiveTool;
  planeMode: PlaneMode;
  draftOptions: RoofDraftOptions;
  onDraftOptionsChange: (next: RoofDraftOptions) => void;
  onSelectTool: (tool: ActiveTool) => void;
  onPlaneMode: (mode: PlaneMode) => void;
}

export const RoofToolbar: React.FC<RoofToolbarProps> = ({
  activeTool,
  planeMode,
  draftOptions,
  onDraftOptionsChange,
  onSelectTool,
  onPlaneMode,
}) => {
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({
    roof_components: true,
    specialist: true,
  });

  const toggleGroup = (id: string) =>
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));

  const primaryDrawingTools: RoofToolEntry[] = [
    {
      tool: 'roof_generate',
      label: 'Create roof assembly',
      icon: <Layers className="w-4 h-4 text-sky-400" />,
    },
    {
      tool: 'roof_flip_end',
      label: 'Flip Hip ↔ Gable',
      icon: <ArrowLeftRight className="w-4 h-4 text-amber-400" />,
    },
    {
      tool: 'roof_plane',
      mode: 'rectangle',
      label: 'Rectangular roof plane',
      icon: <Square className="w-4 h-4 text-sky-400" />,
    },
    {
      tool: 'roof_plane',
      mode: 'polygon',
      label: 'Polygon roof plane',
      icon: <Pentagon className="w-4 h-4 text-cyan-400" />,
    },
  ];

  const utilityTools: RoofToolEntry[] = [
    {
      tool: 'select',
      label: 'Select & Move',
      shortcut: 'V',
      icon: <MousePointer className="w-4 h-4" />,
    },
    {
      tool: 'ruler_measure',
      label: 'Tape Measure',
      shortcut: 'M',
      icon: <Ruler className="w-4 h-4 text-amber-400" />,
    },
    {
      tool: 'text_label',
      label: 'Text Label / Note',
      shortcut: 'T',
      icon: <Type className="w-4 h-4 text-violet-400" />,
    },
  ];

  const componentTools: RoofToolEntry[] = [
    {
      tool: 'roof_edge',
      label: 'Classify edge',
      icon: <Scissors className="w-4 h-4 text-emerald-400" />,
    },
    {
      tool: 'roof_opening',
      label: 'Roof opening',
      icon: <Grid2x2 className="w-4 h-4 text-amber-400" />,
    },
    {
      tool: 'roof_soffit',
      label: 'Soffit area',
      icon: <Layers className="w-4 h-4 text-teal-400" />,
    },
    {
      tool: 'roof_insulation',
      label: 'Insulation area',
      icon: <Thermometer className="w-4 h-4 text-purple-400" />,
    },
  ];

  const specialistTools: RoofToolEntry[] = [
    {
      tool: 'roof_vertex',
      label: 'Edit vertex',
      icon: <PenTool className="w-4 h-4 text-violet-400" />,
    },
  ];

  const renderToolButton = ({ tool, label, icon, mode, shortcut }: RoofToolEntry) => {
    const active = activeTool === tool && (!mode || planeMode === mode);
    return (
      <button
        key={mode ? `${tool}_${mode}` : tool}
        type="button"
        aria-label={label}
        aria-pressed={active}
        title={shortcut ? `${label} [${shortcut}]` : label}
        onClick={() => (mode ? onPlaneMode(mode) : onSelectTool(tool))}
        className={paletteToolButtonClass(active)}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="shrink-0">{icon}</span>
          <span className="truncate">{label}</span>
        </span>
        {shortcut && (
          <kbd aria-hidden="true" className={paletteKbdClass(active)}>
            {shortcut}
          </kbd>
        )}
      </button>
    );
  };

  const draftingCollapsed = !!collapsedGroups['drafting_geometry'];
  const componentsCollapsed = !!collapsedGroups['roof_components'];
  const specialistCollapsed = !!collapsedGroups['specialist'];

  const isGenerateTool = activeTool === 'roof_generate';
  const isPlaneTool = activeTool === 'roof_plane';
  const isAreaComponentTool =
    activeTool === 'roof_opening' ||
    activeTool === 'roof_soffit' ||
    activeTool === 'roof_insulation';
  const showToolOptions = isGenerateTool || isPlaneTool || isAreaComponentTool;

  const isPolygonAssembly = draftOptions.assemblyMode === 'polygon';
  const isFlatAssembly = !isPolygonAssembly && draftOptions.assemblyType === 'flat';

  return (
    <aside aria-label="Roof tool palette" className={PALETTE_SHELL_CLASS}>
      <div className={PALETTE_HEADER_WRAPPER_CLASS}>
        <h2 className={PALETTE_HEADER_TITLE_CLASS}>Roof Tool Palette</h2>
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
              <ChevronRight
                className={`w-3 h-3 ${PALETTE_ACCENTS.sky.chevronText} opacity-75 shrink-0`}
              />
            ) : (
              <ChevronDown
                className={`w-3 h-3 ${PALETTE_ACCENTS.sky.chevronText} shrink-0`}
              />
            )}
          </button>

          {!draftingCollapsed && (
            <div className="grid grid-cols-1 gap-1">
              {primaryDrawingTools.map(renderToolButton)}

              {showToolOptions && (
                <div
                  aria-label="Roof tool options"
                  className="mt-1 rounded-lg border border-slate-700/80 bg-slate-950/70 p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                      Tool Options
                    </span>
                    <span className="text-[10px] text-slate-400">Direct Commit</span>
                  </div>

                  {isGenerateTool && (
                    <>
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-slate-400">Perimeter Mode</span>
                        <select
                          aria-label="Roof assembly perimeter mode"
                          value={draftOptions.assemblyMode}
                          onChange={(e) => {
                            const nextMode = e.target.value as 'rectangle' | 'polygon';
                            onDraftOptionsChange({
                              ...draftOptions,
                              assemblyMode: nextMode,
                              assemblyType:
                                nextMode === 'polygon' ? 'hip' : draftOptions.assemblyType,
                              assemblyPitch:
                                nextMode === 'polygon' && draftOptions.assemblyPitch <= 0
                                  ? 6
                                  : draftOptions.assemblyPitch,
                            });
                          }}
                          className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                        >
                          <option value="rectangle">Rectangle</option>
                          <option value="polygon">Polygon (Orthogonal Hip)</option>
                        </select>
                      </label>

                      {isPolygonAssembly && (
                        <p className="text-[10px] leading-snug text-amber-200/90 bg-amber-950/40 border border-amber-700/50 rounded px-2 py-1.5">
                          90° orthogonal required (automatic hip solver). Hold S pauses snaps only —
                          use <span className="font-semibold text-cyan-300">Polygon roof plane</span>{' '}
                          for freeform angles.
                        </p>
                      )}

                      {!isPolygonAssembly && (
                        <label className="block space-y-0.5">
                          <span className="text-[10px] text-slate-400">Assembly Type</span>
                          <select
                            aria-label="Roof assembly type"
                            value={draftOptions.assemblyType}
                            onChange={(e) => {
                              const nextType = e.target.value as RoofConfig['type'];
                              onDraftOptionsChange({
                                ...draftOptions,
                                assemblyType: nextType,
                                assemblyPitch:
                                  nextType === 'flat'
                                    ? 0
                                    : draftOptions.assemblyPitch <= 0
                                      ? 6
                                      : draftOptions.assemblyPitch,
                              });
                            }}
                            className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                          >
                            <option value="hip">Hip</option>
                            <option value="gable">Gable</option>
                            <option value="shed">Shed</option>
                            <option value="flat">Flat</option>
                          </select>
                        </label>
                      )}

                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-slate-400">Pitch Rise / 12</span>
                          <span className="text-[10px] font-mono text-sky-300">
                            {isFlatAssembly ? '0:12' : `${draftOptions.assemblyPitch}:12`}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {ASSEMBLY_PITCH_PRESETS.map((preset) => {
                            const disabled =
                              (preset === 0 && (isPolygonAssembly || draftOptions.assemblyType !== 'flat')) ||
                              (preset > 0 && isFlatAssembly);
                            const active =
                              (isFlatAssembly && preset === 0) ||
                              (!isFlatAssembly && draftOptions.assemblyPitch === preset);
                            return (
                              <button
                                key={preset}
                                type="button"
                                disabled={disabled}
                                onClick={() =>
                                  onDraftOptionsChange({
                                    ...draftOptions,
                                    assemblyPitch: preset,
                                  })
                                }
                                className={`rounded px-1.5 py-1 text-[11px] font-medium border transition-colors ${
                                  active
                                    ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                                } disabled:opacity-35 disabled:cursor-not-allowed`}
                              >
                                {preset}:12
                              </button>
                            );
                          })}
                        </div>
                        {!isFlatAssembly && (
                          <input
                            type="number"
                            aria-label="Assembly pitch rise per 12"
                            min={0.5}
                            max={48}
                            step={0.5}
                            value={draftOptions.assemblyPitch}
                            onChange={(e) => {
                              const raw = Number(e.target.value);
                              if (Number.isFinite(raw) && raw > 0 && raw <= 48) {
                                onDraftOptionsChange({
                                  ...draftOptions,
                                  assemblyPitch: raw,
                                });
                              }
                            }}
                            className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                          />
                        )}
                      </div>

                      {!isPolygonAssembly && draftOptions.assemblyType === 'gable' && (
                        <label className="block space-y-0.5">
                          <span className="text-[10px] text-slate-400">Ridge Orientation</span>
                          <select
                            aria-label="Gable ridge orientation"
                            value={draftOptions.ridge}
                            onChange={(e) =>
                              onDraftOptionsChange({
                                ...draftOptions,
                                ridge: e.target.value as RoofConfig['ridge'],
                              })
                            }
                            className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                          >
                            <option value="horizontal">Horizontal (East-West)</option>
                            <option value="vertical">Vertical (North-South)</option>
                          </select>
                        </label>
                      )}

                      {!isPolygonAssembly && draftOptions.assemblyType === 'shed' && (
                        <label className="block space-y-0.5">
                          <span className="text-[10px] text-slate-400">Downslope Direction</span>
                          <select
                            aria-label="Shed downslope direction"
                            value={String(draftOptions.direction)}
                            onChange={(e) =>
                              onDraftOptionsChange({
                                ...draftOptions,
                                direction: Number(e.target.value) as RoofConfig['direction'],
                              })
                            }
                            className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                          >
                            <option value="0">East (0°)</option>
                            <option value="90">South (90°)</option>
                            <option value="180">West (180°)</option>
                            <option value="270">North (270°)</option>
                          </select>
                        </label>
                      )}
                    </>
                  )}

                  {isPlaneTool && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-slate-400">Initial Pitch</span>
                        <span className="text-[10px] font-mono text-sky-300">
                          {draftOptions.planePitch === null
                            ? 'Pending'
                            : `${draftOptions.planePitch}:12`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onDraftOptionsChange({
                            ...draftOptions,
                            planePitch: null,
                          })
                        }
                        className={`w-full rounded px-2 py-1 text-[11px] font-medium border transition-colors ${
                          draftOptions.planePitch === null
                            ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                            : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        Unspecified (Pending)
                      </button>
                      <div className="grid grid-cols-4 gap-1">
                        {PLANE_PITCH_PRESETS.map((preset) => {
                          const active = draftOptions.planePitch === preset;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() =>
                                onDraftOptionsChange({
                                  ...draftOptions,
                                  planePitch: preset,
                                })
                              }
                              className={`rounded px-1 py-1 text-[11px] font-medium border transition-colors ${
                                active
                                  ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                              }`}
                            >
                              {preset}:12
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {isAreaComponentTool && (
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-slate-400">Drafting Shape</span>
                      <select
                        aria-label="Component drafting shape"
                        value={draftOptions.areaMode}
                        onChange={(e) =>
                          onDraftOptionsChange({
                            ...draftOptions,
                            areaMode: e.target.value as 'rectangle' | 'polygon',
                          })
                        }
                        className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="rectangle">Rectangle</option>
                        <option value="polygon">Polygon</option>
                      </select>
                    </label>
                  )}
                </div>
              )}

              <div className={PALETTE_DIVIDER_CLASS} />
              {utilityTools.map(renderToolButton)}
            </div>
          )}
        </div>

        <div data-palette-group="roof_components" className="space-y-1">
          <button
            type="button"
            aria-expanded={!componentsCollapsed}
            onClick={() => toggleGroup('roof_components')}
            className={paletteGroupHeaderClass(PALETTE_ACCENTS.amber)}
          >
            <span>ROOF COMPONENTS</span>
            {componentsCollapsed ? (
              <ChevronRight
                className={`w-3 h-3 ${PALETTE_ACCENTS.amber.chevronText} opacity-75 shrink-0`}
              />
            ) : (
              <ChevronDown
                className={`w-3 h-3 ${PALETTE_ACCENTS.amber.chevronText} shrink-0`}
              />
            )}
          </button>
          {!componentsCollapsed && (
            <div className="grid grid-cols-1 gap-1">
              {componentTools.map(renderToolButton)}
            </div>
          )}
        </div>

        <div data-palette-group="specialist" className="space-y-1">
          <button
            type="button"
            aria-expanded={!specialistCollapsed}
            onClick={() => toggleGroup('specialist')}
            className={paletteGroupHeaderClass(PALETTE_ACCENTS.violet)}
          >
            <span>
              Specialist Drawing Tools{activeTool === 'roof_vertex' && ' · Edit vertex active'}
            </span>
            {specialistCollapsed ? (
              <ChevronRight
                className={`w-3 h-3 ${PALETTE_ACCENTS.violet.chevronText} opacity-75 shrink-0`}
              />
            ) : (
              <ChevronDown
                className={`w-3 h-3 ${PALETTE_ACCENTS.violet.chevronText} shrink-0`}
              />
            )}
          </button>
          {!specialistCollapsed && (
            <div className="grid grid-cols-1 gap-1">
              {specialistTools.map(renderToolButton)}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
