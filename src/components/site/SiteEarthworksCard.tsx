import React from 'react';
import { ArrowLeftRight } from 'lucide-react';
import {
  SITE_UTILITY_SERVICE_TYPES,
  getSiteLinePoints,
  type SiteEntity,
  type SiteExcavationPreset,
  type SiteFillPreset,
  type SiteScopeApplicability,
  type SiteTrenchDepthMode,
  type SiteTrenchPreset,
  type SiteTrenchSharedServicesSpec,
  type SiteUtilityServiceMaterial,
  type SiteUtilityServiceType,
} from '../../engine/measurements/measurementTypes';
import {
  DEFAULT_SITE_UTILITY_SERVICE_MATERIAL,
  SITE_EXCAVATION_PRESET_LABELS,
  SITE_FILL_PRESET_LABELS,
  SITE_TRENCH_PRESET_LABELS,
  SITE_UTILITY_SERVICE_LABELS,
  SITE_UTILITY_SERVICE_MATERIALS,
  getEnabledTrenchServices,
  siteLineLength,
} from '../../engine/measurements/site/siteMeasurements';
import { siteEntityLabel } from '../../engine/measurements/site/siteController';
import { formatSiteDepthDisplay, formatSiteQuantity } from '../../engine/measurements/site/siteTakeoff';
import { SiteDimensionInput } from './SiteDimensionInput';

interface SiteEarthworksCardProps {
  entities: readonly SiteEntity[];
  metric: boolean;
  onUpdateEntities: (
    entityIds: string[],
    updater: (entity: SiteEntity) => SiteEntity
  ) => void;
}

