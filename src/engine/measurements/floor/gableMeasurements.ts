import type {
  CadNode,
  CadWall,
  FloorGableOpening,
  FloorGableSpec,
  FloorplanState,
} from '../../../types';
import { distance, type Point2D } from '../../cadMath';
import type { FloorExteriorShell } from '../floorShell';
import {
  isExteriorEnvelopeWall,
  isIntegratedWrbSheathing,
  resolveConsensusExteriorEnvelope,
  resolveExteriorEnvelope,
} from './exteriorEnvelope';
import { resolveCategoryId } from './floorCategoryRegistry';
import type {
  FloorExcludedItem,
  FloorQuantityContribution,
} from './floorMeasurementTypes';

const COLLINEAR_SIN_TOL = Math.sin((1 * Math.PI) / 180); // 1 degree tolerance
const LENGTH_EPS = 1e-4;
const AREA_EPS = 1e-6;
const ANCHOR_MOVE_TOL_FT = 1e-2;
const ANCHOR_DIR_DOT_TOL = 0.999;

export interface CollinearRunSegment {
  wallId: string;
  wall: CadWall;
  startPt: Point2D;
  endPt: Point2D;
  startT: number;
  endT: number;
  lengthFt: number;
}

export interface CollinearExteriorWallRun {
  runKey: string;
  shellId: string;
  shellLabel: string;
  /** Canonical unit tangent vector: dx > 0, or (|dx| <= eps && dy > 0). */
  dir: Point2D;
  /** Exterior-face start point at t = 0 along canonical direction. */
  startPt: Point2D;
  /** Exterior-face end point at t = totalSpanFt along canonical direction. */
  endPt: Point2D;
  totalSpanFt: number;
  segments: CollinearRunSegment[];
  wallIds: string[];
}

export interface FloorGableEvaluation {
  gableId: string;
  label: string;
  shellId?: string;
  runKey?: string;
  status: 'measured' | 'excluded' | 'unquantified';
  reason?: string;
  spanFt?: number;
  runSpanFt?: number;
  startOffsetFt?: number;
  coverageStartT?: number;
  coverageEndT?: number;
  pitchRise: number;
  riseFt?: number;
  grossAreaSf?: number;
  openingAreaSf?: number;
  netAreaSf?: number;
  isPartialSpan: boolean;
  coveredWallIds: string[];
  layerConflicts: {
    sheathing?: string;
    wrb?: string;
    cladding?: string;
  };
}

function canonicalizeDirection(dx: number, dy: number): Point2D {
  const len = Math.hypot(dx, dy);
  if (len <= 1e-9) return { x: 1, y: 0 };
  let ux = dx / len;
  let uy = dy / len;
  if (ux < -1e-6 || (Math.abs(ux) <= 1e-6 && uy < 0)) {
    ux = -ux;
    uy = -uy;
  }
  return { x: ux, y: uy };
}

function areCollinearSameDirection(a: Point2D, b: Point2D): boolean {
  const cross = Math.abs(a.x * b.y - a.y * b.x);
  const dot = a.x * b.x + a.y * b.y;
  return dot > 0 && cross <= COLLINEAR_SIN_TOL;
}

/**
 * Extracts all maximal collinear exterior wall runs from closed FloorExteriorShells,
 * ordered deterministically along each run's canonical geometric direction.
 */
export function buildShellCollinearExteriorRuns(
  shells: FloorExteriorShell[],
  wallMap: Map<string, CadWall>
): CollinearExteriorWallRun[] {
  const runs: CollinearExteriorWallRun[] = [];

  for (const shell of shells) {
    if (
      shell.status !== 'closed' ||
      shell.wallIds.length < 3 ||
      shell.exteriorFacePolygon.length !== shell.wallIds.length
    ) {
      continue;
    }

    const n = shell.wallIds.length;
    const rawEdges: Array<{
      wallId: string;
      wall: CadWall;
      p0: Point2D;
      p1: Point2D;
      unitDir: Point2D;
      lengthFt: number;
    }> = [];

    let validShell = true;
    for (let i = 0; i < n; i++) {
      const wallId = shell.wallIds[i];
      const wall = wallMap.get(wallId);
      if (!wall) {
        validShell = false;
        break;
      }
      const p0 = shell.exteriorFacePolygon[i];
      const p1 = shell.exteriorFacePolygon[(i + 1) % n];
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const len = Math.hypot(dx, dy);
      const lengthFt = shell.wallExteriorFaceLengths[wallId] ?? len;
      const unitDir = len > 1e-9 ? { x: dx / len, y: dy / len } : { x: 1, y: 0 };
      rawEdges.push({ wallId, wall, p0, p1, unitDir, lengthFt });
    }
    if (!validShell || rawEdges.length === 0) continue;

    // Group adjacent collinear exterior-envelope edges along the cyclic exterior face polygon
    const groups: Array<typeof rawEdges> = [];
    for (let i = 0; i < rawEdges.length; i++) {
      const edge = rawEdges[i];
      if (!isExteriorEnvelopeWall(edge.wall)) continue;
      const prevEdge = i > 0 ? rawEdges[i - 1] : null;
      const current = groups[groups.length - 1];
      if (
        current &&
        prevEdge &&
        isExteriorEnvelopeWall(prevEdge.wall) &&
        current[current.length - 1] === prevEdge &&
        areCollinearSameDirection(current[current.length - 1].unitDir, edge.unitDir)
      ) {
        current.push(edge);
      } else {
        groups.push([edge]);
      }
    }

    // Merge wrap-around group only if first and last raw edges are both exterior-envelope and collinear
    if (
      groups.length > 1 &&
      isExteriorEnvelopeWall(rawEdges[0].wall) &&
      isExteriorEnvelopeWall(rawEdges[rawEdges.length - 1].wall) &&
      groups[0][0] === rawEdges[0] &&
      groups[groups.length - 1][groups[groups.length - 1].length - 1] === rawEdges[rawEdges.length - 1] &&
      areCollinearSameDirection(
        groups[groups.length - 1][groups[groups.length - 1].length - 1].unitDir,
        groups[0][0].unitDir
      )
    ) {
      const last = groups.pop()!;
      groups[0] = [...last, ...groups[0]];
    }

    for (const group of groups) {
      const firstPt = group[0].p0;
      const lastPt = group[group.length - 1].p1;
      const rawDx = lastPt.x - firstPt.x;
      const rawDy = lastPt.y - firstPt.y;
      const dir = canonicalizeDirection(rawDx, rawDy);
      const forwardDot = rawDx * dir.x + rawDy * dir.y;
      const needsReverse = forwardDot < 0;

      const orderedEdges = needsReverse ? [...group].reverse() : group;
      const segments: CollinearRunSegment[] = [];
      let cursor = 0;
      for (const edge of orderedEdges) {
        const startPt = needsReverse ? edge.p1 : edge.p0;
        const endPt = needsReverse ? edge.p0 : edge.p1;
        const startT = cursor;
        const endT = cursor + edge.lengthFt;
        segments.push({
          wallId: edge.wallId,
          wall: edge.wall,
          startPt,
          endPt,
          startT,
          endT,
          lengthFt: edge.lengthFt,
        });
        cursor = endT;
      }

      const wallIds = segments.map((s) => s.wallId);
      const runKey = `${shell.id}::${[...wallIds].sort().join(',')}`;
      runs.push({
        runKey,
        shellId: shell.id,
        shellLabel: shell.label,
        dir,
        startPt: segments[0].startPt,
        endPt: segments[segments.length - 1].endPt,
        totalSpanFt: cursor,
        segments,
        wallIds,
      });
    }
  }

  return runs;
}

