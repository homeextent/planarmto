import React from 'react';
import type {
  FloorJoistSpacing,
  FloorPlatformSpec,
  FloorPlatformSystem,
  FloorSubfloorMaterial,
} from '../../types';
import type { FloorExteriorShell } from '../../engine/measurements/floorShell';

const PLATFORM_LABELS: Record<FloorPlatformSystem, string> = {
  '2x10_spf': '2x10 SPF (Default)',
  '2x12_spf': '2x12 SPF',
  i_joist: 'Engineered I-Joist',
  floor_truss: 'Floor Truss',
  slab_on_grade: 'Slab-on-Grade (Foundation-owned)',
};

const SUBFLOOR_LABELS: Record<FloorSubfloorMaterial, string> = {
  osb_34_tg: '3/4" T&G OSB (Default)',
  osb_58_tg: '5/8" T&G OSB',
  plywood_34_tg: '3/4" T&G Plywood',
  plywood_58_tg: '5/8" T&G Plywood',
};

interface FloorPlatformCardProps {
  activeShell: FloorExteriorShell | null;
  selectableShells: FloorExteriorShell[];
  multiShellSelectionCount: number;
  platform: FloorPlatformSpec;
  metric: boolean;
  defaultOpen?: boolean;
  onSelectTargetShell?: (shellId: string) => void;
  onUpdatePlatform: (patch: Partial<FloorPlatformSpec>) => void;
  onRenameAssembly?: (name: string) => void;
}

const fmtArea = (sf: number, metric: boolean) =>
  metric ? `${(sf * 0.092903).toFixed(2)} m²` : `${sf.toFixed(2)} SF`;

export const FloorPlatformCard: React.FC<FloorPlatformCardProps> = ({
  activeShell,
  selectableShells,
  multiShellSelectionCount,
  platform,
  metric,
  defaultOpen = false,
  onSelectTargetShell,
  onUpdatePlatform,
  onRenameAssembly,
}) => {
  const roomCount = activeShell?.roomIds.length ?? 0;
  const roomBadge =
    activeShell && activeShell.status === 'closed'
      ? `${activeShell.label} · ${roomCount} ${roomCount === 1 ? 'space' : 'rooms'}`
      : 'Default Platform';

  return (
    <details
      open={defaultOpen}
      className="rounded-xl border border-slate-700 border-l-4 border-l-amber-400 bg-slate-900/70"
    >
      <summary className="cursor-pointer p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-slate-100">Floor Platform</span>
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 truncate max-w-[175px]">
            {multiShellSelectionCount >= 2 ? `${multiShellSelectionCount} assemblies selected` : roomBadge}
          </span>
        </div>
        <div className="text-[11px] text-slate-400 mt-0.5">
          {multiShellSelectionCount >= 2
            ? 'Choose an assembly below to edit its platform specification.'
            : platform.system === 'slab_on_grade'
            ? 'Slab-on-Grade (Foundation-owned — Joists Excluded)'
            : `${PLATFORM_LABELS[platform.system]} @ ${platform.joistSpacingInches ?? 16}" O.C. · ${SUBFLOOR_LABELS[platform.subfloor ?? 'osb_34_tg']}`}
        </div>
      </summary>

      <div className="px-2.5 pb-3 space-y-2.5 border-t border-slate-800 pt-2.5">
        {multiShellSelectionCount >= 2 && selectableShells.length >= 2 && onSelectTargetShell && (
          <div className="space-y-1.5">
            <p className="text-[11px] text-amber-200/90 bg-amber-950/30 border border-amber-500/30 rounded-lg p-2">
              {multiShellSelectionCount} independent assemblies are selected. Pick the target assembly to edit:
            </p>
            <select
              aria-label="Target floor assembly"
              value={activeShell?.id ?? ''}
              onChange={(e) => onSelectTargetShell(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              {selectableShells.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} ({fmtArea(s.grossFootprintAreaSf, metric)})
                </option>
              ))}
            </select>
          </div>
        )}

        {activeShell && activeShell.status === 'closed' && onRenameAssembly && (
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Assembly Name
            </label>
            <input
              type="text"
              aria-label="Assembly name"
              value={activeShell.label}
              onChange={(e) => onRenameAssembly(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
            />
          </div>
        )}

        <div>
          <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
            Framing System
          </label>
          <select
            aria-label="Framing system"
            value={platform.system}
            onChange={(e) => onUpdatePlatform({ system: e.target.value as FloorPlatformSystem })}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
          >
            <option value="2x10_spf">2x10 SPF (Default)</option>
            <option value="2x12_spf">2x12 SPF</option>
            <option value="i_joist">Engineered I-Joist</option>
            <option value="floor_truss">Floor Truss</option>
            <option value="slab_on_grade">Slab-on-Grade (Foundation-owned)</option>
          </select>
        </div>

        {platform.system === 'slab_on_grade' ? (
          <p className="text-[11px] text-amber-300/90 bg-amber-950/30 border border-amber-500/30 rounded-lg p-2">
            Wood floor joists and subfloor are explicitly excluded for this assembly; slab concrete is owned by the Foundation workspace.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Spacing
              </label>
              <select
                aria-label="Joist spacing"
                value={platform.joistSpacingInches ?? 16}
                onChange={(e) =>
                  onUpdatePlatform({ joistSpacingInches: Number(e.target.value) as FloorJoistSpacing })
                }
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
              >
                <option value={12}>12" O.C.</option>
                <option value={16}>16" O.C.</option>
                <option value={19.2}>19.2" O.C.</option>
                <option value={24}>24" O.C.</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Subfloor
              </label>
              <select
                aria-label="Subfloor material"
                value={platform.subfloor ?? 'osb_34_tg'}
                onChange={(e) =>
                  onUpdatePlatform({ subfloor: e.target.value as FloorSubfloorMaterial })
                }
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
              >
                <option value="osb_34_tg">3/4" T&amp;G OSB (Default)</option>
                <option value="osb_58_tg">5/8" T&amp;G OSB</option>
                <option value="plywood_34_tg">3/4" T&amp;G Plywood</option>
                <option value="plywood_58_tg">5/8" T&amp;G Plywood</option>
              </select>
            </div>
          </div>
        )}
      </div>
    </details>
  );
};
