/**
 * Shared OBC Part 9 Dimensional Joist Span Advisory Table, Commercial Stock-Length Cap,
 * Bay-Splitting Solver & Polygon-Clipped Bearing/Beam Line Geometry Helper.
 *
 * Pure, full Float64 precision module shared by Floor Platform (FLR-04) and Site Deck
 * Structural Framing (PR #86–#87). Engineered systems (`i_joist`, `floor_truss`) are
 * exempt from dimensional stock caps and OBC dimensional span splitting.
 */

import type { FloorJoistSpacing } from '../../types';
import type { Point, SiteDeckJoistSize, SiteDeckJoistSpacing } from './measurementTypes';

export type DimensionalJoistMaxStockFt = 16 | 20;
export type JoistBearingPlacement = 'drop' | 'flush';

export const DEFAULT_MAX_DIMENSIONAL_JOIST_STOCK_FT: DimensionalJoistMaxStockFt = 16;
export const DROP_BEAM_LAP_ALLOWANCE_FT = 1.0;

/**
 * OBC Part 9 single-span advisory limits (SPF #2, 40 psf live load) in canonical feet.
 */
export const FLOOR_DIMENSIONAL_MAX_SPAN_FT: Record<
  '2x10_spf' | '2x12_spf',
  Record<FloorJoistSpacing, number>
> = {
  '2x10_spf': {
    12: 15.0,
    16: 14.0,
    19.2: 13.0,
    24: 12.0,
  },
  '2x12_spf': {
    12: 18.0,
    16: 16.5,
    19.2: 15.5,
    24: 14.0,
  },
};

/**
 * OBC Part 9 single-span advisory limits (PT Deck joists, 40 psf live load) in canonical feet.
 */
export const DECK_DIMENSIONAL_MAX_SPAN_FT: Record<
  SiteDeckJoistSize,
  Record<SiteDeckJoistSpacing, number>
> = {
  '2x8_pt': {
    12: 11.0,
    16: 10.0,
    24: 8.5,
  },
  '2x10_pt': {
    12: 14.0,
    16: 13.0,
    24: 11.0,
  },
  '2x12_pt': {
    12: 16.0,
    16: 15.0,
    24: 13.0,
  },
};

export function getFloorDimensionalMaxSpanFt(
  system: '2x10_spf' | '2x12_spf',
  spacingInches: FloorJoistSpacing
): number {
  return FLOOR_DIMENSIONAL_MAX_SPAN_FT[system][spacingInches] ?? FLOOR_DIMENSIONAL_MAX_SPAN_FT[system][16];
}

export function getDeckDimensionalMaxSpanFt(
  joistSize: SiteDeckJoistSize,
  spacingInches: SiteDeckJoistSpacing
): number {
  return DECK_DIMENSIONAL_MAX_SPAN_FT[joistSize][spacingInches] ?? DECK_DIMENSIONAL_MAX_SPAN_FT[joistSize][16];
}

/**
 * Snaps a required piece length up to commercial 2-foot lumber increments (minimum 8'),
 * optionally capped at `maxStockLengthFt`.
 */
export function snapCommercialJoistStockFt(
  lengthFt: number,
  maxStockLengthFt?: DimensionalJoistMaxStockFt
): number {
  const snapped = Math.max(8, Math.ceil((lengthFt - 1e-9) / 2) * 2);
  return maxStockLengthFt !== undefined ? Math.min(maxStockLengthFt, snapped) : snapped;
}

export interface DimensionalJoistSpanInput {
  totalSpanFt: number;
  joistRunCount: number;
  bays: number;
  maxAllowedSpanFt: number;
  placement: JoistBearingPlacement;
  maxStockLengthFt?: DimensionalJoistMaxStockFt;
  memberLabel: string;
  spacingInches: number;
}

export interface DimensionalJoistSpanSolution {
  bays: number;
  baySpanFt: number;
  subPiecesPerBay: number;
  piecesPerRun: number;
  lapAllowanceFt: number;
  effectivePieceLenFt: number;
  stockLengthFt: number;
  totalPieceCount: number;
  totalJoistLf: number;
  maxAllowedSpanFt: number;
  maxStockLengthFt: DimensionalJoistMaxStockFt;
  exceedsObcSpan: boolean;
  obcAdvisory: string | null;
}

