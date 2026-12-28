import React, { useEffect, useMemo, useRef, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { ArrowLeftRight, ChevronDown, ChevronRight } from 'lucide-react';
import type { Applicability, Point, RoofEntity } from '../../engine/measurements/measurementTypes';
import type { RoofConstructionScope } from '../../engine/measurements/roofSelection';
import {
  roofConstructionAssignments,
  roofConstructionSystems,
  type RoofApplicabilityPatch,
} from '../../engine/measurements/roofConstructionProposal';
import { reconcileDerivedSoffit } from '../../engine/measurements/roofDerivation';
import { boundaryAt } from '../../engine/measurements/roofEditing';
import { flipRoofAssemblyEnd, inspectRoofEndFlip } from '../../engine/measurements/roofEndFlip';
import { formatRoofQuantity } from '../roofQuantityPresentation';

type PlaneEntity = Extract<RoofEntity, { kind: 'roofPlane' }>;
type EdgeEntity = Extract<RoofEntity, { kind: 'roofEdge' }>;
type SystemKey = (typeof roofConstructionSystems)[number];

const SYSTEM_LABELS: Record<SystemKey, string> = {
  fascia: 'Fascia',
  gutter: 'Eavestrough (gutter)',
  soffit: 'Soffit run',
};

const EDGE_TYPES: readonly EdgeEntity['edgeType'][] = [
  'eave',
  'rake',
  'ridge',
  'hip',
  'valley',
  'unclassified',
];

const SHARED_EDGE_TYPES = new Set<EdgeEntity['edgeType']>(['ridge', 'hip', 'valley']);

const APPLICABILITY_OPTIONS: ReadonlyArray<{ value: 'included' | 'excluded'; label: string }> = [
  { value: 'included', label: 'Included' },
  { value: 'excluded', label: 'Excluded' },
];

function displayApplicability(value: Applicability | undefined): 'included' | 'excluded' {
  return value === 'included' ? 'included' : 'excluded';
}

const EPS = 1e-4;
const samePt = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) <= EPS;
const matchesSegment = (edge: EdgeEntity, a: Point, b: Point) =>
  (samePt(edge.start, a) && samePt(edge.end, b)) ||
  (samePt(edge.start, b) && samePt(edge.end, a));

export interface RoofPerimeterCardProps {
  entities: readonly RoofEntity[];
  selectedEdge: EdgeEntity | null;
  selectedStandalonePlane?: PlaneEntity | null;
  constructionScope: RoofConstructionScope | null;
  metric?: boolean;
  onChange: (next: RoofEntity[]) => boolean;
  onIdentifyEdges?: (ids: string[]) => void;
  onIdentifySegment?: (
    segment: { start: Point; end: Point; label?: string } | null
  ) => void;
}

