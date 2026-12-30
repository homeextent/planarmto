import React from 'react';
import { Plus } from 'lucide-react';
import type { FoundationEntity, Point } from '../../engine/measurements/measurementTypes';
import type { DetectedWallLoop } from '../../engine/measurements/foundation/foundationWallGraph';
import { formatFoundationQuantity } from '../../engine/measurements/foundationUnits';
import { foundationEntityLabel } from './FoundationSpecialistCard';
import { projectedArea } from '../../engine/measurements/roofMeasurements';

interface FoundationAssembliesOverviewCardProps {
  workspaceId: string;
  entities: readonly FoundationEntity[];
  detectedLoops: readonly DetectedWallLoop[];
  metric: boolean;
  onSelectIds: (ids: string[]) => void;
  onCreateInteriorSlab: (polygon: readonly Point[]) => void;
}

export const FoundationAssembliesOverviewCard: React.FC<
  FoundationAssembliesOverviewCardProps
> = ({ entities, detectedLoops, metric, onSelectIds, onCreateInteriorSlab }) => {
  const walls = entities.filter((e) => e.kind === 'foundationWall');
  const slabs = entities.filter((e) => e.kind === 'slab');
  const pads = entities.filter((e) => e.kind === 'padFooting');
  const specialists = entities.filter(
    (e) =>
      !e.foundation?.attachedToWallId &&
      e.kind !== 'foundationWall' &&
      e.kind !== 'slab' &&
      e.kind !== 'padFooting'
  );

  // Detect closed wall loops that don't yet have an overlapping interior slab
  const unslabbedLoops = detectedLoops.filter((loop) => {
    const cx =
      loop.interiorPolygon.reduce((s, p) => s + p.x, 0) /
      loop.interiorPolygon.length;
    const cy =
      loop.interiorPolygon.reduce((s, p) => s + p.y, 0) /
      loop.interiorPolygon.length;
    return !slabs.some((s) => {
      if (!('polygon' in s)) return false;
      const sx = s.polygon.reduce((acc, p) => acc + p.x, 0) / s.polygon.length;
      const sy = s.polygon.reduce((acc, p) => acc + p.y, 0) / s.polygon.length;
      return Math.hypot(sx - cx, sy - cy) < 1.5;
    });
  });

  if (entities.length === 0) {
    return (
      <section
        aria-label="Foundation overview"
        className="rounded-xl border border-slate-700 border-l-4 border-l-amber-400 bg-slate-900/70 p-3 space-y-1.5"
      >
        <div className="font-semibold text-slate-100">Foundation Overview</div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Use <span className="text-sky-300 font-medium">Rectangle foundation [R]</span>,{' '}
          <span className="text-sky-300 font-medium">Polygon foundation perimeter [P]</span>, or{' '}
          <span className="text-sky-300 font-medium">Draw foundation wall [W]</span> to trace walls at any angle.
          Walls auto-weld and deduct corners automatically.
        </p>
      </section>
    );
  }

  const totalWallLF = walls.reduce(
    (sum, w) =>
      sum +
      ('start' in w ? Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y) : 0),
    0
  );

  return (
    <div className="space-y-2.5">
      {/* Wall Graph Summary */}
      {walls.length > 0 && (
        <section
          aria-label="Foundation walls overview"
          className="rounded-xl border border-slate-700/80 bg-slate-950/60 p-3 space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-100">
              Foundation Walls ({walls.length})
            </span>
            <span className="font-mono text-[11px] text-sky-300">
              {formatFoundationQuantity(totalWallLF, 'LF', metric)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectIds(walls.map((w) => w.id))}
            className="w-full rounded bg-slate-800 hover:bg-slate-700 border border-slate-600/80 px-2.5 py-1.5 text-[11px] font-medium text-sky-300 text-left transition-colors"
          >
            Select all {walls.length} foundation walls
          </button>
        </section>
      )}

      {/* 1-Click Interior Slab for Detected Closed Loops */}
      {unslabbedLoops.length > 0 && (
        <section
          aria-label="Detected closed wall loops"
          className="rounded-xl border border-teal-700/60 bg-teal-950/25 p-3 space-y-2"
        >
          <div className="font-semibold text-teal-300 text-xs">
            Closed Wall Loop Detected ({unslabbedLoops.length})
          </div>
          {unslabbedLoops.map((loop, idx) => (
            <div
              key={loop.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/70 border border-slate-700/80 px-2.5 py-2"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-200">
                  Interior Zone {idx + 1}
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  {formatFoundationQuantity(loop.interiorAreaSF, 'SF', metric)} net interior
                </div>
              </div>
              <button
                type="button"
                aria-label={`Add Interior Slab for Zone ${idx + 1}`}
                onClick={() => onCreateInteriorSlab(loop.interiorPolygon)}
                className="inline-flex items-center gap-1 rounded bg-teal-700 hover:bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white shrink-0"
              >
                <Plus className="w-3 h-3" />
                Add Interior Slab
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Slabs, Pads & Specialists List */}
      {(slabs.length > 0 || pads.length > 0 || specialists.length > 0) && (
        <section
          aria-label="Foundation components list"
          className="rounded-xl border border-slate-700/80 bg-slate-950/60 p-3 space-y-1.5"
        >
          <div className="font-semibold text-slate-200">Components</div>
          {[...slabs, ...pads, ...specialists].map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => onSelectIds([e.id])}
              className="w-full flex items-center justify-between rounded bg-slate-900/80 hover:bg-slate-800 border border-slate-700/60 px-2.5 py-1.5 text-left"
            >
              <span className="text-[11px] text-slate-200 truncate">
                {foundationEntityLabel(e)}
              </span>
              <span className="text-[10px] font-mono text-slate-400 shrink-0">
                {'polygon' in e
                  ? formatFoundationQuantity(projectedArea(e.polygon), 'SF', metric)
                  : 'point' in e
                    ? `${e.count} EA`
                    : 'start' in e
                      ? formatFoundationQuantity(
                          Math.hypot(e.end.x - e.start.x, e.end.y - e.start.y),
                          'LF',
                          metric
                        )
                      : ''}
              </span>
            </button>
          ))}
        </section>
      )}
    </div>
  );
};
