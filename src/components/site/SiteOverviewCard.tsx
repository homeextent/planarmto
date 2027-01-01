import React from 'react';
import type { SiteEntity } from '../../engine/measurements/measurementTypes';
import { projectedArea } from '../../engine/measurements/roofMeasurements';
import {
  getEnabledTrenchServices,
  siteLineLength,
} from '../../engine/measurements/site/siteMeasurements';
import {
  getDeckChildEdges,
  isSiteDeckChildEdge,
  siteEntityLabel,
} from '../../engine/measurements/site/siteController';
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
  const topLevel = entities.filter((e) => !isSiteDeckChildEdge(e));

  if (topLevel.length === 0) {
    return (
      <section
        aria-label="Site overview"
        className="rounded-xl border border-slate-700 border-l-4 border-l-sky-400 bg-slate-900/70 p-3 space-y-1.5"
      >
        <div className="font-semibold text-slate-100">Site &amp; Earthworks Overview</div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Trace <span className="text-rose-300 font-medium">Earthworks &amp; Trenches</span>,{' '}
          <span className="text-sky-300 font-medium">Hardscape &amp; Landscape</span>,{' '}
          <span className="text-orange-300 font-medium">Retaining Walls, Fencing, Curbs &amp; Drainage</span>,{' '}
          <span className="text-violet-300 font-medium">Decks &amp; Railings</span>, or place{' '}
          <span className="text-cyan-300 font-medium">Site Point Features</span>.
          Use <span className="text-sky-300 font-medium">Select &amp; Move [V]</span> to drag
          components or reshape handles directly.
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
        <span className="font-semibold text-slate-200">Site Components ({topLevel.length})</span>
        <button
          type="button"
          onClick={() => onSelectIds(topLevel.map((e) => e.id))}
          className="text-[10px] font-medium text-sky-300 hover:text-sky-200"
        >
          Select all
        </button>
      </div>
      {topLevel.map((e) => {
        let metricText: string;
        if (e.kind === 'siteRegion') {
          const areaText = formatSiteQuantity(projectedArea(e.polygon), 'SF', metric);
          if (e.purpose === 'deck') {
            const edges = getDeckChildEdges(entities, e.id);
            const l = edges.filter((ed) => ed.purpose === 'ledger').length;
            const r = edges.filter((ed) => ed.purpose === 'railing').length;
            metricText = l || r ? `${areaText} · ${l}L/${r}R` : areaText;
          } else {
            metricText = areaText;
          }
        } else if (e.kind === 'siteLine') {
          const lenText = formatSiteQuantity(siteLineLength(e), 'LF', metric);
          const svcCount = e.purpose === 'trench' ? getEnabledTrenchServices(e).length : 0;
          metricText = svcCount > 0 ? `${lenText} · ${svcCount} svc` : lenText;
        } else {
          metricText = `${e.count} EA`;
        }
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
