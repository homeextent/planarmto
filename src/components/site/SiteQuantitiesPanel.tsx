import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { SiteEntity } from '../../engine/measurements/measurementTypes';
import type { DimensionalJoistMaxStockFt } from '../../engine/measurements/joistSpanRules';
import { measureSite } from '../../engine/measurements/site/siteMeasurements';
import {
  SITE_TAKEOFF_CATEGORY_ORDER,
  formatSiteFencePurchasingAttributes,
  formatSiteQuantity,
  groupSiteTakeoff,
  type SiteTakeoffCategory,
} from '../../engine/measurements/site/siteTakeoff';
import { isSiteDeckChildEdge } from '../../engine/measurements/site/siteController';

interface SiteQuantitiesPanelProps {
  workspaceId: string;
  entities: readonly SiteEntity[];
  selectedIds: readonly string[];
  metric: boolean;
  maxDimensionalJoistStockFt?: DimensionalJoistMaxStockFt;
}

export const SiteQuantitiesPanel: React.FC<SiteQuantitiesPanelProps> = ({
  workspaceId,
  entities,
  selectedIds,
  metric,
  maxDimensionalJoistStockFt,
}) => {
  const [scope, setScope] = useState<'all' | 'selection'>('all');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const { rows, warnings } = useMemo(() => {
    try {
      const joistOptions = { maxDimensionalJoistStockFt };
      const measured = measureSite(workspaceId, [...entities], joistOptions);
      const allowedIds = new Set<string>(
        scope === 'selection' && selectedIds.length > 0
          ? selectedIds
          : entities.map((e) => e.id)
      );
      if (scope === 'selection' && selectedIds.length > 0) {
        for (const e of entities) {
          if (isSiteDeckChildEdge(e) && allowedIds.has(e.parentId)) {
            allowedIds.add(e.id);
          }
        }
      }
      const scopedLedger = measured.rows.filter((r) => allowedIds.has(r.elementId));
      const grouped = groupSiteTakeoff(scopedLedger, entities, joistOptions);
      return { rows: grouped, warnings: measured.warnings };
    } catch (err) {
      return {
        rows: [],
        warnings: [err instanceof Error ? err.message : String(err)],
      };
    }
  }, [workspaceId, entities, selectedIds, scope, maxDimensionalJoistStockFt]);

  const byCategory = useMemo(() => {
    const map = new Map<SiteTakeoffCategory, typeof rows>();
    for (const r of rows) {
      const list = map.get(r.category) ?? [];
      list.push(r);
      map.set(r.category, list);
    }
    return SITE_TAKEOFF_CATEGORY_ORDER.filter((cat) => map.has(cat)).map((cat) => ({
      category: cat,
      items: map.get(cat)!,
    }));
  }, [rows]);

  return (
    <div className="space-y-2.5" aria-label="Site quantities panel">
      {selectedIds.length > 0 && (
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-950/70 p-1 border border-slate-800">
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`rounded py-1 text-[11px] font-medium ${
              scope === 'all'
                ? 'bg-sky-600/30 text-sky-300 border border-sky-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            All ({entities.length})
          </button>
          <button
            type="button"
            onClick={() => setScope('selection')}
            className={`rounded py-1 text-[11px] font-medium ${
              scope === 'selection'
                ? 'bg-sky-600/30 text-sky-300 border border-sky-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Selected ({selectedIds.length})
          </button>
        </div>
      )}

      {byCategory.length === 0 ? (
        <div className="rounded-lg border border-slate-700/80 bg-slate-950/60 p-3 text-slate-400">
          No site quantities yet. Trace earthworks, trenches, fill, hardscape, or landscape to calculate live quantities.
        </div>
      ) : (
        byCategory.map(({ category, items }) => {
          const isCollapsed = Boolean(collapsed[category]);
          return (
            <section
              key={category}
              className="rounded-lg border border-slate-700/80 bg-slate-950/60 overflow-hidden"
            >
              <button
                type="button"
                aria-expanded={!isCollapsed}
                onClick={() =>
                  setCollapsed((prev) => ({ ...prev, [category]: !prev[category] }))
                }
                className="w-full px-3 py-2 flex items-center justify-between text-left bg-slate-900/60 hover:bg-slate-800/60"
              >
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-200">
                  {category}
                </span>
                {isCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>
              {!isCollapsed && (
                <div className="divide-y divide-slate-800/80">
                  {items.map((row) => (
                    <div
                      key={row.key}
                      className="px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] text-slate-200 flex items-center gap-1.5 flex-wrap">
                          <span className="truncate">
                            {row.specification}
                            {row.purchasingAttributes && (
                              <span className="text-slate-400"> ({row.purchasingAttributes})</span>
                            )}
                            {row.heightFt !== undefined &&
                              formatSiteFencePurchasingAttributes(row.heightFt, metric) && (
                                <span className="text-slate-400">
                                  {' '}
                                  ({formatSiteFencePurchasingAttributes(row.heightFt, metric)})
                                </span>
                              )}
                          </span>
                          {row.serviceOriginBadge && (
                            <span
                              className={`text-[9px] px-1.5 py-0.5 rounded border font-semibold shrink-0 ${
                                row.serviceOriginBadge === 'Shared Trench'
                                  ? 'bg-teal-950/80 border-teal-500/40 text-teal-300'
                                  : 'bg-slate-800 border-slate-600 text-slate-300'
                              }`}
                            >
                              {row.serviceOriginBadge}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {row.code}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        {row.pending > 0 ? (
                          <span className="text-[11px] font-medium text-amber-300">
                            Unquantified ({row.pending})
                          </span>
                        ) : (
                          <span className="text-xs font-mono font-semibold text-emerald-300">
                            {formatSiteQuantity(row.quantity, row.unit, metric)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })
      )}

      {warnings.length > 0 && (
        <div
          role="status"
          className="rounded-lg border border-amber-700/60 bg-amber-950/30 p-2.5 text-[11px] text-amber-200 space-y-1"
        >
          <div className="font-semibold">Unquantified / Pending Notes</div>
          {warnings.slice(0, 4).map((w, i) => (
            <div key={i} className="truncate">
              • {w}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