/**
 * Finds the maximal collinear exterior wall run containing the given wallId, if it
 * belongs to a closed exterior shell.
 */
export function findCollinearExteriorWallRun(
  wallId: string,
  state: FloorplanState,
  shells: FloorExteriorShell[]
): CollinearExteriorWallRun | null {
  const wallMap = new Map<string, CadWall>();
  state.walls.forEach((w) => wallMap.set(w.id, w));
  const runs = buildShellCollinearExteriorRuns(shells, wallMap);
  return runs.find((run) => run.wallIds.includes(wallId)) ?? null;
}

/**
 * Computes validated opening area for a single FloorGableOpening (strictly XOR:
 * rectangular widthFt * heightFt OR customAreaSf). Returns null if invalid.
 */
export function computeGableOpeningAreaSf(opening: FloorGableOpening): number | null {
  const hasCustom = opening.customAreaSf !== undefined;
  const hasRect = opening.widthFt !== undefined || opening.heightFt !== undefined;
  if (hasCustom === hasRect) return null;
  if (hasCustom) {
    const area = opening.customAreaSf;
    return typeof area === 'number' && Number.isFinite(area) && area > 0 ? area : null;
  }
  const w = opening.widthFt;
  const h = opening.heightFt;
  if (
    typeof w === 'number' &&
    Number.isFinite(w) &&
    w > 0 &&
    typeof h === 'number' &&
    Number.isFinite(h) &&
    h > 0
  ) {
    return w * h;
  }
  return null;
}

interface ResolvedGableContext {
  gable: FloorGableSpec;
  label: string;
  shellId?: string;
  run?: CollinearExteriorWallRun;
  subRunSegments?: CollinearRunSegment[];
  subRunSpanFt?: number;
  subRunStartT?: number;
  coverageStartT?: number;
  coverageEndT?: number;
  spanFt?: number;
  startOffsetFt?: number;
  isPartialSpan: boolean;
  coveredWalls: CadWall[];
  unquantifiedReason?: string;
}

