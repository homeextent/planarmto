import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type {
  SiteDeckBeamPlacement,
  SiteDeckBeamSpec,
  SiteDeckFootingMode,
  SiteDeckFramingSpec,
  SiteDeckJoistOrientation,
  SiteDeckJoistSize,
  SiteDeckJoistSpacing,
  SiteDeckPostCountMode,
  SiteDeckPostSize,
  SiteDeckPreset,
  SiteEntity,
  SiteScopeApplicability,
} from '../../engine/measurements/measurementTypes';
import {
  DEFAULT_SITE_DECK_FRAMING,
  SITE_DECK_BEAM_PLACEMENT_LABELS,
  SITE_DECK_BEAM_SPEC_LABELS,
  SITE_DECK_FOOTING_MODE_LABELS,
  SITE_DECK_JOIST_ORIENTATION_LABELS,
  SITE_DECK_JOIST_SIZE_LABELS,
  SITE_DECK_POST_SIZE_LABELS,
  SITE_DECK_PRESET_LABELS,
  computeDeckFramingGeometry,
  type SiteDeckEdgePurpose,
} from '../../engine/measurements/site/siteMeasurements';
import {
  deckEdgePresetForPurpose,
  getDeckChildEdges,
  isSiteDeckChildEdge,
  siteEntityLabel,
} from '../../engine/measurements/site/siteController';
import { formatSiteFeetInches, formatSiteQuantity } from '../../engine/measurements/site/siteTakeoff';
import type { DimensionalJoistMaxStockFt } from '../../engine/measurements/joistSpanRules';
import { projectedArea } from '../../engine/measurements/roofMeasurements';
import { SiteDimensionInput } from './SiteDimensionInput';

type SiteDeckRegion = Extract<SiteEntity, { kind: 'siteRegion' }>;

interface SiteDeckCardProps {
  decks: readonly SiteDeckRegion[];
  allEntities: readonly SiteEntity[];
  metric: boolean;
  maxDimensionalJoistStockFt?: DimensionalJoistMaxStockFt;
  onUpdateEntities: (
    entityIds: string[],
    updater: (entity: SiteEntity) => SiteEntity
  ) => void;
  onUpdateDeckFraming: (
    deckIds: string[],
    patch: Partial<SiteDeckFramingSpec>
  ) => number;
  onMarkOpenAsRailing: (deckIds: string[]) => void;
  onIdentifyEdges?: (edgeIds: string[]) => void;
}

const EDGE_MODES: ReadonlyArray<{
  purpose: SiteDeckEdgePurpose;
  label: string;
  activeClass: string;
}> = [
  {
    purpose: 'open',
    label: 'Open',
    activeClass: 'bg-slate-600/60 border-slate-400 text-slate-100',
  },
  {
    purpose: 'railing',
    label: 'Railing',
    activeClass: 'bg-teal-600/35 border-teal-400 text-teal-200',
  },
  {
    purpose: 'ledger',
    label: 'Ledger',
    activeClass: 'bg-rose-600/35 border-rose-400 text-rose-200',
  },
];

const PIER_DIAMETER_PRESETS_IN = [8, 10, 12, 14, 16] as const;

