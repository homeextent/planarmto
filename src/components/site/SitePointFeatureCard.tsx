import React from 'react';
import type {
  SiteEntity,
  SiteScopeApplicability,
} from '../../engine/measurements/measurementTypes';
import {
  SITE_COUNT_PURPOSE_LABELS,
  type SiteCountPurpose,
} from '../../engine/measurements/site/siteMeasurements';
import {
  countPresetForPurpose,
  siteEntityLabel,
} from '../../engine/measurements/site/siteController';

type SiteCountEntity = Extract<SiteEntity, { kind: 'siteCount' }>;

interface SitePointFeatureCardProps {
  entities: readonly SiteCountEntity[];
  onUpdateEntities: (
    entityIds: string[],
    updater: (entity: SiteEntity) => SiteEntity
  ) => void;
}

export const SitePointFeatureCard: React.FC<SitePointFeatureCardProps> = ({
  entities,
  onUpdateEntities,
}) => {
  if (entities.length === 0) return null;
  const primary = entities[0];
  const ids = entities.map((e) => e.id);
  const totalCount = entities.reduce((sum, e) => sum + e.count, 0);

  const status = primary.scopeApplicability?.status ?? 'included';
  const statusReason =
    primary.scopeApplicability && 'reason' in primary.scopeApplicability
      ? primary.scopeApplicability.reason
      : '';

  const accentBorder =
    primary.purpose === 'catchBasin'
      ? 'border-l-cyan-400'
      : primary.purpose === 'bollard'
        ? 'border-l-orange-400'
        : 'border-l-violet-400';

  const summaryBits: string[] = [`${totalCount} EA`];
  if (status !== 'included') {
    summaryBits.push(status === 'excluded' ? 'Excluded' : 'Pending');
  }

  return (
    <details
      aria-label="Site point feature card"
      className={`rounded-xl border border-slate-700 border-l-4 ${accentBorder} bg-slate-950/60 overflow-hidden group`}
    >
      <summary className="px-3 py-2.5 cursor-pointer list-none flex items-center justify-between gap-2 hover:bg-slate-800/50 transition-colors">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100 truncate">
            {siteEntityLabel(primary)}
            {entities.length > 1 ? ` (${entities.length})` : ''}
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
          <span className="text-[10px] text-slate-400">Feature Type</span>
          <select
            aria-label="Site point feature type"
            value={primary.purpose}
            onChange={(e) => {
              const nextPurpose = e.target.value as SiteCountPurpose;
              onUpdateEntities(ids, (ent) =>
                ent.kind === 'siteCount'
                  ? {
                      ...ent,
                      purpose: nextPurpose,
                      site: {
                        version: 1,
                        ...ent.site,
                        preset: countPresetForPurpose(nextPurpose),
                      },
                    }
                  : ent
              );
            }}
            className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
          >
            {(Object.entries(SITE_COUNT_PURPOSE_LABELS) as [SiteCountPurpose, string][]).map(
              ([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              )
            )}
          </select>
        </label>

        <label className="block space-y-0.5">
          <span className="text-[10px] text-slate-400">Count (EA)</span>
          <input
            type="number"
            aria-label="Site point feature count"
            min={1}
            step={1}
            value={primary.count}
            onChange={(e) => {
              const parsed = Math.floor(Number(e.target.value));
              if (!Number.isSafeInteger(parsed) || parsed < 1) return;
              onUpdateEntities(ids, (ent) =>
                ent.kind === 'siteCount' ? { ...ent, count: parsed } : ent
              );
            }}
            className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
          />
        </label>

        {/* Scope Applicability */}
        <div className="pt-2 border-t border-slate-800 space-y-1.5">
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Scope Applicability</span>
            <select
              aria-label="Point feature scope applicability"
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
                onUpdateEntities(ids, (ent) => ({ ...ent, scopeApplicability: nextScope }));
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
              aria-label="Point feature scope reason"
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
    </details>
  );
};
