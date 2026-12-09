import type { UnderlayImage } from '../types';
import type { Point2D } from './cadMath';
import { parseDimension } from './precisionDrafting';

export type TapeMeasureSnapKind =
  | 'free'
  | 'node'
  | 'wall'
  | 'tracking'
  | 'grid'
  | 'roof'
  | 'foundation';

export type TapeMeasureUnitSystem = 'imperial' | 'metric';

export interface TapeMeasureEndpoint {
  point: Point2D;
  snapKind: TapeMeasureSnapKind;
}

export type TapeMeasureState =
  | { phase: 'idle' }
  | {
      phase: 'measuring';
      start: TapeMeasureEndpoint;
      previewEnd: TapeMeasureEndpoint;
      underlayReferenceMode: boolean;
    }
  | {
      phase: 'measured';
      start: TapeMeasureEndpoint;
      end: TapeMeasureEndpoint;
      underlayReferenceMode: boolean;
    };

export interface TapeMeasureMetrics {
  distanceFt: number;
  dxFt: number;
  dyFt: number;
  absDxFt: number;
  absDyFt: number;
  angleDeg: number;
  isDiagonal: boolean;
}

export interface UnderlayCalibrationContext {
  workspaceId: string;
  underlaySrc: string;
  worldX: number;
  worldY: number;
  feetPerPixel: number;
  naturalWidth: number;
  naturalHeight: number;
  hasCommittedGeometry: boolean;
}

export type CalibrationProposalSource = 'manual_measurement' | 'preset_verification';

export interface CalibrationReviewProposal {
  source: CalibrationProposalSource;
  context: UnderlayCalibrationContext;
  start: Point2D;
  end: Point2D;
  measuredWorldFt: number;
  nativePixelDistance: number;
  unsnappedReference: boolean;
}

export type CalibrationProposalBuildResult =
  | { ok: true; proposal: CalibrationReviewProposal }
  | { ok: false; error: string };

export type CalibrationEvaluationResult =
  | {
      ok: true;
      knownFeet: number;
      newFeetPerPixel: number;
      scaleRatio: number;
    }
  | { ok: false; error: string };

export const COMMITTED_GEOMETRY_CALIBRATION_WARNING =
  "Updating the underlay scale changes the drawing's alignment. Existing committed construction geometry and material quantities remain unchanged and may no longer align with the drawing.";

export const DEGENERATE_SEGMENT_PIXEL_EPSILON = 1e-3;
const DIAGONAL_AXIS_EPSILON_FT = 1e-4;
const METERS_PER_FOOT = 0.3048;

export function createIdleTapeMeasure(): TapeMeasureState {
  return { phase: 'idle' };
}

export function clickTapeMeasure(
  state: TapeMeasureState,
  endpoint: TapeMeasureEndpoint,
  underlayReferenceMode: boolean
): TapeMeasureState {
  if (state.phase === 'measuring') {
    return {
      phase: 'measured',
      start: state.start,
      end: endpoint,
      underlayReferenceMode: state.underlayReferenceMode && underlayReferenceMode,
    };
  }
  return {
    phase: 'measuring',
    start: endpoint,
    previewEnd: endpoint,
    underlayReferenceMode,
  };
}

export function moveTapeMeasure(
  state: TapeMeasureState,
  previewEnd: TapeMeasureEndpoint
): TapeMeasureState {
  if (state.phase !== 'measuring') return state;
  return {
    ...state,
    previewEnd,
  };
}

export function escapeTapeMeasure(state: TapeMeasureState): {
  next: TapeMeasureState;
  exitTool: boolean;
} {
  if (state.phase === 'idle') {
    return { next: state, exitTool: true };
  }
  return { next: createIdleTapeMeasure(), exitTool: false };
}

export function computeTapeMeasureMetrics(start: Point2D, end: Point2D): TapeMeasureMetrics {
  const dxFt = end.x - start.x;
  const dyFt = end.y - start.y;
  const absDxFt = Math.abs(dxFt);
  const absDyFt = Math.abs(dyFt);
  const distanceFt = Math.hypot(dxFt, dyFt);
  const angleDeg = distanceFt > 0 ? (Math.atan2(dyFt, dxFt) * 180) / Math.PI : 0;
  const isDiagonal = absDxFt > DIAGONAL_AXIS_EPSILON_FT && absDyFt > DIAGONAL_AXIS_EPSILON_FT;
  return { distanceFt, dxFt, dyFt, absDxFt, absDyFt, angleDeg, isDiagonal };
}

