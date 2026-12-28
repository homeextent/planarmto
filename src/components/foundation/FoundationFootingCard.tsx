import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { FoundationEntity } from '../../engine/measurements/measurementTypes';
import type {
  PadFootingEntity,
  StripFootingEntity,
  WallEntity,
} from '../../engine/measurements/foundation/foundationWallGraph';

interface FoundationFootingCardProps {
  walls: WallEntity[];
  pads: PadFootingEntity[];
  allEntities: readonly FoundationEntity[];
  metric: boolean;
  onToggleWallStripFooting: (
    wallIds: string[],
    config: {
      enabled: boolean;
      widthFt: number;
      depthFt: number;
      material?: string;
      stepDropFt?: number | null;
    }
  ) => void;
  onUpdateEntities: (
    entityIds: string[],
    updater: (entity: FoundationEntity) => FoundationEntity
  ) => void;
}

const STRIP_WIDTH_PRESETS = [
  { ft: 16 / 12, imperial: '16"', metric: '400 mm' },
  { ft: 20 / 12, imperial: '20"', metric: '500 mm' },
  { ft: 24 / 12, imperial: '24"', metric: '600 mm' },
  { ft: 30 / 12, imperial: '30"', metric: '750 mm' },
] as const;

const FOOTING_DEPTH_PRESETS = [
  { ft: 6 / 12, imperial: '6"', metric: '150 mm' },
  { ft: 8 / 12, imperial: '8"', metric: '200 mm' },
  { ft: 10 / 12, imperial: '10"', metric: '250 mm' },
  { ft: 12 / 12, imperial: '12"', metric: '300 mm' },
] as const;

const PAD_DEPTH_PRESETS = [
  { ft: 8 / 12, imperial: '8"', metric: '200 mm' },
  { ft: 10 / 12, imperial: '10"', metric: '250 mm' },
  { ft: 12 / 12, imperial: '12"', metric: '300 mm' },
  { ft: 16 / 12, imperial: '16"', metric: '400 mm' },
] as const;

const fmtSection = (ft: number | null | undefined, metric: boolean) => {
  if (ft == null) return 'Unspecified';
  return metric ? `${Math.round(ft * 304.8)} mm` : `${(ft * 12).toFixed(0)}"`;
};

