import React, { useEffect, useRef } from 'react';
import type {
  SiteDeckPreset,
  SiteEntity,
  SiteScopeApplicability,
} from '../../engine/measurements/measurementTypes';
import {
  SITE_DECK_PRESET_LABELS,
  type SiteDeckEdgePurpose,
} from '../../engine/measurements/site/siteMeasurements';
import {
  deckEdgePresetForPurpose,
  getDeckChildEdges,
  isSiteDeckChildEdge,
  siteEntityLabel,
} from '../../engine/measurements/site/siteController';
import { formatSiteQuantity } from '../../engine/measurements/site/siteTakeoff';
import { projectedArea } from '../../engine/measurements/roofMeasurements';

type SiteDeckRegion = Extract<SiteEntity, { kind: 'siteRegion' }>;

interface SiteDeckCardProps {
  decks: readonly SiteDeckRegion[];
  allEntities: readonly SiteEntity[];
  metric: boolean;
  onUpdateEntities: (
    entityIds: string[],
    updater: (entity: SiteEntity) => SiteEntity
  ) => void;
  onMarkOpenAsRailing: (deckIds: string[]) => void;
  onIdentifyEdges?: (edgeIds: string[]) => void;
}

const EDGE_MODES: ReadonlyArray<{
  purpose: SiteDeckEdgePurpose;
  label: string;
  activeClass: string;
}> = [
  {
    purpose: 'open',
    label: 'Open',
    activeClass: 'bg-slate-600/60 border-slate-400 text-slate-100',
  },
  {
    purpose: 'railing',
    label: 'Railing',
    activeClass: 'bg-teal-600/35 border-teal-400 text-teal-200',
  },
  {
    purpose: 'ledger',
    label: 'Ledger',
    activeClass: 'bg-rose-600/35 border-rose-400 text-rose-200',
  },
];