/** Format canonical feet to nearest 1/16" with reduced fractions and carry. */
export function formatImperialSixteenth(feet: number): string {
  if (!Number.isFinite(feet)) return `0'-0"`;
  const sign = feet < 0 ? '-' : '';
  const totalSixteenths = Math.round(Math.abs(feet) * 12 * 16);
  const wholeFeet = Math.floor(totalSixteenths / (12 * 16));
  const remainingSixteenths = totalSixteenths % (12 * 16);
  const wholeInches = Math.floor(remainingSixteenths / 16);
  const fraction = remainingSixteenths % 16;

  if (fraction === 0) {
    return `${sign}${wholeFeet}'-${wholeInches}"`;
  }

  let numerator = fraction;
  let denominator = 16;
  while (numerator % 2 === 0 && denominator > 1) {
    numerator /= 2;
    denominator /= 2;
  }
  return `${sign}${wholeFeet}'-${wholeInches} ${numerator}/${denominator}"`;
}

/** Format canonical feet to consistent metric millimetre precision (0.001 m). */
export function formatMetricMillimetre(feet: number): string {
  if (!Number.isFinite(feet)) return '0.000 m';
  const meters = feet * METERS_PER_FOOT;
  const normalized = Math.abs(meters) < 0.0005 ? 0 : meters;
  return `${normalized.toFixed(3)} m`;
}

export function formatTapeDistance(feet: number, unitSystem: TapeMeasureUnitSystem): string {
  return unitSystem === 'metric' ? formatMetricMillimetre(feet) : formatImperialSixteenth(feet);
}

export function createUnderlayCalibrationContext(
  workspaceId: string,
  underlay: UnderlayImage | undefined,
  naturalWidth: number,
  naturalHeight: number,
  hasCommittedGeometry: boolean
): UnderlayCalibrationContext | null {
  if (!underlay) return null;
  const underlaySrc = underlay.src || underlay.url || '';
  if (!underlaySrc) return null;
  if (
    !Number.isFinite(underlay.worldX) ||
    !Number.isFinite(underlay.worldY) ||
    !Number.isFinite(underlay.feetPerPixel) ||
    underlay.feetPerPixel <= 0 ||
    !Number.isFinite(naturalWidth) ||
    naturalWidth <= 0 ||
    !Number.isFinite(naturalHeight) ||
    naturalHeight <= 0
  ) {
    return null;
  }
  return {
    workspaceId,
    underlaySrc,
    worldX: underlay.worldX,
    worldY: underlay.worldY,
    feetPerPixel: underlay.feetPerPixel,
    naturalWidth,
    naturalHeight,
    hasCommittedGeometry,
  };
}

export function buildCalibrationProposal(
  context: UnderlayCalibrationContext | null,
  start: Point2D,
  end: Point2D,
  unsnappedReference: boolean,
  source: CalibrationProposalSource = 'manual_measurement'
): CalibrationProposalBuildResult {
  if (!context) {
    return {
      ok: false,
      error: 'No calibrated or loaded underlay is available in the active workspace.',
    };
  }
  if (
    !Number.isFinite(start.x) ||
    !Number.isFinite(start.y) ||
    !Number.isFinite(end.x) ||
    !Number.isFinite(end.y)
  ) {
    return { ok: false, error: 'Invalid reference coordinates.' };
  }
  if (!Number.isFinite(context.feetPerPixel) || context.feetPerPixel <= 0) {
    return { ok: false, error: 'Active underlay has an invalid source scale.' };
  }

  const imgX1 = (start.x - context.worldX) / context.feetPerPixel;
  const imgY1 = (start.y - context.worldY) / context.feetPerPixel;
  const imgX2 = (end.x - context.worldX) / context.feetPerPixel;
  const imgY2 = (end.y - context.worldY) / context.feetPerPixel;
  const nativePixelDistance = Math.hypot(imgX2 - imgX1, imgY2 - imgY1);
  const measuredWorldFt = Math.hypot(end.x - start.x, end.y - start.y);

  if (!Number.isFinite(nativePixelDistance) || nativePixelDistance <= DEGENERATE_SEGMENT_PIXEL_EPSILON) {
    return {
      ok: false,
      error: 'Measured segment is too short to calibrate. Pick two distinct points on the underlay.',
    };
  }

  return {
    ok: true,
    proposal: {
      source,
      context,
      start: { x: start.x, y: start.y },
      end: { x: end.x, y: end.y },
      measuredWorldFt,
      nativePixelDistance,
      unsnappedReference,
    },
  };
}

