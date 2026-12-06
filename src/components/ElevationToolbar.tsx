import React, { useState } from 'react';
import type { ActiveTool, ExteriorCladdingMaterial } from '../types';
import {
  ELEVATION_LINEAR_CATEGORY_LABELS,
  ELEVATION_OPENING_TYPE_LABELS,
  type ElevationAssemblyRecord,
  type ElevationLinearCategory,
  type ElevationOpeningType,
} from '../engine/measurements/elevationModel';
import { EXTERIOR_CLADDING_LABELS } from '../engine/measurements/floor/exteriorEnvelope';
import {
  MousePointer,
  Ruler,
  Type,
  ChevronDown,
  ChevronRight,
  Pentagon,
  Square,
  Scissors,
  Grid2x2,
  Minus,
} from 'lucide-react';

export interface ElevationDraftOptions {
  /** Target assembly ID for newly traced surfaces/linear features (empty = auto-create next Elevation N). */
  activeAssemblyId: string;
  /** Default cladding for newly traced surfaces & newly split child regions. */
  cladding: ExteriorCladdingMaterial;
  /** Default opening type for Opening Cutout tools. */
  openingType: ElevationOpeningType;
  /** Default category for Linear Feature tool. */
  linearCategory: ElevationLinearCategory;
  /** Optional material text for Linear Feature tool. */
  linearMaterial: string;
}

export const DEFAULT_ELEVATION_DRAFT_OPTIONS: ElevationDraftOptions = {
  activeAssemblyId: '',
  cladding: 'vinyl_siding',
  openingType: 'window',
  linearCategory: 'trim_band',
  linearMaterial: '',
};

interface ElevationToolbarProps {
  activeTool: ActiveTool;
  onSelectTool: (tool: ActiveTool) => void;
  assemblies: readonly ElevationAssemblyRecord[];
  draftOptions: ElevationDraftOptions;
  onDraftOptionsChange: (next: ElevationDraftOptions) => void;
}

interface ToolItem {
  id: ActiveTool;
  label: string;
  icon: React.ReactNode;
  shortcut?: string;
}