export const SiteDeckCard: React.FC<SiteDeckCardProps> = ({
  decks,
  allEntities,
  metric,
  onUpdateEntities,
  onMarkOpenAsRailing,
  onIdentifyEdges,
}) => {
  const identifyRef = useRef(onIdentifyEdges);
  identifyRef.current = onIdentifyEdges;

  useEffect(() => {
    return () => {
      identifyRef.current?.([]);
    };
  }, [decks[0]?.id]);

  if (decks.length === 0) return null;
  const primary = decks[0];
  const deckIds = decks.map((d) => d.id);
  const preset = (primary.site?.preset as SiteDeckPreset | undefined) ?? 'pressure_treated_wood';

  const childEdges = getDeckChildEdges(allEntities, primary.id);
  const allChildIds = allEntities
    .filter((e) => isSiteDeckChildEdge(e) && deckIds.includes(e.parentId))
    .map((e) => e.id);

  const ledgerCount = childEdges.filter((e) => e.purpose === 'ledger').length;
  const railingCount = childEdges.filter((e) => e.purpose === 'railing').length;
  const openCount = childEdges.filter((e) => e.purpose === 'open').length;

  const totalAreaSf = decks.reduce((sum, d) => sum + projectedArea(d.polygon), 0);
  const status = primary.scopeApplicability?.status ?? 'included';
  const statusReason =
    primary.scopeApplicability && 'reason' in primary.scopeApplicability
      ? primary.scopeApplicability.reason
      : '';

  const summaryBits: string[] = [formatSiteQuantity(totalAreaSf, 'SF', metric)];
  if (decks.length === 1 && childEdges.length > 0) {
    summaryBits.push(`${ledgerCount}L · ${railingCount}R · ${openCount} Open`);
  }
  if (status !== 'included') {
    summaryBits.push(status === 'excluded' ? 'Excluded' : 'Pending');
  }

  return (
    <details
      aria-label="Site deck card"
      className="rounded-xl border border-slate-700 border-l-4 border-l-violet-400 bg-slate-950/60 overflow-hidden group"
      onToggle={(e) => {
        if (!(e.currentTarget as HTMLDetailsElement).open) {
          onIdentifyEdges?.([]);
        }
      }}
    >
      <summary className="px-3 py-2.5 cursor-pointer list-none flex items-center justify-between gap-2 hover:bg-slate-800/50 transition-colors">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100 truncate">
            {siteEntityLabel(primary)}
            {decks.length > 1 ? ` (${decks.length})` : ''}
          </div>
          <div className="text-[11px] text-slate-400 font-mono truncate">
            {summaryBits.join(' · ')}
          </div>
        </div>
        <span className="text-[10px] text-slate-400 group-open:rotate-90 transition-transform shrink-0">
          ▸
        </span>
      </summary>

      <div className="px-3 pb-3 pt-2 space-y-2.5 border-t border-slate-800">
        <label className="block space-y-0.5">
          <span className="text-[10px] text-slate-400">Decking Surface</span>
          <select
            aria-label="Deck material preset"
            value={preset}
            onChange={(e) => {
              const nextPreset = e.target.value as SiteDeckPreset;
              onUpdateEntities(deckIds, (ent) =>
                ent.kind === 'siteRegion' && ent.purpose === 'deck'
                  ? { ...ent, site: { version: 1, ...ent.site, preset: nextPreset } }
                  : ent
              );
            }}
            className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
          >
            {(Object.entries(SITE_DECK_PRESET_LABELS) as [SiteDeckPreset, string][]).map(
              ([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              )
            )}
          </select>
        </label>

        {/* Synchronized Perimeter Edges */}
        {decks.length === 1 && childEdges.length > 0 && (
          <div
            aria-label="Deck perimeter edges"
            className="space-y-1.5 rounded-lg bg-slate-900/70 border border-slate-800 p-2"
            onMouseLeave={() => onIdentifyEdges?.([])}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                Perimeter Edges ({childEdges.length})
              </span>
              {openCount > 0 && (
                <button
                  type="button"
                  onClick={() => onMarkOpenAsRailing(deckIds)}
                  className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-teal-950/70 hover:bg-teal-900/80 text-teal-200 border border-teal-700/60"
                >
                  Set Open → Railing
                </button>
              )}
            </div>

            {ledgerCount === 0 && railingCount === 0 && (
              <div className="text-[10px] text-slate-400 leading-snug">
                All edges default to Open (no railing or ledger assumed). Hover an edge to highlight on canvas and classify below.
              </div>
            )}

            <div className="space-y-1.5">
              {childEdges.map((edge, i) => {
                const edgeNum = (edge.site?.deckEdgeIndex ?? i) + 1;
                const lenFt = Math.hypot(
                  edge.end.x - edge.start.x,
                  edge.end.y - edge.start.y
                );
                return (
                  <div
                    key={edge.id}
                    onMouseEnter={() => onIdentifyEdges?.([edge.id])}
                    onFocus={() => onIdentifyEdges?.([edge.id])}
                    className="rounded border border-slate-800 bg-slate-950/70 px-2 py-1.5 space-y-1 hover:border-sky-500/60 transition-colors"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-200">Edge {edgeNum}</span>
                      <span className="font-mono text-slate-400">
                        {formatSiteQuantity(lenFt, 'LF', metric)}
                      </span>
                    </div>
                    <div
                      className="grid grid-cols-3 gap-1"
                      role="group"
                      aria-label={`Deck edge ${edgeNum} classification`}
                    >
                      {EDGE_MODES.map((m) => {
                        const isActive = edge.purpose === m.purpose;
                        return (
                          <button
                            key={m.purpose}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() =>
                              onUpdateEntities([edge.id], (ent) =>
                                isSiteDeckChildEdge(ent)
                                  ? {
                                      ...ent,
                                      purpose: m.purpose,
                                      site: {
                                        version: 1,
                                        ...ent.site,
                                        preset: deckEdgePresetForPurpose(m.purpose),
                                      },
                                    }
                                  : ent
                              )
                            }
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium border transition-colors ${
                              isActive
                                ? m.activeClass
                                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="text-[10px] text-slate-500 leading-snug">
          Note: Deck helical piers &amp; concrete footings belong to Foundation scope; stair flights are tracked separately.
        </div>

        {/* Scope Applicability (syncs parent Deck + child edges atomically) */}
        <div className="pt-2 border-t border-slate-800 space-y-1.5">
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Scope Applicability</span>
            <select
              aria-label="Deck scope applicability"
              value={status}
              onChange={(e) => {
                const nextStatus = e.target.value as SiteScopeApplicability['status'];
                const nextScope: SiteScopeApplicability =
                  nextStatus === 'included'
                    ? { status: 'included' }
                    : {
                        status: nextStatus,
                        reason:
                          statusReason.trim() ||
                          (nextStatus === 'excluded'
                            ? 'Excluded by contractor'
                            : 'Awaiting site confirmation'),
                      };
                onUpdateEntities([...deckIds, ...allChildIds], (ent) => ({
                  ...ent,
                  scopeApplicability: nextScope,
                }));
              }}
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            >
              <option value="included">Included in Takeoff</option>
              <option value="pending">Pending Confirmation</option>
              <option value="excluded">Excluded (With Reason)</option>
            </select>
          </label>
          {status !== 'included' && (
            <input
              type="text"
              aria-label="Deck scope reason"
              value={statusReason}
              placeholder="Reason required..."
              onChange={(e) => {
                const reason = e.target.value;
                if (!reason.trim()) return;
                onUpdateEntities([...deckIds, ...allChildIds], (ent) => ({
                  ...ent,
                  scopeApplicability: { status, reason },
                }));
              }}
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            />
          )}
        </div>
      </div>
    </details>
  );
};
