import React from 'react';
import type {
  SiteEntity,
  SiteLandscapePreset,
  SiteScopeApplicability,
} from '../../engine/measurements/measurementTypes';
import { SITE_LANDSCAPE_PRESET_LABELS } from '../../engine/measurements/site/siteMeasurements';
import { siteEntityLabel } from '../../engine/measurements/site/siteController';
import { formatSiteDepthDisplay } from '../../engine/measurements/site/siteTakeoff';
import { SiteDimensionInput } from './SiteDimensionInput';

type LandscapeRegion = Extract<SiteEntity, { kind: 'siteRegion' }>;

interface SiteLandscapeCardProps {
  entities: readonly LandscapeRegion[];
  metric: boolean;
  onUpdateEntities: (
    entityIds: string[],
    updater: (entity: SiteEntity) => SiteEntity
  ) => void;
}

export const SiteLandscapeCard: React.FC<SiteLandscapeCardProps> = ({
  entities,
  metric,
  onUpdateEntities,
}) => {
  if (entities.length === 0) return null;
  const primary = entities[0];
  const ids = entities.map((e) => e.id);
  const preset = (primary.site?.preset as SiteLandscapePreset | undefined) ?? 'sod_seeded_lawn';
  const topsoilLayer = primary.site?.topsoilLayer;
  const status = primary.scopeApplicability?.status ?? 'included';
  const statusReason =
    primary.scopeApplicability && 'reason' in primary.scopeApplicability
      ? primary.scopeApplicability.reason
      : '';

  const summaryBits: string[] = [];
  if (topsoilLayer?.enabled) {
    summaryBits.push(`Topsoil ${formatSiteDepthDisplay(topsoilLayer.depthFt, true, metric)}`);
  }
  if (status !== 'included') {
    summaryBits.push(status === 'excluded' ? 'Excluded' : 'Pending');
  }

  return (
    <details
      aria-label="Site landscape card"
      className="rounded-xl border border-slate-700 border-l-4 border-l-emerald-400 bg-slate-950/60 overflow-hidden group"
    >
      <summary className="px-3 py-2.5 cursor-pointer list-none flex items-center justify-between gap-2 hover:bg-slate-800/50 transition-colors">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100 truncate">
            {siteEntityLabel(primary)}
            {entities.length > 1 ? ` (${entities.length})` : ''}
          </div>
          <div className="text-[11px] text-slate-400 font-mono truncate">
            {summaryBits.length > 0 ? summaryBits.join(' · ') : 'Surface Area (SF)'}
          </div>
        </div>
        <span className="text-[10px] text-slate-400 group-open:rotate-90 transition-transform shrink-0">
          ▸
        </span>
      </summary>

      <div className="px-3 pb-3 pt-2 space-y-2.5 border-t border-slate-800">
        <label className="block space-y-0.5">
          <span className="text-[10px] text-slate-400">Landscape Surface</span>
          <select
            aria-label="Landscape preset"
            value={preset}
            onChange={(e) => {
              const nextPreset = e.target.value as SiteLandscapePreset;
              onUpdateEntities(ids, (ent) =>
                ent.kind === 'siteRegion' && ent.purpose === 'landscape'
                  ? { ...ent, site: { version: 1, ...ent.site, preset: nextPreset } }
                  : ent
              );
            }}
            className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
          >
            {(Object.entries(SITE_LANDSCAPE_PRESET_LABELS) as [SiteLandscapePreset, string][]).map(
              ([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              )
            )}
          </select>
        </label>

        {/* Opt-in Derived Topsoil Layer */}
        <div className="space-y-2 rounded-lg bg-slate-900/70 border border-slate-800 p-2">
          <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              aria-label="Enable derived topsoil"
              checked={Boolean(topsoilLayer?.enabled)}
              onChange={(e) => {
                const enabled = e.target.checked;
                onUpdateEntities(ids, (ent) =>
                  ent.kind === 'siteRegion' && ent.purpose === 'landscape'
                    ? {
                        ...ent,
                        site: {
                          version: 1,
                          preset,
                          ...ent.site,
                          topsoilLayer: {
                            enabled,
                            depthFt: ent.site?.topsoilLayer?.depthFt ?? 4 / 12,
                          },
                        },
                      }
                    : ent
                );
              }}
              className="rounded border-slate-600 bg-slate-800 text-sky-500"
            />
            <span>Derived Topsoil Layer (CY)</span>
          </label>
          {topsoilLayer?.enabled && (
            <SiteDimensionInput
              label="Topsoil Depth"
              ariaLabel="Landscape topsoil depth"
              valueFt={topsoilLayer.depthFt}
              shallowSection={true}
              metric={metric}
              onChangeFt={(nextFt) =>
                onUpdateEntities(ids, (ent) =>
                  ent.kind === 'siteRegion' && ent.purpose === 'landscape'
                    ? {
                        ...ent,
                        site: {
                          version: 1,
                          preset,
                          ...ent.site,
                          topsoilLayer: { enabled: true, depthFt: nextFt },
                        },
                      }
                    : ent
                )
              }
            />
          )}
        </div>

        {/* Scope Applicability */}
        <div className="pt-2 border-t border-slate-800 space-y-1.5">
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Scope Applicability</span>
            <select
              aria-label="Landscape scope applicability"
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
              aria-label="Landscape scope reason"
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
