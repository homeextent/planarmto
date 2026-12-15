import type {
  PdfPageRotation,
  UnderlayCalibrationMetadata,
  UnderlayImage,
} from '../types';
import { PROJECT_CHARACTER_BUDGET, UNDERLAY_CHARACTER_BUDGET } from './projectBudget';
import type { ProjectDocument, WorkspaceType } from './projectDocument';

export type ScaleCategory = 'imperial_architectural' | 'metric_architectural' | 'engineering_site';

export interface ArchitecturalScalePreset {
  id: string;
  category: ScaleCategory;
  label: string;
  ratioLabel: string;
  worldFeetPerPaperInch: number;
}

export const ARCHITECTURAL_SCALE_PRESETS: readonly ArchitecturalScalePreset[] = [
  // Imperial Architectural (X" = 1'-0" => worldFeetPerPaperInch = 1 / X)
  { id: 'imp_1_16', category: 'imperial_architectural', label: '1/16" = 1\'-0"', ratioLabel: '1:192', worldFeetPerPaperInch: 16 },
  { id: 'imp_3_32', category: 'imperial_architectural', label: '3/32" = 1\'-0"', ratioLabel: '1:128', worldFeetPerPaperInch: 32 / 3 },
  { id: 'imp_1_8', category: 'imperial_architectural', label: '1/8" = 1\'-0"', ratioLabel: '1:96', worldFeetPerPaperInch: 8 },
  { id: 'imp_3_16', category: 'imperial_architectural', label: '3/16" = 1\'-0"', ratioLabel: '1:64', worldFeetPerPaperInch: 16 / 3 },
  { id: 'imp_1_4', category: 'imperial_architectural', label: '1/4" = 1\'-0"', ratioLabel: '1:48', worldFeetPerPaperInch: 4 },
  { id: 'imp_3_8', category: 'imperial_architectural', label: '3/8" = 1\'-0"', ratioLabel: '1:32', worldFeetPerPaperInch: 8 / 3 },
  { id: 'imp_1_2', category: 'imperial_architectural', label: '1/2" = 1\'-0"', ratioLabel: '1:24', worldFeetPerPaperInch: 2 },
  { id: 'imp_3_4', category: 'imperial_architectural', label: '3/4" = 1\'-0"', ratioLabel: '1:16', worldFeetPerPaperInch: 4 / 3 },
  { id: 'imp_1', category: 'imperial_architectural', label: '1" = 1\'-0"', ratioLabel: '1:12', worldFeetPerPaperInch: 1 },
  { id: 'imp_1_1_2', category: 'imperial_architectural', label: '1-1/2" = 1\'-0"', ratioLabel: '1:8', worldFeetPerPaperInch: 2 / 3 },
  { id: 'imp_3', category: 'imperial_architectural', label: '3" = 1\'-0"', ratioLabel: '1:4', worldFeetPerPaperInch: 1 / 3 },

  // Metric Architectural (1:N => worldFeetPerPaperInch = N / 12)
  { id: 'met_1_20', category: 'metric_architectural', label: '1:20', ratioLabel: 'Metric', worldFeetPerPaperInch: 20 / 12 },
  { id: 'met_1_25', category: 'metric_architectural', label: '1:25', ratioLabel: 'Metric', worldFeetPerPaperInch: 25 / 12 },
  { id: 'met_1_50', category: 'metric_architectural', label: '1:50', ratioLabel: 'Metric', worldFeetPerPaperInch: 50 / 12 },
  { id: 'met_1_75', category: 'metric_architectural', label: '1:75', ratioLabel: 'Metric', worldFeetPerPaperInch: 75 / 12 },
  { id: 'met_1_100', category: 'metric_architectural', label: '1:100', ratioLabel: 'Metric', worldFeetPerPaperInch: 100 / 12 },
  { id: 'met_1_125', category: 'metric_architectural', label: '1:125', ratioLabel: 'Metric', worldFeetPerPaperInch: 125 / 12 },
  { id: 'met_1_200', category: 'metric_architectural', label: '1:200', ratioLabel: 'Metric', worldFeetPerPaperInch: 200 / 12 },
  { id: 'met_1_250', category: 'metric_architectural', label: '1:250', ratioLabel: 'Metric', worldFeetPerPaperInch: 250 / 12 },
  { id: 'met_1_500', category: 'metric_architectural', label: '1:500', ratioLabel: 'Metric', worldFeetPerPaperInch: 500 / 12 },

  // Engineering / Site (1" = X' => worldFeetPerPaperInch = X)
  { id: 'eng_10', category: 'engineering_site', label: '1" = 10\'', ratioLabel: '1:120', worldFeetPerPaperInch: 10 },
  { id: 'eng_20', category: 'engineering_site', label: '1" = 20\'', ratioLabel: '1:240', worldFeetPerPaperInch: 20 },
  { id: 'eng_30', category: 'engineering_site', label: '1" = 30\'', ratioLabel: '1:360', worldFeetPerPaperInch: 30 },
  { id: 'eng_40', category: 'engineering_site', label: '1" = 40\'', ratioLabel: '1:480', worldFeetPerPaperInch: 40 },
  { id: 'eng_50', category: 'engineering_site', label: '1" = 50\'', ratioLabel: '1:600', worldFeetPerPaperInch: 50 },
  { id: 'eng_100', category: 'engineering_site', label: '1" = 100\'', ratioLabel: '1:1200', worldFeetPerPaperInch: 100 },
] as const;