export const SiteDeckCard: React.FC<SiteDeckCardProps> = ({
  decks,
  allEntities,
  metric,
  maxDimensionalJoistStockFt,
  onUpdateEntities,
  onUpdateDeckFraming,
  onMarkOpenAsRailing,
  onIdentifyEdges,
}) => {
  const identifyRef = useRef(onIdentifyEdges);
  identifyRef.current = onIdentifyEdges;

  const primaryDeck = decks[0];
  const primaryFraming = primaryDeck?.site?.deckFraming;
  const [postCountText, setPostCountText] = useState<string>(() =>
    primaryFraming?.postCountOverride != null ? String(primaryFraming.postCountOverride) : ''
  );
  const [postCountFocused, setPostCountFocused] = useState(false);
  const [guardrailNotice, setGuardrailNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!postCountFocused) {
      setPostCountText(
        primaryFraming?.postCountOverride != null ? String(primaryFraming.postCountOverride) : ''
      );
    }
  }, [primaryFraming?.postCountOverride, postCountFocused, primaryDeck?.id]);

  useEffect(() => {
    setGuardrailNotice(null);
    return () => {
      identifyRef.current?.([]);
    };
  }, [primaryDeck?.id]);

  useEffect(() => {
    if (!guardrailNotice) return;
    const timer = window.setTimeout(() => setGuardrailNotice(null), 6000);
    return () => window.clearTimeout(timer);
  }, [guardrailNotice]);

  const framingPreview = useMemo(() => {
    if (!primaryDeck || decks.length !== 1 || !primaryFraming?.includeFraming) return null;
    return computeDeckFramingGeometry(primaryDeck, allEntities, primaryFraming, {
      maxDimensionalJoistStockFt,
    });
  }, [primaryDeck, decks.length, allEntities, primaryFraming, maxDimensionalJoistStockFt]);

  if (decks.length === 0) return null;
  const primary = decks[0];
  const deckIds = decks.map((d) => d.id);
  const preset = (primary.site?.preset as SiteDeckPreset | undefined) ?? 'pressure_treated_wood';
  const framing = primary.site?.deckFraming;
  const includeFraming = Boolean(framing?.includeFraming);
  const activeFraming: SiteDeckFramingSpec = framing ?? DEFAULT_SITE_DECK_FRAMING;
  const heightAboveGroundFt = activeFraming.heightAboveGroundFt ?? null;
  const isPostHeightAuto = framing ? framing.postHeightAuto === true : true;
  const isBeamLinesAuto = framing ? framing.beamLineCountAuto !== false : true;
  const displayedBeamLines = framingPreview
    ? framingPreview.effectiveBeamLines
    : activeFraming.beamLineCount;
  const maxBeamLineOption = Math.max(4, displayedBeamLines);

  const updateFraming = (patch: Partial<SiteDeckFramingSpec>) => {
    const flippedCount = onUpdateDeckFraming(deckIds, patch);
    if (flippedCount > 0) {
      setGuardrailNotice('Guardrail threshold reached — open edges updated to railing');
    }
  };

  const childEdges = getDeckChildEdges(allEntities, primary.id);
  const allChildIds = allEntities
    .filter((e) => isSiteDeckChildEdge(e) && deckIds.includes(e.parentId))
    .map((e) => e.id);

  const ledgerCount = childEdges.filter((e) => e.purpose === 'ledger').length;
  const railingCount = childEdges.filter((e) => e.purpose === 'railing').length;
  const openCount = childEdges.filter((e) => e.purpose === 'open').length;

  const totalAreaSf = decks.reduce((sum, d) => sum + projectedArea(d.polygon), 0);
  const status = primary.scopeApplicability?.status ?? 'included';
  const statusReason =
    primary.scopeApplicability && 'reason' in primary.scopeApplicability
      ? primary.scopeApplicability.reason
      : '';

  const summaryBits: string[] = [formatSiteQuantity(totalAreaSf, 'SF', metric)];
  if (includeFraming) {
    summaryBits.push(
      `${SITE_DECK_JOIST_SIZE_LABELS[activeFraming.joistSize]} @ ${activeFraming.joistSpacingInches}" O.C.`
    );
  }
  if (decks.length === 1 && childEdges.length > 0) {
    summaryBits.push(`${ledgerCount}L · ${railingCount}R · ${openCount} Open`);
  }
  if (status !== 'included') {
    summaryBits.push(status === 'excluded' ? 'Excluded' : 'Pending');
  }

  return (
    <details
      aria-label="Site deck card"
      className="rounded-xl border border-slate-700 border-l-4 border-l-violet-400 bg-slate-950/60 overflow-hidden group"
      onToggle={(e) => {
        if (!(e.currentTarget as HTMLDetailsElement).open) {
          onIdentifyEdges?.([]);
        }
      }}
    >
      <summary className="px-3 py-2.5 cursor-pointer list-none flex items-center justify-between gap-2 hover:bg-slate-800/50 transition-colors">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100 truncate">
            {siteEntityLabel(primary)}
            {decks.length > 1 ? ` (${decks.length})` : ''}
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
          <span className="text-[10px] text-slate-400">Decking Surface</span>
          <select
            aria-label="Deck material preset"
            value={preset}
            onChange={(e) => {
              const nextPreset = e.target.value as SiteDeckPreset;
              onUpdateEntities(deckIds, (ent) =>
                ent.kind === 'siteRegion' && ent.purpose === 'deck'
                  ? { ...ent, site: { version: 1, ...ent.site, preset: nextPreset } }
                  : ent
              );
            }}
            className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
          >
            {(Object.entries(SITE_DECK_PRESET_LABELS) as [SiteDeckPreset, string][]).map(
              ([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              )
            )}
          </select>
        </label>

        {/* Synchronized Perimeter Edges */}
        {decks.length === 1 && childEdges.length > 0 && (
          <div
            aria-label="Deck perimeter edges"
            className="space-y-1.5 rounded-lg bg-slate-900/70 border border-slate-800 p-2"
            onMouseLeave={() => onIdentifyEdges?.([])}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                Perimeter Edges ({childEdges.length})
              </span>
              {openCount > 0 && (
                <button
                  type="button"
                  onClick={() => onMarkOpenAsRailing(deckIds)}
                  className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-teal-950/70 hover:bg-teal-900/80 text-teal-200 border border-teal-700/60"
                >
                  Set Open → Railing
                </button>
              )}
            </div>

            {ledgerCount === 0 && railingCount === 0 && (
              <div className="text-[10px] text-slate-400 leading-snug">
                All edges default to Open (no railing or ledger assumed). Hover an edge to highlight on canvas and classify below.
              </div>
            )}

            <div className="space-y-1.5">
              {childEdges.map((edge, i) => {
                const edgeNum = (edge.site?.deckEdgeIndex ?? i) + 1;
                const lenFt = Math.hypot(
                  edge.end.x - edge.start.x,
                  edge.end.y - edge.start.y
                );
                return (
                  <div
                    key={edge.id}
                    onMouseEnter={() => onIdentifyEdges?.([edge.id])}
                    onFocus={() => onIdentifyEdges?.([edge.id])}
                    className="rounded border border-slate-800 bg-slate-950/70 px-2 py-1.5 space-y-1 hover:border-sky-500/60 transition-colors"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-200">Edge {edgeNum}</span>
                      <span className="font-mono text-slate-400">
                        {formatSiteQuantity(lenFt, 'LF', metric)}
                      </span>
                    </div>
                    <div
                      className="grid grid-cols-3 gap-1"
                      role="group"
                      aria-label={`Deck edge ${edgeNum} classification`}
                    >
                      {EDGE_MODES.map((m) => {
                        const isActive = edge.purpose === m.purpose;
                        return (
                          <button
                            key={m.purpose}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() =>
                              onUpdateEntities([edge.id], (ent) =>
                                isSiteDeckChildEdge(ent)
                                  ? {
                                      ...ent,
                                      purpose: m.purpose,
                                      site: {
                                        version: 1,
                                        ...ent.site,
                                        preset: deckEdgePresetForPurpose(m.purpose),
                                      },
                                    }
                                  : ent
                              )
                            }
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium border transition-colors ${
                              isActive
                                ? m.activeClass
                                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Progressive-Disclosure Opt-In Structural Framing */}
        <div
          aria-label="Deck structural framing"
          className="space-y-2 rounded-lg bg-slate-900/70 border border-slate-800 p-2"
        >
          <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-100 cursor-pointer">
            <input
              type="checkbox"
              aria-label="Include deck structural framing"
              checked={includeFraming}
              onChange={(e) => {
                const enabled = e.target.checked;
                updateFraming({ includeFraming: enabled });
              }}
              className="rounded border-slate-600 bg-slate-800 text-amber-500"
            />
            <span>Include Structural Framing</span>
          </label>

          {!includeFraming ? (
            <div className="text-[10px] text-slate-400 leading-snug">
              Opt in to quantify PT joists, rim/band joists (deducting ledger edges), multi-ply beams, posts, and Sonotube piers.
            </div>
          ) : (
            <div className="space-y-2.5 pt-1 border-t border-slate-800/80">
              {/* Height Above Ground (drives Post Height auto-sync and one-shot >= 24" guardrail auto-flip) */}
              <div className="space-y-1.5">
                <SiteDimensionInput
                  label="Height Above Ground"
                  ariaLabel="Deck height above ground"
                  valueFt={heightAboveGroundFt}
                  shallowSection={false}
                  metric={metric}
                  labelAccessory={
                    !metric && heightAboveGroundFt !== null && Number.isFinite(heightAboveGroundFt) ? (
                      <span className="text-[10px] font-mono text-slate-400">
                        {formatSiteFeetInches(heightAboveGroundFt)}
                      </span>
                    ) : undefined
                  }
                  onChangeFt={(nextFt) => updateFraming({ heightAboveGroundFt: nextFt })}
                />
                {guardrailNotice && (
                  <div
                    role="status"
                    className="flex items-start justify-between gap-2 rounded border border-sky-700/60 bg-slate-950/90 px-2 py-1.5 text-[10px] text-sky-200 leading-snug"
                  >
                    <span>{guardrailNotice}</span>
                    <button
                      type="button"
                      aria-label="Dismiss guardrail status note"
                      onClick={() => setGuardrailNotice(null)}
                      className="text-slate-400 hover:text-slate-200 shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              {/* Joist Member & Spacing (FloorPlatformCard ergonomics) */}
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-0.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Joist Size
                  </span>
                  <select
                    aria-label="Deck joist size"
                    value={activeFraming.joistSize}
                    onChange={(e) =>
                      updateFraming({ joistSize: e.target.value as SiteDeckJoistSize })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                  >
                    {(Object.entries(SITE_DECK_JOIST_SIZE_LABELS) as [SiteDeckJoistSize, string][]).map(
                      ([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      )
                    )}
                  </select>
                </label>

                <label className="block space-y-0.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Spacing
                  </span>
                  <select
                    aria-label="Deck joist spacing"
                    value={activeFraming.joistSpacingInches}
                    onChange={(e) =>
                      updateFraming({
                        joistSpacingInches: Number(e.target.value) as SiteDeckJoistSpacing,
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                  >
                    <option value={12}>12&quot; O.C.</option>
                    <option value={16}>16&quot; O.C.</option>
                    <option value={24}>24&quot; O.C.</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-0.5">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  Joist Orientation
                </span>
                <select
                  aria-label="Deck joist orientation"
                  value={activeFraming.joistOrientation}
                  onChange={(e) =>
                    updateFraming({
                      joistOrientation: e.target.value as SiteDeckJoistOrientation,
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                >
                  {(
                    Object.entries(SITE_DECK_JOIST_ORIENTATION_LABELS) as [
                      SiteDeckJoistOrientation,
                      string,
                    ][]
                  ).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>

              {/* Support Beam Spec, Placement & Lines */}
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-0.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Support Beam
                  </span>
                  <select
                    aria-label="Deck beam specification"
                    value={activeFraming.beamSpec}
                    onChange={(e) =>
                      updateFraming({ beamSpec: e.target.value as SiteDeckBeamSpec })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                  >
                    {(Object.entries(SITE_DECK_BEAM_SPEC_LABELS) as [SiteDeckBeamSpec, string][]).map(
                      ([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      )
                    )}
                  </select>
                </label>

                <label className="block space-y-0.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Placement
                  </span>
                  <select
                    aria-label="Deck beam placement"
                    value={activeFraming.beamPlacement}
                    onChange={(e) =>
                      updateFraming({
                        beamPlacement: e.target.value as SiteDeckBeamPlacement,
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                  >
                    {(
                      Object.entries(SITE_DECK_BEAM_PLACEMENT_LABELS) as [
                        SiteDeckBeamPlacement,
                        string,
                      ][]
                    ).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase font-bold text-slate-400">
                    Beam Run Lines
                  </span>
                  {isBeamLinesAuto ? (
                    <span
                      title="Auto-calculated from OBC Part 9 deck joist span limits"
                      className="text-[9px] font-medium px-1 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300"
                    >
                      Auto
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => updateFraming({ beamLineCountAuto: true })}
                      className="text-[9px] font-medium text-sky-300 hover:text-sky-200 underline underline-offset-2"
                    >
                      Reset to auto
                    </button>
                  )}
                </div>
                <select
                  aria-label="Deck beam line count"
                  value={displayedBeamLines}
                  onChange={(e) =>
                    updateFraming({
                      beamLineCount: Math.max(1, Number(e.target.value)),
                      beamLineCountAuto: false,
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                >
                  {Array.from({ length: maxBeamLineOption }, (_, idx) => idx + 1).map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? '1 Beam Line' : `${n} Beam Lines`}
                    </option>
                  ))}
                </select>
              </div>

              {framingPreview?.obcAdvisory && (
                <div
                  role="alert"
                  className="text-[10px] text-amber-300/95 bg-amber-950/35 border border-amber-500/35 rounded px-2 py-1 leading-snug"
                >
                  {framingPreview.obcAdvisory}
                </div>
              )}

              {decks.length === 1 && ledgerCount === 0 && displayedBeamLines === 1 && (
                <div className="text-[10px] text-amber-300/90 bg-amber-950/30 border border-amber-500/30 rounded px-2 py-1 leading-snug">
                  Freestanding deck (no ledger edge): consider 2 beam lines if both ends bear on posts.
                </div>
              )}

              {/* Support Posts */}
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-0.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Post Size
                  </span>
                  <select
                    aria-label="Deck post size"
                    value={activeFraming.postSize}
                    onChange={(e) =>
                      updateFraming({ postSize: e.target.value as SiteDeckPostSize })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                  >
                    {(Object.entries(SITE_DECK_POST_SIZE_LABELS) as [SiteDeckPostSize, string][]).map(
                      ([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      )
                    )}
                  </select>
                </label>

                <SiteDimensionInput
                  label="Post Height"
                  ariaLabel="Deck post height"
                  valueFt={activeFraming.postHeightFt}
                  shallowSection={false}
                  metric={metric}
                  labelAccessory={
                    isPostHeightAuto ? (
                      <span
                        title="Auto-synced from deck height above ground"
                        className="text-[9px] font-medium px-1 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300"
                      >
                        Auto
                      </span>
                    ) : heightAboveGroundFt !== null ? (
                      <button
                        type="button"
                        onClick={() => updateFraming({ postHeightAuto: true })}
                        className="text-[9px] font-medium text-sky-300 hover:text-sky-200 underline underline-offset-2"
                      >
                        Reset to auto
                      </button>
                    ) : (
                      <span className="text-[9px] text-slate-500">Manual</span>
                    )
                  }
                  onChangeFt={(nextFt) => updateFraming({ postHeightFt: nextFt })}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-0.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Post Layout
                  </span>
                  <select
                    aria-label="Deck post layout mode"
                    value={activeFraming.postCountMode}
                    onChange={(e) => {
                      const mode = e.target.value as SiteDeckPostCountMode;
                      updateFraming({
                        postCountMode: mode,
                        ...(mode === 'explicit' && activeFraming.postCountOverride === null
                          ? { postCountOverride: framingPreview?.postCount ?? 4 }
                          : {}),
                      });
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                  >
                    <option value="spacing">By Max Spacing</option>
                    <option value="explicit">Explicit Count</option>
                  </select>
                </label>

                {activeFraming.postCountMode === 'spacing' ? (
                  <SiteDimensionInput
                    label="Post Spacing"
                    ariaLabel="Deck post spacing"
                    valueFt={activeFraming.postSpacingFt}
                    shallowSection={false}
                    metric={metric}
                    onChangeFt={(nextFt) => updateFraming({ postSpacingFt: nextFt })}
                  />
                ) : (
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-slate-400">Post Count (EA)</span>
                    <input
                      type="number"
                      aria-label="Deck post count"
                      min={1}
                      step={1}
                      placeholder="Unspecified"
                      value={postCountText}
                      onFocus={() => setPostCountFocused(true)}
                      onBlur={() => {
                        setPostCountFocused(false);
                        setPostCountText(
                          activeFraming.postCountOverride != null
                            ? String(activeFraming.postCountOverride)
                            : ''
                        );
                      }}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setPostCountText(raw);
                        if (raw.trim() === '') {
                          updateFraming({ postCountOverride: null });
                          return;
                        }
                        const parsed = Number(raw);
                        if (Number.isInteger(parsed) && parsed >= 1) {
                          updateFraming({ postCountOverride: parsed });
                        }
                      }}
                      className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500"
                    />
                  </label>
                )}
              </div>

              {/* Footings / Piers Mode */}
              <div className="space-y-2 pt-1.5 border-t border-slate-800/80">
                <label className="block space-y-0.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Footings / Piers
                  </span>
                  <select
                    aria-label="Deck footing and pier mode"
                    value={activeFraming.footingMode}
                    onChange={(e) =>
                      updateFraming({
                        footingMode: e.target.value as SiteDeckFootingMode,
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                  >
                    {(
                      Object.entries(SITE_DECK_FOOTING_MODE_LABELS) as [
                        SiteDeckFootingMode,
                        string,
                      ][]
                    ).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>

                {activeFraming.footingMode === 'concrete_sonotube' && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-slate-400">
                        Pier Diameter ({metric ? 'mm' : 'in'})
                      </span>
                      <select
                        aria-label="Deck pier diameter"
                        value={
                          activeFraming.pierDiameterIn !== null
                            ? String(activeFraming.pierDiameterIn)
                            : ''
                        }
                        onChange={(e) => {
                          const raw = e.target.value;
                          updateFraming({
                            pierDiameterIn: raw === '' ? null : Number(raw),
                          });
                        }}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                      >
                        <option value="">Unspecified</option>
                        {PIER_DIAMETER_PRESETS_IN.map((inVal) => (
                          <option key={inVal} value={String(inVal)}>
                            {metric
                              ? `${Math.round(inVal * 25.4)} mm (${inVal}")`
                              : `${inVal}" Ø`}
                          </option>
                        ))}
                      </select>
                    </label>

                    <SiteDimensionInput
                      label="Pier Depth"
                      ariaLabel="Deck pier depth"
                      valueFt={activeFraming.pierDepthFt}
                      shallowSection={false}
                      metric={metric}
                      onChangeFt={(nextFt) => updateFraming({ pierDepthFt: nextFt })}
                    />
                  </div>
                )}

                {activeFraming.footingMode === 'foundation_helical' && (
                  <div
                    role="note"
                    className="text-[10px] text-sky-200/90 bg-sky-950/35 border border-sky-500/30 rounded px-2 py-1.5 leading-snug"
                  >
                    Coordinated with Foundation workspace (<code className="font-mono">foundationPier</code>). Zero pier or concrete rows are emitted in Site to prevent double-counting.
                    {framingPreview?.postCount !== null && framingPreview?.postCount !== undefined && (
                      <span className="block font-mono text-sky-300 mt-0.5">
                        Estimated support points: {framingPreview.postCount} EA
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Compact Live Framing Summary */}
              {framingPreview && (
                <div
                  data-testid="deck-framing-summary"
                  className="rounded-lg border border-slate-800 bg-slate-950/75 p-2 space-y-0.5 text-[10px] font-mono text-slate-300"
                >
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Joists ({framingPreview.orientationSummary})</span>
                    <span className="text-amber-300">
                      {framingPreview.joistCount} EA ({framingPreview.stockLengthFt}&apos; stock
                      {framingPreview.piecesPerRun > 1 ? ` · ${framingPreview.bays} bays` : ''})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Rim/Band · Ledger</span>
                    <span>
                      {formatSiteQuantity(framingPreview.rimBandLf, 'LF', metric)} ·{' '}
                      {formatSiteQuantity(framingPreview.ledgerLf, 'LF', metric)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Beam (Ply LF) · Posts</span>
                    <span>
                      {formatSiteQuantity(framingPreview.beamPlyLf, 'LF', metric)} ·{' '}
                      {framingPreview.postCount !== null && !framingPreview.postHeightMissingReason
                        ? `${framingPreview.postCount} EA`
                        : 'Unquantified'}
                    </span>
                  </div>
                  {activeFraming.footingMode === 'concrete_sonotube' && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Sonotube Piers</span>
                      <span
                        className={
                          framingPreview.pierConcreteCy !== null ? 'text-emerald-300' : 'text-amber-300'
                        }
                      >
                        {framingPreview.pierCount !== null && framingPreview.pierConcreteCy !== null
                          ? `${framingPreview.pierCount} EA · ${formatSiteQuantity(framingPreview.pierConcreteCy, 'CY', metric)}`
                          : 'Unquantified'}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="text-[10px] text-slate-500 leading-snug">
          Note: Helical piers belong to Foundation scope; stair flights are tracked separately.
        </div>

        {/* Scope Applicability (syncs parent Deck + child edges atomically) */}
        <div className="pt-2 border-t border-slate-800 space-y-1.5">
          <label className="block space-y-0.5">
            <span className="text-[10px] text-slate-400">Scope Applicability</span>
            <select
              aria-label="Deck scope applicability"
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
                onUpdateEntities([...deckIds, ...allChildIds], (ent) => ({
                  ...ent,
                  scopeApplicability: nextScope,
                }));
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
              aria-label="Deck scope reason"
              value={statusReason}
              placeholder="Reason required..."
              onChange={(e) => {
                const reason = e.target.value;
                if (!reason.trim()) return;
                onUpdateEntities([...deckIds, ...allChildIds], (ent) => ({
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
