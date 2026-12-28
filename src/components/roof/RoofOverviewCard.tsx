import React, { useMemo } from 'react';
import type { RoofEntity } from '../../engine/measurements/measurementTypes';
import { projectedArea } from '../../engine/measurements/roofMeasurements';
import { roofAssemblyMembers } from '../../engine/measurements/roofSelection';
import { formatRoofQuantity } from '../roofQuantityPresentation';

export interface RoofOverviewCardProps {
  entities: readonly RoofEntity[];
  names: ReadonlyMap<string, string>;
  metric: boolean;
  onSelectIds: (ids: string[]) => void;
}

export const RoofOverviewCard: React.FC<RoofOverviewCardProps> = ({
  entities,
  names,
  metric,
  onSelectIds,
}) => {
  const { assemblies, standalonePlanes, openings, manualSurfaces } = useMemo(() => {
    const groupMap = new Map<
      string,
      { groupId: string; memberIds: string[]; planeCount: number; edgeCount: number; projectedSF: number; firstPlaneId: string }
    >();

    for (const entity of entities) {
      if (entity.kind === 'roofPlane' && entity.roofGroupId) {
        const existing = groupMap.get(entity.roofGroupId);
        const area = projectedArea(entity.polygon);
        if (existing) {
          existing.planeCount += 1;
          existing.projectedSF += area;
        } else {
          const memberIds = roofAssemblyMembers([...entities], entity.id);
          const edgeCount = entities.filter(
            (e) => e.kind === 'roofEdge' && e.roofGroupId === entity.roofGroupId
          ).length;
          groupMap.set(entity.roofGroupId, {
            groupId: entity.roofGroupId,
            memberIds,
            planeCount: 1,
            edgeCount,
            projectedSF: area,
            firstPlaneId: entity.id,
          });
        }
      }
    }

    const standalone = entities.filter(
      (e): e is Extract<RoofEntity, { kind: 'roofPlane' }> =>
        e.kind === 'roofPlane' && !e.roofGroupId
    );
    const ops = entities.filter(
      (e): e is Extract<RoofEntity, { kind: 'roofOpening' }> => e.kind === 'roofOpening'
    );
    const manual = entities.filter(
      (e): e is Extract<RoofEntity, { kind: 'roofSurface' }> =>
        e.kind === 'roofSurface' && !e.derivation
    );

    return {
      assemblies: [...groupMap.values()],
      standalonePlanes: standalone,
      openings: ops,
      manualSurfaces: manual,
    };
  }, [entities]);

  if (entities.length === 0) {
    return (
      <div className="rounded-lg border border-slate-700/80 bg-slate-950/60 p-3 space-y-1.5 text-xs text-slate-300">
        <div className="font-semibold text-slate-100">No Roof geometry yet</div>
        <p className="text-slate-400">
          Choose <span className="text-sky-300 font-medium">Create roof assembly</span> or{' '}
          <span className="text-sky-300 font-medium">Rectangular / Polygon roof plane</span> from
          the Roof Tool Palette to start drafting directly on the canvas.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {assemblies.length > 0 && (
        <section
          aria-label="Roof assemblies overview"
          className="rounded-lg border border-slate-700/80 bg-slate-950/60 p-2.5 space-y-1.5"
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
            Roof Assemblies ({assemblies.length})
          </div>
          <div className="space-y-1">
            {assemblies.map((asm, idx) => (
              <button
                key={asm.groupId}
                type="button"
                onClick={() => onSelectIds(asm.memberIds)}
                className="w-full text-left rounded border border-slate-700/80 bg-slate-900/80 hover:bg-slate-800 px-2.5 py-2 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-100">
                    Roof Assembly {idx + 1}
                  </span>
                  <span className="font-mono text-[11px] text-sky-300">
                    {formatRoofQuantity(asm.projectedSF, 'SF', metric)}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {asm.planeCount} {asm.planeCount === 1 ? 'plane' : 'planes'} · {asm.edgeCount}{' '}
                  {asm.edgeCount === 1 ? 'edge' : 'edges'}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {standalonePlanes.length > 0 && (
        <section
          aria-label="Standalone roof planes"
          className="rounded-lg border border-slate-700/80 bg-slate-950/60 p-2.5 space-y-1.5"
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
            Standalone Planes ({standalonePlanes.length})
          </div>
          <div className="space-y-1">
            {standalonePlanes.map((plane) => (
              <button
                key={plane.id}
                type="button"
                onClick={() => onSelectIds([plane.id])}
                className="w-full text-left rounded border border-slate-700/80 bg-slate-900/80 hover:bg-slate-800 px-2.5 py-1.5 transition-colors flex items-center justify-between gap-2"
              >
                <span className="truncate text-slate-200">
                  {names.get(plane.id) ?? 'Roof plane'}
                  {plane.pitchRise !== null ? ` · ${plane.pitchRise}:12` : ' · Pitch pending'}
                </span>
                <span className="font-mono text-[11px] text-sky-300 shrink-0">
                  {formatRoofQuantity(projectedArea(plane.polygon), 'SF', metric)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {openings.length > 0 && (
        <section
          aria-label="Roof openings overview"
          className="rounded-lg border border-slate-700/80 bg-slate-950/60 p-2.5 space-y-1.5"
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
            Roof Openings ({openings.length})
          </div>
          <div className="space-y-1">
            {openings.map((op) => (
              <button
                key={op.id}
                type="button"
                onClick={() => onSelectIds([op.id])}
                className="w-full text-left rounded border border-slate-700/80 bg-slate-900/80 hover:bg-slate-800 px-2.5 py-1.5 transition-colors flex items-center justify-between gap-2"
              >
                <span className="truncate text-slate-200">
                  {names.get(op.id) ?? 'Roof opening'}
                </span>
                <span className="font-mono text-[11px] text-amber-300 shrink-0">
                  {formatRoofQuantity(projectedArea(op.polygon), 'SF', metric)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {manualSurfaces.length > 0 && (
        <section
          aria-label="Manual roof surfaces overview"
          className="rounded-lg border border-slate-700/80 bg-slate-950/60 p-2.5 space-y-1.5"
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-300">
            Manual Surfaces ({manualSurfaces.length})
          </div>
          <div className="space-y-1">
            {manualSurfaces.map((surf) => (
              <button
                key={surf.id}
                type="button"
                onClick={() => onSelectIds([surf.id])}
                className="w-full text-left rounded border border-slate-700/80 bg-slate-900/80 hover:bg-slate-800 px-2.5 py-1.5 transition-colors flex items-center justify-between gap-2"
              >
                <span className="truncate text-slate-200">
                  {names.get(surf.id) ?? (surf.purpose === 'soffit' ? 'Soffit area' : 'Insulation area')}
                </span>
                <span className="font-mono text-[11px] text-teal-300 shrink-0">
                  {formatRoofQuantity(projectedArea(surf.polygon), 'SF', metric)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
