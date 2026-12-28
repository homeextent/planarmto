import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { FoundationEntity, Point } from '../../engine/measurements/measurementTypes';
import type {
  DetectedWallLoop,
  RegionFoundationEntity,
  SlabEntity,
} from '../../engine/measurements/foundation/foundationWallGraph';
import { foundationMaterialCatalogue } from '../../engine/measurements/foundationMaterialCatalogue';
import { formatFoundationQuantity } from '../../engine/measurements/foundationUnits';
import { projectedArea } from '../../engine/measurements/roofMeasurements';

interface FoundationSlabCardProps {
  slabs: SlabEntity[];
  allEntities: readonly FoundationEntity[];
  detectedLoops: readonly DetectedWallLoop[];
  metric: boolean;
  onUpdateEntities: (
    entityIds: string[],
    updater: (entity: FoundationEntity) => FoundationEntity
  ) => void;
  onToggleSlabUnderLayer: (
    slabId: string,
    purpose: 'insulation' | 'granular',
    config: { enabled: boolean; material: string; depthFt: number }
  ) => void;
  onCreateInteriorSlab: (polygon: readonly Point[]) => void;
}

const SLAB_THICKNESS_PRESETS = [
  { ft: 4 / 12, imperial: '4"', metric: '100 mm' },
  { ft: 5 / 12, imperial: '5"', metric: '125 mm' },
  { ft: 6 / 12, imperial: '6"', metric: '150 mm' },
  { ft: 8 / 12, imperial: '8"', metric: '200 mm' },
] as const;

const INSULATION_THICKNESS_PRESETS = [
  { ft: 1 / 12, imperial: '1"', metric: '25 mm' },
  { ft: 2 / 12, imperial: '2"', metric: '50 mm' },
  { ft: 3 / 12, imperial: '3"', metric: '75 mm' },
  { ft: 4 / 12, imperial: '4"', metric: '100 mm' },
] as const;

const GRANULAR_DEPTH_PRESETS = [
  { ft: 4 / 12, imperial: '4"', metric: '100 mm' },
  { ft: 6 / 12, imperial: '6"', metric: '150 mm' },
  { ft: 8 / 12, imperial: '8"', metric: '200 mm' },
  { ft: 12 / 12, imperial: '12"', metric: '300 mm' },
] as const;

export const FoundationSlabCard: React.FC<FoundationSlabCardProps> = ({
  slabs,
  allEntities,
  metric,
  onUpdateEntities,
  onToggleSlabUnderLayer,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (slabs.length === 0) return null;

  const primary = slabs[0];
  const depthFt = primary.depthFt ?? 4 / 12;
  const totalAreaSF = slabs.reduce((s, item) => s + projectedArea(item.polygon), 0);

  const attachedIns = allEntities.find(
    (e): e is RegionFoundationEntity =>
      e.kind === 'foundationRegion' &&
      e.purpose === 'insulation' &&
      e.foundation?.attachedToWallId === primary.id
  );
  const attachedGran = allEntities.find(
    (e): e is RegionFoundationEntity =>
      e.kind === 'foundationRegion' &&
      e.purpose === 'granular' &&
      e.foundation?.attachedToWallId === primary.id
  );

  const insEnabled = Boolean(attachedIns);
  const insMaterial = attachedIns?.foundation?.material ?? 'xps';
  const insDepthFt = attachedIns?.depthFt ?? 2 / 12;

  const granEnabled = Boolean(attachedGran);
  const granMaterial = attachedGran?.foundation?.material ?? 'clear crushed stone';
  const granDepthFt = attachedGran?.depthFt ?? 6 / 12;

  return (
    <section
      aria-label="Foundation slab card"
      className="rounded-xl border border-slate-700/80 border-l-4 border-l-teal-400 bg-slate-950/60 overflow-hidden"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-slate-800/50 transition-colors"
      >
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100">
            Concrete Slab ({slabs.length})
          </div>
          <div className="text-[11px] text-slate-400 font-mono truncate">
            {metric ? `${Math.round(depthFt * 304.8)} mm` : `${(depthFt * 12).toFixed(0)}"`} ·{' '}
            {formatFoundationQuantity(totalAreaSF, 'SF', metric)}
          </div>
        </div>
        {expanded ? (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="px-3 pb-3 pt-1 space-y-3 border-t border-slate-800">
          <label className="block space-y-1">
            <span className="text-[10px] text-slate-400">Slab Thickness</span>
            <select
              aria-label="Slab thickness"
              value={String(depthFt)}
              onChange={(e) => {
                const nextDepth = Number(e.target.value);
                onUpdateEntities(
                  slabs.map((s) => s.id),
                  (entity) =>
                    entity.kind === 'slab' ? { ...entity, depthFt: nextDepth } : entity
                );
              }}
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            >
              {SLAB_THICKNESS_PRESETS.map((p) => (
                <option key={p.imperial} value={String(p.ft)}>
                  {metric ? p.metric : p.imperial}
                </option>
              ))}
            </select>
          </label>

          {/* Under-Slab Rigid Insulation */}
          <div className="space-y-1.5 pt-2 border-t border-slate-800">
            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                aria-label="Enable under-slab rigid insulation"
                checked={insEnabled}
                onChange={(e) =>
                  onToggleSlabUnderLayer(primary.id, 'insulation', {
                    enabled: e.target.checked,
                    material: insMaterial,
                    depthFt: insDepthFt,
                  })
                }
                className="rounded border-slate-600 bg-slate-800 text-cyan-500"
              />
              <span>Under-Slab Rigid Insulation (SF + BF)</span>
            </label>
            {insEnabled && (
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Under-slab insulation material"
                  value={insMaterial}
                  onChange={(e) =>
                    onToggleSlabUnderLayer(primary.id, 'insulation', {
                      enabled: true,
                      material: e.target.value,
                      depthFt: insDepthFt,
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
                  aria-label="Under-slab insulation thickness"
                  value={String(insDepthFt)}
                  onChange={(e) =>
                    onToggleSlabUnderLayer(primary.id, 'insulation', {
                      enabled: true,
                      material: insMaterial,
                      depthFt: Number(e.target.value),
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

          {/* Under-Slab Granular Base */}
          <div className="space-y-1.5 pt-2 border-t border-slate-800">
            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                aria-label="Enable under-slab granular base"
                checked={granEnabled}
                onChange={(e) =>
                  onToggleSlabUnderLayer(primary.id, 'granular', {
                    enabled: e.target.checked,
                    material: granMaterial,
                    depthFt: granDepthFt,
                  })
                }
                className="rounded border-slate-600 bg-slate-800 text-amber-500"
              />
              <span>Under-Slab Granular Base (CY)</span>
            </label>
            {granEnabled && (
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Granular base material"
                  value={granMaterial}
                  onChange={(e) =>
                    onToggleSlabUnderLayer(primary.id, 'granular', {
                      enabled: true,
                      material: e.target.value,
                      depthFt: granDepthFt,
                    })
                  }
                  className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                >
                  {foundationMaterialCatalogue.granular.map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Granular base depth"
                  value={String(granDepthFt)}
                  onChange={(e) =>
                    onToggleSlabUnderLayer(primary.id, 'granular', {
                      enabled: true,
                      material: granMaterial,
                      depthFt: Number(e.target.value),
                    })
                  }
                  className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                >
                  {GRANULAR_DEPTH_PRESETS.map((p) => (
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
