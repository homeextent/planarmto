import React, { useMemo, useState } from 'react';
import {
  DEFAULT_EXTERIOR_ENVELOPE,
  type CadWall,
  type ExteriorCladdingMaterial,
  type ExteriorSheathingMaterial,
  type ExteriorWrbMode,
  type FloorJoistSpacing,
  type FloorPlatformBearingBeamPlacement,
  type FloorPlatformBearingBeamSpec,
  type FloorPlatformSpec,
  type FloorPlatformSystem,
  type FloorRimEnvelopeOverride,
  type FloorSubfloorMaterial,
} from '../../types';
import type { FloorExteriorShell } from '../../engine/measurements/floorShell';
import {
  FLOOR_PLATFORM_BEARING_BEAM_DEFS,
  computeFloorPlatformFraming,
} from '../../engine/measurements/floor/platformMeasurements';
import type { DimensionalJoistMaxStockFt } from '../../engine/measurements/joistSpanRules';
import {
  ENGINEERED_FRAMING_DEPTH_PRESETS,
  EXTERIOR_CLADDING_LABELS,
  EXTERIOR_SHEATHING_LABELS,
  getWallExteriorEnvelopeSpec,
  resolveExteriorEnvelope,
  resolvePlatformFramingDepth,
  resolveRimBandHeight,
} from '../../engine/measurements/floor/exteriorEnvelope';

const PLATFORM_LABELS: Record<FloorPlatformSystem, string> = {
  '2x10_spf': '2x10 SPF (Default)',
  '2x12_spf': '2x12 SPF',
  i_joist: 'Engineered I-Joist',
  floor_truss: 'Floor Truss',
  slab_on_grade: 'Slab-on-Grade (Foundation-owned)',
};

const SUBFLOOR_LABELS: Record<FloorSubfloorMaterial, string> = {
  osb_34_tg: '3/4" T&G OSB (Default)',
  osb_58_tg: '5/8" T&G OSB',
  plywood_34_tg: '3/4" T&G Plywood',
  plywood_58_tg: '5/8" T&G Plywood',
};

const PRESET_DEPTH_VALUES = new Set<number>(ENGINEERED_FRAMING_DEPTH_PRESETS.map((p) => p.inches));

interface FloorPlatformCardProps {
  activeShell: FloorExteriorShell | null;
  selectableShells: FloorExteriorShell[];
  multiShellSelectionCount: number;
  platform: FloorPlatformSpec;
  walls?: CadWall[];
  metric: boolean;
  maxDimensionalJoistStockFt?: DimensionalJoistMaxStockFt;
  defaultOpen?: boolean;
  onSelectTargetShell?: (shellId: string) => void;
  onUpdatePlatform: (patch: Partial<FloorPlatformSpec>) => void;
  onRenameAssembly?: (name: string) => void;
}

const fmtArea = (sf: number, metric: boolean) =>
  metric ? `${(sf * 0.092903).toFixed(2)} m²` : `${sf.toFixed(2)} SF`;

const fmtLen = (feet: number, metric: boolean) =>
  metric ? `${(feet * 0.3048).toFixed(2)} m` : `${feet.toFixed(2)} LF`;

function summarizeUniqueSpecs(values: string[], fallback: string): string {
  const unique = Array.from(new Set(values.filter(Boolean)));
  if (unique.length === 0) return fallback;
  if (unique.length === 1) return unique[0];
  return `Mixed (${unique.length})`;
}

