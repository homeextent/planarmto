import React, { useEffect, useMemo, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { RoofEntity } from '../../engine/measurements/measurementTypes';
import {
  applySoffitDerivation,
  removeDerivedRoofGroup,
  sides,
  soffitDerivationSource,
  type Depths,
  type DerivationSpec,
  type Side,
} from '../../engine/measurements/roofDerivation';
import {
  displayFoundationDimension,
  parseFoundationDimension,
  type FoundationUnit,
} from '../../engine/measurements/foundationUnits';
import { resizeRectangle } from '../../engine/precisionDrafting';
import {
  applyStandalonePlaneOverhang,
  DEFAULT_RESIDENTIAL_OVERHANG_FT,
} from './roofDirectController';

type SurfaceEntity = Extract<RoofEntity, { kind: 'roofSurface' }>;
type PlaneEntity = Extract<RoofEntity, { kind: 'roofPlane' }>;

export interface RoofSoffitCardProps {
  entities: readonly RoofEntity[];
  sourcePlaneIds: readonly string[];
  selectedManualSoffit: SurfaceEntity | null;
  selectedStandalonePlane?: PlaneEntity | null;
  names: ReadonlyMap<string, string>;
  metric: boolean;
  onChange: (next: RoofEntity[]) => boolean;
  onIdentifyEdges: (ids: string[]) => void;
}

const STANDARD_OVERHANG_FT = 16 / 12;

export const RoofSoffitCard: React.FC<RoofSoffitCardProps> = ({
  entities,
  sourcePlaneIds,
  selectedManualSoffit,
  selectedStandalonePlane = null,
  names,
  metric,
  onChange,
  onIdentifyEdges,
}) => {
  const [open, setOpen] = useState(false);
  const [showPerEdge, setShowPerEdge] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const unit: FoundationUnit = metric ? 'mm' : 'in';

  const source = useMemo(() => {
    if (!sourcePlaneIds.length) return null;
    try {
      return soffitDerivationSource([...entities], [...sourcePlaneIds]);
    } catch {
      return null;
    }
  }, [entities, sourcePlaneIds]);

  const existingSoffitSurfaces = useMemo(() => {
    if (!sourcePlaneIds.length) return [];
    const idSet = new Set(sourcePlaneIds);
    return entities.filter(
      (e): e is SurfaceEntity =>
        e.kind === 'roofSurface' &&
        e.purpose === 'soffit' &&
        Boolean(e.derivation) &&
        e.derivation!.planeIds.length === idSet.size &&
        e.derivation!.planeIds.every((id) => idSet.has(id))
    );
  }, [entities, sourcePlaneIds]);

  const existingSpec = existingSoffitSurfaces[0]?.derivation;

  const fields = useMemo(() => {
    if (!source) return [];
    if (source.version === 2) {
      return source.segments.map((seg) => ({
        key: seg.edgeId,
        label: names.get(seg.edgeId) ?? seg.edgeId,
        edgeIds: [seg.edgeId],
      }));
    }
    return sides.map((side) => ({
      key: side,
      label: side.charAt(0).toUpperCase() + side.slice(1),
      edgeIds: source.boundary[side].edgeIds,
    }));
  }, [source, names]);

  const initialDepths = useMemo(() => {
    const map: Record<string, string> = {};
    const edgeById = new Map<string, Extract<RoofEntity, { kind: 'roofEdge' }>>(
      entities
        .filter((e): e is Extract<RoofEntity, { kind: 'roofEdge' }> => e.kind === 'roofEdge')
        .map((e) => [e.id, e])
    );

    for (const f of fields) {
      let ft: number | undefined;
      if (existingSpec?.version === 1 && f.key in existingSpec.depths) {
        ft = existingSpec.depths[f.key as Side];
      } else if (existingSpec?.version === 2 && existingSpec.purpose === 'soffit') {
        ft = existingSpec.edgeDepths.find((d) => d.edgeId === f.key)?.depthFt;
      } else {
        const edge = edgeById.get(f.edgeIds[0]);
        ft = edge?.physicalOverhang?.depthFt;
      }
      map[f.key] = ft !== undefined ? displayFoundationDimension(ft, unit) : '';
    }
    return map;
  }, [entities, fields, existingSpec, unit]);

  const [depthInputs, setDepthInputs] = useState<Record<string, string>>(initialDepths);
  const [includeFinishedSoffit, setIncludeFinishedSoffit] = useState<boolean>(
    existingSoffitSurfaces.length > 0
  );

  useEffect(() => {
    setDepthInputs(initialDepths);
    setIncludeFinishedSoffit(existingSoffitSurfaces.length > 0);
  }, [initialDepths, existingSoffitSurfaces.length]);

  useEffect(() => {
    if (!open || !showPerEdge) onIdentifyEdges([]);
  }, [open, showPerEdge, onIdentifyEdges]);

  const isStandaloneRectangularPlane = useMemo(() => {
    if (!selectedStandalonePlane || selectedStandalonePlane.polygon.length !== 4) return false;
    const w = Math.abs(selectedStandalonePlane.polygon[2].x - selectedStandalonePlane.polygon[0].x);
    const h = Math.abs(selectedStandalonePlane.polygon[2].y - selectedStandalonePlane.polygon[0].y);
    try {
      resizeRectangle(selectedStandalonePlane.polygon, w, h);
      return true;
    } catch {
      return false;
    }
  }, [selectedStandalonePlane]);

  const applyQuickStandaloneOverhang = () => {
    if (!selectedStandalonePlane) return;
    const res = applyStandalonePlaneOverhang(
      entities,
      selectedStandalonePlane.id,
      DEFAULT_RESIDENTIAL_OVERHANG_FT,
      uuidv4
    );
    if (res.ok === false) {
      setFeedback(res.error);
      return;
    }
    const ok = onChange(res.nextEntities);
    setFeedback(ok ? null : 'Could not apply overhang and soffit.');
  };

  if (!source && !selectedManualSoffit && !isStandaloneRectangularPlane) return null;

  const commonUniform = (() => {
    const vals = fields.map((f) => depthInputs[f.key] ?? '');
    if (!vals.length) return '';
    return vals.every((v) => v === vals[0]) ? vals[0] : '';
  })();

  const applySoffit = (overrideInclude?: boolean) => {
    if (!source) return;
    const includeSoffit = overrideInclude ?? includeFinishedSoffit;
    try {
      const parsedFt: Record<string, number> = {};
      for (const f of fields) {
        const raw = (depthInputs[f.key] ?? '').trim();
        const val = raw === '' ? STANDARD_OVERHANG_FT : parseFoundationDimension(raw, unit);
        if (val === null || !Number.isFinite(val) || val < 0) {
          setFeedback(`Enter a valid nonnegative overhang for ${f.label} (${unit}).`);
          return;
        }
        parsedFt[f.key] = val;
      }

      const boundaryEdgeIds =
        source.version === 1
          ? sides.flatMap((side) => source.boundary[side].edgeIds)
          : source.segments.map((seg) => seg.edgeId);
      const boundarySet = new Set(boundaryEdgeIds);

      // Update boundary edges' soffit applicability directly according to toggle
      const baseEntities = entities.map((entity) => {
        if (entity.kind !== 'roofEdge' || !boundarySet.has(entity.id)) return entity;
        return {
          ...entity,
          applicability: {
            ...entity.applicability,
            soffit: includeSoffit ? ('included' as const) : ('excluded' as const),
          },
        };
      });

      const groupId = existingSpec?.groupId ?? 'roof-soffit:' + uuidv4();
      const spec: DerivationSpec =
        source.version === 1
          ? {
              version: 1,
              groupId,
              purpose: 'soffit',
              basis: 'horizontal',
              planeIds: [...sourcePlaneIds],
              edgeIds: boundaryEdgeIds,
              depths: {
                north: parsedFt.north,
                east: parsedFt.east,
                south: parsedFt.south,
                west: parsedFt.west,
              } as Depths,
              exclusions: [],
              cornersConfirmed: true,
              boundaryConfirmed: false,
            }
          : {
              version: 2,
              groupId,
              purpose: 'soffit',
              basis: 'horizontal',
              planeIds: [...sourcePlaneIds],
              edgeIds: boundaryEdgeIds,
              edgeDepths: source.segments.map((seg) => ({
                edgeId: seg.edgeId,
                depthFt: parsedFt[seg.edgeId],
              })),
              cornersConfirmed: true,
            };

      const next = applySoffitDerivation(baseEntities, spec, uuidv4);
      const ok = onChange(next);
      setFeedback(ok ? null : 'Could not apply overhang and soffit derivation.');
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : String(error));
    }
  };

  const removeDerived = () => {
    if (!existingSpec) return;
    try {
      const next = removeDerivedRoofGroup([...entities], existingSpec.groupId);
      onChange(next);
      setFeedback(null);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : String(error));
    }
  };

  const summary = selectedManualSoffit
    ? `Manual soffit · ${selectedManualSoffit.surfaceBasis ?? 'Basis pending'}`
    : existingSoffitSurfaces.length > 0
      ? `${existingSoffitSurfaces.length} derived soffit ${existingSoffitSurfaces.length === 1 ? 'strip' : 'strips'}`
      : !source && isStandaloneRectangularPlane
        ? 'Quick 16" overhang available'
        : 'No derived soffit yet';

  return (
    <section
      aria-label="Soffit and overhangs"
      className="rounded-lg border border-slate-700/80 border-l-4 border-l-teal-400 bg-slate-800/50"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-700/40 rounded-lg transition-colors"
      >
        <div className="min-w-0">
          <div className="font-semibold text-slate-100">
            {selectedManualSoffit ? 'Manual Soffit Surface' : 'Overhangs & Derived Soffit'}
          </div>
          <div className="text-[11px] text-slate-300 truncate">{summary}</div>
        </div>
        {open ? (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>

      {open && (
        <div className="px-3 pb-3 pt-1 space-y-2.5 border-t border-slate-700/60">
          {feedback && (
            <div role="alert" className="text-[11px] text-amber-300">
              {feedback}
            </div>
          )}

          {selectedManualSoffit && (
            <div className="space-y-2">
              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-400">Surface Basis</span>
                <select
                  aria-label="Manual soffit surface basis"
                  value={selectedManualSoffit.surfaceBasis ?? ''}
                  onChange={(e) => {
                    const basis = e.target.value as 'horizontal' | 'sloped';
                    onChange(
                      entities.map((item) =>
                        item.id === selectedManualSoffit.id
                          ? {
                              ...item,
                              surfaceBasis: basis,
                              pitchRise: basis === 'horizontal' ? 0 : null,
                            }
                          : item
                      )
                    );
                  }}
                  className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                >
                  <option value="" disabled>
                    Not specified
                  </option>
                  <option value="horizontal">Horizontal</option>
                  <option value="sloped">Sloped</option>
                </select>
              </label>

              {selectedManualSoffit.surfaceBasis === 'sloped' && (
                <label className="block space-y-0.5">
                  <span className="text-[11px] text-slate-400">Surface Pitch Rise / 12</span>
                  <input
                    type="number"
                    aria-label="Manual soffit pitch rise per 12"
                    min={0}
                    max={48}
                    step="any"
                    value={selectedManualSoffit.pitchRise ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const pitchRise = raw === '' ? null : Number(raw);
                      if (pitchRise !== null && (!Number.isFinite(pitchRise) || pitchRise < 0)) return;
                      onChange(
                        entities.map((item) =>
                          item.id === selectedManualSoffit.id ? { ...item, pitchRise } : item
                        )
                      );
                    }}
                    className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                  />
                </label>
              )}
            </div>
          )}

          {!source && !selectedManualSoffit && isStandaloneRectangularPlane && (
            <div className="space-y-2">
              <p className="text-[11px] text-slate-300 leading-snug">
                Auto-classify perimeter eaves and derive a standard{' '}
                {metric ? '406 mm' : '16"'} overhang &amp; horizontal soffit in one step.
              </p>
              <button
                type="button"
                onClick={applyQuickStandaloneOverhang}
                className="w-full rounded bg-teal-700 hover:bg-teal-600 px-2.5 py-1.5 text-xs font-medium text-white transition-colors"
              >
                {metric ? 'Apply 406 mm Overhang & Soffit' : 'Apply 16" Overhang & Soffit'}
              </button>
            </div>
          )}

          {source && !selectedManualSoffit && (
            <div className="space-y-2">
              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-400">Uniform overhang ({unit})</span>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={`Uniform overhang (${unit})`}
                  placeholder={displayFoundationDimension(STANDARD_OVERHANG_FT, unit)}
                  value={commonUniform}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDepthInputs(Object.fromEntries(fields.map((f) => [f.key, val])));
                  }}
                  className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                />
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  aria-label="Include finished soffit"
                  checked={includeFinishedSoffit}
                  onChange={(e) => setIncludeFinishedSoffit(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-800 text-teal-500"
                />
                <span>Include finished soffit</span>
              </label>

              <button
                type="button"
                onClick={() => setShowPerEdge((v) => !v)}
                className="text-[11px] text-sky-300 hover:text-sky-200 underline"
              >
                {showPerEdge ? 'Hide per-edge overhang overrides' : 'Per-edge overhang overrides'}
              </button>

              {showPerEdge && (
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  {fields.map((f) => (
                    <label key={f.key} className="block space-y-0.5">
                      <span className="text-[10px] text-slate-400 truncate block">
                        {f.label} ({unit})
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`${f.label} overhang (${unit})`}
                        value={depthInputs[f.key] ?? ''}
                        onPointerEnter={() => onIdentifyEdges(f.edgeIds)}
                        onPointerLeave={() => onIdentifyEdges([])}
                        onFocus={() => onIdentifyEdges(f.edgeIds)}
                        onBlur={() => onIdentifyEdges([])}
                        onChange={(e) =>
                          setDepthInputs((prev) => ({ ...prev, [f.key]: e.target.value }))
                        }
                        className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                      />
                    </label>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => applySoffit()}
                  className="rounded bg-teal-700 hover:bg-teal-600 px-2.5 py-1.5 text-xs font-medium text-white"
                >
                  Apply overhangs &amp; soffit
                </button>
                {existingSpec && (
                  <button
                    type="button"
                    onClick={removeDerived}
                    className="rounded bg-rose-950/80 hover:bg-rose-900 border border-rose-800/70 px-2.5 py-1.5 text-xs text-rose-200"
                  >
                    Remove derived soffit
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