export const RESIDENTIAL_WORKSPACE_PRESETS: Readonly<Record<WorkspaceType, readonly string[]>> = {
  floor: [
    'Basement',
    'Main Floor',
    'Second Floor',
    'Third Floor',
    'Loft / Mezzanine',
    'Garage',
  ],
  foundation: [
    'Foundation',
    'Crawlspace Foundation',
    'Garage Foundation',
  ],
  roof: [
    'Roof',
    'Main Roof',
    'Garage Roof',
  ],
  elevation: [
    'Exterior Elevations',
    'Front Elevation',
    'Rear Elevation',
    'Left Elevation',
    'Right Elevation',
  ],
  site: [
    'Site Plan',
  ],
};

export const PDF_POINTS_PER_INCH = 72;
export const PRESET_VERIFICATION_TOLERANCE_RATIO = 0.005; // 0.5% review criterion
export const MAX_UNIFORM_AXIS_DISTORTION_RATIO = 0.005; // 0.5% non-uniform distortion guard

export const MAX_SESSION_PDF_DOCUMENTS = 8;
export const MAX_SESSION_TOTAL_BYTES = 200 * 1024 * 1024; // 200 MiB combined session cap
export const BATCH_BUDGET_HEADROOM_CHARS = 300_000;
export const MIN_USABLE_UNDERLAY_CHARS = 180_000;

export function getScalePresetById(id: string | undefined): ArchitecturalScalePreset | undefined {
  if (!id) return undefined;
  return ARCHITECTURAL_SCALE_PRESETS.find((p) => p.id === id);
}

export function normalizePdfRotation(rotate: number | undefined): PdfPageRotation {
  if (typeof rotate !== 'number' || !Number.isFinite(rotate)) return 0;
  const normalized = ((Math.round(rotate) % 360) + 360) % 360;
  if (normalized === 90 || normalized === 180 || normalized === 270) return normalized;
  return 0;
}

export type CustomScaleInput =
  | { mode: 'ratio'; denominator: number }
  | { mode: 'imperial'; paperInches: number; worldFeet: number }
  | { mode: 'metric'; paperMm: number; worldMeters: number };

export type CustomScaleResult =
  | { ok: true; worldFeetPerPaperInch: number; scaleLabel: string }
  | { ok: false; error: string };

export function computeCustomScaleFeetPerPaperInch(input: CustomScaleInput): CustomScaleResult {
  if (input.mode === 'ratio') {
    if (!Number.isFinite(input.denominator) || input.denominator <= 0) {
      return { ok: false, error: 'Custom scale ratio denominator must be a positive number.' };
    }
    return {
      ok: true,
      worldFeetPerPaperInch: input.denominator / 12,
      scaleLabel: `1:${Number(input.denominator.toPrecision(6))}`,
    };
  }
  if (input.mode === 'imperial') {
    if (!Number.isFinite(input.paperInches) || input.paperInches <= 0) {
      return { ok: false, error: 'Sheet inches must be a positive number.' };
    }
    if (!Number.isFinite(input.worldFeet) || input.worldFeet <= 0) {
      return { ok: false, error: 'Real-world feet must be a positive number.' };
    }
    return {
      ok: true,
      worldFeetPerPaperInch: input.worldFeet / input.paperInches,
      scaleLabel: `${Number(input.paperInches.toPrecision(4))}" = ${Number(input.worldFeet.toPrecision(4))}'`,
    };
  }
  if (!Number.isFinite(input.paperMm) || input.paperMm <= 0) {
    return { ok: false, error: 'Sheet millimetres must be a positive number.' };
  }
  if (!Number.isFinite(input.worldMeters) || input.worldMeters <= 0) {
    return { ok: false, error: 'Real-world metres must be a positive number.' };
  }
  // 1 paper inch = 25.4 mm; 1 world meter = 1 / 0.3048 ft; 25.4 / 0.3048 = 1000 / 12 exactly.
  const worldFeetPerPaperInch = (input.worldMeters / input.paperMm) * (1000 / 12);
  return {
    ok: true,
    worldFeetPerPaperInch,
    scaleLabel: `${Number(input.paperMm.toPrecision(4))} mm = ${Number(input.worldMeters.toPrecision(4))} m`,
  };
}