/**
 * Pure dimensional joist bay-splitting, lap allowance, commercial stock-length cap,
 * and OBC Part 9 span advisory solver.
 */
export function solveDimensionalJoistSpan(
  input: DimensionalJoistSpanInput
): DimensionalJoistSpanSolution {
  const maxStockLengthFt: DimensionalJoistMaxStockFt =
    input.maxStockLengthFt === 20 ? 20 : DEFAULT_MAX_DIMENSIONAL_JOIST_STOCK_FT;
  const bays = Math.max(1, Math.floor(input.bays));
  const totalSpanFt = Math.max(0, input.totalSpanFt);
  const baySpanFt = totalSpanFt / bays;

  // Commercial stock safety net: never allow a dimensional joist piece to exceed maxStockLengthFt
  const subPiecesPerBay =
    baySpanFt > maxStockLengthFt + 1e-9
      ? Math.ceil(baySpanFt / maxStockLengthFt - 1e-9)
      : 1;
  const piecesPerRun = bays * subPiecesPerBay;
  const rawPieceSpanFt = totalSpanFt / piecesPerRun;

  // Drop beam interior splice lap allowance (+1.0' when split); Flush beam hangs between beams (0')
  const lapAllowanceFt =
    piecesPerRun > 1 && input.placement === 'drop' ? DROP_BEAM_LAP_ALLOWANCE_FT : 0;
  const effectivePieceLenFt = rawPieceSpanFt + lapAllowanceFt;
  const stockLengthFt = snapCommercialJoistStockFt(effectivePieceLenFt, maxStockLengthFt);

  const totalPieceCount = input.joistRunCount * piecesPerRun;
  const totalJoistLf = input.joistRunCount * totalSpanFt;

  const exceedsObcSpan = baySpanFt > input.maxAllowedSpanFt + 1e-9;
  const obcAdvisory = exceedsObcSpan
    ? `Bay span ${baySpanFt.toFixed(2)}' exceeds OBC max ${input.maxAllowedSpanFt.toFixed(1)}' for ${input.memberLabel} @ ${input.spacingInches}" O.C. — add a bearing/beam line or upsize joists.`
    : null;

  return {
    bays,
    baySpanFt,
    subPiecesPerBay,
    piecesPerRun,
    lapAllowanceFt,
    effectivePieceLenFt,
    stockLengthFt,
    totalPieceCount,
    totalJoistLf,
    maxAllowedSpanFt: input.maxAllowedSpanFt,
    maxStockLengthFt,
    exceedsObcSpan,
    obcAdvisory,
  };
}

/**
 * Clips the infinite line `p · uAxis = axisOffset` (running along `uPerp`) to a simple
 * polygon `polygon`, returning exact interior world-coordinate segments.
 */
export function clipAxisLineToPolygon(
  polygon: readonly Point[],
  uAxis: Point,
  uPerp: Point,
  axisOffset: number
): Array<{ start: Point; end: Point }> {
  if (polygon.length < 3) return [];
  const crossings: number[] = [];
  const n = polygon.length;
  for (let i = 0; i < n; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % n];
    const da = a.x * uAxis.x + a.y * uAxis.y - axisOffset;
    const db = b.x * uAxis.x + b.y * uAxis.y - axisOffset;
    if ((da <= 0 && db > 0) || (db <= 0 && da > 0)) {
      const t = da / (da - db);
      const px = a.x + t * (b.x - a.x);
      const py = a.y + t * (b.y - a.y);
      crossings.push(px * uPerp.x + py * uPerp.y);
    }
  }
  crossings.sort((a, b) => a - b);

  const segments: Array<{ start: Point; end: Point }> = [];
  for (let i = 0; i + 1 < crossings.length; i += 2) {
    const s0 = crossings[i];
    const s1 = crossings[i + 1];
    if (s1 - s0 <= 1e-4) continue;
    segments.push({
      start: {
        x: axisOffset * uAxis.x + s0 * uPerp.x,
        y: axisOffset * uAxis.y + s0 * uPerp.y,
      },
      end: {
        x: axisOffset * uAxis.x + s1 * uPerp.x,
        y: axisOffset * uAxis.y + s1 * uPerp.y,
      },
    });
  }
  return segments;
}
