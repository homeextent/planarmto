import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { FoundationEntity } from '../../engine/measurements/measurementTypes';
import type { WallEntity } from '../../engine/measurements/foundation/foundationWallGraph';
import {
  drainageCatalogueAttributes,
  foundationMaterialCatalogue,
} from '../../engine/measurements/foundationMaterialCatalogue';

interface FoundationDrainageCardProps {
  walls: WallEntity[];
  allEntities: readonly FoundationEntity[];
  metric: boolean;
  onToggleWallDrainage: (
    wallIds: string[],
    config: {
      enabled: boolean;
      material: string;
      diameterFt?: number | null;
      pipeMaterial?: string;
      perforation?: 'perforated' | 'solid';
    }
  ) => void;
}

const DIAMETER_PRESETS = [
  { ft: 4 / 12, imperial: '4"', metric: '100 mm' },
  { ft: 6 / 12, imperial: '6"', metric: '150 mm' },
] as const;

function derivePerforation(material: string): 'perforated' | 'solid' {
  return drainageCatalogueAttributes(material).perforation ?? 'perforated';
}

export const FoundationDrainageCard: React.FC<FoundationDrainageCardProps> = ({
  walls,
  allEntities,
  metric,
  onToggleWallDrainage,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (walls.length === 0) return null;

  const wallIds = walls.map((w) => w.id);
  const wallIdSet = new Set(wallIds);

  const attachedDrainage = allEntities.filter(
    (e): e is Extract<FoundationEntity, { kind: 'foundationLine' }> =>
      e.kind === 'foundationLine' &&
      e.purpose === 'drainage' &&
      Boolean(e.foundation?.attachedToWallId) &&
      wallIdSet.has(e.foundation!.attachedToWallId!)
  );

  const enabled = attachedDrainage.length > 0;
  const material =
    attachedDrainage[0]?.foundation?.material ??
    'perforated corrugated drainage pipe';
  const spec = attachedDrainage[0]?.foundation?.drainageSpec;
  const cat = drainageCatalogueAttributes(material);
  const diameterFt = spec?.diameterFt ?? 4 / 12;
  const pipeMaterial = spec?.pipeMaterial ?? cat.pipeMaterial ?? 'HDPE';
  const perforation = derivePerforation(material);

  const summaryText = enabled
    ? `${metric ? `${Math.round(diameterFt * 304.8)} mm` : `${(diameterFt * 12).toFixed(0)}"`} · ${pipeMaterial} · ${perforation}`
    : 'Disabled';

  return (
    <section
      aria-label="Foundation drainage card"
      className="rounded-xl border border-slate-700/80 border-l-4 border-l-blue-400 bg-slate-950/60 overflow-hidden"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-slate-800/50 transition-colors"
      >
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100">
            Perimeter Weeping Tile / Drainage
          </div>
          <div className="text-[11px] text-slate-400 font-mono truncate">
            {summaryText}
          </div>
        </div>
        {expanded ? (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="px-3 pb-3 pt-1 space-y-2.5 border-t border-slate-800">
          <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              aria-label="Enable perimeter drainage"
              checked={enabled}
              onChange={(e) =>
                onToggleWallDrainage(wallIds, {
                  enabled: e.target.checked,
                  material,
                  diameterFt,
                  pipeMaterial,
                  perforation: derivePerforation(material),
                })
              }
              className="rounded border-slate-600 bg-slate-800 text-blue-500"
            />
            <span>Include perimeter weeping tile (LF)</span>
          </label>

          {enabled && (
            <div className="space-y-2">
              <label className="block space-y-1">
                <span className="text-[10px] text-slate-400">Pipe Type</span>
                <select
                  aria-label="Drainage pipe type"
                  value={material}
                  onChange={(e) => {
                    const nextMat = e.target.value;
                    const nextCat = drainageCatalogueAttributes(nextMat);
                    onToggleWallDrainage(wallIds, {
                      enabled: true,
                      material: nextMat,
                      diameterFt,
                      pipeMaterial: nextCat.pipeMaterial ?? 'HDPE',
                      perforation: derivePerforation(nextMat),
                    });
                  }}
                  className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                >
                  {foundationMaterialCatalogue.drainage.map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[10px] text-slate-400">Diameter</span>
                <select
                  aria-label="Drainage diameter"
                  value={String(diameterFt)}
                  onChange={(e) =>
                    onToggleWallDrainage(wallIds, {
                      enabled: true,
                      material,
                      diameterFt: Number(e.target.value),
                      pipeMaterial,
                      perforation: derivePerforation(material),
                    })
                  }
                  className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                >
                  {DIAMETER_PRESETS.map((p) => (
                    <option key={p.imperial} value={String(p.ft)}>
                      {metric ? p.metric : p.imperial}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