export interface PdfScaleCalculationInput {
  pageWidthPoints: number;
  pageHeightPoints: number;
  rasterWidth: number;
  rasterHeight: number;
  worldFeetPerPaperInch: number;
  renderScale?: number;
  downsampleRatio?: number;
}

export type PdfScaleCalculationResult =
  | {
      ok: true;
      feetPerPixel: number;
      feetPerPixelX: number;
      feetPerPixelY: number;
      axisDiscrepancyRatio: number;
      paperWidthInches: number;
      paperHeightInches: number;
      effectiveDpiX: number;
      effectiveDpiY: number;
    }
  | {
      ok: false;
      error: string;
      unsupportedNonUniformDistortion?: boolean;
      feetPerPixelX?: number;
      feetPerPixelY?: number;
      axisDiscrepancyRatio?: number;
    };

/**
 * Compute uniform world feetPerPixel from verified PDF page dimensions (72 pt/in,
 * already rotated and UserUnit-scaled by PDF.js getViewport({ scale: 1 })) and
 * final full-resolution raster pixel dimensions. Never derives scale from thumbnails.
 * Evaluates both axes and explicitly rejects material non-uniform distortion.
 */
export function computePdfScaleCalibration(
  input: PdfScaleCalculationInput
): PdfScaleCalculationResult {
  const { pageWidthPoints, pageHeightPoints, rasterWidth, rasterHeight, worldFeetPerPaperInch } = input;

  if (!Number.isFinite(pageWidthPoints) || pageWidthPoints <= 0 || !Number.isFinite(pageHeightPoints) || pageHeightPoints <= 0) {
    return { ok: false, error: 'PDF page dimensions are invalid or unavailable.' };
  }
  if (!Number.isFinite(rasterWidth) || rasterWidth <= 0 || !Number.isFinite(rasterHeight) || rasterHeight <= 0) {
    return { ok: false, error: 'Raster image dimensions are invalid.' };
  }
  if (!Number.isFinite(worldFeetPerPaperInch) || worldFeetPerPaperInch <= 0) {
    return { ok: false, error: 'Scale factor must be a positive number.' };
  }

  const paperWidthInches = pageWidthPoints / PDF_POINTS_PER_INCH;
  const paperHeightInches = pageHeightPoints / PDF_POINTS_PER_INCH;

  const effectiveDpiX = rasterWidth / paperWidthInches;
  const effectiveDpiY = rasterHeight / paperHeightInches;

  const feetPerPixelX = worldFeetPerPaperInch / effectiveDpiX;
  const feetPerPixelY = worldFeetPerPaperInch / effectiveDpiY;

  const maxAxisFpp = Math.max(feetPerPixelX, feetPerPixelY);
  const axisDiscrepancyRatio = maxAxisFpp > 0 ? Math.abs(feetPerPixelX - feetPerPixelY) / maxAxisFpp : 0;

  if (axisDiscrepancyRatio > MAX_UNIFORM_AXIS_DISTORTION_RATIO) {
    return {
      ok: false,
      unsupportedNonUniformDistortion: true,
      feetPerPixelX,
      feetPerPixelY,
      axisDiscrepancyRatio,
      error: `Non-uniform horizontal/vertical scaling detected (${(axisDiscrepancyRatio * 100).toFixed(2)}% axis discrepancy). Uniform scale presets cannot represent distorted sheets safely; use manual Tape Measure calibration.`,
    };
  }

  // Use the major axis to minimize integer canvas Math.floor truncation error.
  const feetPerPixel = pageWidthPoints >= pageHeightPoints ? feetPerPixelX : feetPerPixelY;
  if (!Number.isFinite(feetPerPixel) || feetPerPixel <= 0) {
    return { ok: false, error: 'Computed scale is invalid.' };
  }

  return {
    ok: true,
    feetPerPixel,
    feetPerPixelX,
    feetPerPixelY,
    axisDiscrepancyRatio,
    paperWidthInches,
    paperHeightInches,
    effectiveDpiX,
    effectiveDpiY,
  };
}

