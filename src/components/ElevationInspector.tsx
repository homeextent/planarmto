import React, { useMemo, useState } from 'react';
import { ActiveTool, FloorplanState, SelectionState } from '../types';
import type { ElevationAssemblyRecord } from '../engine/measurements/elevationModel';
import { getUnderlayCalibrationDisplay } from '../engine/pdfScaleCalibration';
import { Ruler, Trash2 } from 'lucide-react';

type ElevationInspectorTab = 'Construction' | 'Geometry' | 'Quantities';

interface ElevationInspectorProps {
  workspaceName: string;
  state: FloorplanState;
  assemblies?: ElevationAssemblyRecord[];
  selection: SelectionState;
  onChange: (newState: FloorplanState) => void;
  onSelect: (selection: SelectionState) => void;
  onDelete: () => void;
  onToolChange: (tool: ActiveTool) => void;
}

export const ElevationInspector: React.FC<ElevationInspectorProps> = ({
  workspaceName,
  state,
  assemblies = [],
  selection,
  onChange,
  onSelect,
  onDelete,
  onToolChange,
}) => {
  const [tab, setTab] = useState<ElevationInspectorTab>('Construction');
  const metric = state.settings.unitSystem === 'metric';

  const calibration = useMemo(
    () => (state.underlay ? getUnderlayCalibrationDisplay(state.underlay) : null),
    [state.underlay]
  );

  const selectedAnnotation = useMemo(() => {
    if (selection.type !== 'annotation' || !selection.id) return undefined;
    return (state.annotations || []).find((a) => a.id === selection.id);
  }, [selection, state.annotations]);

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
        {tab === 'Construction' && (
          <>
            {selectedAnnotation && (
              <details
                open
                className="rounded-xl border border-slate-700 border-l-4 border-l-slate-400 bg-slate-900/70"
              >
                <summary className="cursor-pointer p-2.5 font-semibold text-slate-100">
                  Drawing Note
                </summary>
                <div className="px-2.5 pb-3 space-y-2 border-t border-slate-800 pt-2.5">
                  <input
                    type="text"
                    aria-label="Drawing note text"
                    value={selectedAnnotation.text}
                    onChange={(e) =>
                      onChange({
                        ...state,
                        annotations: (state.annotations || []).map((a) =>
                          a.id === selectedAnnotation.id ? { ...a, text: e.target.value } : a
                        ),
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={onDelete}
                      className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Delete Note
                    </button>
                  </div>
                </div>
              </details>
            )}

            <details
              open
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
                    No elevation drawing sheet assigned yet. Use <strong className="text-slate-200">Import Blueprint</strong> in the top bar to assign a PDF elevation sheet and establish architectural scale.
                  </p>
                )}
              </div>
            </details>

            <details className="rounded-xl border border-slate-700 border-l-4 border-l-indigo-400 bg-slate-900/70">
              <summary className="cursor-pointer p-2.5 font-semibold text-slate-100 flex items-center justify-between gap-2">
                <span>Elevation Assemblies</span>
                <span className="text-[11px] font-normal text-slate-400">
                  {assemblies.length} recorded
                </span>
              </summary>
              <div className="px-2.5 pb-3 space-y-2 border-t border-slate-800 pt-2.5">
                {assemblies.length > 0 ? (
                  <ul className="space-y-1.5">
                    {assemblies.map((assembly) => (
                      <li
                        key={assembly.id}
                        className="rounded-lg bg-slate-950/70 border border-slate-800 px-2.5 py-1.5"
                      >
                        <div className="font-medium text-slate-100">{assembly.name}</div>
                        {assembly.note && (
                          <div className="text-[11px] text-slate-400 mt-0.5">{assembly.note}</div>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Elevation surface tracing, material region subdivision, and opening cutouts are not yet enabled in this workspace. Calibrate your elevation sheets and add drawing notes now.
                  </p>
                )}
              </div>
            </details>
          </>
        )}

        {tab === 'Geometry' && (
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
                <span className="text-slate-400">Elevation Sheet</span>
                <span className="text-slate-100 font-medium">
                  {state.underlay ? 'Assigned' : 'Not assigned'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Drawing Notes</span>
                <span className="text-slate-100 font-medium">{annotationCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Elevation Assemblies</span>
                <span className="text-slate-100 font-medium">{assemblies.length}</span>
              </div>
            </div>
          </div>
        )}

        {tab === 'Quantities' && (
          <div className="rounded-xl border border-slate-700 border-l-4 border-l-amber-400 bg-slate-900/70 p-3 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Exterior Elevation Quantities
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              No measured exterior quantities are recorded in this Elevation workspace.
            </p>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Elevation workspaces remain independent from Floor, Roof, and Foundation quantities and never infer exterior material totals automatically.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
};