export const ElevationToolbar: React.FC<ElevationToolbarProps> = ({
  activeTool,
  onSelectTool,
  assemblies,
  draftOptions,
  onDraftOptionsChange,
}) => {
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const toggleGroup = (id: string) =>
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));

  const surfaceDrawingTools: ToolItem[] = [
    {
      id: 'elevation_surface_rect',
      label: 'Trace Surface (Rect)',
      shortcut: 'R',
      icon: <Square className="w-4 h-4 text-emerald-400" />,
    },
    {
      id: 'elevation_surface_polygon',
      label: 'Trace Surface (Polygon)',
      shortcut: 'P',
      icon: <Pentagon className="w-4 h-4 text-emerald-400" />,
    },
    {
      id: 'elevation_divide_surface',
      label: 'Divide Surface',
      shortcut: 'D',
      icon: <Scissors className="w-4 h-4 text-cyan-400" />,
    },
  ];

  const navigationTools: ToolItem[] = [
    {
      id: 'select',
      label: 'Select & Move',
      shortcut: 'V',
      icon: <MousePointer className="w-4 h-4 text-sky-400" />,
    },
    {
      id: 'ruler_measure',
      label: 'Tape Measure',
      shortcut: 'M',
      icon: <Ruler className="w-4 h-4 text-amber-400" />,
    },
    {
      id: 'text_label',
      label: 'Text Label / Note',
      shortcut: 'T',
      icon: <Type className="w-4 h-4 text-violet-400" />,
    },
  ];

  const openingLinearTools: ToolItem[] = [
    {
      id: 'elevation_opening_rect',
      label: 'Opening Cutout (Rect)',
      shortcut: 'O',
      icon: <Grid2x2 className="w-4 h-4 text-amber-400" />,
    },
    {
      id: 'elevation_opening_polygon',
      label: 'Opening Cutout (Poly)',
      shortcut: 'G',
      icon: <Pentagon className="w-4 h-4 text-amber-300" />,
    },
    {
      id: 'elevation_linear',
      label: 'Linear Feature',
      shortcut: 'L',
      icon: <Minus className="w-4 h-4 text-rose-400" />,
    },
  ];

  const isSurfaceTool =
    activeTool === 'elevation_surface_rect' ||
    activeTool === 'elevation_surface_polygon' ||
    activeTool === 'elevation_divide_surface';
  const isOpeningTool =
    activeTool === 'elevation_opening_rect' || activeTool === 'elevation_opening_polygon';
  const isLinearTool = activeTool === 'elevation_linear';

  const renderToolButton = (tool: ToolItem) => {
    const isActive = activeTool === tool.id;
    return (
      <button
        key={tool.id}
        type="button"
        aria-label={tool.label}
        aria-pressed={isActive}
        title={tool.shortcut ? `${tool.label} [${tool.shortcut}]` : tool.label}
        onClick={() => onSelectTool(tool.id)}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all text-left cursor-pointer ${
          isActive
            ? 'bg-sky-600 text-white font-semibold shadow-md shadow-sky-900/30 ring-1 ring-sky-400'
            : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="shrink-0">{tool.icon}</span>
          <span className="truncate">{tool.label}</span>
        </span>
        {tool.shortcut && (
          <kbd
            aria-hidden="true"
            className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border ${
              isActive
                ? 'bg-sky-500/40 border-sky-300/60 text-white'
                : 'bg-slate-950/70 border-slate-700/80 text-slate-400'
            }`}
          >
            {tool.shortcut}
          </kbd>
        )}
      </button>
    );
  };

  const renderTargetAssemblySelect = () => (
    <label className="block space-y-1">
      <span className="text-slate-400">Target Elevation</span>
      <select
        aria-label="Target elevation assembly"
        value={draftOptions.activeAssemblyId}
        onChange={(e) =>
          onDraftOptionsChange({ ...draftOptions, activeAssemblyId: e.target.value })
        }
        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
      >
        <option value="">
          + New Elevation Assembly (Elevation {assemblies.length + 1})
        </option>
        {assemblies.map((asm) => (
          <option key={asm.id} value={asm.id}>
            {asm.name}
          </option>
        ))}
      </select>
    </label>
  );

  const draftingCollapsed = !!collapsedGroups['drafting_geometry'];
  const openingsCollapsed = !!collapsedGroups['openings_linear'];

  return (
    <aside
      aria-label="Elevation tool palette"
      className="w-64 bg-slate-900 border-r border-slate-800 flex flex-col h-full overflow-y-auto select-none shrink-0 scrollbar-thin scrollbar-thumb-slate-800"
    >
      <div className="p-3 border-b border-slate-800 bg-slate-950/60 sticky top-0 z-10">
        <h2 className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
          Elevation Tool Palette
        </h2>
      </div>

      <div className="p-2 space-y-2.5">
        {/* Group 1: DRAFTING & GEOMETRY (Mirrors Floor Toolbar layout & inline Tool Options) */}
        <div data-palette-group="drafting_geometry" className="space-y-1">
          <button
            type="button"
            aria-expanded={!draftingCollapsed}
            onClick={() => toggleGroup('drafting_geometry')}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border border-slate-800/80 border-l-4 border-l-sky-400 bg-sky-950/35 hover:bg-sky-950/55 text-[10px] font-bold uppercase tracking-wider text-sky-200 transition-colors cursor-pointer"
          >
            <span>DRAFTING &amp; GEOMETRY</span>
            {draftingCollapsed ? (
              <ChevronRight className="w-3 h-3 text-sky-400 opacity-75 shrink-0" />
            ) : (
              <ChevronDown className="w-3 h-3 text-sky-400 shrink-0" />
            )}
          </button>

          {!draftingCollapsed && (
            <div className="space-y-1.5">
              {/* 1. Primary surface drawing tools */}
              <div className="grid grid-cols-1 gap-1">
                {surfaceDrawingTools.map(renderToolButton)}
              </div>

              {/* 2. Inline Tool Options immediately below surface/divide drawing tools */}
              {isSurfaceTool && (
                <div
                  aria-label="Surface tool options"
                  className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5 space-y-2 text-[11px]"
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                    Tool Options
                  </div>
                  {(activeTool === 'elevation_surface_rect' ||
                    activeTool === 'elevation_surface_polygon') &&
                    renderTargetAssemblySelect()}
                  <label className="block space-y-1">
                    <span className="text-slate-400">
                      {activeTool === 'elevation_divide_surface'
                        ? 'New Region Cladding'
                        : 'Surface Cladding'}
                    </span>
                    <select
                      aria-label="Draft cladding material"
                      value={draftOptions.cladding}
                      onChange={(e) =>
                        onDraftOptionsChange({
                          ...draftOptions,
                          cladding: e.target.value as ExteriorCladdingMaterial,
                        })
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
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
                  {activeTool === 'elevation_divide_surface' && (
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      Click two points across an existing region to split. Hold{' '}
                      <kbd className="px-1 bg-slate-800 rounded">S</kbd> to bypass snap.
                    </p>
                  )}
                </div>
              )}

              {/* 3. Navigation & utility tools directly below */}
              <div className="grid grid-cols-1 gap-1 pt-0.5">
                {navigationTools.map(renderToolButton)}
              </div>
            </div>
          )}
        </div>

        {/* Group 2: OPENINGS & LINEAR */}
        <div data-palette-group="openings_linear" className="space-y-1">
          <button
            type="button"
            aria-expanded={!openingsCollapsed}
            onClick={() => toggleGroup('openings_linear')}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border border-slate-800/80 border-l-4 border-l-amber-400 bg-amber-950/35 hover:bg-amber-950/55 text-[10px] font-bold uppercase tracking-wider text-amber-200 transition-colors cursor-pointer"
          >
            <span>OPENINGS &amp; LINEAR</span>
            {openingsCollapsed ? (
              <ChevronRight className="w-3 h-3 text-amber-400 opacity-75 shrink-0" />
            ) : (
              <ChevronDown className="w-3 h-3 text-amber-400 shrink-0" />
            )}
          </button>

          {!openingsCollapsed && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-1 gap-1">
                {openingLinearTools.map(renderToolButton)}
              </div>

              {/* Inline Tool Options immediately below openings/linear group */}
              {(isOpeningTool || isLinearTool) && (
                <div
                  aria-label="Openings and linear tool options"
                  className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5 space-y-2 text-[11px]"
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                    Tool Options
                  </div>
                  {isOpeningTool && (
                    <label className="block space-y-1">
                      <span className="text-slate-400">Opening Type</span>
                      <select
                        aria-label="Draft opening type"
                        value={draftOptions.openingType}
                        onChange={(e) =>
                          onDraftOptionsChange({
                            ...draftOptions,
                            openingType: e.target.value as ElevationOpeningType,
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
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
                  )}

                  {isLinearTool && (
                    <>
                      <label className="block space-y-1">
                        <span className="text-slate-400">Linear Category</span>
                        <select
                          aria-label="Draft linear category"
                          value={draftOptions.linearCategory}
                          onChange={(e) =>
                            onDraftOptionsChange({
                              ...draftOptions,
                              linearCategory: e.target.value as ElevationLinearCategory,
                            })
                          }
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                        >
                          {(
                            Object.keys(
                              ELEVATION_LINEAR_CATEGORY_LABELS
                            ) as ElevationLinearCategory[]
                          ).map((key) => (
                            <option key={key} value={key}>
                              {ELEVATION_LINEAR_CATEGORY_LABELS[key]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-slate-400">Material / Profile (Optional)</span>
                        <input
                          type="text"
                          aria-label="Draft linear material"
                          placeholder="e.g. 1x6 SmartSide Trim"
                          value={draftOptions.linearMaterial}
                          onChange={(e) =>
                            onDraftOptionsChange({
                              ...draftOptions,
                              linearMaterial: e.target.value,
                            })
                          }
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                        />
                      </label>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
