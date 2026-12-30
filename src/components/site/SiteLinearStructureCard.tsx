import React from 'react';
import {
  getSiteLinePoints,
  type SiteCurbPreset,
  type SiteDrainagePreset,
  type SiteEntity,
  type SiteFencePreset,
  type SiteRetainingWallPreset,
  type SiteScopeApplicability,
} from '../../engine/measurements/measurementTypes';
import {
  SITE_CURB_PRESET_LABELS,
  SITE_DRAINAGE_PRESET_LABELS,
  SITE_FENCE_PRESET_LABELS,
  SITE_RETAINING_WALL_PRESET_LABELS,
  siteLineLength,
} from '../../engine/measurements/site/siteMeasurements';
import { siteEntityLabel } from '../../engine/measurements/site/siteController';
import { formatSiteDepthDisplay, formatSiteQuantity } from '../../engine/measurements/site/siteTakeoff';
import { SiteDimensionInput } from './SiteDimensionInput';

type SiteLinearEntity = Extract<SiteEntity, { kind: 'siteLine' }>;

interface SiteLinearStructureCardProps {
  entities: readonly SiteLinearEntity[];
  metric: boolean;
  onUpdateEntities: (
    entityIds: string[],
    updater: (entity: SiteEntity) => SiteEntity
  ) => void;
}

