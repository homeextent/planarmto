import React, { useEffect, useMemo, useState } from 'react';
import type { QuantityUnit } from '../../engine/measurements/measurementTypes';
import {
  FLOOR_CATEGORY_REGISTRY,
  aggregateCategorySubtotals,
  type FloorCategoryId,
} from '../../engine/measurements/floor/floorCategoryRegistry';
import type {
  FloorMeasurementResult,
  FloorQuantityGroup,
  FloorQuantityScope,
} from '../../engine/measurements/floor/floorMeasurementTypes';
import { filterFloorMeasurementResult } from '../../engine/measurements/floor/measureFloor';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface FloorQuantitiesPanelProps {
  result: FloorMeasurementResult;
  selectionScope: Extract<FloorQuantityScope, { kind: 'selection' }> | null;
  metric: boolean;
  wallCount: number;
  totalWallLengthLf: number;
  roomCount: number;
  totalNetRoomAreaSf: number;
  platformLabel: string;
  apertureCount: number;
  electricalCount: number;
  plumbingCount: number;
}

function formatUnitValue(quantity: number, unit: QuantityUnit, metric: boolean): string {
  if (unit === 'EA') {
    return `${Math.round(quantity)} EA`;
  }
  if (unit === 'BF') {
    return `${quantity.toFixed(2)} BF`;
  }
  if (unit === 'SF') {
    return metric
      ? `${(quantity * 0.092903).toFixed(2)} m²`
      : `${quantity.toFixed(2)} SF`;
  }
  if (unit === 'LF') {
    return metric
      ? `${(quantity * 0.3048).toFixed(2)} m`
      : `${quantity.toFixed(2)} LF`;
  }
  return `${quantity.toFixed(2)} ${unit}`;
}

function formatGroupValue(group: FloorQuantityGroup, metric: boolean): string {
  return formatUnitValue(group.quantity, group.unit, metric);
}

const fmtLen = (feet: number, metric: boolean) =>
  metric ? `${(feet * 0.3048).toFixed(2)} m` : `${feet.toFixed(2)} LF`;

const fmtArea = (sf: number, metric: boolean) =>
  metric ? `${(sf * 0.092903).toFixed(2)} m²` : `${sf.toFixed(2)} SF`;