export function formatPdfSheetDimensions(
  pageWidthPoints: number,
  pageHeightPoints: number,
  unitSystem: 'imperial' | 'metric'
): string {
  if (!Number.isFinite(pageWidthPoints) || !Number.isFinite(pageHeightPoints) || pageWidthPoints <= 0 || pageHeightPoints <= 0) {
    return 'Unknown sheet size';
  }
  const wIn = pageWidthPoints / PDF_POINTS_PER_INCH;
  const hIn = pageHeightPoints / PDF_POINTS_PER_INCH;
  if (unitSystem === 'metric') {
    const wMm = Math.round(wIn * 25.4);
    const hMm = Math.round(hIn * 25.4);
    return `${wMm} × ${hMm} mm`;
  }
  return `${Number(wIn.toFixed(1))}" × ${Number(hIn.toFixed(1))}"`;
}

export interface PresetVerificationDiscrepancy {
  discrepancyRatio: number;
  discrepancyPercent: number;
  withinTolerance: boolean;
}

export function evaluatePresetVerificationDiscrepancy(
  measuredWorldFt: number,
  knownFeet: number
): PresetVerificationDiscrepancy | null {
  if (!Number.isFinite(measuredWorldFt) || measuredWorldFt <= 0 || !Number.isFinite(knownFeet) || knownFeet <= 0) {
    return null;
  }
  const discrepancyRatio = Math.abs(measuredWorldFt - knownFeet) / knownFeet;
  return {
    discrepancyRatio,
    discrepancyPercent: discrepancyRatio * 100,
    withinTolerance: discrepancyRatio <= PRESET_VERIFICATION_TOLERANCE_RATIO,
  };
}

export type UnderlayCalibrationDisplayKind =
  | 'uncalibrated'
  | 'preset_unverified'
  | 'verified_two_point'
  | 'verified_preset_confirmed'
  | 'legacy_unknown';

export interface UnderlayCalibrationDisplayInfo {
  kind: UnderlayCalibrationDisplayKind;
  shortLabel: string;
  detailLabel: string;
  needsVerification: boolean;
}

/**
 * Classifies an underlay's calibration state without inferring verified status
 * from absent legacy metadata (PDF-D02 / PDF-D06).
 */
export function getUnderlayCalibrationDisplay(
  underlay: UnderlayImage | undefined
): UnderlayCalibrationDisplayInfo | null {
  if (!underlay) return null;
  const cal: UnderlayCalibrationMetadata | undefined = underlay.calibration;
  if (!cal) {
    return {
      kind: 'legacy_unknown',
      shortLabel: 'Scale Unverified (Legacy)',
      detailLabel: 'Calibration status not recorded. Verify against a known dimension with Tape Measure.',
      needsVerification: true,
    };
  }
  if (cal.status === 'uncalibrated') {
    return {
      kind: 'uncalibrated',
      shortLabel: 'Uncalibrated',
      detailLabel: 'Drawing scale has not been set. Calibrate against a known dimension with Tape Measure.',
      needsVerification: true,
    };
  }
  if (cal.status === 'preset_unverified') {
    const label = cal.scaleLabel || 'Proposed Scale';
    return {
      kind: 'preset_unverified',
      shortLabel: `Proposed: ${label} (Unverified)`,
      detailLabel: `Proposed scale (${label}) is not verified drawing accuracy. Verify against a known dimension or scale bar with Tape Measure.`,
      needsVerification: true,
    };
  }
  if (cal.method === 'preset_confirmed') {
    const label = cal.scaleLabel ? ` (${cal.scaleLabel})` : '';
    return {
      kind: 'verified_preset_confirmed',
      shortLabel: `Verified Scale${label}`,
      detailLabel: `Proposed scale${label} confirmed against a known drawing reference.`,
      needsVerification: false,
    };
  }
  const presetSuffix = cal.scaleLabel ? ` (from ${cal.scaleLabel})` : '';
  return {
    kind: 'verified_two_point',
    shortLabel: 'Verified (Tape Measure)',
    detailLabel: `Calibrated by measured two-point reference${presetSuffix}.`,
    needsVerification: false,
  };
}

export const BALANCED_UNDERLAY_CHARACTER_BUDGET = 480_000;

export type PdfStorageProfile = 'balanced' | 'high_detail';

export interface ExistingUnderlayBudgetItem {
  workspaceId: string;
  workspaceName: string;
  chars: number;
}