export const SiteEarthworksCard: React.FC<SiteEarthworksCardProps> = ({
  entities,
  metric,
  onUpdateEntities,
}) => {
  if (entities.length === 0) return null;
  const primary = entities[0];
  const ids = entities.map((e) => e.id);

  const isTrench = primary.kind === 'siteLine' && primary.purpose === 'trench';
  const isExcavation = primary.kind === 'siteRegion' && primary.purpose === 'excavation';
  const isFill = primary.kind === 'siteRegion' && primary.purpose === 'fill';

  const preset = primary.site?.preset;
  const shallowExcavation = isExcavation && preset === 'topsoil_strip';
  const depthFt =
    primary.kind === 'siteRegion'
      ? primary.depthFt
      : primary.kind === 'siteLine'
        ? (primary.depthFt ?? null)
        : null;
  const widthFt = primary.kind === 'siteLine' ? (primary.widthFt ?? null) : null;
  const trenchDepthMode: SiteTrenchDepthMode =
    primary.kind === 'siteLine' && primary.depthMode === 'sloped' ? 'sloped' : 'uniform';
  const startDepthFt = primary.kind === 'siteLine' ? (primary.startDepthFt ?? null) : null;
  const endDepthFt = primary.kind === 'siteLine' ? (primary.endDepthFt ?? null) : null;

  const status = primary.scopeApplicability?.status ?? 'included';
  const statusReason =
    primary.scopeApplicability && 'reason' in primary.scopeApplicability
      ? primary.scopeApplicability.reason
      : '';

  const accentBorder = isExcavation
    ? 'border-l-rose-400'
    : isTrench
      ? 'border-l-amber-400'
      : 'border-l-yellow-400';

  const totalTrenchLenFt = isTrench
    ? entities.reduce((sum, e) => sum + (e.kind === 'siteLine' ? siteLineLength(e) : 0), 0)
    : 0;
  const singleTrenchPts =
    isTrench && entities.length === 1 && primary.kind === 'siteLine'
      ? getSiteLinePoints(primary)
      : null;
  const enabledTrenchServices = isTrench ? getEnabledTrenchServices(primary) : [];
  const hasUnspecifiedService = enabledTrenchServices.some((s) => s.material === null);

  const summaryBits: string[] = [];
  if (isTrench) {
    summaryBits.push(formatSiteQuantity(totalTrenchLenFt, 'LF', metric));
    if (singleTrenchPts && singleTrenchPts.length > 2) {
      summaryBits.push(`${singleTrenchPts.length - 1} seg`);
    }
    summaryBits.push(`W ${formatSiteDepthDisplay(widthFt, false, metric)}`);
    if (trenchDepthMode === 'sloped') {
      summaryBits.push(
        `D ${formatSiteDepthDisplay(startDepthFt, false, metric)} → ${formatSiteDepthDisplay(endDepthFt, false, metric)}`
      );
    } else {
      summaryBits.push(`D ${formatSiteDepthDisplay(depthFt, false, metric)}`);
    }
    if (enabledTrenchServices.length >= 2) {
      summaryBits.push(`Shared (${enabledTrenchServices.length} svc)`);
    } else if (enabledTrenchServices.length === 1) {
      summaryBits.push(SITE_UTILITY_SERVICE_LABELS[enabledTrenchServices[0].service].short);
    }
    if (hasUnspecifiedService) {
      summaryBits.push('Material needed');
    }
  } else {
    summaryBits.push(`Depth ${formatSiteDepthDisplay(depthFt, shallowExcavation, metric)}`);
  }
  if (status !== 'included') {
    summaryBits.push(status === 'excluded' ? 'Excluded' : 'Pending');
  }

  return (
    <details
      aria-label="Site earthworks card"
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
        {isExcavation && (
          <>
            <label className="block space-y-0.5">
              <span className="text-[10px] text-slate-400">Excavation Preset</span>
              <select
                aria-label="Excavation preset"
                value={(preset as SiteExcavationPreset) ?? 'bulk_basement'}
                onChange={(e) => {
                  const nextPreset = e.target.value as SiteExcavationPreset;
                  onUpdateEntities(ids, (ent) =>
                    ent.kind === 'siteRegion' && ent.purpose === 'excavation'
                      ? {
                          ...ent,
                          depthFt:
                            nextPreset === 'topsoil_strip'
                              ? ent.depthFt !== null && ent.depthFt <= 2
                                ? ent.depthFt
                                : 6 / 12
                              : ent.depthFt !== null && ent.depthFt >= 1
                                ? ent.depthFt
                                : 6,
                          site: { version: 1, ...ent.site, preset: nextPreset },
                        }
                      : ent
                  );
                }}
                className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
              >
                {(Object.entries(SITE_EXCAVATION_PRESET_LABELS) as [SiteExcavationPreset, string][]).map(
                  ([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  )
                )}
              </select>
            </label>
            <SiteDimensionInput
              label={shallowExcavation ? 'Strip Depth' : 'Excavation Depth'}
              ariaLabel="Excavation depth"
              valueFt={depthFt}
              shallowSection={shallowExcavation}
              metric={metric}
              onChangeFt={(nextFt) =>
                onUpdateEntities(ids, (ent) =>
                  ent.kind === 'siteRegion' ? { ...ent, depthFt: nextFt } : ent
                )
              }
            />
          </>
        )}

        {isTrench && (
          <>
            <div className="flex items-center justify-between text-[11px] rounded bg-slate-900/70 border border-slate-800 px-2 py-1">
              <span className="text-slate-400">Traced Length</span>
              <span className="font-mono text-sky-300">
                {formatSiteQuantity(totalTrenchLenFt, 'LF', metric)}
                {singleTrenchPts && singleTrenchPts.length > 2
                  ? ` · ${singleTrenchPts.length - 1} seg / ${singleTrenchPts.length} pts`
                  : ''}
              </span>
            </div>
            <label className="block space-y-0.5">
              <span className="text-[10px] text-slate-400">Trench Preset</span>
              <select
                aria-label="Trench preset"
                value={(preset as SiteTrenchPreset) ?? 'general'}
                onChange={(e) => {
                  const nextPreset = e.target.value as SiteTrenchPreset;
                  onUpdateEntities(ids, (ent) =>
                    ent.kind === 'siteLine' && ent.purpose === 'trench'
                      ? { ...ent, site: { version: 1, ...ent.site, preset: nextPreset } }
                      : ent
                  );
                }}
                className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
              >
                {(Object.entries(SITE_TRENCH_PRESET_LABELS) as [SiteTrenchPreset, { short: string }][]).map(
                  ([k, v]) => (
                    <option key={k} value={k}>
                      {v.short}
                    </option>
                  )
                )}
              </select>
            </label>
            <div className="space-y-1">
              <span className="text-[10px] text-slate-400">Trench Depth Mode</span>
              <div className="grid grid-cols-2 gap-1" role="group" aria-label="Trench depth mode">
                {(['uniform', 'sloped'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={trenchDepthMode === mode}
                    onClick={() => {
                      onUpdateEntities(ids, (ent) => {
                        if (ent.kind !== 'siteLine' || ent.purpose !== 'trench') return ent;
                        if (mode === 'sloped') {
                          return {
                            ...ent,
                            depthMode: 'sloped',
                            startDepthFt: ent.startDepthFt ?? ent.depthFt ?? null,
                            endDepthFt: ent.endDepthFt ?? ent.depthFt ?? null,
                          };
                        }
                        return {
                          ...ent,
                          depthMode: 'uniform',
                          depthFt: ent.depthFt ?? ent.startDepthFt ?? null,
                        };
                      });
                    }}
                    className={`rounded px-2 py-1 text-[11px] font-medium border transition-colors ${
                      trenchDepthMode === mode
                        ? 'bg-amber-600/30 border-amber-400 text-amber-200'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {mode === 'uniform' ? 'Uniform' : 'Sloped (Start → End)'}
                  </button>
                ))}
              </div>
            </div>

            {trenchDepthMode === 'sloped' ? (
              <div className="space-y-2">
                <SiteDimensionInput
                  label="Trench Width"
                  ariaLabel="Trench width"
                  valueFt={widthFt}
                  shallowSection={false}
                  metric={metric}
                  onChangeFt={(nextFt) =>
                    onUpdateEntities(ids, (ent) =>
                      ent.kind === 'siteLine' ? { ...ent, widthFt: nextFt } : ent
                    )
                  }
                />
                <div className="grid grid-cols-2 gap-2">
                  <SiteDimensionInput
                    label="Start Depth"
                    ariaLabel="Trench start depth"
                    valueFt={startDepthFt}
                    shallowSection={false}
                    metric={metric}
                    onChangeFt={(nextFt) =>
                      onUpdateEntities(ids, (ent) =>
                        ent.kind === 'siteLine' ? { ...ent, startDepthFt: nextFt } : ent
                      )
                    }
                  />
                  <SiteDimensionInput
                    label="End Depth"
                    ariaLabel="Trench end depth"
                    valueFt={endDepthFt}
                    shallowSection={false}
                    metric={metric}
                    onChangeFt={(nextFt) =>
                      onUpdateEntities(ids, (ent) =>
                        ent.kind === 'siteLine' ? { ...ent, endDepthFt: nextFt } : ent
                      )
                    }
                  />
                </div>
                <button
                  type="button"
                  aria-label="Swap trench start and end depths"
                  onClick={() =>
                    onUpdateEntities(ids, (ent) =>
                      ent.kind === 'siteLine' && ent.purpose === 'trench'
                        ? {
                            ...ent,
                            startDepthFt: ent.endDepthFt ?? null,
                            endDepthFt: ent.startDepthFt ?? null,
                          }
                        : ent
                    )
                  }
                  className="w-full flex items-center justify-center gap-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 py-1 text-[11px] font-medium text-slate-200"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  Swap Start ↔ End Depths
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <SiteDimensionInput
                  label="Trench Width"
                  ariaLabel="Trench width"
                  valueFt={widthFt}
                  shallowSection={false}
                  metric={metric}
                  onChangeFt={(nextFt) =>
                    onUpdateEntities(ids, (ent) =>
                      ent.kind === 'siteLine' ? { ...ent, widthFt: nextFt } : ent
                    )
                  }
                />
                <SiteDimensionInput
                  label="Trench Depth"
                  ariaLabel="Trench depth"
                  valueFt={depthFt}
                  shallowSection={false}
                  metric={metric}
                  onChangeFt={(nextFt) =>
                    onUpdateEntities(ids, (ent) =>
                      ent.kind === 'siteLine' ? { ...ent, depthFt: nextFt } : ent
                    )
                  }
                />
              </div>
            )}

            {/* Shared Utility Service Lines */}
            <div className="pt-2 border-t border-slate-800 space-y-2" aria-label="Shared utility services">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-teal-300">
                  Shared Utility Services
                </span>
                {enabledTrenchServices.length >= 2 && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-950/80 border border-teal-500/40 text-teal-300 font-semibold">
                    Shared Trench ({enabledTrenchServices.length})
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-400 leading-snug">
                Excavation (CY) is counted once per trench. Each checked service adds its pipe/conduit run (LF) along the trench centerline.
              </p>
              <div className="space-y-1.5">
                {SITE_UTILITY_SERVICE_TYPES.map((service: SiteUtilityServiceType) => {
                  const meta = SITE_UTILITY_SERVICE_LABELS[service];
                  const entry = primary.site?.sharedServices?.[service];
                  const checked = Boolean(entry?.enabled);
                  const currentMaterial = entry?.material ?? null;
                  const materialOptions = SITE_UTILITY_SERVICE_MATERIALS[service] as ReadonlyArray<{
                    value: SiteUtilityServiceMaterial;
                    label: string;
                  }>;

                  const toggleService = (nextEnabled: boolean) => {
                    onUpdateEntities(ids, (ent) => {
                      if (ent.kind !== 'siteLine' || ent.purpose !== 'trench') return ent;
                      const prevShared: SiteTrenchSharedServicesSpec = ent.site?.sharedServices ?? {};
                      const prevEntry = prevShared[service];
                      const nextMaterial =
                        prevEntry !== undefined
                          ? prevEntry.material
                          : DEFAULT_SITE_UTILITY_SERVICE_MATERIAL[service];
                      const nextShared: SiteTrenchSharedServicesSpec = {
                        ...prevShared,
                        [service]: {
                          enabled: nextEnabled,
                          material: nextMaterial,
                        },
                      };
                      return {
                        ...ent,
                        site: {
                          version: 1,
                          preset: (ent.site?.preset as SiteTrenchPreset | undefined) ?? 'general',
                          ...ent.site,
                          sharedServices: nextShared,
                        },
                      };
                    });
                  };

                  const changeMaterial = (rawValue: string) => {
                    const nextMaterial = (rawValue === '' ? null : rawValue) as SiteUtilityServiceMaterial | null;
                    onUpdateEntities(ids, (ent) => {
                      if (ent.kind !== 'siteLine' || ent.purpose !== 'trench') return ent;
                      const prevShared: SiteTrenchSharedServicesSpec = ent.site?.sharedServices ?? {};
                      const nextShared: SiteTrenchSharedServicesSpec = {
                        ...prevShared,
                        [service]: {
                          enabled: true,
                          material: nextMaterial,
                        },
                      };
                      return {
                        ...ent,
                        site: {
                          version: 1,
                          preset: (ent.site?.preset as SiteTrenchPreset | undefined) ?? 'general',
                          ...ent.site,
                          sharedServices: nextShared,
                        },
                      };
                    });
                  };

                  return (
                    <div
                      key={service}
                      className={`rounded-md border px-2 py-1.5 space-y-1.5 ${
                        checked
                          ? 'border-teal-700/60 bg-slate-900/80'
                          : 'border-slate-800 bg-slate-950/50'
                      }`}
                    >
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          aria-label={`Include ${meta.label}`}
                          checked={checked}
                          onChange={(e) => toggleService(e.target.checked)}
                          className="rounded border-slate-600 bg-slate-800 text-teal-500 cursor-pointer"
                        />
                        <span className="text-[11px] font-medium text-slate-200">{meta.label}</span>
                      </label>
                      {checked && (
                        <div className="space-y-1 pl-5">
                          <select
                            aria-label={meta.materialLabel}
                            value={currentMaterial ?? ''}
                            onChange={(e) => changeMaterial(e.target.value)}
                            className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-[11px] text-slate-100"
                          >
                            <option value="">Unspecified (Select material…)</option>
                            {materialOptions.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          {currentMaterial === null && (
                            <div className="text-[10px] text-amber-300">
                              Select material to quantify LF (not masked as 0).
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {isFill && (
          <>
            <label className="block space-y-0.5">
              <span className="text-[10px] text-slate-400">Fill Material</span>
              <select
                aria-label="Fill preset"
                value={(preset as SiteFillPreset) ?? 'native_backfill'}
                onChange={(e) => {
                  const nextPreset = e.target.value as SiteFillPreset;
                  onUpdateEntities(ids, (ent) =>
                    ent.kind === 'siteRegion' && ent.purpose === 'fill'
                      ? { ...ent, site: { version: 1, ...ent.site, preset: nextPreset } }
                      : ent
                  );
                }}
                className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
              >
                {(Object.entries(SITE_FILL_PRESET_LABELS) as [SiteFillPreset, string][]).map(
                  ([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  )
                )}
              </select>
            </label>
            <SiteDimensionInput
              label="Fill Depth"
              ariaLabel="Fill depth"
              valueFt={depthFt}
              shallowSection={false}
              metric={metric}
              onChangeFt={(nextFt) =>
                onUpdateEntities(ids, (ent) =>
                  ent.kind === 'siteRegion' ? { ...ent, depthFt: nextFt } : ent
                )
              }
            />
          </>
        )}

        {/* Scope Applicability */}
        <div className="pt-2 border-t border-slate-800 space-y-1.5">
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Scope Applicability</span>
            <select
              aria-label="Earthworks scope applicability"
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
              aria-label="Earthworks scope reason"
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