export const FloorQuantitiesPanel: React.FC<FloorQuantitiesPanelProps> = ({
  result,
  selectionScope,
  metric,
  wallCount,
  totalWallLengthLf,
  roomCount,
  totalNetRoomAreaSf,
  platformLabel,
  apertureCount,
  electricalCount,
  plumbingCount,
}) => {
  // Scope selection: defaults to 'level', auto-switches to 'selection' when canvas entities are selected
  const [scopeChoice, setScopeChoice] = useState<string>(selectionScope ? 'selection' : 'level');
  const [expandedCategories, setExpandedCategories] = useState<Set<FloorCategoryId>>(() => new Set());

  const selectionSignature = selectionScope
    ? `${selectionScope.label}:${selectionScope.selectedElementIds.join(',')}`
    : '';

  useEffect(() => {
    if (selectionScope) {
      setScopeChoice('selection');
    } else {
      setScopeChoice((prev) => (prev === 'selection' ? 'level' : prev));
    }
  }, [selectionSignature, Boolean(selectionScope)]);

  const closedShells = useMemo(
    () => result.shells.filter((s) => s.status === 'closed'),
    [result.shells]
  );

  const activeScope: FloorQuantityScope = useMemo(() => {
    if (scopeChoice === 'selection' && selectionScope) {
      return selectionScope;
    }
    if (scopeChoice.startsWith('assembly:')) {
      const shellId = scopeChoice.slice('assembly:'.length);
      if (closedShells.some((s) => s.id === shellId)) {
        return { kind: 'assembly', shellId };
      }
    }
    return { kind: 'level' };
  }, [scopeChoice, selectionScope, closedShells]);

  const scopedResult = useMemo(
    () => filterFloorMeasurementResult(result, activeScope),
    [result, activeScope]
  );

  const { measuredGroups, informationalGroups, unquantifiedRows, excludedItems, shell } = scopedResult;

  // Group measured items by declarative FLOOR_CATEGORY_REGISTRY order
  const categoryBuckets = useMemo(() => {
    const byCat = new Map<FloorCategoryId, FloorQuantityGroup[]>();
    for (const g of measuredGroups) {
      const list = byCat.get(g.categoryId) ?? [];
      list.push(g);
      byCat.set(g.categoryId, list);
    }
    return FLOOR_CATEGORY_REGISTRY
      .filter((def) => byCat.has(def.id))
      .map((def) => {
        const groups = byCat.get(def.id)!;
        const subtotals = aggregateCategorySubtotals(groups);
        return { def, groups, subtotals };
      });
  }, [measuredGroups]);

  const allCategoryIds = useMemo(() => categoryBuckets.map((b) => b.def.id), [categoryBuckets]);
  const allExpanded = allCategoryIds.length > 0 && allCategoryIds.every((id) => expandedCategories.has(id));

  const toggleCategory = (id: FloorCategoryId) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedCategories(new Set());
    } else {
      setExpandedCategories(new Set(allCategoryIds));
    }
  };

  return (
    <div className="space-y-3" aria-label="Floor authoritative quantities">
      {/* Scope Bar & Accordion Toggle */}
      <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="quantities-scope-select"
            className="text-[10px] uppercase font-bold text-slate-400"
          >
            Scope
          </label>
          {categoryBuckets.length > 0 && (
            <button
              type="button"
              onClick={toggleExpandAll}
              className="text-[10px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
            >
              {allExpanded ? 'Collapse All' : 'Expand All'}
            </button>
          )}
        </div>
        <select
          id="quantities-scope-select"
          aria-label="Quantities scope"
          value={
            activeScope.kind === 'selection'
              ? 'selection'
              : activeScope.kind === 'assembly'
              ? `assembly:${activeScope.shellId}`
              : 'level'
          }
          onChange={(e) => setScopeChoice(e.target.value)}
          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100 cursor-pointer"
        >
          <option value="level">Entire Level</option>
          {selectionScope && (
            <option value="selection">Selection ({selectionScope.label})</option>
          )}
          {closedShells.map((s) => (
            <option key={s.id} value={`assembly:${s.id}`}>
              Assembly: {s.label}
            </option>
          ))}
        </select>
      </div>

      {/* Authoritative Measured Quantities (C.1E) — Collapsible Category Accordions */}
      <section
        aria-label="Measured material quantities"
        className="rounded-xl border border-slate-700 border-l-4 border-l-sky-400 bg-slate-950/60 p-3 space-y-2"
      >
        <div className="flex items-center justify-between">
          <div className="text-[10px] uppercase font-bold text-sky-300">
            Measured Material Quantities (C.1E)
          </div>
          <span className="text-[10px] font-mono text-slate-400">Net Physical</span>
        </div>

        {categoryBuckets.length === 0 ? (
          <p className="text-[11px] text-slate-400">
            {activeScope.kind === 'selection'
              ? 'No measured quantities belong to the current selection.'
              : 'Trace walls on the Floor canvas to compute authoritative full-precision material quantities.'}
          </p>
        ) : (
          <div className="space-y-1.5">
            {categoryBuckets.map(({ def, groups, subtotals }) => {
              const isOpen = expandedCategories.has(def.id);
              const subtotalText = subtotals
                .map((s) => formatUnitValue(s.total, s.unit, metric))
                .join(' · ');
              return (
                <div
                  key={def.id}
                  data-category-id={def.id}
                  className="rounded-lg border border-slate-800 bg-slate-900/60 overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleCategory(def.id)}
                    className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-800/60 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      {isOpen ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                      <span className="text-[11px] font-semibold text-slate-100 truncate">
                        {def.label}
                      </span>
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-sky-200 shrink-0">
                      {subtotalText}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="px-2.5 pb-2 pt-1 border-t border-slate-800/80 divide-y divide-slate-800/60 bg-slate-950/40">
                      {groups.map((group) => (
                        <div
                          key={group.key}
                          data-quantity-code={group.code}
                          className="py-1.5 flex items-start justify-between gap-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-slate-200">{group.label}</div>
                            <div className="text-[10px] text-slate-400 break-words">
                              {group.specification}
                            </div>
                          </div>
                          <span className="font-mono font-semibold text-sky-300 shrink-0">
                            {formatGroupValue(group, metric)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Informational & Rule-Based Equivalents (UWS-MEA-07) */}
      {informationalGroups.length > 0 && (
        <section
          aria-label="Informational and rule-based quantities"
          className="rounded-xl border border-slate-700 border-l-4 border-l-amber-400 bg-slate-950/60 p-3 space-y-2"
        >
          <div className="flex items-center justify-between">
            <div className="text-[10px] uppercase font-bold text-amber-300">
              Informational / Rule-Based (Non-Additive)
            </div>
          </div>
          <div className="divide-y divide-slate-800/80">
            {informationalGroups.map((group) => (
              <div
                key={group.key}
                data-quantity-code={group.code}
                className="py-1.5 flex items-start justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-200 truncate">{group.label}</div>
                  <div className="text-[10px] text-slate-400 truncate">{group.specification}</div>
                </div>
                <span className="font-mono font-semibold text-amber-200 shrink-0">
                  {formatGroupValue(group, metric)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Explicit Unquantified & Excluded Scope Notices */}
      {unquantifiedRows.length > 0 && (
        <section
          aria-label="Unquantified scope diagnostics"
          className="rounded-xl border border-amber-500/40 bg-amber-950/25 p-2.5 space-y-1"
        >
          <div className="text-[10px] uppercase font-bold text-amber-300">
            Unquantified Requirements
          </div>
          {unquantifiedRows.map((row) => (
            <p key={row.code + row.elementId} className="text-[11px] text-amber-100/90">
              {row.reason}
            </p>
          ))}
        </section>
      )}

      {excludedItems.length > 0 && (
        <section
          aria-label="Excluded scope notices"
          className="rounded-xl border border-slate-700 border-l-4 border-l-slate-400 bg-slate-950/50 p-2.5 space-y-1"
        >
          <div className="text-[10px] uppercase font-bold text-slate-300">
            Explicitly Excluded Scope
          </div>
          {excludedItems.map((item, i) => (
            <div key={`${item.code}-${item.shellId ?? i}`} data-excluded-code={item.code} className="text-[11px] text-slate-300">
              <span className="font-medium text-slate-200">{item.label}:</span> {item.reason}
            </div>
          ))}
        </section>
      )}

      {/* Pending Remaining C.1E Families Notice */}
      <div
        role="status"
        className="rounded-xl border border-slate-700/80 bg-slate-950/40 p-2.5 text-[10px] text-slate-400"
      >
        Platform &amp; wall envelope families (FMTO-R1 01–04, 06–12) are active. Room finishes, opening schedules, and MEP counts follow in FLR-05–FLR-07.
      </div>

      {/* Geometric Reference Summary */}
      <section
        aria-label="Geometric reference summary"
        className="rounded-xl border border-slate-700 bg-slate-950/60 p-3 space-y-1.5"
      >
        <div className="text-[10px] uppercase font-bold text-slate-400">
          Geometric Reference Summary (Non-Additive)
        </div>
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-400">Walls ({wallCount})</span>
          <span className="font-mono text-slate-200">{fmtLen(totalWallLengthLf, metric)}</span>
        </div>
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-400">Rooms ({roomCount}) Net Area</span>
          <span className="font-mono text-slate-200">{fmtArea(totalNetRoomAreaSf, metric)}</span>
        </div>
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-400">Exterior Shell</span>
          <span className="font-mono text-slate-200">
            {shell.status === 'closed'
              ? `${fmtArea(shell.grossFootprintAreaSf, metric)} (${fmtLen(shell.exteriorPerimeterLf, metric)})`
              : shell.status === 'open'
              ? 'Open perimeter'
              : 'Not traced'}
          </span>
        </div>
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-400">Floor Platform</span>
          <span className="font-mono text-slate-200">{platformLabel}</span>
        </div>
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-400">Openings / Doors &amp; Windows</span>
          <span className="font-mono text-slate-200">{apertureCount} EA</span>
        </div>
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-400">Electrical &amp; Lighting</span>
          <span className="font-mono text-slate-200">{electricalCount} EA</span>
        </div>
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-400">Plumbing Fixtures</span>
          <span className="font-mono text-slate-200">{plumbingCount} EA</span>
        </div>
      </section>
    </div>
  );
};
