import React, { useEffect, useMemo, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { RoofEntity } from '../../engine/measurements/measurementTypes';
import {
  removeDerivedRoofGroup,
  replaceDerivedRoofGroup,
  sides,
  thermalDerivationSource,
  type Depths,
  type OrthogonalThermalSpec,
  type RectangularDerivationSpec,
  type Side,
} from '../../engine/measurements/roofDerivation';
import {
  displayFoundationDimension,
  parseFoundationDimension,
  type FoundationUnit,
} from '../../engine/measurements/foundationUnits';

type SurfaceEntity = Extract<RoofEntity, { kind: 'roofSurface' }>;

export const ROOF_INSULATION_MATERIALS = [
  'blown cellulose',
  'blown fiberglass',
  'fiberglass batt',
  'mineral wool batt',
  'closed cell foam',
  'open cell foam',
  'other',
] as const;

export interface RoofInsulationCardProps {
  entities: readonly RoofEntity[];
  sourcePlaneIds: readonly string[];
  selectedManualInsulation: SurfaceEntity | null;
  names: ReadonlyMap<string, string>;
  metric: boolean;
  onChange: (next: RoofEntity[]) => boolean;
  onIdentifyEdges: (ids: string[]) => void;
}

export const RoofInsulationCard: React.FC<RoofInsulationCardProps> = ({
  entities,
  sourcePlaneIds,
  selectedManualInsulation,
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
      return thermalDerivationSource([...entities], [...sourcePlaneIds]);
    } catch {
      return null;
    }
  }, [entities, sourcePlaneIds]);

  const existingInsulationSurfaces = useMemo(() => {
    if (!sourcePlaneIds.length) return [];
    const idSet = new Set(sourcePlaneIds);
    return entities.filter(
      (e): e is SurfaceEntity =>
        e.kind === 'roofSurface' &&
        e.purpose === 'insulation' &&
        Boolean(e.derivation) &&
        e.derivation!.planeIds.length === idSet.size &&
        e.derivation!.planeIds.every((id) => idSet.has(id))
    );
  }, [entities, sourcePlaneIds]);

  const existingSpec = existingInsulationSurfaces[0]?.derivation as
    | RectangularDerivationSpec
    | OrthogonalThermalSpec
    | undefined;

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

  const initialInsets = useMemo(() => {
    const map: Record<string, string> = {};
    const edgeById = new Map<string, Extract<RoofEntity, { kind: 'roofEdge' }>>(
      entities
        .filter((e): e is Extract<RoofEntity, { kind: 'roofEdge' }> => e.kind === 'roofEdge')
        .map((e) => [e.id, e])
    );
    for (const f of fields) {
      let ft: number | undefined;
      if (existingSpec?.version === 1) {
        ft = existingSpec.depths[f.key as Side];
      } else if (existingSpec?.version === 2 && existingSpec.purpose === 'insulation') {
        ft = existingSpec.edgeInsets.find((d) => d.edgeId === f.key)?.depthFt;
      } else {
        ft = edgeById.get(f.edgeIds[0])?.physicalOverhang?.depthFt;
      }
      map[f.key] = ft !== undefined ? displayFoundationDimension(ft, unit) : '0';
    }
    return map;
  }, [entities, fields, existingSpec, unit]);

  const [basis, setBasis] = useState<'horizontal' | 'sloped' | ''>(existingSpec?.basis ?? 'horizontal');
  const [material, setMaterial] = useState<string>(existingSpec?.material ?? '');
  const [thicknessText, setThicknessText] = useState<string>(
    existingSpec?.thicknessFt !== undefined
      ? displayFoundationDimension(existingSpec.thicknessFt, unit)
      : ''
  );
  const [insetInputs, setInsetInputs] = useState<Record<string, string>>(initialInsets);

  useEffect(() => {
    setBasis(existingSpec?.basis ?? 'horizontal');
    setMaterial(existingSpec?.material ?? '');
    setThicknessText(
      existingSpec?.thicknessFt !== undefined
        ? displayFoundationDimension(existingSpec.thicknessFt, unit)
        : ''
    );
    setInsetInputs(initialInsets);
  }, [existingSpec, initialInsets, unit]);

  useEffect(() => {
    if (!open || !showPerEdge) onIdentifyEdges([]);
  }, [open, showPerEdge, onIdentifyEdges]);

  if (!source && !selectedManualInsulation) return null;

  const commonUniform = (() => {
    const vals = fields.map((f) => insetInputs[f.key] ?? '');
    if (!vals.length) return '';
    return vals.every((v) => v === vals[0]) ? vals[0] : '';
  })();

  const applyDerivedInsulation = () => {
    if (!source) return;
    if (!basis) {
      setFeedback('Select an insulation measurement basis (Horizontal or Sloped).');
      return;
    }
    if (!material) {
      setFeedback('Select an insulation material before applying.');
      return;
    }

    let thicknessFt: number | undefined;
    if (thicknessText.trim() !== '') {
      const parsed = parseFoundationDimension(thicknessText, unit);
      if (parsed === null || !Number.isFinite(parsed) || parsed <= 0) {
        setFeedback(`Enter a positive insulation thickness (${unit}) or leave blank.`);
        return;
      }
      thicknessFt = parsed;
    }

    const parsedInsets: Record<string, number> = {};
    for (const f of fields) {
      const raw = (insetInputs[f.key] ?? '').trim();
      const val = raw === '' ? 0 : parseFoundationDimension(raw, unit);
      if (val === null || !Number.isFinite(val) || val < 0) {
        setFeedback(`Enter a valid nonnegative thermal inset for ${f.label} (${unit}).`);
        return;
      }
      parsedInsets[f.key] = val;
    }

    try {
      const boundaryEdgeIds =
        source.version === 1
          ? sides.flatMap((side) => source.boundary[side].edgeIds)
          : source.segments.map((seg) => seg.edgeId);

      const groupId = existingSpec?.groupId ?? 'roof-insulation:' + uuidv4();
      const spec: RectangularDerivationSpec | OrthogonalThermalSpec =
        source.version === 1
          ? {
              version: 1,
              groupId,
              purpose: 'insulation',
              basis,
              planeIds: [...sourcePlaneIds],
              edgeIds: boundaryEdgeIds,
              depths: {
                north: parsedInsets.north,
                east: parsedInsets.east,
                south: parsedInsets.south,
                west: parsedInsets.west,
              } as Depths,
              exclusions: existingSpec?.exclusions ?? [],
              cornersConfirmed: false,
              boundaryConfirmed: true,
              material,
              ...(thicknessFt !== undefined ? { thicknessFt } : {}),
            }
          : {
              version: 2,
              groupId,
              purpose: 'insulation',
              basis,
              planeIds: [...sourcePlaneIds],
              edgeIds: boundaryEdgeIds,
              edgeInsets: source.segments.map((seg) => ({
                edgeId: seg.edgeId,
                depthFt: parsedInsets[seg.edgeId],
              })),
              exclusions: existingSpec?.exclusions ?? [],
              boundaryConfirmed: true,
              material,
              ...(thicknessFt !== undefined ? { thicknessFt } : {}),
            };

      const next = replaceDerivedRoofGroup([...entities], spec, uuidv4);
      const ok = onChange(next);
      setFeedback(ok ? null : 'Could not apply derived thermal insulation.');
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

  const summary = selectedManualInsulation
    ? [
        selectedManualInsulation.surfaceBasis ?? 'Basis pending',
        selectedManualInsulation.insulationType ?? 'Material pending',
      ].join(' · ')
    : existingSpec
      ? [
          existingSpec.basis === 'horizontal' ? 'Horizontal' : 'Sloped',
          existingSpec.material ?? 'Material pending',
        ].join(' · ')
      : 'No thermal insulation specified';

  return (
    <section
      aria-label="Thermal insulation"
      className="rounded-lg border border-slate-700/80 border-l-4 border-l-purple-400 bg-slate-800/50"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-700/40 rounded-lg transition-colors"
      >
        <div className="min-w-0">
          <div className="font-semibold text-slate-100">
            {selectedManualInsulation ? 'Manual Thermal Insulation' : 'Thermal Insulation'}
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

          {selectedManualInsulation && (
            <div className="space-y-2">
              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-400">Surface Basis</span>
                <select
                  aria-label="Manual insulation surface basis"
                  value={selectedManualInsulation.surfaceBasis ?? ''}
                  onChange={(e) => {
                    const nextBasis = e.target.value as 'horizontal' | 'sloped';
                    onChange(
                      entities.map((item) =>
                        item.id === selectedManualInsulation.id
                          ? {
                              ...item,
                              surfaceBasis: nextBasis,
                              pitchRise: nextBasis === 'horizontal' ? 0 : null,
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

              {selectedManualInsulation.surfaceBasis === 'sloped' && (
                <label className="block space-y-0.5">
                  <span className="text-[11px] text-slate-400">Surface Pitch Rise / 12</span>
                  <input
                    type="number"
                    aria-label="Manual insulation pitch rise per 12"
                    min={0}
                    max={48}
                    step="any"
                    value={selectedManualInsulation.pitchRise ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const pitchRise = raw === '' ? null : Number(raw);
                      if (pitchRise !== null && (!Number.isFinite(pitchRise) || pitchRise < 0)) return;
                      onChange(
                        entities.map((item) =>
                          item.id === selectedManualInsulation.id ? { ...item, pitchRise } : item
                        )
                      );
                    }}
                    className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                  />
                </label>
              )}

              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-400">Insulation Material</span>
                <select
                  aria-label="Manual insulation material"
                  value={selectedManualInsulation.insulationType ?? ''}
                  onChange={(e) =>
                    onChange(
                      entities.map((item) =>
                        item.id === selectedManualInsulation.id
                          ? { ...item, insulationType: e.target.value || undefined }
                          : item
                      )
                    )
                  }
                  className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                >
                  <option value="">Choose material</option>
                  {ROOF_INSULATION_MATERIALS.map((mat) => (
                    <option key={mat} value={mat}>
                      {mat}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-400">Thickness ({unit})</span>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={`Manual insulation thickness (${unit})`}
                  placeholder="Optional (required for foam BF)"
                  value={
                    selectedManualInsulation.depthFt !== undefined
                      ? displayFoundationDimension(selectedManualInsulation.depthFt, unit)
                      : ''
                  }
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    if (raw === '') {
                      onChange(
                        entities.map((item) =>
                          item.id === selectedManualInsulation.id
                            ? { ...item, depthFt: undefined }
                            : item
                        )
                      );
                      return;
                    }
                    const parsed = parseFoundationDimension(raw, unit);
                    if (parsed !== null && parsed > 0) {
                      onChange(
                        entities.map((item) =>
                          item.id === selectedManualInsulation.id
                            ? { ...item, depthFt: parsed }
                            : item
                        )
                      );
                    }
                  }}
                  className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                />
              </label>
            </div>
          )}

          {source && !selectedManualInsulation && (
            <div className="space-y-2">
              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-400">Measurement Basis</span>
                <select
                  aria-label="Derived insulation basis"
                  value={basis}
                  onChange={(e) => setBasis(e.target.value as 'horizontal' | 'sloped')}
                  className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                >
                  <option value="horizontal">Horizontal (ceiling / attic)</option>
                  <option value="sloped">Sloped (roof deck)</option>
                </select>
              </label>

              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-400">Insulation Material</span>
                <select
                  aria-label="Derived insulation material"
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                  className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                >
                  <option value="">Choose material</option>
                  {ROOF_INSULATION_MATERIALS.map((mat) => (
                    <option key={mat} value={mat}>
                      {mat}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-400">Thickness ({unit})</span>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={`Derived insulation thickness (${unit})`}
                  placeholder="Optional (required for foam BF)"
                  value={thicknessText}
                  onChange={(e) => setThicknessText(e.target.value)}
                  className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                />
              </label>

              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-400">Uniform thermal inset ({unit})</span>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={`Uniform thermal inset (${unit})`}
                  value={commonUniform}
                  onChange={(e) => {
                    const val = e.target.value;
                    setInsetInputs(Object.fromEntries(fields.map((f) => [f.key, val])));
                  }}
                  className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                />
              </label>

              <button
                type="button"
                onClick={() => setShowPerEdge((v) => !v)}
                className="text-[11px] text-sky-300 hover:text-sky-200 underline"
              >
                {showPerEdge ? 'Hide per-edge thermal insets' : 'Per-edge thermal insets'}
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
                        aria-label={`${f.label} thermal inset (${unit})`}
                        value={insetInputs[f.key] ?? ''}
                        onPointerEnter={() => onIdentifyEdges(f.edgeIds)}
                        onPointerLeave={() => onIdentifyEdges([])}
                        onFocus={() => onIdentifyEdges(f.edgeIds)}
                        onBlur={() => onIdentifyEdges([])}
                        onChange={(e) =>
                          setInsetInputs((prev) => ({ ...prev, [f.key]: e.target.value }))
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
                  onClick={applyDerivedInsulation}
                  className="rounded bg-purple-700 hover:bg-purple-600 px-2.5 py-1.5 text-xs font-medium text-white"
                >
                  Apply thermal insulation
                </button>
                {existingSpec && (
                  <button
                    type="button"
                    onClick={removeDerived}
                    className="rounded bg-rose-950/80 hover:bg-rose-900 border border-rose-800/70 px-2.5 py-1.5 text-xs text-rose-200"
                  >
                    Remove derived insulation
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