export function isCalibrationProposalCurrent(
  proposal: CalibrationReviewProposal | null,
  liveContext: UnderlayCalibrationContext | null
): boolean {
  if (!proposal || !liveContext) return false;
  const c = proposal.context;
  return (
    c.workspaceId === liveContext.workspaceId &&
    c.underlaySrc === liveContext.underlaySrc &&
    c.worldX === liveContext.worldX &&
    c.worldY === liveContext.worldY &&
    c.feetPerPixel === liveContext.feetPerPixel &&
    c.naturalWidth === liveContext.naturalWidth &&
    c.naturalHeight === liveContext.naturalHeight
  );
}

export function evaluateCalibrationProposal(
  proposal: CalibrationReviewProposal,
  knownDistanceText: string,
  unitSystem: TapeMeasureUnitSystem
): CalibrationEvaluationResult {
  const trimmed = knownDistanceText.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter the known drawing dimension.' };
  }

  const knownFeet = parseDimension(trimmed, unitSystem === 'metric');
  if (knownFeet === null || !Number.isFinite(knownFeet) || knownFeet <= 0) {
    return {
      ok: false,
      error:
        unitSystem === 'metric'
          ? 'Enter a positive distance (e.g. 3.81 m, 3810 mm, or 12\' 6").'
          : 'Enter a positive distance (e.g. 12\' 6", 12\'-6 1/2", 12.5 ft, or 3.81 m).',
    };
  }

  if (
    !Number.isFinite(proposal.nativePixelDistance) ||
    proposal.nativePixelDistance <= DEGENERATE_SEGMENT_PIXEL_EPSILON
  ) {
    return { ok: false, error: 'Measured segment is degenerate and cannot be calibrated.' };
  }

  const newFeetPerPixel = knownFeet / proposal.nativePixelDistance;
  if (!Number.isFinite(newFeetPerPixel) || newFeetPerPixel <= 0) {
    return { ok: false, error: 'Calculated scale is invalid.' };
  }

  const scaleRatio = newFeetPerPixel / proposal.context.feetPerPixel;
  if (!Number.isFinite(scaleRatio) || scaleRatio <= 0) {
    return { ok: false, error: 'Calculated scale ratio is invalid.' };
  }

  return {
    ok: true,
    knownFeet,
    newFeetPerPixel,
    scaleRatio,
  };
}

export interface CalibrationVerificationUpdate {
  method: 'two_point' | 'preset_confirmed';
  verifiedAt?: number;
  referenceDistanceFeet?: number;
  measuredDistanceFeet?: number;
  discrepancyRatio?: number;
}

export function applyUnderlayCalibration(
  underlay: UnderlayImage,
  newFeetPerPixel: number,
  verification?: CalibrationVerificationUpdate
): UnderlayImage {
  if (!Number.isFinite(newFeetPerPixel) || newFeetPerPixel <= 0) {
    throw new Error('Cannot apply non-positive or non-finite underlay scale.');
  }
  if (!verification) {
    return {
      ...underlay,
      feetPerPixel: newFeetPerPixel,
    };
  }
  const prev = underlay.calibration;
  const nextCalibration: NonNullable<UnderlayImage['calibration']> = {
    status: 'verified',
    method: verification.method,
    ...(prev?.presetId ? { presetId: prev.presetId } : {}),
    ...(prev?.scaleLabel ? { scaleLabel: prev.scaleLabel } : {}),
    ...(prev?.worldFeetPerPaperInch !== undefined ? { worldFeetPerPaperInch: prev.worldFeetPerPaperInch } : {}),
    ...(prev?.mixedScaleAdvisory !== undefined ? { mixedScaleAdvisory: prev.mixedScaleAdvisory } : {}),
    verifiedAt: verification.verifiedAt ?? Date.now(),
    ...(verification.referenceDistanceFeet !== undefined ? { referenceDistanceFeet: verification.referenceDistanceFeet } : {}),
    ...(verification.measuredDistanceFeet !== undefined ? { measuredDistanceFeet: verification.measuredDistanceFeet } : {}),
    ...(verification.discrepancyRatio !== undefined ? { discrepancyRatio: verification.discrepancyRatio } : {}),
  };
  return {
    ...underlay,
    feetPerPixel: newFeetPerPixel,
    calibration: nextCalibration,
  };
}

export function confirmPresetUnderlayCalibration(
  underlay: UnderlayImage,
  verification: Omit<CalibrationVerificationUpdate, 'method'>
): UnderlayImage {
  if (underlay.calibration?.status !== 'preset_unverified' || !underlay.calibration.worldFeetPerPaperInch) {
    throw new Error('Only an unverified proposed scale preset can be confirmed unchanged.');
  }
  return applyUnderlayCalibration(underlay, underlay.feetPerPixel, {
    ...verification,
    method: 'preset_confirmed',
  });
}
