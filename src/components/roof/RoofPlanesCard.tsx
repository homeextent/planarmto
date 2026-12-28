import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { Applicability, RoofEntity } from '../../engine/measurements/measurementTypes';

type PlaneEntity = Extract<RoofEntity, { kind: 'roofPlane' }>;
type OpeningEntity = Extract<RoofEntity, { kind: 'roofOpening' }>;

const PITCH_PRESETS = [0, 4, 6, 8, 10, 12] as const;
const APPLICABILITY_OPTIONS: readonly Applicability[] = ['unspecified', 'included', 'excluded'];

export interface RoofPlanesCardProps {
  planes: readonly PlaneEntity[];
  openings: readonly OpeningEntity[];
  onUpdatePlanes: (
    planeIds: string[],
    patch: Partial<Pick<PlaneEntity, 'pitchRise' | 'slopeDegrees'>>
  ) => boolean;
  onUpdateOpenings: (
    openingIds: string[],
    patch: Partial<Pick<OpeningEntity, 'deduction'>>
  ) => boolean;
}

export const RoofPlanesCard: React.FC<RoofPlanesCardProps> = ({
  planes,
  openings,
  onUpdatePlanes,
  onUpdateOpenings,
}) => {
  const [open, setOpen] = useState(false);

  if (planes.length === 0 && openings.length === 0) return null;

  const firstPlane = planes[0];
  const commonPitch =
    planes.length > 0 && planes.every((p) => p.pitchRise === firstPlane.pitchRise)
      ? firstPlane.pitchRise
      : undefined;
  const commonDirection =
    planes.length > 0 && planes.every((p) => p.slopeDegrees === firstPlane.slopeDegrees)
      ? firstPlane.slopeDegrees
      : undefined;

  const firstOpening = openings[0];
  const commonDeduction =
    openings.length > 0 &&
    openings.every((o) => (o.deduction ?? 'unspecified') === (firstOpening.deduction ?? 'unspecified'))
      ? firstOpening.deduction ?? 'unspecified'
      : 'unspecified';

  const summaryParts: string[] = [];
  if (planes.length > 0) {
    summaryParts.push(
      commonPitch === undefined
        ? 'Mixed pitches'
        : commonPitch === null
          ? 'Pitch pending'
          : `${commonPitch}:12`
    );
    if (commonDirection !== undefined && commonDirection !== null) {
      summaryParts.push(`${commonDirection}° slope`);
    }
  }
  if (openings.length > 0) {
    summaryParts.push(`Deduction: ${commonDeduction}`);
  }

  const planeIds = planes.map((p) => p.id);
  const openingIds = openings.map((o) => o.id);

  return (
    <section
      aria-label="Roof planes and openings"
      className="rounded-lg border border-slate-700/80 border-l-4 border-l-sky-400 bg-slate-800/50"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-700/40 rounded-lg transition-colors"
      >
        <div className="min-w-0">
          <div className="font-semibold text-slate-100">
            {planes.length > 0 && openings.length === 0
              ? planes.length === 1
                ? 'Roof Plane Pitch & Slope'
                : `Roof Planes (${planes.length})`
              : planes.length === 0
                ? openings.length === 1
                  ? 'Roof Opening Deduction'
                  : `Roof Openings (${openings.length})`
                : 'Planes & Openings'}
          </div>
          <div className="text-[11px] text-slate-300 truncate">{summaryParts.join(' · ')}</div>
        </div>
        {open ? (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>

      {open && (
        <div className="px-3 pb-3 pt-1 space-y-3 border-t border-slate-700/60">
          {planes.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400 font-medium">Pitch Rise per 12</span>
                {commonPitch !== null && (
                  <button
                    type="button"
                    onClick={() => onUpdatePlanes(planeIds, { pitchRise: null })}
                    className="text-[10px] text-slate-400 hover:text-amber-300 underline"
                  >
                    Clear pitch
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1">
                {PITCH_PRESETS.map((preset) => {
                  const active = commonPitch === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onUpdatePlanes(planeIds, { pitchRise: preset })}
                      className={`rounded px-2 py-1 text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {preset}:12
                    </button>
                  );
                })}
              </div>

              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-400">Custom Pitch Rise / 12</span>
                <input
                  type="number"
                  aria-label="Pitch rise per 12"
                  min={0}
                  max={48}
                  step="any"
                  placeholder={commonPitch === undefined ? 'Mixed' : 'Not specified'}
                  value={commonPitch === null || commonPitch === undefined ? '' : String(commonPitch)}
                  onChange={(e) => {
                    const text = e.target.value.trim();
                    if (text === '') {
                      onUpdatePlanes(planeIds, { pitchRise: null });
                      return;
                    }
                    const n = Number(text);
                    if (Number.isFinite(n) && n >= 0 && n <= 48) {
                      onUpdatePlanes(planeIds, { pitchRise: n });
                    }
                  }}
                  className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                />
              </label>

              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-400">Downslope Direction (deg)</span>
                <select
                  aria-label="Downslope direction"
                  value={
                    commonDirection === undefined
                      ? '__mixed__'
                      : commonDirection === null
                        ? ''
                        : String(commonDirection)
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__mixed__') return;
                    onUpdatePlanes(planeIds, {
                      slopeDegrees: val === '' ? null : Number(val),
                    });
                  }}
                  className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                >
                  {commonDirection === undefined && (
                    <option value="__mixed__" disabled>
                      Mixed directions
                    </option>
                  )}
                  <option value="">Not specified</option>
                  <option value="0">East (0°)</option>
                  <option value="90">South (90°)</option>
                  <option value="180">West (180°)</option>
                  <option value="270">North (270°)</option>
                </select>
              </label>
            </div>
          )}

          {openings.length > 0 && (
            <label className="block space-y-0.5">
              <span className="text-[11px] text-slate-400">Deduction treatment</span>
              <select
                aria-label="Deduction treatment"
                value={commonDeduction}
                onChange={(e) =>
                  onUpdateOpenings(openingIds, {
                    deduction: e.target.value as Applicability,
                  })
                }
                className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
              >
                {APPLICABILITY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
    </section>
  );
};
