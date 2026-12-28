import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { FoundationEntity } from '../../engine/measurements/measurementTypes';
import { foundationMaterialCatalogue } from '../../engine/measurements/foundationMaterialCatalogue';
import { formatFoundationQuantity } from '../../engine/measurements/foundationUnits';
import { projectedArea } from '../../engine/measurements/roofMeasurements';

export function foundationEntityLabel(entity: FoundationEntity): string {
  if (entity.kind === 'foundationWall') return 'Foundation Wall';
  if (entity.kind === 'stripFooting') return 'Strip Footing';
  if (entity.kind === 'padFooting') return 'Pad Footing';
  if (entity.kind === 'slab') return 'Concrete Slab';
  if (entity.kind === 'foundationTrench') return 'Trench Excavation';
  if (entity.kind === 'foundationRegion') {
    if (entity.purpose === 'excavation') return 'Area Excavation';
    if (entity.purpose === 'backfill') return 'Backfill';
    if (entity.purpose === 'granular') return 'Granular Base';
    if (entity.purpose === 'insulation') return 'Horizontal Insulation';
    return 'Concrete Region';
  }
  if (entity.kind === 'foundationLine') {
    if (entity.purpose === 'drainage') return 'Perimeter Drainage';
    if (entity.purpose === 'waterproofing') return 'Waterproofing';
    return 'Vertical Insulation';
  }
  return 'Foundation Component';
}

interface FoundationSpecialistCardProps {
  entities: FoundationEntity[];
  metric: boolean;
  onUpdateEntities: (
    entityIds: string[],
    updater: (entity: FoundationEntity) => FoundationEntity
  ) => void;
}

export const FoundationSpecialistCard: React.FC<FoundationSpecialistCardProps> = ({
  entities,
  metric,
  onUpdateEntities,
}) => {
  const [expanded, setExpanded] = useState(false);
  if (entities.length === 0) return null;

  const primary = entities[0];
  const ids = entities.map((e) => e.id);
  const label = foundationEntityLabel(primary);
  const isTrench = primary.kind === 'foundationTrench';
  const isGranularOrBackfill =
    primary.kind === 'foundationRegion' &&
    (primary.purpose === 'granular' || primary.purpose === 'backfill');

  const tracedSummary =
    'polygon' in primary
      ? formatFoundationQuantity(projectedArea(primary.polygon), 'SF', metric)
      : 'start' in primary
        ? formatFoundationQuantity(
            Math.hypot(primary.end.x - primary.start.x, primary.end.y - primary.start.y),
            'LF',
            metric
          )
        : '';

  const depthFt =
    'depthFt' in primary
      ? primary.depthFt ?? 4
      : 'heightFt' in primary
        ? primary.heightFt ?? 4
        : 4;

  const widthFt = 'widthFt' in primary ? primary.widthFt ?? 3 : 3;

  return (
    <section
      aria-label="Foundation specialist card"
      className="rounded-xl border border-slate-700/80 border-l-4 border-l-amber-400 bg-slate-950/60 overflow-hidden"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-slate-800/50 transition-colors"
      >
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100">{label}</div>
          <div className="text-[11px] text-slate-400 font-mono truncate">
            {tracedSummary} · Included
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
          {isTrench && (
            <label className="block space-y-1">
              <span className="text-[10px] text-slate-400">
                Trench Width ({metric ? 'm' : 'ft'})
              </span>
              <input
                type="number"
                aria-label="Trench width"
                min={0.5}
                step={metric ? 0.1 : 0.5}
                value={
                  metric
                    ? Number((widthFt * 0.3048).toFixed(2))
                    : Number(widthFt.toFixed(2))
                }
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  if (Number.isFinite(raw) && raw > 0) {
                    const nextFt = metric ? raw / 0.3048 : raw;
                    onUpdateEntities(ids, (ent) =>
                      ent.kind === 'foundationTrench'
                        ? { ...ent, widthFt: nextFt }
                        : ent
                    );
                  }
                }}
                className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
              />
            </label>
          )}

          <label className="block space-y-1">
            <span className="text-[10px] text-slate-400">
              Depth ({metric ? 'm' : 'ft'})
            </span>
            <input
              type="number"
              aria-label="Specialist depth"
              min={0.1}
              step={metric ? 0.05 : 0.25}
              value={
                metric
                  ? Number((depthFt * 0.3048).toFixed(2))
                  : Number(depthFt.toFixed(2))
              }
              onChange={(e) => {
                const raw = Number(e.target.value);
                if (Number.isFinite(raw) && raw > 0) {
                  const nextFt = metric ? raw / 0.3048 : raw;
                  onUpdateEntities(ids, (ent) => {
                    if ('depthFt' in ent) return { ...ent, depthFt: nextFt };
                    if ('heightFt' in ent) return { ...ent, heightFt: nextFt };
                    return ent;
                  });
                }
              }}
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            />
          </label>

          {isGranularOrBackfill && (
            <label className="block space-y-1">
              <span className="text-[10px] text-slate-400">Material</span>
              <select
                aria-label="Specialist material"
                value={primary.foundation?.material ?? 'clear crushed stone'}
                onChange={(e) => {
                  const mat = e.target.value;
                  onUpdateEntities(ids, (ent) => ({
                    ...ent,
                    foundation: {
                      version: 1,
                      wallGraphVersion: 2,
                      ...(ent.foundation ?? { material: mat }),
                      material: mat,
                    },
                  }));
                }}
                className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
              >
                {foundationMaterialCatalogue.granular.map(([id, matLabel]) => (
                  <option key={id} value={id}>
                    {matLabel}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
    </section>
  );
};
