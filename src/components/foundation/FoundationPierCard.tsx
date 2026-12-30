import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type {
  FoundationApplicability,
  FoundationEntity,
} from '../../engine/measurements/measurementTypes';
import type { PierEntity } from '../../engine/measurements/foundation/foundationGraphController';
import {
  foundationMaterialCatalogue,
  type FoundationPierMaterialId,
} from '../../engine/measurements/foundationMaterialCatalogue';

interface FoundationPierCardProps {
  piers: readonly PierEntity[];
  onUpdateEntities: (
    entityIds: string[],
    updater: (entity: FoundationEntity) => FoundationEntity
  ) => void;
}

function pierSpecLabel(material: string | undefined): string {
  const match = foundationMaterialCatalogue.pier.find(([id]) => id === material);
  return match ? match[1] : material || 'Helical Pier';
}

export const FoundationPierCard: React.FC<FoundationPierCardProps> = ({
  piers,
  onUpdateEntities,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (piers.length === 0) return null;

  const ids = piers.map((p) => p.id);
  const primary = piers[0];
  const totalCount = piers.reduce((sum, p) => sum + p.count, 0);

  const allSameSpec = piers.every(
    (p) => p.foundation?.material === primary.foundation?.material
  );
  const specValue = allSameSpec ? (primary.foundation?.material ?? '') : '';

  const allSameCount = piers.every((p) => p.count === primary.count);
  const countValue = allSameCount ? primary.count : '';

  const status = primary.scopeApplicability?.status ?? 'included';
  const allSameStatus = piers.every(
    (p) => (p.scopeApplicability?.status ?? 'included') === status
  );
  const statusReason =
    primary.scopeApplicability && 'reason' in primary.scopeApplicability
      ? primary.scopeApplicability.reason
      : '';

  const summaryBits: string[] = [
    allSameSpec ? pierSpecLabel(primary.foundation?.material) : 'Mixed specs',
    `${totalCount} EA`,
  ];
  if (allSameStatus && status !== 'included') {
    summaryBits.push(status === 'excluded' ? 'Excluded' : 'Pending');
  } else if (!allSameStatus) {
    summaryBits.push('Mixed scope');
  }

  return (
    <section
      aria-label="Foundation helical pier card"
      className="rounded-xl border border-slate-700/80 border-l-4 border-l-amber-400 bg-slate-950/60 overflow-hidden"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-slate-800/50 transition-colors"
      >
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100">
            Helical Piers ({piers.length})
          </div>
          <div className="text-[11px] text-slate-400 font-mono truncate">
            {summaryBits.join(' · ')}
          </div>
        </div>
        {expanded ? (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="px-3 pb-3 pt-1 space-y-2.5 border-t border-slate-800">
          <label className="block space-y-1">
            <span className="text-[10px] text-slate-400">Pier Specification</span>
            <select
              aria-label="Helical pier specification"
              value={specValue}
              onChange={(e) => {
                const nextMat = e.target.value as FoundationPierMaterialId;
                if (!nextMat) return;
                onUpdateEntities(ids, (ent) =>
                  ent.kind === 'foundationPier'
                    ? {
                        ...ent,
                        foundation: {
                          version: 1,
                          wallGraphVersion: 2,
                          ...(ent.foundation ?? { material: nextMat }),
                          material: nextMat,
                        },
                      }
                    : ent
                );
              }}
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            >
              {!allSameSpec && <option value="">Mixed</option>}
              {foundationMaterialCatalogue.pier.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[10px] text-slate-400">Pier Count (EA)</span>
            <input
              type="number"
              aria-label="Helical pier count"
              min={1}
              step={1}
              placeholder={!allSameCount ? 'Mixed' : undefined}
              value={countValue}
              onChange={(e) => {
                const parsed = Math.floor(Number(e.target.value));
                if (!Number.isSafeInteger(parsed) || parsed < 1) return;
                onUpdateEntities(ids, (ent) =>
                  ent.kind === 'foundationPier' ? { ...ent, count: parsed } : ent
                );
              }}
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            />
          </label>

          <div className="pt-2 border-t border-slate-800 space-y-1.5">
            <label className="block space-y-1">
              <span className="text-[10px] text-slate-400">Scope Applicability</span>
              <select
                aria-label="Helical pier scope applicability"
                value={allSameStatus ? status : ''}
                onChange={(e) => {
                  const nextStatus = e.target.value as FoundationApplicability['status'];
                  if (!nextStatus) return;
                  const nextScope: FoundationApplicability =
                    nextStatus === 'included'
                      ? { status: 'included' }
                      : {
                          status: nextStatus,
                          reason:
                            statusReason.trim() ||
                            (nextStatus === 'excluded'
                              ? 'Excluded by contractor'
                              : 'Awaiting foundation confirmation'),
                        };
                  onUpdateEntities(ids, (ent) => ({
                    ...ent,
                    scopeApplicability: nextScope,
                  }));
                }}
                className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
              >
                {!allSameStatus && <option value="">Mixed</option>}
                <option value="included">Included in Takeoff</option>
                <option value="pending">Pending Confirmation</option>
                <option value="excluded">Excluded (With Reason)</option>
              </select>
            </label>

            {allSameStatus && status !== 'included' && (
              <input
                type="text"
                aria-label="Helical pier scope reason"
                value={statusReason}
                placeholder="Reason required..."
                onChange={(e) => {
                  const reason = e.target.value;
                  if (!reason.trim()) return;
                  onUpdateEntities(ids, (ent) => ({
                    ...ent,
                    scopeApplicability: { status, reason },
                  }));
                }}
                className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
};