export const RoofPerimeterCard: React.FC<RoofPerimeterCardProps> = ({
  entities,
  selectedEdge,
  selectedStandalonePlane = null,
  constructionScope,
  metric = false,
  onChange,
  onIdentifyEdges,
  onIdentifySegment,
}) => {
  const [open, setOpen] = useState(false);
  const [classification, setClassification] = useState<EdgeEntity['edgeType']>('eave');
  const [feedback, setFeedback] = useState<string | null>(null);

  const identifyCallbacksRef = useRef({ onIdentifyEdges, onIdentifySegment });
  identifyCallbacksRef.current = { onIdentifyEdges, onIdentifySegment };

  useEffect(() => {
    if (!open) {
      identifyCallbacksRef.current.onIdentifyEdges?.([]);
      identifyCallbacksRef.current.onIdentifySegment?.(null);
    }
    return () => {
      identifyCallbacksRef.current.onIdentifyEdges?.([]);
      identifyCallbacksRef.current.onIdentifySegment?.(null);
    };
  }, [open, selectedStandalonePlane?.id]);

  const classifiedScopeEdges =
    constructionScope?.edges.filter((edge) => edge.edgeType !== 'unclassified') ?? [];
  const hasBulkScope = Boolean(constructionScope && classifiedScopeEdges.length > 0);

  const standaloneSegments = useMemo(() => {
    if (!selectedStandalonePlane) return [];
    const planeEdges = entities.filter(
      (e): e is EdgeEntity =>
        e.kind === 'roofEdge' && e.planeIds.includes(selectedStandalonePlane.id)
    );
    return selectedStandalonePlane.polygon.map((start, idx) => {
      const end =
        selectedStandalonePlane.polygon[(idx + 1) % selectedStandalonePlane.polygon.length];
      const existing = planeEdges.find((edge) => matchesSegment(edge, start, end)) ?? null;
      const lengthFt = Math.hypot(end.x - start.x, end.y - start.y);
      return { idx, start, end, existing, lengthFt };
    });
  }, [entities, selectedStandalonePlane]);

  const classifiedStandaloneCount = standaloneSegments.filter(
    (seg) => seg.existing && seg.existing.edgeType !== 'unclassified'
  ).length;
  const standaloneIncomplete =
    selectedStandalonePlane !== null &&
    standaloneSegments.length > 0 &&
    classifiedStandaloneCount < standaloneSegments.length;

  const flipCandidate = useMemo(() => {
    if (!selectedEdge) return null;
    const result = inspectRoofEndFlip(entities, selectedEdge.id);
    return result.eligible ? result : null;
  }, [entities, selectedEdge]);

  const handleFlipEnd = () => {
    if (!selectedEdge || !flipCandidate) return;
    try {
      const next = flipRoofAssemblyEnd(entities, selectedEdge.id, uuidv4);
      const ok = onChange(next);
      setFeedback(ok ? null : 'Could not flip roof end.');
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : String(error));
    }
  };

  if (!selectedEdge && !hasBulkScope && !selectedStandalonePlane) return null;

  const availableTypes = hasBulkScope
    ? [...new Set(classifiedScopeEdges.map((edge) => edge.edgeType))]
    : [];
  const activeClassification = availableTypes.includes(classification)
    ? classification
    : availableTypes[0] ?? 'eave';

  const commitEdgeProposal = (proposed: RoofEntity[]): boolean => {
    try {
      const committed = [...entities];
      const reconciled = reconcileDerivedSoffit(committed, proposed, true, uuidv4);
      const next = reconciled.next ?? proposed;
      const ok = onChange(next);
      setFeedback(ok ? null : 'Could not update perimeter construction.');
      return ok;
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : String(error));
      return false;
    }
  };

  const updateSingleEdge = (patch: Partial<EdgeEntity>) => {
    if (!selectedEdge) return;
    const proposed = entities.map((entity) =>
      entity.id === selectedEdge.id ? ({ ...entity, ...patch } as RoofEntity) : entity
    );
    commitEdgeProposal(proposed);
  };

  const classifyStandaloneSegment = (
    seg: { start: Point; end: Point; existing: EdgeEntity | null },
    nextType: EdgeEntity['edgeType']
  ) => {
    if (!selectedStandalonePlane) return;
    const mid: Point = {
      x: (seg.start.x + seg.end.x) / 2,
      y: (seg.start.y + seg.end.y) / 2,
    };
    const resolved = boundaryAt(mid, [...entities], 1e-3);
    const isShared = SHARED_EDGE_TYPES.has(nextType);

    if (isShared && (!resolved || resolved.planeIds.length < 2)) {
      setFeedback('Ridge/hip/valley requires two adjacent roof planes touching this edge.');
      return;
    }

    const start = resolved ? { ...resolved.start } : { ...seg.start };
    const end = resolved ? { ...resolved.end } : { ...seg.end };
    const planeIds = resolved?.planeIds.length
      ? resolved.planeIds
      : [selectedStandalonePlane.id];

    if (seg.existing) {
      const proposed = entities.map((entity) =>
        entity.id === seg.existing!.id
          ? ({
              ...entity,
              start,
              end,
              planeIds,
              edgeType: nextType,
            } as RoofEntity)
          : entity
      );
      commitEdgeProposal(proposed);
      return;
    }

    const id = uuidv4();
    const newEdge: EdgeEntity = {
      id,
      physicalId: id,
      assemblyId: id,
      source: { reference: 'Roof workspace drawing' },
      kind: 'roofEdge',
      start,
      end,
      planeIds,
      edgeType: nextType,
      applicability: { fascia: 'excluded', gutter: 'excluded', soffit: 'excluded' },
    };
    commitEdgeProposal([...entities, newEdge]);
  };

  const applyBulkSystem = (system: SystemKey, value: 'included' | 'excluded') => {
    if (!constructionScope) return;
    const patch: RoofApplicabilityPatch = { [system]: value };
    const assignment = roofConstructionAssignments(
      [...entities],
      constructionScope,
      activeClassification,
      patch,
      true,
      []
    );
    commitEdgeProposal(assignment.proposed);
  };

  const targetEdges = hasBulkScope
    ? classifiedScopeEdges.filter((e) => e.edgeType === activeClassification)
    : [];

  const summary = selectedEdge
    ? `${selectedEdge.edgeType} · ` +
      roofConstructionSystems
        .map(
          (sys) =>
            `${SYSTEM_LABELS[sys]}: ${
              displayApplicability(selectedEdge.applicability?.[sys]) === 'included'
                ? 'Included'
                : 'Excluded'
            }`
        )
        .join(', ')
    : standaloneIncomplete
      ? `${classifiedStandaloneCount}/${standaloneSegments.length} edges classified · Boundary incomplete`
      : hasBulkScope
        ? `${constructionScope!.label} · ${classifiedScopeEdges.length} classified edges`
        : `${standaloneSegments.length} perimeter edges`;

  return (
    <section
      aria-label="Perimeter construction"
      className="rounded-lg border border-slate-700/80 border-l-4 border-l-emerald-400 bg-slate-800/50"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-700/40 rounded-lg transition-colors"
      >
        <div className="min-w-0">
          <div className="font-semibold text-slate-100">Perimeter Construction</div>
          <div
            className={`text-[11px] truncate ${
              standaloneIncomplete ? 'text-amber-300' : 'text-slate-300'
            }`}
          >
            {summary}
          </div>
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

          {selectedEdge && (
            <div className="space-y-2">
              {flipCandidate && (
                <button
                  type="button"
                  onClick={handleFlipEnd}
                  onMouseEnter={() => onIdentifyEdges?.(flipCandidate.highlightEdgeIds)}
                  onMouseLeave={() => onIdentifyEdges?.([])}
                  className="w-full flex items-center justify-center gap-1.5 rounded bg-amber-600/25 hover:bg-amber-600/40 border border-amber-500/70 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition-colors"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {flipCandidate.direction === 'hip_to_gable'
                      ? 'Flip End to Gable'
                      : 'Flip End to Hip'}
                  </span>
                </button>
              )}

              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-400">Edge Classification</span>
                <select
                  aria-label="Edge classification"
                  value={selectedEdge.edgeType}
                  onChange={(e) =>
                    updateSingleEdge({ edgeType: e.target.value as EdgeEntity['edgeType'] })
                  }
                  className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                >
                  {EDGE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>

              {roofConstructionSystems.map((sys) => {
                const current = displayApplicability(selectedEdge.applicability?.[sys]);
                return (
                  <label key={sys} className="block space-y-0.5">
                    <span className="text-[11px] text-slate-400">{SYSTEM_LABELS[sys]}</span>
                    <select
                      aria-label={SYSTEM_LABELS[sys]}
                      value={current}
                      onChange={(e) =>
                        updateSingleEdge({
                          applicability: {
                            ...selectedEdge.applicability,
                            [sys]: e.target.value as 'included' | 'excluded',
                          },
                        })
                      }
                      className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                    >
                      {APPLICABILITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
            </div>
          )}

          {!selectedEdge && selectedStandalonePlane && standaloneSegments.length > 0 && (
            <div className="space-y-2">
              {standaloneIncomplete && (
                <p className="text-[11px] text-amber-300 leading-snug">
                  Boundary classification incomplete ({classifiedStandaloneCount}/
                  {standaloneSegments.length}). Classify each perimeter edge below or use{' '}
                  <span className="font-semibold">Classify edge</span> on the canvas to enable
                  overhangs, fascia, gutter, and derived soffit/insulation.
                </p>
              )}
              <div className="space-y-1.5">
                {standaloneSegments.map((seg) => {
                  const highlight = () => {
                    onIdentifyEdges?.(seg.existing ? [seg.existing.id] : []);
                    onIdentifySegment?.({
                      start: seg.start,
                      end: seg.end,
                      label: `Edge ${seg.idx + 1}`,
                    });
                  };
                  const clearHighlight = () => {
                    onIdentifyEdges?.([]);
                    onIdentifySegment?.(null);
                  };
                  return (
                    <label
                      key={seg.idx}
                      onMouseEnter={highlight}
                      onMouseLeave={clearHighlight}
                      className="flex items-center justify-between gap-2 text-[11px] rounded px-1 py-0.5 hover:bg-slate-700/40 transition-colors"
                    >
                      <span className="text-slate-300 shrink-0">
                        Edge {seg.idx + 1} ({formatRoofQuantity(seg.lengthFt, 'LF', metric)})
                      </span>
                      <select
                        aria-label={`Perimeter edge ${seg.idx + 1} classification`}
                        value={seg.existing?.edgeType ?? 'unclassified'}
                        onFocus={highlight}
                        onBlur={clearHighlight}
                        onChange={(e) =>
                          classifyStandaloneSegment(seg, e.target.value as EdgeEntity['edgeType'])
                        }
                        className="w-32 rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                      >
                        {EDGE_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {!selectedEdge && hasBulkScope && (
            <div className="space-y-2 pt-1 border-t border-slate-700/50">
              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-400">
                  Edge Group ({targetEdges.length} {targetEdges.length === 1 ? 'edge' : 'edges'})
                </span>
                <select
                  aria-label="Perimeter edge classification group"
                  value={activeClassification}
                  onChange={(e) =>
                    setClassification(e.target.value as EdgeEntity['edgeType'])
                  }
                  className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                >
                  {availableTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>

              {roofConstructionSystems.map((sys) => {
                const values = new Set(
                  targetEdges.map((edge) => displayApplicability(edge.applicability?.[sys]))
                );
                const current = values.size === 1 ? [...values][0] : '__mixed__';
                return (
                  <label key={sys} className="block space-y-0.5">
                    <span className="text-[11px] text-slate-400">{SYSTEM_LABELS[sys]}</span>
                    <select
                      aria-label={`Assembly ${SYSTEM_LABELS[sys]}`}
                      value={current}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__mixed__') return;
                        applyBulkSystem(sys, val as 'included' | 'excluded');
                      }}
                      className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
                    >
                      {current === '__mixed__' && (
                        <option value="__mixed__" disabled>
                          Mixed
                        </option>
                      )}
                      {APPLICABILITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
