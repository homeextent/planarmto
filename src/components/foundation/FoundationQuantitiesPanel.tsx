import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { FoundationEntity } from '../../engine/measurements/measurementTypes';
import { measureFoundation } from '../../engine/measurements/foundationMeasurements';
import {
  describeFoundationTakeoff,
  groupFoundationTakeoff,
  type TakeoffCategory,
} from '../../engine/measurements/foundationTakeoff';
import { formatFoundationQuantity } from '../../engine/measurements/foundationUnits';

interface FoundationQuantitiesPanelProps {
  workspaceId: string;
  entities: readonly FoundationEntity[];
  selectedIds: readonly string[];
  metric: boolean;
}

type QuantityScope = 'all' | 'selection';

const CATEGORY_ORDER: TakeoffCategory[] = [
  'Concrete',
  'Masonry / Block',
  'Piers & Piles',
  'Granular materials',
  'Insulation',
  'Waterproofing',
  'Drainage',
  'Other materials',
  'Informational',
];

export const FoundationQuantitiesPanel: React.FC<FoundationQuantitiesPanelProps> = ({
  workspaceId,
  entities,
  selectedIds,
  metric,
}) => {
  const [scope, setScope] = useState<QuantityScope>('all');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const filteredEntities = useMemo(() => {
    if (scope === 'all' || selectedIds.length === 0) return [...entities];
    const idSet = new Set(selectedIds);
    return entities.filter(
      (e) =>
        idSet.has(e.id) ||
        (e.foundation?.attachedToWallId && idSet.has(e.foundation.attachedToWallId))
    );
  }, [entities, selectedIds, scope]);

  const { rows, warnings } = useMemo(() => {
    try {
      const measured = measureFoundation(workspaceId, [...entities]);
      const allowedIds = new Set(filteredEntities.map((e) => e.id));
      const scopedLedger = measured.rows.filter((r) => allowedIds.has(r.elementId));
      const grouped = groupFoundationTakeoff(scopedLedger, [...entities], []);
      return { rows: grouped, warnings: measured.warnings };
    } catch (err) {
      return {
        rows: [],
        warnings: [err instanceof Error ? err.message : String(err)],
      };
    }
  }, [workspaceId, entities, filteredEntities]);

  const byCategory = useMemo(() => {
    const map = new Map<TakeoffCategory, typeof rows>();
    for (const r of rows) {
      const list = map.get(r.category) ?? [];
      list.push(r);
      map.set(r.category, list);
    }
    return CATEGORY_ORDER.filter((cat) => map.has(cat)).map((cat) => ({
      category: cat,
      items: map.get(cat)!,
    }));
  }, [rows]);

  return (
    <div className="space-y-2.5" aria-label="Foundation quantities panel">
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
          No foundation quantities yet. Trace walls, slabs, or footings to calculate live quantities.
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
                        <div className="text-[11px] text-slate-200 truncate">
                          {describeFoundationTakeoff(row, metric)}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {row.code}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        {row.pending > 0 ? (
                          <span className="text-[11px] font-medium text-amber-300">
                            Pending ({row.pending})
                          </span>
                        ) : (
                          <span className="text-xs font-mono font-semibold text-emerald-300">
                            {formatFoundationQuantity(row.quantity, row.unit, metric)}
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