function resolveGableGeometryContext(
  gable: FloorGableSpec,
  wallMap: Map<string, CadWall>,
  runByWallId: Map<string, CollinearExteriorWallRun>,
  shellByWallId: Map<string, FloorExteriorShell>
): ResolvedGableContext {
  const label = gable.label?.trim() || 'Gable End';
  const isPartialSpan = gable.spanOverrideFt !== undefined;

  if (!Array.isArray(gable.wallIds) || gable.wallIds.length === 0) {
    return {
      gable,
      label,
      isPartialSpan,
      coveredWalls: [],
      unquantifiedReason: `${label}: no supporting exterior walls assigned`,
    };
  }

  // Check wall existence (GABLE-C02: deleted wall must report unresolved coverage, never silently shorten)
  const missingWalls = gable.wallIds.filter((wid) => !wallMap.has(wid));
  if (missingWalls.length > 0) {
    const existingShell = gable.wallIds
      .map((wid) => shellByWallId.get(wid))
      .find((s): s is FloorExteriorShell => Boolean(s));
    return {
      gable,
      label,
      shellId: existingShell?.id,
      isPartialSpan,
      coveredWalls: [],
      unquantifiedReason: `${label}: supporting exterior wall was deleted or is missing — re-confirm or remove gable`,
    };
  }

  // Require closed exterior shell (no unreliable open-shell geometry fallback)
  const firstRun = runByWallId.get(gable.wallIds[0]);
  if (!firstRun) {
    const fallbackShell = shellByWallId.get(gable.wallIds[0]);
    return {
      gable,
      label,
      shellId: fallbackShell?.id,
      isPartialSpan,
      coveredWalls: [],
      unquantifiedReason: `${label}: closed exterior shell required for gable exterior envelope`,
    };
  }

  // Verify all wallIds belong to the same maximal collinear exterior run
  const allSameRun = gable.wallIds.every((wid) => runByWallId.get(wid)?.runKey === firstRun.runKey);
  if (!allSameRun) {
    return {
      gable,
      label,
      shellId: firstRun.shellId,
      run: firstRun,
      isPartialSpan,
      coveredWalls: [],
      unquantifiedReason: `${label}: supporting walls are not collinear on the same closed exterior wall run`,
    };
  }

  // Verify contiguity along the maximal run
  const idSet = new Set(gable.wallIds);
  const indices: number[] = [];
  firstRun.segments.forEach((seg, idx) => {
    if (idSet.has(seg.wallId)) indices.push(idx);
  });
  if (indices.length !== idSet.size) {
    return {
      gable,
      label,
      shellId: firstRun.shellId,
      run: firstRun,
      isPartialSpan,
      coveredWalls: [],
      unquantifiedReason: `${label}: supporting wall segments could not be matched to closed exterior shell`,
    };
  }
  for (let i = 1; i < indices.length; i++) {
    if (indices[i] !== indices[i - 1] + 1) {
      return {
        gable,
        label,
        shellId: firstRun.shellId,
        run: firstRun,
        isPartialSpan,
        coveredWalls: [],
        unquantifiedReason: `${label}: supporting exterior wall segments are disconnected — confirm a continuous collinear run`,
      };
    }
  }

  const subRunSegments = indices.map((idx) => firstRun.segments[idx]);
  const subRunStartT = subRunSegments[0].startT;
  const subRunEndT = subRunSegments[subRunSegments.length - 1].endT;
  const subRunSpanFt = subRunEndT - subRunStartT;
  const subRunStartPt = subRunSegments[0].startPt;

  if (!Number.isFinite(gable.pitchRise) || gable.pitchRise <= 0) {
    return {
      gable,
      label,
      shellId: firstRun.shellId,
      run: firstRun,
      subRunSegments,
      subRunSpanFt,
      subRunStartT,
      isPartialSpan,
      coveredWalls: [],
      unquantifiedReason: `${label}: confirmed positive roof pitch (rise per 12) is required`,
    };
  }

  let coverageStartT = subRunStartT;
  let coverageEndT = subRunEndT;
  let spanFt = subRunSpanFt;
  let startOffsetFt = 0;

  if (isPartialSpan) {
    const overrideSpan = gable.spanOverrideFt!;
    const offset = gable.startOffsetFt ?? 0;
    if (!Number.isFinite(overrideSpan) || overrideSpan <= 0 || !Number.isFinite(offset) || offset < 0) {
      return {
        gable,
        label,
        shellId: firstRun.shellId,
        run: firstRun,
        subRunSegments,
        subRunSpanFt,
        subRunStartT,
        isPartialSpan,
        coveredWalls: [],
        unquantifiedReason: `${label}: invalid partial-span dimensions or start offset`,
      };
    }

    // GABLE-C02: detect wall movement/rotation invalidating confirmed partial-span anchor
    if (gable.anchorStart && distance(subRunStartPt, gable.anchorStart) > ANCHOR_MOVE_TOL_FT) {
      return {
        gable,
        label,
        shellId: firstRun.shellId,
        run: firstRun,
        subRunSegments,
        subRunSpanFt,
        subRunStartT,
        isPartialSpan,
        coveredWalls: [],
        unquantifiedReason: `${label}: supporting exterior wall run moved — re-confirm partial gable physical location`,
      };
    }
    if (gable.anchorDirection) {
      const dirDot =
        firstRun.dir.x * gable.anchorDirection.x + firstRun.dir.y * gable.anchorDirection.y;
      if (dirDot < ANCHOR_DIR_DOT_TOL) {
        return {
          gable,
          label,
          shellId: firstRun.shellId,
          run: firstRun,
          subRunSegments,
          subRunSpanFt,
          subRunStartT,
          isPartialSpan,
          coveredWalls: [],
          unquantifiedReason: `${label}: supporting exterior wall run orientation changed — re-confirm partial gable`,
        };
      }
    }

    if (offset + overrideSpan > subRunSpanFt + LENGTH_EPS) {
      return {
        gable,
        label,
        shellId: firstRun.shellId,
        run: firstRun,
        subRunSegments,
        subRunSpanFt,
        subRunStartT,
        isPartialSpan,
        coveredWalls: [],
        unquantifiedReason: `${label}: partial gable coverage (${offset.toFixed(2)}' + ${overrideSpan.toFixed(2)}') exceeds supporting wall run (${subRunSpanFt.toFixed(2)}')`,
      };
    }

    startOffsetFt = offset;
    spanFt = overrideSpan;
    coverageStartT = subRunStartT + offset;
    coverageEndT = coverageStartT + overrideSpan;
  }

  // GABLE-C02: resolve applicable covered wall segments for partial or full span
  const coveredSegments = subRunSegments.filter(
    (seg) => Math.min(seg.endT, coverageEndT) - Math.max(seg.startT, coverageStartT) > LENGTH_EPS
  );
  const coveredWalls = coveredSegments.map((s) => s.wall);
  if (coveredWalls.length === 0) {
    return {
      gable,
      label,
      shellId: firstRun.shellId,
      run: firstRun,
      subRunSegments,
      subRunSpanFt,
      subRunStartT,
      coverageStartT,
      coverageEndT,
      spanFt,
      startOffsetFt,
      isPartialSpan,
      coveredWalls: [],
      unquantifiedReason: `${label}: no exterior wall segments covered by confirmed gable span`,
    };
  }

  // Check uniform wall height across covered segments (stepped/asymmetric gables remain unresolved)
  const heights = coveredWalls.map((w) => (w.height > 0 ? w.height : 8));
  const minH = Math.min(...heights);
  const maxH = Math.max(...heights);
  if (maxH - minH > LENGTH_EPS) {
    return {
      gable,
      label,
      shellId: firstRun.shellId,
      run: firstRun,
      subRunSegments,
      subRunSpanFt,
      subRunStartT,
      coverageStartT,
      coverageEndT,
      spanFt,
      startOffsetFt,
      isPartialSpan,
      coveredWalls,
      unquantifiedReason: `${label}: mixed exterior wall heights (${minH.toFixed(2)}'–${maxH.toFixed(2)}') along covered gable span — stepped or asymmetric gables are not supported`,
    };
  }

  return {
    gable,
    label,
    shellId: firstRun.shellId,
    run: firstRun,
    subRunSegments,
    subRunSpanFt,
    subRunStartT,
    coverageStartT,
    coverageEndT,
    spanFt,
    startOffsetFt,
    isPartialSpan,
    coveredWalls,
  };
}

/**
 * Evaluates all Floor gables into a live diagnostic map (single source of truth shared by
 * measureFloorGables and the FloorWallCard inspector UI).
 */
