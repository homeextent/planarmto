import React from 'react';
import type { SiteEntity } from '../../engine/measurements/measurementTypes';
import { projectedArea } from '../../engine/measurements/roofMeasurements';
import { siteEntityLabel } from '../../engine/measurements/site/siteController';
import { formatSiteQuantity } from '../../engine/measurements/site/siteTakeoff';

interface SiteOverviewCardProps {
  entities: readonly SiteEntity[];
  metric: boolean;
  onSelectIds: (ids: string[]) => void;
}

export const SiteOverviewCard: React.FC<SiteOverviewCardProps> = ({
  entities,
  metric,
  onSelectIds,
}) => {
  if (entities.length === 0) {
    return (
      <section
        aria-label="Site overview"
        className="rounded-xl border border-slate-700 border-l-4 border-l-sky-400 bg-slate-900/70 p-3 space-y-1.5"
      >
        <div className="font-semibold text-slate-100">Site &amp; Earthworks Overview</div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Trace <span className="text-rose-300 font-medium">Area Excavation</span>,{' '}
          <span className="text-amber-300 font-medium">Trench Excavation</span>,{' '}
          <span className="text-yellow-300 font-medium">Backfill &amp; Fill</span>,{' '}
          <span className="text-sky-300 font-medium">Hardscape &amp; Paving</span>, or{' '}
          <span className="text-emerald-300 font-medium">Grading &amp; Landscape</span>.
          Use <span className="text-sky-300 font-medium">Select &amp; Move [V]</span> to drag
          shapes or reshape corner/endpoint handles directly.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Site components list"
      className="rounded-xl border border-slate-700/80 bg-slate-950/60 p-3 space-y-1.5"
    >
      <div className="flex items-center justify-between">
        <span className="font-semibold text-slate-200">Site Components ({entities.length})</span>
        <button
          type="button"
          onClick={() => onSelectIds(entities.map((e) => e.id))}
          className="text-[10px] font-medium text-sky-300 hover:text-sky-200"
        >
          Select all
        </button>
      </div>
      {entities.map((e) => {
        const metricText =
          e.kind === 'siteRegion'
            ? formatSiteQuantity(projectedArea(e.polygon), 'SF', metric)
            : e.kind === 'siteLine'
              ? formatSiteQuantity(
                  Math.hypot(e.end.x - e.start.x, e.end.y - e.start.y),
                  'LF',
                  metric
                )
              : `${e.count} EA`;
        return (
          <button
            key={e.id}
            type="button"
            onClick={() => onSelectIds([e.id])}
            className="w-full flex items-center justify-between gap-2 rounded bg-slate-900/80 hover:bg-slate-800 border border-slate-700/60 px-2.5 py-1.5 text-left"
          >
            <span className="text-[11px] text-slate-200 truncate">{siteEntityLabel(e)}</span>
            <span className="text-[10px] font-mono text-slate-400 shrink-0">{metricText}</span>
          </button>
        );
      })}
    </section>
  );
};
