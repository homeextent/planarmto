import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { FoundationEntity } from '../../engine/measurements/measurementTypes';
import type { WallEntity } from '../../engine/measurements/foundation/foundationWallGraph';
import { foundationMaterialCatalogue } from '../../engine/measurements/foundationMaterialCatalogue';

interface FoundationExteriorCardProps {
  walls: WallEntity[];
  allEntities: readonly FoundationEntity[];
  metric: boolean;
  onToggleWallExterior: (
    wallIds: string[],
    purpose: 'waterproofing' | 'verticalInsulation',
    config: {
      enabled: boolean;
      material: string;
      thicknessFt?: number;
      heightFt?: number;
    }
  ) => void;
}

const INSULATION_THICKNESS_PRESETS = [
  { ft: 1 / 12, imperial: '1"', metric: '25 mm' },
  { ft: 2 / 12, imperial: '2"', metric: '50 mm' },
  { ft: 3 / 12, imperial: '3"', metric: '75 mm' },
  { ft: 4 / 12, imperial: '4"', metric: '100 mm' },
] as const;

export const FoundationExteriorCard: React.FC<FoundationExteriorCardProps> = ({
  walls,
  allEntities,
  metric,
  onToggleWallExterior,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (walls.length === 0) return null;

  const wallIds = walls.map((w) => w.id);
  const wallIdSet = new Set(wallIds);

  const attachedWp = allEntities.filter(
    (e): e is Extract<FoundationEntity, { kind: 'foundationLine' }> =>
      e.kind === 'foundationLine' &&
      e.purpose === 'waterproofing' &&
      Boolean(e.foundation?.attachedToWallId) &&
      wallIdSet.has(e.foundation!.attachedToWallId!)
  );

  const attachedIns = allEntities.filter(
    (e): e is Extract<FoundationEntity, { kind: 'foundationLine' }> =>
      e.kind === 'foundationLine' &&
      e.purpose === 'insulation' &&
      Boolean(e.foundation?.attachedToWallId) &&
      wallIdSet.has(e.foundation!.attachedToWallId!)
  );

  const wpEnabled = attachedWp.length > 0;
  const wpMaterial =
    attachedWp[0]?.foundation?.material ?? 'liquid-applied dampproofing';

  const insEnabled = attachedIns.length > 0;
  const insMaterial = attachedIns[0]?.foundation?.material ?? 'xps';
  const insThicknessFt = attachedIns[0]?.foundation?.coverage?.thicknessFt ?? 2 / 12;

  const parts: string[] = [];
  if (wpEnabled) parts.push('Waterproofing');
  if (insEnabled) parts.push('Vertical Insulation');
  const summaryText = parts.length > 0 ? parts.join(' + ') : 'None enabled';

  return (
    <section
      aria-label="Foundation exterior envelope card"
      className="rounded-xl border border-slate-700/80 border-l-4 border-l-indigo-400 bg-slate-950/60 overflow-hidden"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-slate-800/50 transition-colors"
      >
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100">
            Waterproofing &amp; Exterior Insulation
          </div>
          <div className="text-[11px] text-slate-400 truncate">{summaryText}</div>
        </div>
        {expanded ? (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="px-3 pb-3 pt-1 space-y-3 border-t border-slate-800">
          {/* Waterproofing / Damp-proofing */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                aria-label="Enable exterior waterproofing"
                checked={wpEnabled}
                onChange={(e) =>
                  onToggleWallExterior(wallIds, 'waterproofing', {
                    enabled: e.target.checked,
                    material: wpMaterial,
                  })
                }
                className="rounded border-slate-600 bg-slate-800 text-indigo-500"
              />
              <span>Exterior Waterproofing / Damp-proofing (SF)</span>
            </label>
            {wpEnabled && (
              <select
                aria-label="Waterproofing material"
                value={wpMaterial}
                onChange={(e) =>
                  onToggleWallExterior(wallIds, 'waterproofing', {
                    enabled: true,
                    material: e.target.value,
                  })
                }
                className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
              >
                {foundationMaterialCatalogue.waterproofing.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Exterior Vertical Insulation */}
          <div className="space-y-1.5 pt-2 border-t border-slate-800">
            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                aria-label="Enable exterior vertical insulation"
                checked={insEnabled}
                onChange={(e) =>
                  onToggleWallExterior(wallIds, 'verticalInsulation', {
                    enabled: e.target.checked,
                    material: insMaterial,
                    thicknessFt: insThicknessFt,
                  })
                }
                className="rounded border-slate-600 bg-slate-800 text-cyan-500"
              />
              <span>Exterior Vertical Insulation (SF + BF)</span>
            </label>
            {insEnabled && (
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Vertical insulation material"
                  value={insMaterial}
                  onChange={(e) =>
                    onToggleWallExterior(wallIds, 'verticalInsulation', {
                      enabled: true,
                      material: e.target.value,
                      thicknessFt: insThicknessFt,
                    })
                  }
                  className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                >
                  {foundationMaterialCatalogue.insulation.map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Vertical insulation thickness"
                  value={String(insThicknessFt)}
                  onChange={(e) =>
                    onToggleWallExterior(wallIds, 'verticalInsulation', {
                      enabled: true,
                      material: insMaterial,
                      thicknessFt: Number(e.target.value),
                    })
                  }
                  className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                >
                  {INSULATION_THICKNESS_PRESETS.map((p) => (
                    <option key={p.imperial} value={String(p.ft)}>
                      {metric ? p.metric : p.imperial}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