export function evaluateFloorGables(
  state: FloorplanState,
  shells: FloorExteriorShell[]
): FloorGableEvaluation[] {
  const gables = state.floorGables ?? [];
  if (gables.length === 0) return [];

  const wallMap = new Map<string, CadWall>();
  state.walls.forEach((w) => wallMap.set(w.id, w));

  const runs = buildShellCollinearExteriorRuns(shells, wallMap);
  const runByWallId = new Map<string, CollinearExteriorWallRun>();
  for (const run of runs) {
    for (const wid of run.wallIds) {
      runByWallId.set(wid, run);
    }
  }

  const shellByWallId = new Map<string, FloorExteriorShell>();
  for (const shell of shells) {
    for (const wid of shell.componentWallIds) {
      shellByWallId.set(wid, shell);
    }
  }

  const contexts = gables.map((g) =>
    resolveGableGeometryContext(g, wallMap, runByWallId, shellByWallId)
  );

  // Detect overlapping physical intervals across gables on the same maximal collinear run
  const overlappedGableIds = new Set<string>();
  for (let i = 0; i < contexts.length; i++) {
    const a = contexts[i];
    if (a.gable.excluded || !a.run || a.coverageStartT === undefined || a.coverageEndT === undefined) {
      continue;
    }
    for (let j = i + 1; j < contexts.length; j++) {
      const b = contexts[j];
      if (b.gable.excluded || !b.run || b.coverageStartT === undefined || b.coverageEndT === undefined) {
        continue;
      }
      if (a.run.runKey !== b.run.runKey) continue;
      const overlap =
        Math.min(a.coverageEndT, b.coverageEndT) - Math.max(a.coverageStartT, b.coverageStartT);
      if (overlap > LENGTH_EPS) {
        overlappedGableIds.add(a.gable.id);
        overlappedGableIds.add(b.gable.id);
      }
    }
  }

  return contexts.map((ctx): FloorGableEvaluation => {
    const { gable, label } = ctx;
    if (gable.excluded) {
      return {
        gableId: gable.id,
        label,
        shellId: ctx.shellId,
        runKey: ctx.run?.runKey,
        status: 'excluded',
        reason: `${label}: gable exterior envelope explicitly excluded`,
        pitchRise: gable.pitchRise,
        isPartialSpan: ctx.isPartialSpan,
        coveredWallIds: ctx.coveredWalls.map((w) => w.id),
        layerConflicts: {},
      };
    }

    if (ctx.unquantifiedReason) {
      return {
        gableId: gable.id,
        label,
        shellId: ctx.shellId,
        runKey: ctx.run?.runKey,
        status: 'unquantified',
        reason: ctx.unquantifiedReason,
        spanFt: ctx.spanFt,
        runSpanFt: ctx.subRunSpanFt,
        startOffsetFt: ctx.startOffsetFt,
        coverageStartT: ctx.coverageStartT,
        coverageEndT: ctx.coverageEndT,
        pitchRise: gable.pitchRise,
        isPartialSpan: ctx.isPartialSpan,
        coveredWallIds: ctx.coveredWalls.map((w) => w.id),
        layerConflicts: {},
      };
    }

    if (overlappedGableIds.has(gable.id)) {
      return {
        gableId: gable.id,
        label,
        shellId: ctx.shellId,
        runKey: ctx.run?.runKey,
        status: 'unquantified',
        reason: `${label}: overlapping gable physical coverage detected on the same exterior wall run`,
        spanFt: ctx.spanFt,
        runSpanFt: ctx.subRunSpanFt,
        startOffsetFt: ctx.startOffsetFt,
        coverageStartT: ctx.coverageStartT,
        coverageEndT: ctx.coverageEndT,
        pitchRise: gable.pitchRise,
        isPartialSpan: ctx.isPartialSpan,
        coveredWallIds: ctx.coveredWalls.map((w) => w.id),
        layerConflicts: {},
      };
    }

    const spanFt = ctx.spanFt!;
    const riseFt = (spanFt / 2) * (gable.pitchRise / 12);
    const grossAreaSf = (spanFt * riseFt) / 2;

    // GABLE-C01: validate opening deductions strictly and handle explicit confirmed zero
    let openingAreaSf = 0;
    for (const op of gable.openings ?? []) {
      const area = computeGableOpeningAreaSf(op);
      if (area === null) {
        return {
          gableId: gable.id,
          label,
          shellId: ctx.shellId,
          runKey: ctx.run?.runKey,
          status: 'unquantified',
          reason: `${label}: invalid gable opening deduction (${op.label?.trim() || op.id})`,
          spanFt,
          runSpanFt: ctx.subRunSpanFt,
          startOffsetFt: ctx.startOffsetFt,
          coverageStartT: ctx.coverageStartT,
          coverageEndT: ctx.coverageEndT,
          pitchRise: gable.pitchRise,
          riseFt,
          grossAreaSf,
          isPartialSpan: ctx.isPartialSpan,
          coveredWallIds: ctx.coveredWalls.map((w) => w.id),
          layerConflicts: {},
        };
      }
      openingAreaSf += area;
    }

    if (openingAreaSf > grossAreaSf + AREA_EPS) {
      return {
        gableId: gable.id,
        label,
        shellId: ctx.shellId,
        runKey: ctx.run?.runKey,
        status: 'unquantified',
        reason: `${label}: gable opening deductions (${openingAreaSf.toFixed(2)} SF) exceed gross gable area (${grossAreaSf.toFixed(2)} SF)`,
        spanFt,
        runSpanFt: ctx.subRunSpanFt,
        startOffsetFt: ctx.startOffsetFt,
        coverageStartT: ctx.coverageStartT,
        coverageEndT: ctx.coverageEndT,
        pitchRise: gable.pitchRise,
        riseFt,
        grossAreaSf,
        openingAreaSf,
        isPartialSpan: ctx.isPartialSpan,
        coveredWallIds: ctx.coveredWalls.map((w) => w.id),
        layerConflicts: {},
      };
    }

    // Confirmed zero net area is explicitly represented as 0 (not invalid or missing)
    const netAreaSf = Math.abs(grossAreaSf - openingAreaSf) <= AREA_EPS ? 0 : grossAreaSf - openingAreaSf;

    const consensus = resolveConsensusExteriorEnvelope(ctx.coveredWalls);
    const override = gable.envelopeOverride;
    const effectiveSheathing =
      override?.sheathing !== undefined
        ? override.sheathing
        : consensus.conflicts.sheathing
        ? undefined
        : consensus.baseSpec.sheathing;
    const sheathingIntegratesWrb = isIntegratedWrbSheathing(effectiveSheathing);

    const layerConflicts: FloorGableEvaluation['layerConflicts'] = {};
    if (override?.sheathing === undefined && consensus.conflicts.sheathing) {
      layerConflicts.sheathing = consensus.conflicts.sheathing;
    }
    if (!sheathingIntegratesWrb && override?.wrb === undefined && consensus.conflicts.wrb) {
      layerConflicts.wrb = consensus.conflicts.wrb;
    }
    if (override?.cladding === undefined && consensus.conflicts.cladding) {
      layerConflicts.cladding = consensus.conflicts.cladding;
    }

    return {
      gableId: gable.id,
      label,
      shellId: ctx.shellId,
      runKey: ctx.run?.runKey,
      status: 'measured',
      spanFt,
      runSpanFt: ctx.subRunSpanFt,
      startOffsetFt: ctx.startOffsetFt,
      coverageStartT: ctx.coverageStartT,
      coverageEndT: ctx.coverageEndT,
      pitchRise: gable.pitchRise,
      riseFt,
      grossAreaSf,
      openingAreaSf,
      netAreaSf,
      isPartialSpan: ctx.isPartialSpan,
      coveredWallIds: ctx.coveredWalls.map((w) => w.id),
      layerConflicts,
    };
  });
}