export interface AdaptiveBatchBudgetPlan {
  ok: boolean;
  storageProfile: PdfStorageProfile;
  targetCapPerSheet: number;
  retainedProjectChars: number;
  availableForAssignments: number;
  perUnderlayBudget: number;
  projectedMaxProjectChars: number;
  isReducedBudget: boolean;
  existingUnderlays: ExistingUnderlayBudgetItem[];
  error?: string;
}

/**
 * Computes per-underlay character budgets for a batch of K persisted workspace
 * assignments while preserving PROJECT_CHARACTER_BUDGET (4,000,000) and
 * UNDERLAY_CHARACTER_BUDGET (850,000). Accounts for every persisted target
 * workspace (including duplicate page assignments across workspaces).
 */
export function computeAdaptiveBatchBudgets(
  doc: ProjectDocument,
  replacedWorkspaceIds: ReadonlySet<string>,
  persistedAssignmentCount: number,
  storageProfile: PdfStorageProfile = 'high_detail'
): AdaptiveBatchBudgetPlan {
  const targetCapPerSheet =
    storageProfile === 'balanced'
      ? BALANCED_UNDERLAY_CHARACTER_BUDGET
      : UNDERLAY_CHARACTER_BUDGET;

  const existingUnderlays: ExistingUnderlayBudgetItem[] = doc.workspaces
    .filter((w) => !replacedWorkspaceIds.has(w.id) && !!w.geometry.underlay?.src)
    .map((w) => ({
      workspaceId: w.id,
      workspaceName: w.name,
      chars: w.geometry.underlay!.src.length,
    }));

  if (persistedAssignmentCount <= 0) {
    const currentChars = JSON.stringify(doc).length;
    return {
      ok: true,
      storageProfile,
      targetCapPerSheet,
      retainedProjectChars: currentChars,
      availableForAssignments: Math.max(0, PROJECT_CHARACTER_BUDGET - currentChars - BATCH_BUDGET_HEADROOM_CHARS),
      perUnderlayBudget: targetCapPerSheet,
      projectedMaxProjectChars: currentChars,
      isReducedBudget: false,
      existingUnderlays,
    };
  }

  // Strip only the underlay src of workspaces explicitly scheduled for replacement.
  const retainedDoc = {
    ...doc,
    workspaces: doc.workspaces.map((w) => {
      if (!replacedWorkspaceIds.has(w.id) || !w.geometry.underlay) return w;
      return {
        ...w,
        geometry: {
          ...w.geometry,
          underlay: undefined,
        },
      };
    }),
  };

  const retainedProjectChars = JSON.stringify(retainedDoc).length;
  const availableForAssignments =
    PROJECT_CHARACTER_BUDGET - retainedProjectChars - BATCH_BUDGET_HEADROOM_CHARS;

  if (availableForAssignments <= 0) {
    return {
      ok: false,
      storageProfile,
      targetCapPerSheet,
      retainedProjectChars,
      availableForAssignments: 0,
      perUnderlayBudget: 0,
      projectedMaxProjectChars: retainedProjectChars,
      isReducedBudget: true,
      existingUnderlays,
      error:
        'Existing project data leaves insufficient storage budget for additional blueprints. Remove unused underlays or export a backup first.',
    };
  }

  const rawPerUnderlay = Math.floor(availableForAssignments / persistedAssignmentCount);
  const perUnderlayBudget = Math.min(targetCapPerSheet, rawPerUnderlay);

  if (perUnderlayBudget < MIN_USABLE_UNDERLAY_CHARS) {
    return {
      ok: false,
      storageProfile,
      targetCapPerSheet,
      retainedProjectChars,
      availableForAssignments,
      perUnderlayBudget,
      projectedMaxProjectChars: retainedProjectChars + perUnderlayBudget * persistedAssignmentCount,
      isReducedBudget: true,
      existingUnderlays,
      error: `Assigning ${persistedAssignmentCount} sheets would leave only ${perUnderlayBudget.toLocaleString()} characters per sheet (minimum usable is ${MIN_USABLE_UNDERLAY_CHARS.toLocaleString()}). Assign fewer sheets or free storage from existing workspaces.`,
    };
  }

  return {
    ok: true,
    storageProfile,
    targetCapPerSheet,
    retainedProjectChars,
    availableForAssignments,
    perUnderlayBudget,
    projectedMaxProjectChars: retainedProjectChars + perUnderlayBudget * persistedAssignmentCount,
    isReducedBudget: perUnderlayBudget < targetCapPerSheet,
    existingUnderlays,
  };
}
