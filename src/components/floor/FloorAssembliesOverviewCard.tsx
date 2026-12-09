import React from 'react';
import type { FloorPlatformSystem, FloorplanState } from '../../types';
import { resolveShellPlatformSpec, type FloorExteriorShell } from '../../engine/measurements/floorShell';

const SHORT_PLATFORM_LABELS: Record<FloorPlatformSystem, string> = {
  '2x10_spf': '2x10 SPF',
  '2x12_spf': '2x12 SPF',
  i_joist: 'I-Joist',
  floor_truss: 'Floor Truss',
  slab_on_grade: 'Slab-on-Grade',
};

interface FloorAssembliesOverviewCardProps {
  shells: FloorExteriorShell[];
  state: FloorplanState;
  metric: boolean;
  onSelectAssembly: (shell: FloorExteriorShell) => void;
}

const fmtArea = (sf: number, metric: boolean) =>
  metric ? `${(sf * 0.092903).toFixed(2)} m²` : `${sf.toFixed(2)} SF`;

export const FloorAssembliesOverviewCard: React.FC<FloorAssembliesOverviewCardProps> = ({
  shells,
  state,
  metric,
  onSelectAssembly,
}) => {
  if (shells.length === 0) return null;

  return (
    <section
      aria-label="Floor assemblies overview"
      className="rounded-xl border border-slate-700 border-l-4 border-l-amber-400 bg-slate-900/70 p-2.5 space-y-2"
    >
      <div className="flex items-center justify-between">
        <div className="font-semibold text-slate-100">Floor Assemblies Overview</div>
        <span className="text-[10px] font-mono text-slate-400">
          {shells.length} {shells.length === 1 ? 'assembly' : 'assemblies'}
        </span>
      </div>

      <div className="space-y-1.5">
        {shells.map((s) => {
          const spec = resolveShellPlatformSpec(s, state);
          const summary =
            spec.system === 'slab_on_grade'
              ? 'Slab-on-Grade (Excluded)'
              : `${SHORT_PLATFORM_LABELS[spec.system]} @ ${spec.joistSpacingInches ?? 16}" O.C.`;
          const roomBadge = `${s.roomIds.length} ${s.roomIds.length === 1 ? 'space' : 'rooms'}`;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelectAssembly(s)}
              className="w-full text-left rounded-lg border border-slate-800 bg-slate-950/70 hover:border-amber-400/50 hover:bg-slate-900 p-2 transition-colors cursor-pointer space-y-0.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-100 truncate">{s.label}</span>
                <span className="font-mono text-[11px] text-sky-300 shrink-0">
                  {fmtArea(s.grossFootprintAreaSf, metric)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>{summary}</span>
                <span>{roomBadge}</span>
              </div>
            </button>
          );
        })}
      </div>

      <p className="text-[10px] text-slate-400">
        Click an assembly above to select it on the canvas and edit its Floor Platform, walls, or spaces.
      </p>
    </section>
  );
};