export const FloorPlatformCard: React.FC<FloorPlatformCardProps> = ({
  activeShell,
  selectableShells,
  multiShellSelectionCount,
  platform,
  walls = [],
  metric,
  maxDimensionalJoistStockFt,
  defaultOpen = false,
  onSelectTargetShell,
  onUpdatePlatform,
  onRenameAssembly,
}) => {
  const [customDepthOpen, setCustomDepthOpen] = useState(false);
  const [showManualBearingControls, setShowManualBearingControls] = useState(false);

  const roomCount = activeShell?.roomIds.length ?? 0;
  const roomBadge =
    activeShell && activeShell.status === 'closed'
      ? `${activeShell.label} · ${roomCount} ${roomCount === 1 ? 'space' : 'rooms'}`
      : 'Default Platform';

  const isEngineered = platform.system === 'i_joist' || platform.system === 'floor_truss';
  const isDimensional = platform.system === '2x10_spf' || platform.system === '2x12_spf';
  const framingDepth = resolvePlatformFramingDepth(platform);
  const rimBandHeight = resolveRimBandHeight(platform);
  const rimOverride = platform.rimEnvelope ?? {};

  const framingPreview = useMemo(() => {
    if (
      !activeShell ||
      activeShell.status !== 'closed' ||
      activeShell.exteriorFacePolygon.length < 3 ||
      platform.system === 'slab_on_grade'
    ) {
      return null;
    }
    return computeFloorPlatformFraming(activeShell, platform, { maxDimensionalJoistStockFt });
  }, [activeShell, platform, maxDimensionalJoistStockFt]);

  const depthVal = platform.framingDepthInches;
  const isPresetDepth = typeof depthVal === 'number' && PRESET_DEPTH_VALUES.has(depthVal);
  const showCustomDepthInput = customDepthOpen || (typeof depthVal === 'number' && !isPresetDepth);
  const depthSelectValue = showCustomDepthInput
    ? '__custom__'
    : typeof depthVal === 'number'
    ? String(depthVal)
    : '';

  const updateRimEnvelope = (patch: Partial<FloorRimEnvelopeOverride>) => {
    const merged: FloorRimEnvelopeOverride = { ...rimOverride, ...patch };
    const hasAny = Object.values(merged).some((v) => v !== undefined && v !== false && v !== '');
    onUpdatePlatform({ rimEnvelope: hasAny ? merged : undefined });
  };

  const inheritedSummary = useMemo(() => {
    const wallMap = new Map<string, CadWall>();
    walls.forEach((w) => wallMap.set(w.id, w));
    const targetWallIds: string[] =
      activeShell && activeShell.status === 'closed' && activeShell.wallIds.length > 0
        ? Array.from(new Set<string>(activeShell.wallIds))
        : [];
    const resolvedList =
      targetWallIds.length > 0
        ? targetWallIds.map((wid) => {
            const w = wallMap.get(wid);
            return resolveExteriorEnvelope(
              w ? getWallExteriorEnvelopeSpec(w) : DEFAULT_EXTERIOR_ENVELOPE,
              platform.rimEnvelope
            );
          })
        : [resolveExteriorEnvelope(DEFAULT_EXTERIOR_ENVELOPE, platform.rimEnvelope)];

    const sheathingSummary = summarizeUniqueSpecs(
      resolvedList.map((r) =>
        r.sheathing.status === 'measured'
          ? r.sheathing.specification
          : r.sheathing.status === 'excluded'
          ? 'Sheathing Excluded'
          : 'Unresolved'
      ),
      '7/16" OSB'
    );
    const wrbSummary = summarizeUniqueSpecs(
      resolvedList.map((r) =>
        r.wrb.status === 'measured'
          ? 'Housewrap'
          : r.wrb.status === 'integrated'
          ? 'Integrated WRB'
          : r.wrb.status === 'excluded'
          ? 'WRB Excluded'
          : 'Unresolved WRB'
      ),
      'Housewrap'
    );
    const claddingSummary = summarizeUniqueSpecs(
      resolvedList.map((r) =>
        r.cladding.status === 'measured'
          ? r.cladding.specification
          : r.cladding.status === 'excluded'
          ? 'Cladding Excluded'
          : 'Unresolved'
      ),
      'Vinyl Horizontal / Lap Siding'
    );
    return `${sheathingSummary} · ${wrbSummary} · ${claddingSummary}`;
  }, [activeShell, walls, platform.rimEnvelope]);

  const rimBandCoverageSf =
    activeShell &&
    activeShell.status === 'closed' &&
    rimBandHeight.status === 'confirmed' &&
    activeShell.exteriorPerimeterLf > 0
      ? activeShell.exteriorPerimeterLf * rimBandHeight.heightFt
      : null;

  return (
    <details
      open={defaultOpen}
      className="rounded-xl border border-slate-700 border-l-4 border-l-amber-400 bg-slate-900/70"
    >
      <summary className="cursor-pointer p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-slate-100">Floor Platform</span>
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 truncate max-w-[175px]">
            {multiShellSelectionCount >= 2 ? `${multiShellSelectionCount} assemblies selected` : roomBadge}
          </span>
        </div>
        <div className="text-[11px] text-slate-400 mt-0.5">
          {multiShellSelectionCount >= 2
            ? 'Choose an assembly below to edit its platform specification.'
            : platform.system === 'slab_on_grade'
            ? 'Slab-on-Grade (Foundation-owned — Joists & Rim Band Excluded)'
            : `${PLATFORM_LABELS[platform.system]}${
                framingDepth.status === 'confirmed' ? ` (${framingDepth.depthLabel})` : ' (Depth Required)'
              } @ ${platform.joistSpacingInches ?? 16}" O.C. · ${SUBFLOOR_LABELS[platform.subfloor ?? 'osb_34_tg']}`}
        </div>
      </summary>

      <div className="px-2.5 pb-3 space-y-2.5 border-t border-slate-800 pt-2.5">
        {multiShellSelectionCount >= 2 && selectableShells.length >= 2 && onSelectTargetShell && (
          <div className="space-y-1.5">
            <p className="text-[11px] text-amber-200/90 bg-amber-950/30 border border-amber-500/30 rounded-lg p-2">
              {multiShellSelectionCount} independent assemblies are selected. Pick the target assembly to edit:
            </p>
            <select
              aria-label="Target floor assembly"
              value={activeShell?.id ?? ''}
              onChange={(e) => onSelectTargetShell(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              {selectableShells.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} ({fmtArea(s.grossFootprintAreaSf, metric)})
                </option>
              ))}
            </select>
          </div>
        )}

        {activeShell && activeShell.status === 'closed' && onRenameAssembly && (
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Assembly Name
            </label>
            <input
              type="text"
              aria-label="Assembly name"
              value={activeShell.label}
              onChange={(e) => onRenameAssembly(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
            />
          </div>
        )}

        <div>
          <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
            Framing System
          </label>
          <select
            aria-label="Framing system"
            value={platform.system}
            onChange={(e) => {
              const nextSystem = e.target.value as FloorPlatformSystem;
              setCustomDepthOpen(false);
              onUpdatePlatform({
                system: nextSystem,
                ...(nextSystem === '2x10_spf' || nextSystem === '2x12_spf' || nextSystem === 'slab_on_grade'
                  ? {
                      framingDepthInches: undefined,
                      engineeredMemberLengthFt: undefined,
                      engineeredConfirmedPieceCount: undefined,
                    }
                  : {}),
              });
            }}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
          >
            <option value="2x10_spf">2x10 SPF (Default · 9-1/4&quot;)</option>
            <option value="2x12_spf">2x12 SPF (11-1/4&quot;)</option>
            <option value="i_joist">Engineered I-Joist</option>
            <option value="floor_truss">Floor Truss</option>
            <option value="slab_on_grade">Slab-on-Grade (Foundation-owned)</option>
          </select>
        </div>

        {isEngineered && (
          <div className="space-y-1.5">
            <label className="text-[10px] uppercase font-bold text-slate-400 block">
              Confirmed Framing Depth
            </label>
            <select
              aria-label="Framing depth"
              value={depthSelectValue}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '') {
                  setCustomDepthOpen(false);
                  onUpdatePlatform({ framingDepthInches: undefined });
                  return;
                }
                if (val === '__custom__') {
                  setCustomDepthOpen(true);
                  return;
                }
                const parsed = parseFloat(val);
                if (Number.isFinite(parsed) && parsed > 0) {
                  setCustomDepthOpen(false);
                  onUpdatePlatform({ framingDepthInches: parsed });
                }
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              <option value="">Select depth (required for rim envelope)</option>
              {ENGINEERED_FRAMING_DEPTH_PRESETS.map((preset) => (
                <option key={preset.inches} value={String(preset.inches)}>
                  {preset.label}
                </option>
              ))}
              <option value="__custom__">Custom depth...</option>
            </select>
            {showCustomDepthInput && (
              <input
                type="number"
                aria-label="Custom framing depth"
                step="0.125"
                min="3.5"
                max="48"
                placeholder="Depth in inches (e.g. 11.875)"
                value={typeof depthVal === 'number' ? depthVal : ''}
                onChange={(e) => {
                  const parsed = parseFloat(e.target.value);
                  if (!Number.isFinite(parsed) || parsed <= 0) {
                    onUpdatePlatform({ framingDepthInches: undefined });
                    return;
                  }
                  onUpdatePlatform({ framingDepthInches: parsed });
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
              />
            )}
          </div>
        )}

        {platform.system === 'slab_on_grade' ? (
          <p className="text-[11px] text-amber-300/90 bg-amber-950/30 border border-amber-500/30 rounded-lg p-2">
            Wood floor joists, subfloor, and rim-band exterior envelope are automatically excluded for Slab-on-Grade; slab concrete is owned by the Foundation workspace.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Spacing
                </label>
                <select
                  aria-label="Joist spacing"
                  value={platform.joistSpacingInches ?? 16}
                  onChange={(e) =>
                    onUpdatePlatform({ joistSpacingInches: Number(e.target.value) as FloorJoistSpacing })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                >
                  <option value={12}>12&quot; O.C.</option>
                  <option value={16}>16&quot; O.C.</option>
                  <option value={19.2}>19.2&quot; O.C.</option>
                  <option value={24}>24&quot; O.C.</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Subfloor
                </label>
                <select
                  aria-label="Subfloor material"
                  value={platform.subfloor ?? 'osb_34_tg'}
                  onChange={(e) =>
                    onUpdatePlatform({ subfloor: e.target.value as FloorSubfloorMaterial })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                >
                  <option value="osb_34_tg">3/4&quot; T&amp;G OSB (Default)</option>
                  <option value="osb_58_tg">5/8&quot; T&amp;G OSB</option>
                  <option value="plywood_34_tg">3/4&quot; T&amp;G Plywood</option>
                  <option value="plywood_58_tg">5/8&quot; T&amp;G Plywood</option>
                </select>
              </div>
            </div>

            {/* Intermediate Bearing Lines & Support Beam (Dimensional Systems Only) */}
            {isDimensional && framingPreview && (
              <div
                data-testid="floor-bearing-controls"
                className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 space-y-2 text-[11px]"
              >
                {framingPreview.effectiveInteriorBeams > 0 ||
                !framingPreview.bearingLinesAuto ||
                showManualBearingControls ? (
                  <>
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="text-[10px] uppercase font-bold text-slate-400">
                          Intermediate Bearing Lines
                        </label>
                        {framingPreview.bearingLinesAuto ? (
                          <span
                            title="Auto-calculated from OBC Part 9 dimensional joist span limits"
                            className="text-[9px] font-medium px-1 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300"
                          >
                            Auto
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdatePlatform({
                                bearingLinesAuto: true,
                                intermediateBearingLines: undefined,
                              })
                            }
                            className="text-[9px] font-medium text-sky-300 hover:text-sky-200 underline underline-offset-2"
                          >
                            Reset to auto
                          </button>
                        )}
                      </div>
                      <select
                        aria-label="Intermediate bearing lines"
                        value={framingPreview.effectiveInteriorBeams}
                        onChange={(e) =>
                          onUpdatePlatform({
                            bearingLinesAuto: false,
                            intermediateBearingLines: Math.max(0, Math.min(6, Number(e.target.value))),
                          })
                        }
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                      >
                        {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                          <option key={n} value={n}>
                            {n === 0
                              ? '0 Bearing Lines (Single Span)'
                              : `${n} Bearing ${n === 1 ? 'Line' : 'Lines'} (${n + 1} Bays)`}
                          </option>
                        ))}
                      </select>
                    </div>

                    {framingPreview.effectiveInteriorBeams > 0 && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                            Support Beam
                          </label>
                          <select
                            aria-label="Platform support beam"
                            value={framingPreview.bearingBeamSpec}
                            onChange={(e) =>
                              onUpdatePlatform({
                                bearingBeamSpec: e.target.value as FloorPlatformBearingBeamSpec,
                              })
                            }
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                          >
                            {(
                              Object.entries(FLOOR_PLATFORM_BEARING_BEAM_DEFS) as [
                                FloorPlatformBearingBeamSpec,
                                (typeof FLOOR_PLATFORM_BEARING_BEAM_DEFS)[FloorPlatformBearingBeamSpec],
                              ][]
                            ).map(([k, def]) => (
                              <option key={k} value={k}>
                                {def.uiLabel}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                            Beam Placement
                          </label>
                          <select
                            aria-label="Platform beam placement"
                            value={framingPreview.bearingBeamPlacement}
                            onChange={(e) =>
                              onUpdatePlatform({
                                bearingBeamPlacement: e.target
                                  .value as FloorPlatformBearingBeamPlacement,
                              })
                            }
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                          >
                            <option value="drop">Drop Beam (+1&apos; lap)</option>
                            <option value="flush">Flush Beam (0&apos; lap)</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {framingPreview.obcAdvisory && (
                      <div
                        role="alert"
                        className="text-[10px] text-amber-300/95 bg-amber-950/35 border border-amber-500/35 rounded px-2 py-1 leading-snug"
                      >
                        {framingPreview.obcAdvisory}
                      </div>
                    )}

                    <div className="text-[10px] font-mono text-slate-300 space-y-0.5 pt-1 border-t border-slate-800/80">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">
                          Joists ({framingPreview.bays} {framingPreview.bays === 1 ? 'bay' : 'bays'} · {fmtLen(framingPreview.baySpanFt, metric)})
                        </span>
                        <span className="text-amber-300">
                          {framingPreview.totalPieceCount} EA ({framingPreview.stockLengthFt}&apos; stock)
                        </span>
                      </div>
                      {framingPreview.effectiveInteriorBeams > 0 &&
                        framingPreview.bearingBeamSpec !== 'none' && (
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-400">Support Beam (Ply LF)</span>
                            <span className="text-sky-300">
                              {fmtLen(framingPreview.beamPlyLf, metric)}
                            </span>
                          </div>
                        )}
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="text-slate-400 font-mono">
                      Single span ({fmtLen(framingPreview.shortSpan, metric)}) · {framingPreview.totalPieceCount} EA ({framingPreview.stockLengthFt}&apos; stock)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowManualBearingControls(true)}
                      className="text-sky-300 hover:text-sky-200 underline underline-offset-2 shrink-0"
                    >
                      Bearing lines
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Engineered Floor Systems Summary & Optional Shop-Drawing Layout (i_joist / floor_truss) */}
            {isEngineered && framingPreview && (
              <div
                data-testid="floor-engineered-summary"
                className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 space-y-2 text-[11px]"
              >
                <div className="text-[10px] font-mono text-slate-300 space-y-0.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">
                      Total Framing ({fmtLen(framingPreview.shortSpan, metric)} span @ {framingPreview.spacingInches}&quot; O.C.)
                    </span>
                    <span className="text-sky-300 font-semibold">
                      {fmtLen(framingPreview.totalJoistLf, metric)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Geometric Runs (non-additive ref)</span>
                    <span className="text-amber-300">
                      {framingPreview.joistRunCount} EA
                    </span>
                  </div>
                  {framingPreview.engineeredMemberLengthFt !== null &&
                    framingPreview.engineeredEquivalentPieceCount !== null && (
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">
                          Equivalent Pieces (ceil(LF / {metric ? `${(framingPreview.engineeredMemberLengthFt * 0.3048).toFixed(2)} m` : `${parseFloat(framingPreview.engineeredMemberLengthFt.toFixed(2))}'`}))
                        </span>
                        <span className="text-amber-200">
                          {framingPreview.engineeredEquivalentPieceCount} EA (ref)
                        </span>
                      </div>
                    )}
                  {framingPreview.engineeredMemberLengthFt !== null &&
                    framingPreview.engineeredConfirmedPieceCount !== null && (
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">Confirmed Shop-Drawing Schedule</span>
                        <span className="text-emerald-300">
                          {framingPreview.engineeredConfirmedPieceCount} EA @{' '}
                          {metric
                            ? `${(framingPreview.engineeredMemberLengthFt * 0.3048).toFixed(2)} m`
                            : `${parseFloat(framingPreview.engineeredMemberLengthFt.toFixed(2))}'`}
                        </span>
                      </div>
                    )}
                </div>

                <details
                  open={platform.engineeredMemberLengthFt !== undefined}
                  className="rounded-md border border-slate-800/90 bg-slate-900/40"
                >
                  <summary className="cursor-pointer px-2 py-1.5 text-[11px] font-semibold text-slate-300 hover:text-white">
                    Have engineered floor layout / quote?
                  </summary>
                  <div className="px-2 pb-2 pt-1.5 space-y-2 border-t border-slate-800/80">
                    <p className="text-[10px] text-slate-400 leading-snug">
                      Optional shop-drawing reference. Primary takeoff and pricing stay in total LF (never invents bearing walls or double-counts).
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                          Member Length ({metric ? 'm' : 'ft'})
                        </label>
                        <input
                          type="number"
                          aria-label="Engineered member length"
                          step={metric ? '0.1' : '0.5'}
                          min={metric ? '0.5' : '1'}
                          max={metric ? '36.5' : '120'}
                          placeholder={metric ? 'e.g. 6.10' : 'e.g. 20'}
                          value={
                            typeof platform.engineeredMemberLengthFt === 'number'
                              ? metric
                                ? Number((platform.engineeredMemberLengthFt * 0.3048).toFixed(3))
                                : platform.engineeredMemberLengthFt
                              : ''
                          }
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            if (!raw) {
                              onUpdatePlatform({
                                engineeredMemberLengthFt: undefined,
                                engineeredConfirmedPieceCount: undefined,
                              });
                              return;
                            }
                            const parsed = parseFloat(raw);
                            if (!Number.isFinite(parsed) || parsed <= 0) return;
                            const lengthFt = metric ? parsed / 0.3048 : parsed;
                            if (lengthFt > 0 && lengthFt <= 120) {
                              onUpdatePlatform({ engineeredMemberLengthFt: lengthFt });
                            }
                          }}
                          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                          Supplier Pieces (EA)
                        </label>
                        <input
                          type="number"
                          aria-label="Confirmed supplier piece count"
                          step="1"
                          min="1"
                          max="10000"
                          disabled={typeof platform.engineeredMemberLengthFt !== 'number'}
                          placeholder={
                            typeof platform.engineeredMemberLengthFt === 'number'
                              ? 'Optional EA'
                              : 'Enter length first'
                          }
                          value={
                            typeof platform.engineeredMemberLengthFt === 'number' &&
                            typeof platform.engineeredConfirmedPieceCount === 'number'
                              ? platform.engineeredConfirmedPieceCount
                              : ''
                          }
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            if (!raw) {
                              onUpdatePlatform({ engineeredConfirmedPieceCount: undefined });
                              return;
                            }
                            const parsed = Number(raw);
                            if (Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= 10000) {
                              onUpdatePlatform({ engineeredConfirmedPieceCount: parsed });
                            }
                          }}
                          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono disabled:opacity-50"
                        />
                      </div>
                    </div>
                  </div>
                </details>
              </div>
            )}

            {/* Compact Rim-Band Exterior Envelope Summary */}
            <div
              data-testid="rim-band-summary"
              className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 space-y-1 text-[11px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-200">Rim-Band Exterior Envelope</span>
                {rimBandHeight.status === 'confirmed' ? (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300">
                    Included · {rimBandHeight.heightLabel}
                    {rimBandHeight.isOverride ? ' override' : ''}
                  </span>
                ) : rimBandHeight.status === 'excluded' ? (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-700/60 text-slate-300">
                    Excluded
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                    Depth Required
                  </span>
                )}
              </div>

              {rimBandHeight.status === 'unresolved' ? (
                <p className="text-amber-300/90">
                  Select a confirmed framing depth above to quantify rim-band exterior sheathing, WRB, and cladding.
                </p>
              ) : rimBandHeight.status === 'excluded' ? (
                <p className="text-slate-400">
                  Rim-band exterior envelope is explicitly excluded for this assembly.
                </p>
              ) : (
                <>
                  {rimBandCoverageSf !== null && activeShell && rimBandHeight.status === 'confirmed' ? (
                    <div className="text-slate-300 font-mono text-[10px]">
                      {fmtLen(activeShell.exteriorPerimeterLf, metric)} × {rimBandHeight.heightLabel} ={' '}
                      <span className="text-sky-300 font-semibold">{fmtArea(rimBandCoverageSf, metric)}</span>
                    </div>
                  ) : (
                    <div className="text-slate-400">Close exterior shell to quantify rim-band area.</div>
                  )}
                  <div className="text-slate-400 truncate" title={inheritedSummary}>
                    {inheritedSummary}
                  </div>
                </>
              )}
            </div>

            {/* Progressive Disclosure: Rim-Band Envelope Exceptions */}
            <details className="rounded-lg border border-slate-800 bg-slate-950/40">
              <summary className="cursor-pointer px-2 py-1.5 text-[11px] font-semibold text-slate-300 hover:text-white">
                Rim-Band Envelope Exceptions
              </summary>
              <div className="px-2 pb-2.5 pt-1.5 space-y-2 border-t border-slate-800/80">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    aria-label="Exclude rim-band exterior envelope"
                    checked={Boolean(rimOverride.excluded)}
                    onChange={(e) => updateRimEnvelope({ excluded: e.target.checked || undefined })}
                    className="rounded bg-slate-950 border-slate-700 text-amber-500"
                  />
                  <span>Exclude rim-band exterior envelope</span>
                </label>

                {!rimOverride.excluded && (
                  <>
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                        Band Height Override (in)
                      </label>
                      <input
                        type="number"
                        aria-label="Rim-band height override"
                        step="0.125"
                        min="1"
                        max="48"
                        placeholder={
                          framingDepth.status === 'confirmed'
                            ? `Auto (${framingDepth.depthLabel} framing depth)`
                            : 'Enter inches'
                        }
                        value={rimOverride.bandHeightInches ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          if (!raw) {
                            updateRimEnvelope({ bandHeightInches: undefined });
                            return;
                          }
                          const parsed = parseFloat(raw);
                          if (Number.isFinite(parsed) && parsed > 0) {
                            updateRimEnvelope({ bandHeightInches: parsed });
                          }
                        }}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                        Rim-Band Sheathing
                      </label>
                      <select
                        aria-label="Rim-band sheathing override"
                        value={rimOverride.sheathing ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateRimEnvelope({
                            sheathing: val ? (val as ExteriorSheathingMaterial) : undefined,
                          });
                        }}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="">Inherit from adjoining walls</option>
                        {(Object.keys(EXTERIOR_SHEATHING_LABELS) as ExteriorSheathingMaterial[]).map((key) => (
                          <option key={key} value={key}>
                            {EXTERIOR_SHEATHING_LABELS[key]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                        Rim-Band WRB
                      </label>
                      <select
                        aria-label="Rim-band WRB override"
                        value={rimOverride.wrb ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateRimEnvelope({
                            wrb: val ? (val as ExteriorWrbMode) : undefined,
                          });
                        }}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="">Inherit from adjoining walls</option>
                        <option value="separate_housewrap">Separate Housewrap (WRB)</option>
                        <option value="none">None (Excluded)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                        Rim-Band Cladding
                      </label>
                      <select
                        aria-label="Rim-band cladding override"
                        value={rimOverride.cladding ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateRimEnvelope({
                            cladding: val ? (val as ExteriorCladdingMaterial) : undefined,
                          });
                        }}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="">Inherit from adjoining walls</option>
                        {(Object.keys(EXTERIOR_CLADDING_LABELS) as ExteriorCladdingMaterial[]).map((key) => (
                          <option key={key} value={key}>
                            {EXTERIOR_CLADDING_LABELS[key]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>
            </details>
          </>
        )}
      </div>
    </details>
  );
};
