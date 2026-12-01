import React from 'react';
import type { FloorMeasurementResult, FloorQuantityGroup } from '../../engine/measurements/floor/floorMeasurementTypes';

interface FloorQuantitiesPanelProps {
  result: FloorMeasurementResult;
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

function formatGroupValue(group: FloorQuantityGroup, metric: boolean): string {
  if (group.unit === 'EA') {
    return `${Math.round(group.quantity)} EA`;
  }
  if (group.unit === 'BF') {
    return `${group.quantity.toFixed(2)} BF`;
  }
  if (group.unit === 'SF') {
    return metric
      ? `${(group.quantity * 0.092903).toFixed(2)} m²`
      : `${group.quantity.toFixed(2)} SF`;
  }
  if (group.unit === 'LF') {
    return metric
      ? `${(group.quantity * 0.3048).toFixed(2)} m`
      : `${group.quantity.toFixed(2)} LF`;
  }
  return `${group.quantity.toFixed(2)} ${group.unit}`;
}

const fmtLen = (feet: number, metric: boolean) =>
  metric ? `${(feet * 0.3048).toFixed(2)} m` : `${feet.toFixed(2)} LF`;

const fmtArea = (sf: number, metric: boolean) =>
  metric ? `${(sf * 0.092903).toFixed(2)} m²` : `${sf.toFixed(2)} SF`;

export const FloorQuantitiesPanel: React.FC<FloorQuantitiesPanelProps> = ({
  result,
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
  const { measuredGroups, informationalGroups, unquantifiedRows, excludedItems, shell } = result;

  return (
    <div className="space-y-3" aria-label="Floor authoritative quantities">
      {/* Authoritative Measured Quantities (C.1E) */}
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

        {measuredGroups.length === 0 ? (
          <p className="text-[11px] text-slate-400">
            Trace walls on the Floor canvas to compute authoritative full-precision material quantities.
          </p>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {measuredGroups.map((group) => (
              <div
                key={group.key}
                data-quantity-code={group.code}
                className="py-1.5 flex items-start justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-100">{group.label}</div>
                  <div className="text-[10px] text-slate-400 break-words">{group.specification}</div>
                </div>
                <span className="font-mono font-semibold text-sky-200 shrink-0">
                  {formatGroupValue(group, metric)}
                </span>
              </div>
            ))}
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
          {excludedItems.map((item) => (
            <div key={item.code} data-excluded-code={item.code} className="text-[11px] text-slate-300">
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