export const SiteLinearStructureCard: React.FC<SiteLinearStructureCardProps> = ({
  entities,
  metric,
  onUpdateEntities,
}) => {
  if (entities.length === 0) return null;
  const primary = entities[0];
  const ids = entities.map((e) => e.id);

  const isRetaining = primary.purpose === 'retainingWall';
  const isFence = primary.purpose === 'fence';
  const isCurb = primary.purpose === 'curb';
  const isDrainage = primary.purpose === 'drainage';

  const preset = primary.site?.preset;
  const heightFt = primary.heightFt ?? null;
  const totalLenFt = entities.reduce((sum, e) => sum + siteLineLength(e), 0);
  const singlePts = entities.length === 1 ? getSiteLinePoints(primary) : null;

  const status = primary.scopeApplicability?.status ?? 'included';
  const statusReason =
    primary.scopeApplicability && 'reason' in primary.scopeApplicability
      ? primary.scopeApplicability.reason
      : '';

  const accentBorder = isRetaining
    ? 'border-l-orange-400'
    : isFence
      ? 'border-l-lime-400'
      : isCurb
        ? 'border-l-slate-300'
        : 'border-l-cyan-400';

  const summaryBits: string[] = [formatSiteQuantity(totalLenFt, 'LF', metric)];
  if (singlePts && singlePts.length > 2) {
    summaryBits.push(`${singlePts.length - 1} seg`);
  }
  if (isRetaining) {
    summaryBits.push(`H ${formatSiteDepthDisplay(heightFt, false, metric)}`);
    if (heightFt !== null && heightFt > 0) {
      summaryBits.push(formatSiteQuantity(totalLenFt * heightFt, 'SF', metric));
    }
  } else if (isFence && heightFt !== null && heightFt > 0) {
    summaryBits.push(`H ${formatSiteDepthDisplay(heightFt, false, metric)}`);
  }
  if (status !== 'included') {
    summaryBits.push(status === 'excluded' ? 'Excluded' : 'Pending');
  }

  return (
    <details
      aria-label="Site linear structure card"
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
        {singlePts && singlePts.length > 2 && (
          <div className="flex items-center justify-between text-[11px] rounded bg-slate-900/70 border border-slate-800 px-2 py-1">
            <span className="text-slate-400">Traced Length</span>
            <span className="font-mono text-sky-300">
              {formatSiteQuantity(totalLenFt, 'LF', metric)} · {singlePts.length - 1} seg / {singlePts.length} pts
            </span>
          </div>
        )}
        {isRetaining && (
          <>
            <label className="block space-y-0.5">
              <span className="text-[10px] text-slate-400">Retaining Wall Type</span>
              <select
                aria-label="Retaining wall preset"
                value={(preset as SiteRetainingWallPreset) ?? 'concrete_retaining_wall'}
                onChange={(e) => {
                  const nextPreset = e.target.value as SiteRetainingWallPreset;
                  onUpdateEntities(ids, (ent) =>
                    ent.kind === 'siteLine' && ent.purpose === 'retainingWall'
                      ? { ...ent, site: { version: 1, ...ent.site, preset: nextPreset } }
                      : ent
                  );
                }}
                className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
              >
                {(Object.entries(SITE_RETAINING_WALL_PRESET_LABELS) as [SiteRetainingWallPreset, string][]).map(
                  ([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  )
                )}
              </select>
            </label>
            <SiteDimensionInput
              label="Wall Height (Required)"
              ariaLabel="Retaining wall height"
              valueFt={heightFt}
              shallowSection={false}
              metric={metric}
              onChangeFt={(nextFt) =>
                onUpdateEntities(ids, (ent) =>
                  ent.kind === 'siteLine' ? { ...ent, heightFt: nextFt } : ent
                )
              }
            />
            <div className="text-[10px] text-slate-400 leading-relaxed">
              Quantifies purchasable face area (SF = length × height). Linear run (LF) is tracked as an informational reference only.
            </div>
          </>
        )}

        {isFence && (
          <>
            <label className="block space-y-0.5">
              <span className="text-[10px] text-slate-400">Fence Type</span>
              <select
                aria-label="Fence preset"
                value={(preset as SiteFencePreset) ?? 'wood_privacy'}
                onChange={(e) => {
                  const nextPreset = e.target.value as SiteFencePreset;
                  onUpdateEntities(ids, (ent) =>
                    ent.kind === 'siteLine' && ent.purpose === 'fence'
                      ? { ...ent, site: { version: 1, ...ent.site, preset: nextPreset } }
                      : ent
                  );
                }}
                className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
              >
                {(Object.entries(SITE_FENCE_PRESET_LABELS) as [SiteFencePreset, string][]).map(
                  ([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  )
                )}
              </select>
            </label>
            <SiteDimensionInput
              label="Fence Height (Optional)"
              ariaLabel="Fence height"
              valueFt={heightFt}
              shallowSection={false}
              metric={metric}
              placeholder="Optional"
              onChangeFt={(nextFt) =>
                onUpdateEntities(ids, (ent) =>
                  ent.kind === 'siteLine' ? { ...ent, heightFt: nextFt } : ent
                )
              }
            />
          </>
        )}

        {isCurb && (
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Curb / Edging Type</span>
            <select
              aria-label="Curb preset"
              value={(preset as SiteCurbPreset) ?? 'poured_concrete_curb'}
              onChange={(e) => {
                const nextPreset = e.target.value as SiteCurbPreset;
                onUpdateEntities(ids, (ent) =>
                  ent.kind === 'siteLine' && ent.purpose === 'curb'
                    ? { ...ent, site: { version: 1, ...ent.site, preset: nextPreset } }
                    : ent
                );
              }}
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            >
              {(Object.entries(SITE_CURB_PRESET_LABELS) as [SiteCurbPreset, string][]).map(
                ([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                )
              )}
            </select>
          </label>
        )}

        {isDrainage && (
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Drainage / Swale Type</span>
            <select
              aria-label="Site drainage preset"
              value={(preset as SiteDrainagePreset) ?? 'french_drain_perforated'}
              onChange={(e) => {
                const nextPreset = e.target.value as SiteDrainagePreset;
                onUpdateEntities(ids, (ent) =>
                  ent.kind === 'siteLine' && ent.purpose === 'drainage'
                    ? { ...ent, site: { version: 1, ...ent.site, preset: nextPreset } }
                    : ent
                );
              }}
              className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
            >
              {(Object.entries(SITE_DRAINAGE_PRESET_LABELS) as [SiteDrainagePreset, string][]).map(
                ([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                )
              )}
            </select>
          </label>
        )}

        {/* Scope Applicability */}
        <div className="pt-2 border-t border-slate-800 space-y-1.5">
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Scope Applicability</span>
            <select
              aria-label="Linear structure scope applicability"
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
              aria-label="Linear structure scope reason"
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
