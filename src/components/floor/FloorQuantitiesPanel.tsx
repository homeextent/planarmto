import React, { useEffect, useMemo, useState } from 'react';
import type { QuantityUnit } from '../../engine/measurements/measurementTypes';
import {
  FLOOR_CATEGORY_REGISTRY,
  FLOOR_MASTER_TRADES,
  aggregateCategorySubtotals,
  type FloorCategoryId,
  type FloorMasterTradeId,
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

const INLINE_INFO_CATEGORIES: ReadonlySet<FloorCategoryId> = new Set([
  'floor_joists',
  'wall_cavity_insulation',
  'floor_cavity_insulation',
]);

const COMBINED_ENVELOPE_CATEGORIES: ReadonlySet<FloorCategoryId> = new Set([
  'exterior_wall_sheathing',
  'exterior_housewrap',
  'exterior_cladding',
]);

interface DisplayQuantityRow {
  key: string;
  code: string;
  rimBandCode?: string;
  gableCode?: string;
  label: string;
  specification?: string;
  unit: QuantityUnit;
  quantity: number;
  envelopeBreakdown?: {
    wallQuantity: number;
    rimBandQuantity: number;
    gableQuantity: number;
    hasWall: boolean;
    hasRimBand: boolean;
    hasGable: boolean;
  };
}

function buildDisplayRows(
  categoryId: FloorCategoryId,
  groups: FloorQuantityGroup[]
): DisplayQuantityRow[] {
  if (!COMBINED_ENVELOPE_CATEGORIES.has(categoryId)) {
    return groups.map((g) => ({
      key: g.key,
      code: g.code,
      label: g.label,
      specification: g.specification,
      unit: g.unit,
      quantity: g.quantity,
    }));
  }

  const bySpec = new Map<
    string,
    {
      specification: string;
      unit: QuantityUnit;
      wallCode?: string;
      rimBandCode?: string;
      gableCode?: string;
      wallQuantity: number;
      rimBandQuantity: number;
      gableQuantity: number;
      hasWall: boolean;
      hasRimBand: boolean;
      hasGable: boolean;
    }
  >();

  for (const g of groups) {
    const isRim = g.code.startsWith('floor.platform.rim_envelope.');
    const isGable = g.code.startsWith('floor.gable.envelope.');
    const specKey = `${g.specification}::${g.unit}`;
    const entry = bySpec.get(specKey) ?? {
      specification: g.specification,
      unit: g.unit,
      wallQuantity: 0,
      rimBandQuantity: 0,
      gableQuantity: 0,
      hasWall: false,
      hasRimBand: false,
      hasGable: false,
    };
    if (isRim) {
      entry.rimBandCode = g.code;
      entry.rimBandQuantity += g.quantity;
      entry.hasRimBand = true;
    } else if (isGable) {
      entry.gableCode = g.code;
      entry.gableQuantity += g.quantity;
      entry.hasGable = true;
    } else {
      entry.wallCode = g.code;
      entry.wallQuantity += g.quantity;
      entry.hasWall = true;
    }
    bySpec.set(specKey, entry);
  }

  return Array.from(bySpec.values())
    .sort((a, b) => a.specification.localeCompare(b.specification, undefined, { numeric: true }))
    .map((entry) => ({
      key: `${categoryId}::${entry.specification}::${entry.unit}`,
      code: entry.wallCode ?? entry.rimBandCode ?? entry.gableCode ?? categoryId,
      rimBandCode: entry.rimBandCode,
      gableCode: entry.gableCode,
      label: entry.specification,
      unit: entry.unit,
      quantity: entry.wallQuantity + entry.rimBandQuantity + entry.gableQuantity,
      envelopeBreakdown: {
        wallQuantity: entry.wallQuantity,
        rimBandQuantity: entry.rimBandQuantity,
        gableQuantity: entry.gableQuantity,
        hasWall: entry.hasWall,
        hasRimBand: entry.hasRimBand,
        hasGable: entry.hasGable,
      },
    }));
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
  const [scopeChoice, setScopeChoice] = useState<string>(selectionScope ? 'selection' : 'level');
  const [collapsedTrades, setCollapsedTrades] = useState<Set<FloorMasterTradeId>>(() => new Set());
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

  // Separate inline insulation BF informational groups from any other informational items
  const { inlineInfoByCategory, remainingInformationalGroups } = useMemo(() => {
    const inlineMap = new Map<FloorCategoryId, FloorQuantityGroup[]>();
    const remaining: FloorQuantityGroup[] = [];
    for (const g of informationalGroups) {
      if (INLINE_INFO_CATEGORIES.has(g.categoryId)) {
        const list = inlineMap.get(g.categoryId) ?? [];
        list.push(g);
        inlineMap.set(g.categoryId, list);
      } else {
        remaining.push(g);
      }
    }
    return { inlineInfoByCategory: inlineMap, remainingInformationalGroups: remaining };
  }, [informationalGroups]);

  // Two-level Master Trade -> Category buckets ordered by declarative registries
  const tradeBuckets = useMemo(() => {
    const byCat = new Map<FloorCategoryId, FloorQuantityGroup[]>();
    for (const g of measuredGroups) {
      const list = byCat.get(g.categoryId) ?? [];
      list.push(g);
      byCat.set(g.categoryId, list);
    }

    const categories = FLOOR_CATEGORY_REGISTRY
      .filter((def) => byCat.has(def.id))
      .map((def) => {
        const groups = byCat.get(def.id)!;
        const inlineInfo = inlineInfoByCategory.get(def.id) ?? [];
        // Keep Floor Joists header subtotal strictly on primary measured quantities so
        // non-additive engineered EA reference rows never pollute or sum into the LF subtotal.
        const subtotals =
          def.id === 'floor_joists'
            ? aggregateCategorySubtotals(groups)
            : aggregateCategorySubtotals([...groups, ...inlineInfo]);
        return { def, groups, inlineInfo, subtotals };
      });

    return FLOOR_MASTER_TRADES
      .map((trade) => ({
        trade,
        categories: categories.filter((c) => c.def.masterTradeId === trade.id),
      }))
      .filter((t) => t.categories.length > 0);
  }, [measuredGroups, inlineInfoByCategory]);

  const allCategoryIds = useMemo(
    () => tradeBuckets.flatMap((t) => t.categories.map((c) => c.def.id)),
    [tradeBuckets]
  );
  const allExpanded =
    allCategoryIds.length > 0 &&
    collapsedTrades.size === 0 &&
    allCategoryIds.every((id) => expandedCategories.has(id));

  const toggleTrade = (tradeId: FloorMasterTradeId) => {
    setCollapsedTrades((prev) => {
      const next = new Set(prev);
      if (next.has(tradeId)) next.delete(tradeId);
      else next.add(tradeId);
      return next;
    });
  };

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
      setCollapsedTrades(new Set());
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
          {allCategoryIds.length > 0 && (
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

      {/* Authoritative Measured Quantities (C.1E) — Two-Level Master Trade Accordions */}
      <section
        aria-label="Measured material quantities"
        className="rounded-xl border border-slate-700 border-l-4 border-l-sky-400 bg-slate-950/60 p-3 space-y-2.5"
      >
        <div className="flex items-center justify-between">
          <div className="text-[10px] uppercase font-bold text-sky-300">
            Measured Material Quantities (C.1E)
          </div>
          <span className="text-[10px] font-mono text-slate-400">Net Physical</span>
        </div>

        {tradeBuckets.length === 0 ? (
          <p className="text-[11px] text-slate-400">
            {activeScope.kind === 'selection'
              ? 'No measured quantities belong to the current selection.'
              : 'Trace walls on the Floor canvas to compute authoritative full-precision material quantities.'}
          </p>
        ) : (
          <div className="space-y-2">
            {tradeBuckets.map(({ trade, categories }) => {
              const tradeOpen = !collapsedTrades.has(trade.id);
              const { accent } = trade;
              return (
                <div
                  key={trade.id}
                  data-master-trade={trade.id}
                  className={`rounded-lg border border-slate-800/90 border-l-4 ${accent.borderLeft} bg-slate-950/50 overflow-hidden`}
                >
                  <button
                    type="button"
                    aria-expanded={tradeOpen}
                    onClick={() => toggleTrade(trade.id)}
                    className={`w-full px-2.5 py-1.5 flex items-center justify-between gap-2 ${accent.headerBg} ${accent.headerHoverBg} transition-colors cursor-pointer`}
                  >
                    <span className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider ${accent.titleText}`}>
                      {tradeOpen ? (
                        <ChevronDown className={`w-3 h-3 ${accent.chevronText} shrink-0`} />
                      ) : (
                        <ChevronRight className={`w-3 h-3 ${accent.chevronText} opacity-75 shrink-0`} />
                      )}
                      <span>{trade.label}</span>
                    </span>
                    <span className={`text-[10px] font-mono font-semibold px-1.5 py-0.2 rounded ${accent.badgeBg} ${accent.badgeText}`}>
                      {categories.length}
                    </span>
                  </button>

                  {tradeOpen && (
                    <div className="p-1.5 space-y-1">
                      {categories.map(({ def, groups, inlineInfo, subtotals }) => {
                        const isOpen = expandedCategories.has(def.id);
                        const subtotalText = subtotals
                          .map((s) => formatUnitValue(s.total, s.unit, metric))
                          .join(' · ');
                        return (
                          <div
                            key={def.id}
                            data-category-id={def.id}
                            className="rounded-md border border-slate-800 bg-slate-900/60 overflow-hidden"
                          >
                            <button
                              type="button"
                              aria-expanded={isOpen}
                              onClick={() => toggleCategory(def.id)}
                              className="w-full px-2 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-slate-800/60 transition-colors cursor-pointer"
                            >
                              <span className="flex items-center gap-1 min-w-0">
                                {isOpen ? (
                                  <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                                ) : (
                                  <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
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
                              <div className="px-2 pb-1.5 pt-1 border-t border-slate-800/80 divide-y divide-slate-800/60 bg-slate-950/40">
                                {buildDisplayRows(def.id, groups).map((row) => {
                                  const breakdown = row.envelopeBreakdown;
                                  const parts: string[] = [];
                                  if (breakdown) {
                                    if (breakdown.hasWall) {
                                      parts.push(`Wall ${formatUnitValue(breakdown.wallQuantity, row.unit, metric)}`);
                                    }
                                    if (breakdown.hasRimBand) {
                                      parts.push(`Rim Band ${formatUnitValue(breakdown.rimBandQuantity, row.unit, metric)}`);
                                    }
                                    if (breakdown.hasGable) {
                                      parts.push(`Gable ${formatUnitValue(breakdown.gableQuantity, row.unit, metric)}`);
                                    }
                                  }
                                  const breakdownText =
                                    parts.length > 1
                                      ? parts.join(' + ')
                                      : breakdown && breakdown.hasGable && !breakdown.hasWall && !breakdown.hasRimBand
                                      ? `Gable ${formatUnitValue(breakdown.gableQuantity, row.unit, metric)}`
                                      : breakdown && breakdown.hasRimBand && !breakdown.hasWall
                                      ? `Rim Band ${formatUnitValue(breakdown.rimBandQuantity, row.unit, metric)}`
                                      : breakdown && breakdown.hasWall
                                      ? 'Walls only'
                                      : row.specification;
                                  return (
                                    <div
                                      key={row.key}
                                      data-quantity-code={row.code}
                                      {...(row.rimBandCode ? { 'data-rim-band-code': row.rimBandCode } : {})}
                                      {...(row.gableCode ? { 'data-gable-code': row.gableCode } : {})}
                                      className="py-1 flex items-start justify-between gap-2 text-[11px]"
                                    >
                                      <div className="min-w-0">
                                        <div className="font-medium text-slate-200">{row.label}</div>
                                        {breakdownText && (
                                          <div className="text-[10px] text-slate-400 break-words">
                                            {breakdownText}
                                          </div>
                                        )}
                                      </div>
                                      <span className="font-mono font-semibold text-sky-300 shrink-0">
                                        {formatUnitValue(row.quantity, row.unit, metric)}
                                      </span>
                                    </div>
                                  );
                                })}
                                {inlineInfo.map((info) => (
                                  <div
                                    key={info.key}
                                    data-quantity-code={info.code}
                                    className="py-1 flex items-start justify-between gap-2 text-[11px]"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-medium text-amber-200/90 flex items-center gap-1">
                                        <span>{info.label}</span>
                                        <span className="text-[9px] uppercase px-1 py-0.2 rounded bg-amber-500/15 text-amber-300">
                                          non-additive
                                        </span>
                                      </div>
                                      <div className="text-[10px] text-slate-400 break-words">
                                        {info.specification}
                                      </div>
                                    </div>
                                    <span className="font-mono font-semibold text-amber-200 shrink-0">
                                      {formatGroupValue(info, metric)}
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
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Remaining Non-Inline Informational & Rule-Based Equivalents (UWS-MEA-07) */}
      {remainingInformationalGroups.length > 0 && (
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
            {remainingInformationalGroups.map((group) => (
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
        Platform, wall envelope &amp; room finish families (FMTO-R1 01–04, 06–16) are active. Opening schedules and MEP counts follow in FLR-06–FLR-07.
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
