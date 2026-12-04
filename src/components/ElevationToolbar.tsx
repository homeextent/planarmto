import React, { useState } from 'react';
import { ActiveTool } from '../types';
import {
  MousePointer,
  Ruler,
  Type,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';

interface ElevationToolbarProps {
  activeTool: ActiveTool;
  onSelectTool: (tool: ActiveTool) => void;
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
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const tools: ToolItem[] = [
    {
      id: 'select',
      label: 'Select & Pan',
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
        <div data-palette-group="navigation" className="space-y-1">
          <button
            type="button"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((prev) => !prev)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border border-slate-800/80 border-l-4 border-l-sky-400 bg-sky-950/35 hover:bg-sky-950/55 text-[10px] font-bold uppercase tracking-wider text-sky-200 transition-colors cursor-pointer"
          >
            <span>DRAFTING &amp; NAVIGATION</span>
            {collapsed ? (
              <ChevronRight className="w-3 h-3 text-sky-400 opacity-75 shrink-0" />
            ) : (
              <ChevronDown className="w-3 h-3 text-sky-400 shrink-0" />
            )}
          </button>

          {!collapsed && (
            <div className="grid grid-cols-1 gap-1">
              {tools.map((tool) => {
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
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
