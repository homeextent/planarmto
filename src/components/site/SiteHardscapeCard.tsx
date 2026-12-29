import React from 'react';
import type {
  SiteEntity,
  SiteHardscapePreset,
  SiteScopeApplicability,
  SiteSubBaseMaterial,
} from '../../engine/measurements/measurementTypes';
import { SITE_HARDSCAPE_PRESET_LABELS } from '../../engine/measurements/site/siteMeasurements';
import { siteEntityLabel } from '../../engine/measurements/site/siteController';
import { formatSiteDepthDisplay } from '../../engine/measurements/site/siteTakeoff';
import { SiteDimensionInput } from './SiteDimensionInput';

type HardscapeRegion = Extract<SiteEntity, { kind: 'siteRegion' }>;

interface SiteHardscapeCardProps {
  entities: readonly HardscapeRegion[];
  metric: boolean;
  onUpdateEntities: (
    entityIds: string[],
    updater: (entity: SiteEntity) => SiteEntity
  ) => void;
}

export const SiteHardscapeCard: React.FC<SiteHardscapeCardProps> = ({
  entities,
  metric,
  onUpdateEntities,
}) => {
  if (entities.length === 0) return null;
  const primary = entities[0];
  const ids = entities.map((e) => e.id);
  const preset = (primary.site?.preset as SiteHardscapePreset | undefined) ?? 'asphalt_driveway';
  const includeConcreteVolume = Boolean(primary.site?.includeConcreteVolume);
  const subBase = primary.site?.subBase;
  const status = primary.scopeApplicability?.status ?? 'included';
  const statusReason =
    primary.scopeApplicability && 'reason' in primary.scopeApplicability
      ? primary.scopeApplicability.reason
      : '';

  const summaryBits: string[] = [];
  if (preset === 'gravel_driveway') {
    summaryBits.push(`Depth ${formatSiteDepthDisplay(primary.depthFt, true, metric)}`);
  } else if (preset === 'concrete_driveway_walkway' && includeConcreteVolume) {
    summaryBits.push(`Slab ${formatSiteDepthDisplay(primary.depthFt, true, metric)}`);
  }
  if (subBase?.enabled) {
    const sbLabel = subBase.material === 'granular_b' ? "Granular 'B'" : "Granular 'A'";
    summaryBits.push(`${sbLabel} ${formatSiteDepthDisplay(subBase.depthFt, true, metric)}`);
  }
  if (status !== 'included') {
    summaryBits.push(status === 'excluded' ? 'Excluded' : 'Pending');
  }

  return (
    <details
      aria-label="Site hardscape card"
      className="rounded-xl border border-slate-700 border-l-4 border-l-sky-400 bg-slate-950/60 overflow-hidden group"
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
          <span className="text-[10px] text-slate-400">Hardscape Surface</span>
          <select
            aria-label="Hardscape preset"
            value={preset}
            onChange={(e) => {
              const nextPreset = e.target.value as SiteHardscapePreset;
              onUpdateEntities(ids, (ent) => {
                if (ent.kind !== 'siteRegion' || ent.purpose !== 'hardscape') return ent;
                const { includeConcreteVolume: _prev, ...restSite } = ent.site ?? {
                  version: 1 as const,
                  preset: nextPreset,
                };
                return {
                  ...ent,
                  depthFt:
                    nextPreset === 'gravel_driveway'
                      ? ent.depthFt ?? 6 / 12
                      : nextPreset === 'concrete_driveway_walkway'
                        ? null
                        : null,
                  site: {
                    ...restSite,
                    version: 1,
                    preset: nextPreset,
                    ...(nextPreset === 'concrete_driveway_walkway'
                      ? { includeConcreteVolume: false }
                      : {}),
                  },
                };
              });
            }}
            className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
          >
            {(Object.entries(SITE_HARDSCAPE_PRESET_LABELS) as [SiteHardscapePreset, string][]).map(
              ([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              )
            )}
          </select>
        </label>

        {preset === 'concrete_driveway_walkway' && (
          <div className="space-y-2 rounded-lg bg-slate-900/70 border border-slate-800 p-2">
            <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                aria-label="Include concrete volume"
                checked={includeConcreteVolume}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  onUpdateEntities(ids, (ent) =>
                    ent.kind === 'siteRegion' && ent.purpose === 'hardscape'
                      ? {
                          ...ent,
                          depthFt: enabled ? (ent.depthFt ?? 4 / 12) : null,
                          site: {
                            version: 1,
                            preset: 'concrete_driveway_walkway',
                            ...ent.site,
                            includeConcreteVolume: enabled,
                          },
                        }
                      : ent
                  );
                }}
                className="rounded border-slate-600 bg-slate-800 text-sky-500"
              />
              <span>Calculate poured concrete volume (CY)</span>
            </label>
            {includeConcreteVolume && (
              <SiteDimensionInput
                label="Slab Thickness"
                ariaLabel="Concrete slab thickness"
                valueFt={primary.depthFt}
                shallowSection={true}
                metric={metric}
                onChangeFt={(nextFt) =>
                  onUpdateEntities(ids, (ent) =>
                    ent.kind === 'siteRegion' ? { ...ent, depthFt: nextFt } : ent
                  )
                }
              />
            )}
          </div>
        )}

        {preset === 'gravel_driveway' && (
          <SiteDimensionInput
            label="Gravel Depth"
            ariaLabel="Gravel driveway depth"
            valueFt={primary.depthFt}
            shallowSection={true}
            metric={metric}
            onChangeFt={(nextFt) =>
              onUpdateEntities(ids, (ent) =>
                ent.kind === 'siteRegion' ? { ...ent, depthFt: nextFt } : ent
              )
            }
          />
        )}

        {/* Opt-in Derived Sub-Base Granular Layer */}
        <div className="space-y-2 rounded-lg bg-slate-900/70 border border-slate-800 p-2">
          <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              aria-label="Enable derived sub-base granular"
              checked={Boolean(subBase?.enabled)}
              onChange={(e) => {
                const enabled = e.target.checked;
                onUpdateEntities(ids, (ent) => {
                  if (ent.kind !== 'siteRegion' || ent.purpose !== 'hardscape') return ent;
                  return {
                    ...ent,
                    site: {
                      version: 1,
                      preset,
                      ...ent.site,
                      subBase: {
                        enabled,
                        material: ent.site?.subBase?.material ?? 'granular_a',
                        depthFt: ent.site?.subBase?.depthFt ?? 6 / 12,
                      },
                    },
                  };
                });
              }}
              className="rounded border-slate-600 bg-slate-800 text-sky-500"
            />
            <span>Derived Sub-Base Granular Layer</span>
          </label>

          {subBase?.enabled && (
            <div className="space-y-2 pl-1">
              <label className="block space-y-0.5">
                <span className="text-[10px] text-slate-400">Sub-Base Material</span>
                <select
                  aria-label="Sub-base granular material"
                  value={subBase.material}
                  onChange={(e) => {
                    const material = e.target.value as SiteSubBaseMaterial;
                    onUpdateEntities(ids, (ent) =>
                      ent.kind === 'siteRegion' && ent.purpose === 'hardscape'
                        ? {
                            ...ent,
                            site: {
                              version: 1,
                              preset,
                              ...ent.site,
                              subBase: {
                                enabled: true,
                                material,
                                depthFt: ent.site?.subBase?.depthFt ?? 6 / 12,
                              },
                            },
                          }
                        : ent
                    );
                  }}
                  className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                >
                  <option value="granular_a">Granular &apos;A&apos;</option>
                  <option value="granular_b">Granular &apos;B&apos;</option>
                </select>
              </label>
              <SiteDimensionInput
                label="Sub-Base Depth"
                ariaLabel="Sub-base granular depth"
                valueFt={subBase.depthFt}
                shallowSection={true}
                metric={metric}
                onChangeFt={(nextFt) =>
                  onUpdateEntities(ids, (ent) =>
                    ent.kind === 'siteRegion' && ent.purpose === 'hardscape'
                      ? {
                          ...ent,
                          site: {
                            version: 1,
                            preset,
                            ...ent.site,
                            subBase: {
                              enabled: true,
                              material: ent.site?.subBase?.material ?? 'granular_a',
                              depthFt: nextFt,
                            },
                          },
                        }
                      : ent
                  )
                }
              />
            </div>
          )}
        </div>

        {/* Scope Applicability */}
        <div className="pt-2 border-t border-slate-800 space-y-1.5">
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Scope Applicability</span>
            <select
              aria-label="Hardscape scope applicability"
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
              aria-label="Hardscape scope reason"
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