export const FoundationFootingCard: React.FC<FoundationFootingCardProps> = ({
  walls,
  pads,
  allEntities,
  metric,
  onToggleWallStripFooting,
  onUpdateEntities,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (walls.length === 0 && pads.length === 0) return null;

  const wallIds = walls.map((w) => w.id);
  const wallIdSet = new Set(wallIds);
  const attachedFootings = allEntities.filter(
    (e): e is StripFootingEntity =>
      e.kind === 'stripFooting' &&
      Boolean(e.foundation?.attachedToWallId) &&
      wallIdSet.has(e.foundation!.attachedToWallId!)
  );

  const hasStrip = attachedFootings.length > 0;
  const stripWidthFt = attachedFootings[0]?.widthFt ?? 20 / 12;
  const stripDepthFt = attachedFootings[0]?.heightFt ?? 8 / 12;
  const stepDropFt = attachedFootings[0]?.foundation?.stepDropFt ?? 0;

  const padDepthFt = pads[0]?.depthFt ?? 10 / 12;

  const summaryText =
    walls.length > 0
      ? hasStrip
        ? `${fmtSection(stripWidthFt, metric)} × ${fmtSection(stripDepthFt, metric)}${
            stepDropFt > 0
              ? ` · Step ${
                  metric
                    ? `${(stepDropFt * 0.3048).toFixed(2)} m`
                    : `${stepDropFt.toFixed(1)} ft`
                }`
              : ''
          }`
        : 'Disabled'
      : `Pad Footing · ${fmtSection(padDepthFt, metric)} thick`;

  return (
    <section
      aria-label="Foundation footing card"
      className="rounded-xl border border-slate-700/80 border-l-4 border-l-emerald-400 bg-slate-950/60 overflow-hidden"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-slate-800/50 transition-colors"
      >
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100">
            {walls.length > 0 ? 'Strip Footing' : `Pad Footings (${pads.length})`}
          </div>
          <div className="text-[11px] text-slate-400 font-mono truncate">
            {summaryText}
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
          {walls.length > 0 && (
            <>
              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  aria-label="Enable strip footing"
                  checked={hasStrip}
                  onChange={(e) =>
                    onToggleWallStripFooting(wallIds, {
                      enabled: e.target.checked,
                      widthFt: stripWidthFt,
                      depthFt: stripDepthFt,
                      stepDropFt: stepDropFt > 0 ? stepDropFt : undefined,
                    })
                  }
                  className="rounded border-slate-600 bg-slate-800 text-emerald-500"
                />
                <span>Include wall strip footing (2D corner-deducted)</span>
              </label>

              {hasStrip && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[10px] text-slate-400">Footing Width</span>
                      <select
                        aria-label="Strip footing width"
                        value={String(stripWidthFt)}
                        onChange={(e) =>
                          onToggleWallStripFooting(wallIds, {
                            enabled: true,
                            widthFt: Number(e.target.value),
                            depthFt: stripDepthFt,
                            stepDropFt: stepDropFt > 0 ? stepDropFt : undefined,
                          })
                        }
                        className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                      >
                        {STRIP_WIDTH_PRESETS.map((p) => (
                          <option key={p.imperial} value={String(p.ft)}>
                            {metric ? p.metric : p.imperial}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[10px] text-slate-400">Footing Depth</span>
                      <select
                        aria-label="Strip footing depth"
                        value={String(stripDepthFt)}
                        onChange={(e) =>
                          onToggleWallStripFooting(wallIds, {
                            enabled: true,
                            widthFt: stripWidthFt,
                            depthFt: Number(e.target.value),
                            stepDropFt: stepDropFt > 0 ? stepDropFt : undefined,
                          })
                        }
                        className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                      >
                        {FOOTING_DEPTH_PRESETS.map((p) => (
                          <option key={p.imperial} value={String(p.ft)}>
                            {metric ? p.metric : p.imperial}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[10px] text-slate-400">
                      Footing Step Drop ({metric ? 'm' : 'ft'}, optional vertical drop)
                    </span>
                    <input
                      type="number"
                      aria-label="Footing step drop"
                      min={0}
                      step={metric ? 0.1 : 0.5}
                      value={
                        stepDropFt > 0
                          ? metric
                            ? Number((stepDropFt * 0.3048).toFixed(2))
                            : Number(stepDropFt.toFixed(2))
                          : 0
                      }
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        const nextFt =
                          Number.isFinite(raw) && raw > 0
                            ? metric
                              ? raw / 0.3048
                              : raw
                            : 0;
                        onToggleWallStripFooting(wallIds, {
                          enabled: true,
                          widthFt: stripWidthFt,
                          depthFt: stripDepthFt,
                          stepDropFt: nextFt > 0 ? nextFt : undefined,
                        });
                      }}
                      className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                    />
                  </label>
                </div>
              )}
            </>
          )}

          {pads.length > 0 && (
            <label className="block space-y-1">
              <span className="text-[10px] text-slate-400">Pad Footing Thickness</span>
              <select
                aria-label="Pad footing thickness"
                value={String(padDepthFt)}
                onChange={(e) => {
                  const nextDepth = Number(e.target.value);
                  onUpdateEntities(
                    pads.map((p) => p.id),
                    (entity) =>
                      entity.kind === 'padFooting'
                        ? { ...entity, depthFt: nextDepth }
                        : entity
                  );
                }}
                className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100"
              >
                {PAD_DEPTH_PRESETS.map((p) => (
                  <option key={p.imperial} value={String(p.ft)}>
                    {metric ? p.metric : p.imperial}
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