/**
 * Authoritative GABLE-ENV-R1 Floor-derived gable exterior envelope measurement module.
 * Emits distinct floor.gable.envelope.{sheathing,housewrap,cladding}.sf rows strictly above
 * wall top plates with zero inferred structural framing or window/door schedule duplication.
 */
export function measureFloorGables(
  workspaceId: string,
  state: FloorplanState,
  shells: FloorExteriorShell[]
): { rows: FloorQuantityContribution[]; excludedItems: FloorExcludedItem[] } {
  const gables = state.floorGables ?? [];
  if (gables.length === 0) return { rows: [], excludedItems: [] };

  const wallMap = new Map<string, CadWall>();
  state.walls.forEach((w) => wallMap.set(w.id, w));

  const evaluations = evaluateFloorGables(state, shells);
  const rows: FloorQuantityContribution[] = [];
  const excludedItems: FloorExcludedItem[] = [];

  for (let i = 0; i < gables.length; i++) {
    const gable = gables[i];
    const evalResult = evaluations[i];
    const source = {
      reference: `floor:gable:${gable.id}`,
      note: `${evalResult.label} · ${gable.pitchRise}:12 pitch${
        evalResult.spanFt !== undefined ? ` · ${evalResult.spanFt.toFixed(2)}' span` : ''
      }`,
    };

    if (evalResult.status === 'excluded') {
      excludedItems.push({
        family: '06_exterior_sheathing',
        code: 'floor.gable.envelope.sheathing.sf',
        label: evalResult.label,
        reason: evalResult.reason ?? 'Gable exterior envelope explicitly excluded',
        shellId: evalResult.shellId,
      });
      continue;
    }

    if (evalResult.status === 'unquantified') {
      const code = 'floor.gable.envelope.sheathing.sf';
      rows.push({
        workspaceId,
        elementId: gable.id,
        entityType: 'gable',
        shellId: evalResult.shellId,
        incidentWallIds: [...gable.wallIds],
        physicalId: `gable:${gable.id}:unresolved`,
        assemblyId: `gable_envelope:unresolved:${gable.id}`,
        code,
        categoryId: resolveCategoryId('06_exterior_sheathing', code),
        unit: 'SF',
        basis: 'symmetrical triangular gable exterior envelope above exterior wall top plate',
        source,
        status: 'unquantified',
        reason: evalResult.reason ?? `${evalResult.label}: unresolved gable configuration`,
        family: '06_exterior_sheathing',
        label: `${evalResult.label} Exterior Envelope`,
        specification: 'Gable Exterior Envelope',
      });
      continue;
    }

    const coveredWalls = evalResult.coveredWallIds
      .map((wid) => wallMap.get(wid))
      .filter((w): w is CadWall => Boolean(w));
    const consensus = resolveConsensusExteriorEnvelope(coveredWalls);
    const resolved = resolveExteriorEnvelope(consensus.baseSpec, gable.envelopeOverride);

    const netAreaSf = evalResult.netAreaSf!;
    const spanFt = evalResult.spanFt!;
    const riseFt = evalResult.riseFt!;
    const openingNote =
      (evalResult.openingAreaSf ?? 0) > 0
        ? ` - ${evalResult.openingAreaSf!.toFixed(2)} SF gable openings${
            netAreaSf === 0 ? ' (confirmed zero net area)' : ''
          }`
        : '';
    const basis = `symmetrical gable (${spanFt.toFixed(2)}' span × ${riseFt.toFixed(2)}' rise @ ${gable.pitchRise}:12 / 2${openingNote})`;

    // 1. Gable Exterior Sheathing
    const sheathCode = 'floor.gable.envelope.sheathing.sf';
    if (evalResult.layerConflicts.sheathing) {
      rows.push({
        workspaceId,
        elementId: gable.id,
        entityType: 'gable',
        shellId: evalResult.shellId,
        incidentWallIds: [...gable.wallIds],
        physicalId: `gable:${gable.id}:sheathing`,
        assemblyId: `gable_envelope:sheathing:mixed`,
        code: sheathCode,
        categoryId: resolveCategoryId('06_exterior_sheathing', sheathCode),
        unit: 'SF',
        basis,
        source,
        status: 'unquantified',
        reason: `${evalResult.label}: ${evalResult.layerConflicts.sheathing}`,
        family: '06_exterior_sheathing',
        label: 'Gable Exterior Sheathing',
        specification: 'Mixed Adjoining Wall Sheathing',
      });
    } else if (resolved.sheathing.status === 'measured') {
      rows.push({
        workspaceId,
        elementId: gable.id,
        entityType: 'gable',
        shellId: evalResult.shellId,
        incidentWallIds: [...gable.wallIds],
        physicalId: `gable:${gable.id}:sheathing`,
        assemblyId: `gable_envelope:sheathing:${resolved.sheathing.key}`,
        code: sheathCode,
        categoryId: resolveCategoryId('06_exterior_sheathing', sheathCode),
        unit: 'SF',
        basis,
        source,
        status: 'measured',
        quantity: netAreaSf,
        family: '06_exterior_sheathing',
        label: 'Gable Exterior Sheathing',
        specification: resolved.sheathing.specification,
      });
    } else if (resolved.sheathing.status === 'unresolved') {
      rows.push({
        workspaceId,
        elementId: gable.id,
        entityType: 'gable',
        shellId: evalResult.shellId,
        incidentWallIds: [...gable.wallIds],
        physicalId: `gable:${gable.id}:sheathing`,
        assemblyId: `gable_envelope:sheathing:unresolved`,
        code: sheathCode,
        categoryId: resolveCategoryId('06_exterior_sheathing', sheathCode),
        unit: 'SF',
        basis,
        source,
        status: 'unquantified',
        reason: `${evalResult.label}: ${resolved.sheathing.reason}`,
        family: '06_exterior_sheathing',
        label: 'Gable Exterior Sheathing',
        specification: 'Gable Exterior Sheathing',
      });
    } else {
      excludedItems.push({
        family: '06_exterior_sheathing',
        code: sheathCode,
        label: `${evalResult.label} — Gable Exterior Sheathing`,
        reason: resolved.sheathing.reason,
        shellId: evalResult.shellId,
      });
    }

    // 2. Gable Weather-Resistive Barrier (WRB)
    const wrbCode = 'floor.gable.envelope.housewrap.sf';
    if (evalResult.layerConflicts.wrb) {
      rows.push({
        workspaceId,
        elementId: gable.id,
        entityType: 'gable',
        shellId: evalResult.shellId,
        incidentWallIds: [...gable.wallIds],
        physicalId: `gable:${gable.id}:wrb`,
        assemblyId: `gable_envelope:wrb:mixed`,
        code: wrbCode,
        categoryId: resolveCategoryId('07_housewrap', wrbCode),
        unit: 'SF',
        basis,
        source,
        status: 'unquantified',
        reason: `${evalResult.label}: ${evalResult.layerConflicts.wrb}`,
        family: '07_housewrap',
        label: 'Gable Weather Barrier (WRB)',
        specification: 'Mixed Adjoining Wall WRB',
      });
    } else if (resolved.wrb.status === 'measured') {
      rows.push({
        workspaceId,
        elementId: gable.id,
        entityType: 'gable',
        shellId: evalResult.shellId,
        incidentWallIds: [...gable.wallIds],
        physicalId: `gable:${gable.id}:wrb`,
        assemblyId: `gable_envelope:wrb:${resolved.wrb.key}`,
        code: wrbCode,
        categoryId: resolveCategoryId('07_housewrap', wrbCode),
        unit: 'SF',
        basis,
        source,
        status: 'measured',
        quantity: netAreaSf,
        family: '07_housewrap',
        label: 'Gable Weather Barrier (WRB)',
        specification: resolved.wrb.specification,
      });
    } else if (resolved.wrb.status === 'unresolved') {
      rows.push({
        workspaceId,
        elementId: gable.id,
        entityType: 'gable',
        shellId: evalResult.shellId,
        incidentWallIds: [...gable.wallIds],
        physicalId: `gable:${gable.id}:wrb`,
        assemblyId: `gable_envelope:wrb:unresolved`,
        code: wrbCode,
        categoryId: resolveCategoryId('07_housewrap', wrbCode),
        unit: 'SF',
        basis,
        source,
        status: 'unquantified',
        reason: `${evalResult.label}: ${resolved.wrb.reason}`,
        family: '07_housewrap',
        label: 'Gable Weather Barrier (WRB)',
        specification: 'Gable Weather Barrier (WRB)',
      });
    } else {
      excludedItems.push({
        family: '07_housewrap',
        code: wrbCode,
        label: `${evalResult.label} — Gable Weather Barrier (WRB)`,
        reason: resolved.wrb.reason,
        shellId: evalResult.shellId,
      });
    }

    // 3. Gable Exterior Cladding
    const cladCode = 'floor.gable.envelope.cladding.sf';
    if (evalResult.layerConflicts.cladding) {
      rows.push({
        workspaceId,
        elementId: gable.id,
        entityType: 'gable',
        shellId: evalResult.shellId,
        incidentWallIds: [...gable.wallIds],
        physicalId: `gable:${gable.id}:cladding`,
        assemblyId: `gable_envelope:cladding:mixed`,
        code: cladCode,
        categoryId: resolveCategoryId('08_exterior_cladding', cladCode),
        unit: 'SF',
        basis,
        source,
        status: 'unquantified',
        reason: `${evalResult.label}: ${evalResult.layerConflicts.cladding}`,
        family: '08_exterior_cladding',
        label: 'Gable Exterior Cladding',
        specification: 'Mixed Adjoining Wall Cladding',
      });
    } else if (resolved.cladding.status === 'measured') {
      rows.push({
        workspaceId,
        elementId: gable.id,
        entityType: 'gable',
        shellId: evalResult.shellId,
        incidentWallIds: [...gable.wallIds],
        physicalId: `gable:${gable.id}:cladding`,
        assemblyId: `gable_envelope:cladding:${resolved.cladding.key}`,
        code: cladCode,
        categoryId: resolveCategoryId('08_exterior_cladding', cladCode),
        unit: 'SF',
        basis,
        source,
        status: 'measured',
        quantity: netAreaSf,
        family: '08_exterior_cladding',
        label: 'Gable Exterior Cladding',
        specification: resolved.cladding.specification,
      });
    } else if (resolved.cladding.status === 'unresolved') {
      rows.push({
        workspaceId,
        elementId: gable.id,
        entityType: 'gable',
        shellId: evalResult.shellId,
        incidentWallIds: [...gable.wallIds],
        physicalId: `gable:${gable.id}:cladding`,
        assemblyId: `gable_envelope:cladding:unresolved`,
        code: cladCode,
        categoryId: resolveCategoryId('08_exterior_cladding', cladCode),
        unit: 'SF',
        basis,
        source,
        status: 'unquantified',
        reason: `${evalResult.label}: ${resolved.cladding.reason}`,
        family: '08_exterior_cladding',
        label: 'Gable Exterior Cladding',
        specification: 'Gable Exterior Cladding',
      });
    } else {
      excludedItems.push({
        family: '08_exterior_cladding',
        code: cladCode,
        label: `${evalResult.label} — Gable Exterior Cladding`,
        reason: resolved.cladding.reason,
        shellId: evalResult.shellId,
      });
    }
  }

  return { rows, excludedItems };
}

/**
 * Preserves confirmed gable physical coverage when an exterior wall is subdivided into
 * two collinear segments (GABLE-C02). Replaces oldWallId with [segAId, segBId] in place.
 */
export function reconcileFloorGablesAfterWallSplit(
  gables: FloorGableSpec[] | undefined,
  oldWallId: string,
  newWallIds: [string, string]
): FloorGableSpec[] | undefined {
  if (!gables || gables.length === 0) return gables;
  let changed = false;
  const next = gables.map((g) => {
    const idx = g.wallIds.indexOf(oldWallId);
    if (idx === -1) return g;
    changed = true;
    const updated = [...g.wallIds];
    updated.splice(idx, 1, newWallIds[0], newWallIds[1]);
    return { ...g, wallIds: updated };
  });
  return changed ? next : gables;
}

/**
 * Preserves confirmed gable physical coverage when two collinear exterior wall segments
 * are merged into a single surviving wall ID (GABLE-C02).
 */
export function reconcileFloorGablesAfterWallMerge(
  gables: FloorGableSpec[] | undefined,
  removedWallId: string,
  survivingWallId: string
): FloorGableSpec[] | undefined {
  if (!gables || gables.length === 0) return gables;
  let changed = false;
  const next = gables.map((g) => {
    if (!g.wallIds.includes(removedWallId)) return g;
    changed = true;
    const updated: string[] = [];
    for (const wid of g.wallIds) {
      const mapped = wid === removedWallId ? survivingWallId : wid;
      if (!updated.includes(mapped)) updated.push(mapped);
    }
    return { ...g, wallIds: updated };
  });
  return changed ? next : gables;
}

/**
 * Reconciles Floor gable wall references across general wall topology mutations
 * (partitionCrossingWalls, deduplicateWalls, healCollinearWallsAtNodes, and room/wall deletion).
 *
 * - Split/partitioned wall -> replaces oldWallId with the collinear sub-segments covering it.
 * - Merged/healed/deduplicated wall -> replaces oldWallId with the surviving collinear wall covering it.
 * - Partial wall deletion -> retains the missing wallId so the gable reports unresolved coverage (GABLE-C02).
 * - Complete deletion (removeCompletelyDeleted: true and zero surviving walls) -> removes the orphaned gable.
 */
export function reconcileFloorGablesAfterWallTopology(
  gables: FloorGableSpec[] | undefined,
  prevNodes: CadNode[],
  prevWalls: CadWall[],
  nextNodes: CadNode[],
  nextWalls: CadWall[],
  options?: { removeCompletelyDeleted?: boolean }
): FloorGableSpec[] | undefined {
  if (!gables || gables.length === 0) return gables;

  const prevNodeMap = new Map<string, CadNode>(prevNodes.map((n) => [n.id, n]));
  const prevWallMap = new Map<string, CadWall>(prevWalls.map((w) => [w.id, w]));
  const nextNodeMap = new Map<string, CadNode>(nextNodes.map((n) => [n.id, n]));
  const nextWallMap = new Map<string, CadWall>(nextWalls.map((w) => [w.id, w]));

  const TOL = 0.05;
  let changed = false;
  const reconciled: FloorGableSpec[] = [];

  for (const gable of gables) {
    const updatedWallIds: string[] = [];
    let gableChanged = false;

    for (const wid of gable.wallIds) {
      if (nextWallMap.has(wid)) {
        if (!updatedWallIds.includes(wid)) updatedWallIds.push(wid);
        continue;
      }

      const prevWall = prevWallMap.get(wid);
      const p1 = prevWall ? prevNodeMap.get(prevWall.startNodeId) : undefined;
      const p2 = prevWall ? prevNodeMap.get(prevWall.endNodeId) : undefined;
      if (!prevWall || !p1 || !p2) {
        if (!updatedWallIds.includes(wid)) updatedWallIds.push(wid);
        continue;
      }

      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const segLen = Math.hypot(dx, dy);
      if (segLen <= 1e-6) {
        if (!updatedWallIds.includes(wid)) updatedWallIds.push(wid);
        continue;
      }
      const ux = dx / segLen;
      const uy = dy / segLen;

      const collinearNext: Array<{ id: string; t0: number; t1: number }> = [];
      for (const nw of nextWalls) {
        const q1 = nextNodeMap.get(nw.startNodeId);
        const q2 = nextNodeMap.get(nw.endNodeId);
        if (!q1 || !q2) continue;
        const perp1 = Math.abs((q1.x - p1.x) * uy - (q1.y - p1.y) * ux);
        const perp2 = Math.abs((q2.x - p1.x) * uy - (q2.y - p1.y) * ux);
        if (perp1 > TOL || perp2 > TOL) continue;
        const a = (q1.x - p1.x) * ux + (q1.y - p1.y) * uy;
        const b = (q2.x - p1.x) * ux + (q2.y - p1.y) * uy;
        collinearNext.push({ id: nw.id, t0: Math.min(a, b), t1: Math.max(a, b) });
      }

      // Case A: Split / partition — contiguous collinear sub-segments covering [0, segLen]
      const contained = collinearNext
        .filter((c) => c.t0 >= -TOL && c.t1 <= segLen + TOL && c.t1 - c.t0 > 1e-4)
        .sort((a, b) => a.t0 - b.t0);
      let coveredEnd = 0;
      let isFullPartition = contained.length > 0 && contained[0].t0 <= TOL;
      if (isFullPartition) {
        for (const c of contained) {
          if (c.t0 > coveredEnd + TOL) {
            isFullPartition = false;
            break;
          }
          coveredEnd = Math.max(coveredEnd, c.t1);
        }
        if (coveredEnd < segLen - TOL) isFullPartition = false;
      }

      if (isFullPartition) {
        gableChanged = true;
        for (const c of contained) {
          if (!updatedWallIds.includes(c.id)) updatedWallIds.push(c.id);
        }
        continue;
      }

      // Case B: Merge / heal / deduplicate — single collinear wall covering [0, segLen]
      const covering = collinearNext.find((c) => c.t0 <= TOL && c.t1 >= segLen - TOL);
      if (covering) {
        gableChanged = true;
        if (!updatedWallIds.includes(covering.id)) updatedWallIds.push(covering.id);
        continue;
      }

      // Case C: True deletion — keep missing wallId so partial deletion reports unresolved coverage
      if (!updatedWallIds.includes(wid)) updatedWallIds.push(wid);
    }

    const hasAnySurvivingWall = updatedWallIds.some((wid) => nextWallMap.has(wid));
    if (options?.removeCompletelyDeleted && !hasAnySurvivingWall) {
      changed = true;
      continue;
    }

    if (gableChanged) {
      changed = true;
      reconciled.push({ ...gable, wallIds: updatedWallIds });
    } else {
      reconciled.push(gable);
    }
  }

  if (!changed) return gables;
  return reconciled.length > 0 ? reconciled : undefined;
}

export interface FloorGableCanvasOverlay {
  gableId: string;
  label: string;
  pitchRise: number;
  status: 'measured' | 'excluded' | 'unquantified';
  isPartialSpan: boolean;
  spanFt: number;
  startOffsetFt: number;
  /** Exact exterior-face world start point of the gable coverage interval. */
  startPt: Point2D;
  /** Exact exterior-face world end point of the gable coverage interval. */
  endPt: Point2D;
  /** Unit outward normal pointing away from the building interior. */
  outwardNormal: Point2D;
  /** Compass label derived from outwardNormal (e.g. "North", "East", "SE"). */
  orientationLabel: string;
  wallIds: string[];
}

function compassLabelFromNormal(n: Point2D): string {
  // Canvas Y increases downward: -Y is North, +Y is South, +X is East, -X is West
  const deg = (Math.atan2(-n.y, n.x) * 180) / Math.PI;
  const norm = ((deg % 360) + 360) % 360;
  if (norm >= 337.5 || norm < 22.5) return 'East';
  if (norm < 67.5) return 'NE';
  if (norm < 112.5) return 'North';
  if (norm < 157.5) return 'NW';
  if (norm < 202.5) return 'West';
  if (norm < 247.5) return 'SW';
  if (norm < 292.5) return 'South';
  return 'SE';
}

function pointInPolygon2D(pt: Point2D, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Computes exact exterior-face canvas indicator geometry and compass orientation for every
 * non-excluded FloorGableSpec anchored to a closed exterior shell.
 */
export function computeFloorGableCanvasOverlays(
  state: FloorplanState,
  shells: FloorExteriorShell[]
): FloorGableCanvasOverlay[] {
  const gables = state.floorGables ?? [];
  if (gables.length === 0) return [];

  const wallMap = new Map<string, CadWall>();
  state.walls.forEach((w) => wallMap.set(w.id, w));

  const shellById = new Map<string, FloorExteriorShell>(shells.map((s) => [s.id, s]));
  const runs = buildShellCollinearExteriorRuns(shells, wallMap);
  const runByKey = new Map<string, CollinearExteriorWallRun>(runs.map((r) => [r.runKey, r]));
  const evaluations = evaluateFloorGables(state, shells);

  const overlays: FloorGableCanvasOverlay[] = [];
  for (let i = 0; i < gables.length; i++) {
    const gable = gables[i];
    const evalRes = evaluations[i];
    if (gable.excluded || !evalRes || !evalRes.runKey || !evalRes.shellId) continue;
    const run = runByKey.get(evalRes.runKey);
    const shell = shellById.get(evalRes.shellId);
    if (!run || !shell || shell.exteriorFacePolygon.length < 3) continue;

    const covStart = evalRes.coverageStartT ?? 0;
    const covEnd = evalRes.coverageEndT ?? run.totalSpanFt;
    if (covEnd - covStart <= LENGTH_EPS) continue;

    const startPt: Point2D = {
      x: run.startPt.x + run.dir.x * covStart,
      y: run.startPt.y + run.dir.y * covStart,
    };
    const endPt: Point2D = {
      x: run.startPt.x + run.dir.x * covEnd,
      y: run.startPt.y + run.dir.y * covEnd,
    };

    // Determine outward normal by probing a small offset from midpoint against exteriorFacePolygon
    const mid: Point2D = { x: (startPt.x + endPt.x) / 2, y: (startPt.y + endPt.y) / 2 };
    const candA: Point2D = { x: -run.dir.y, y: run.dir.x };
    const candB: Point2D = { x: run.dir.y, y: -run.dir.x };
    const probeA: Point2D = { x: mid.x + candA.x * 0.25, y: mid.y + candA.y * 0.25 };
    const outwardNormal = pointInPolygon2D(probeA, shell.exteriorFacePolygon) ? candB : candA;

    overlays.push({
      gableId: gable.id,
      label: evalRes.label,
      pitchRise: gable.pitchRise,
      status: evalRes.status,
      isPartialSpan: evalRes.isPartialSpan,
      spanFt: evalRes.spanFt ?? covEnd - covStart,
      startOffsetFt: evalRes.startOffsetFt ?? 0,
      startPt,
      endPt,
      outwardNormal,
      orientationLabel: compassLabelFromNormal(outwardNormal),
      wallIds: [...gable.wallIds],
    });
  }

  return overlays;
}
