/**
 * Pure zero-dependency 3x3 projective homography and bilinear image warping engine
 * for Exterior Elevation site photo perspective rectification (ELEV-PHOTO-R1-A).
 *
 * Coordinate convention: image pixel space (+x right, +y down), canonical quad order
 * [TL, TR, BR, BL] (clockwise). Guaranteed isotropic (uniform X = Y) scale on the
 * rectified facade plane when supplied with known reference rectangle Width x Height.
 */

export interface Point2D {
  x: number;
  y: number;
}

export interface Rect2D {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Row-major 3x3 projective homography matrix. */
export type Mat3 = [
  number, number, number,
  number, number, number,
  number, number, number
];

export interface PhotoReferencePreset {
  id: string;
  label: string;
  widthFeet: number;
  heightFeet: number;
}

export const RESIDENTIAL_PHOTO_REFERENCE_PRESETS: readonly PhotoReferencePreset[] = [
  { id: 'garage_16x7', label: "16' × 7' Double Garage Door", widthFeet: 16, heightFeet: 7 },
  { id: 'garage_9x7', label: "9' × 7' Single Garage Door", widthFeet: 9, heightFeet: 7 },
  { id: 'garage_8x7', label: "8' × 7' Single Garage Door", widthFeet: 8, heightFeet: 7 },
  { id: 'entry_3x6_8', label: '3\' × 6\'-8" Entry Door', widthFeet: 3, heightFeet: 6 + 8 / 12 },
  { id: 'patio_6x6_8', label: '6\' × 6\'-8" Patio Slider', widthFeet: 6, heightFeet: 6 + 8 / 12 },
] as const;

export type QuadValidationResult =
  | { ok: true; quad: [Point2D, Point2D, Point2D, Point2D]; areaPx2: number }
  | { ok: false; error: string };

const MIN_POINT_DISTANCE_PX = 2;
const MIN_QUAD_AREA_PX2 = 25;
const EPSILON = 1e-10;

function cross2D(a: Point2D, b: Point2D, c: Point2D): number {
  return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
}

function dist2D(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Validates that 4 points form a strictly convex, non-degenerate quadrilateral
 * and returns them in canonical clockwise image order [TL, TR, BR, BL].
 */
export function validatePerspectiveQuad(points: readonly Point2D[]): QuadValidationResult {
  if (!Array.isArray(points) || points.length !== 4) {
    return { ok: false, error: 'Exactly 4 corner points are required.' };
  }
  for (const p of points) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      return { ok: false, error: 'All 4 corner points must have finite coordinates.' };
    }
  }
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      if (dist2D(points[i], points[j]) < MIN_POINT_DISTANCE_PX) {
        return { ok: false, error: 'Corner points are too close together or duplicated.' };
      }
    }
  }

  // Sort cyclically around centroid by angle in image space (+x right, +y down).
  // Increasing atan2(y - cy, x - cx) traces clockwise in image coordinates.
  const cx = (points[0].x + points[1].x + points[2].x + points[3].x) / 4;
  const cy = (points[0].y + points[1].y + points[2].y + points[3].y) / 4;
  const cyclic = [...points].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx)
  );

  // Rotate so top-left (smallest x + y) is index 0
  let tlIndex = 0;
  let minSum = cyclic[0].x + cyclic[0].y;
  for (let i = 1; i < 4; i++) {
    const sum = cyclic[i].x + cyclic[i].y;
    if (sum < minSum) {
      minSum = sum;
      tlIndex = i;
    }
  }
  const ordered: [Point2D, Point2D, Point2D, Point2D] = [
    cyclic[tlIndex],
    cyclic[(tlIndex + 1) % 4],
    cyclic[(tlIndex + 2) % 4],
    cyclic[(tlIndex + 3) % 4],
  ];

  // Check strict convexity: all 4 consecutive cross products must be strictly positive
  // (clockwise in image coordinates where +y is down).
  for (let i = 0; i < 4; i++) {
    const c = cross2D(ordered[i], ordered[(i + 1) % 4], ordered[(i + 2) % 4]);
    if (c <= EPSILON) {
      return {
        ok: false,
        error: 'Corner points must form a strictly convex quadrilateral (no collinear or concave corners).',
      };
    }
  }

  // Verify the original user-supplied order wasn't a self-intersecting bowtie?
  // Note: sorting cyclically handles arbitrary click order cleanly, while strict convexity
  // rejects any concave triangle+interior point configuration!
  // Compute shoelace area:
  let area2 = 0;
  for (let i = 0; i < 4; i++) {
    const curr = ordered[i];
    const next = ordered[(i + 1) % 4];
    area2 += curr.x * next.y - next.x * curr.y;
  }
  const areaPx2 = Math.abs(area2) * 0.5;
  if (areaPx2 < MIN_QUAD_AREA_PX2) {
    return { ok: false, error: 'Selected reference quadrilateral is too small to rectify accurately.' };
  }

  return { ok: true, quad: ordered, areaPx2 };
}

/** Inverts a 3x3 matrix using exact cofactors, normalized so M[8] = 1 when non-zero. */
export function invertMat3(m: Mat3): Mat3 | null {
  const [a, b, c, d, e, f, g, h, i] = m;
  const c00 = e * i - f * h;
  const c01 = -(d * i - f * g);
  const c02 = d * h - e * g;
  const c10 = -(b * i - c * h);
  const c11 = a * i - c * g;
  const c12 = -(a * h - b * g);
  const c20 = b * f - c * e;
  const c21 = -(a * f - c * d);
  const c22 = a * e - b * d;

  const det = a * c00 + b * c01 + c * c02;
  if (!Number.isFinite(det) || Math.abs(det) < EPSILON) {
    return null;
  }

  const inv: Mat3 = [
    c00 / det, c10 / det, c20 / det,
    c01 / det, c11 / det, c21 / det,
    c02 / det, c12 / det, c22 / det,
  ];
  if (Math.abs(inv[8]) > EPSILON) {
    const s = 1 / inv[8];
    return [
      inv[0] * s, inv[1] * s, inv[2] * s,
      inv[3] * s, inv[4] * s, inv[5] * s,
      inv[6] * s, inv[7] * s, 1,
    ];
  }
  return inv;
}

/** Applies a 3x3 projective homography to a 2D point, returning projected (x, y) and homogeneous w. */
export function applyHomography(h: Mat3, pt: Point2D): { x: number; y: number; w: number } {
  const w = h[6] * pt.x + h[7] * pt.y + h[8];
  const x = (h[0] * pt.x + h[1] * pt.y + h[2]) / w;
  const y = (h[3] * pt.x + h[4] * pt.y + h[5]) / w;
  return { x, y, w };
}

/**
 * Solves the exact 8-DOF 3x3 projective homography mapping `srcQuad` -> `dstQuad`
 * using Gaussian elimination with partial pivoting (zero external dependencies).
 */
export function solveHomography3x3(
  srcQuad: readonly [Point2D, Point2D, Point2D, Point2D],
  dstQuad: readonly [Point2D, Point2D, Point2D, Point2D]
): { ok: true; forward: Mat3; inverse: Mat3 } | { ok: false; error: string } {
  // Build augmented 8x9 matrix [A | b]
  const A: number[][] = [];
  for (let k = 0; k < 4; k++) {
    const { x, y } = srcQuad[k];
    const { x: u, y: v } = dstQuad[k];
    A.push([x, y, 1, 0, 0, 0, -x * u, -y * u, u]);
    A.push([0, 0, 0, x, y, 1, -x * v, -y * v, v]);
  }

  // Gaussian elimination with partial pivoting
  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(A[col][col]);
    for (let row = col + 1; row < n; row++) {
      const v = Math.abs(A[row][col]);
      if (v > maxAbs) {
        maxAbs = v;
        pivotRow = row;
      }
    }
    if (!Number.isFinite(maxAbs) || maxAbs < EPSILON) {
      return { ok: false, error: 'Degenerate perspective transform: corner points cannot be solved.' };
    }
    if (pivotRow !== col) {
      const tmp = A[col];
      A[col] = A[pivotRow];
      A[pivotRow] = tmp;
    }

    const pivot = A[col][col];
    for (let j = col; j <= n; j++) {
      A[col][j] /= pivot;
    }
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row][col];
      if (factor === 0) continue;
      for (let j = col; j <= n; j++) {
        A[row][j] -= factor * A[col][j];
      }
    }
  }

  const forward: Mat3 = [
    A[0][n], A[1][n], A[2][n],
    A[3][n], A[4][n], A[5][n],
    A[6][n], A[7][n], 1,
  ];
  if (!forward.every(Number.isFinite)) {
    return { ok: false, error: 'Homography solution produced non-finite values.' };
  }
  const inverse = invertMat3(forward);
  if (!inverse) {
    return { ok: false, error: 'Homography matrix is singular and cannot be inverted.' };
  }
  return { ok: true, forward, inverse };
}

export interface RectifiedProjectionOptions {
  /** Maximum output canvas edge in pixels (default 2400). */
  maxEdgePx?: number;
  /** Maximum expansion margin around the reference rectangle in multiples of max(refW, refH) (default 3.0). */
  maxExpansionRatio?: number;
  /** Minimum projective w denominator before treating a corner as near/past the horizon (default 0.15). */
  minHorizonW?: number;
}

export type RectifiedProjectionResult =
  | {
      ok: true;
      canonicalSrcQuad: [Point2D, Point2D, Point2D, Point2D];
      dstWidth: number;
      dstHeight: number;
      dstReferenceRect: Rect2D;
      forwardHomography: Mat3;
      inverseHomography: Mat3;
      /** Exact isotropic scale (world feet per rectified pixel, equal along X and Y). */
      feetPerPixel: number;
      horizonClamped: boolean;
      scaleFactor: number;
    }
  | { ok: false; error: string };

/**
 * Computes an isotropic full-facade perspective rectification projection from 4 corner pins
 * placed on a known rectangular feature (Width x Height in canonical feet).
 *
 * Never crops strictly to the 4 pins: projects the entire source image through the homography
 * with safe horizon clamping so surrounding walls, gables, and openings stay visible for tracing.
 */
export function computeRectifiedProjection(
  imageWidth: number,
  imageHeight: number,
  srcQuad: readonly Point2D[],
  refWidthFeet: number,
  refHeightFeet: number,
  options: RectifiedProjectionOptions = {}
): RectifiedProjectionResult {
  if (!Number.isFinite(imageWidth) || imageWidth <= 0 || !Number.isFinite(imageHeight) || imageHeight <= 0) {
    return { ok: false, error: 'Source image dimensions must be positive numbers.' };
  }
  if (!Number.isFinite(refWidthFeet) || refWidthFeet <= 0 || !Number.isFinite(refHeightFeet) || refHeightFeet <= 0) {
    return { ok: false, error: 'Reference rectangle width and height must be positive numbers.' };
  }

  const quadCheck = validatePerspectiveQuad(srcQuad);
  if (quadCheck.ok === false) return { ok: false, error: quadCheck.error };
  const quad = quadCheck.quad;

  const maxEdgePx = options.maxEdgePx ?? 2400;
  const maxExpansionRatio = options.maxExpansionRatio ?? 3.0;
  const minHorizonW = options.minHorizonW ?? 0.15;

  // Estimate native pixel density along the reference rectangle without distorting aspect ratio
  const avgSrcW = 0.5 * (dist2D(quad[0], quad[1]) + dist2D(quad[3], quad[2]));
  const avgSrcH = 0.5 * (dist2D(quad[0], quad[3]) + dist2D(quad[1], quad[2]));
  const pxPerFoot = Math.max(avgSrcW / refWidthFeet, avgSrcH / refHeightFeet);
  const provRefW = refWidthFeet * pxPerFoot;
  const provRefH = refHeightFeet * pxPerFoot;

  const provDstQuad: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 0, y: 0 },
    { x: provRefW, y: 0 },
    { x: provRefW, y: provRefH },
    { x: 0, y: provRefH },
  ];

  const provSolved = solveHomography3x3(quad, provDstQuad);
  if (provSolved.ok === false) return { ok: false, error: provSolved.error };

  // Project all 4 corners of the full source image to keep the entire surrounding facade in frame
  const imageCorners: Point2D[] = [
    { x: 0, y: 0 },
    { x: imageWidth, y: 0 },
    { x: imageWidth, y: imageHeight },
    { x: 0, y: imageHeight },
  ];

  const maxMargin = maxExpansionRatio * Math.max(provRefW, provRefH);
  const clampMinX = -maxMargin;
  const clampMaxX = provRefW + maxMargin;
  const clampMinY = -maxMargin;
  const clampMaxY = provRefH + maxMargin;

  let minX = 0;
  let maxX = provRefW;
  let minY = 0;
  let maxY = provRefH;
  let horizonClamped = false;

  for (const corner of imageCorners) {
    const p = applyHomography(provSolved.forward, corner);
    if (!Number.isFinite(p.w) || p.w <= minHorizonW || !Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      // Corner approaches or crosses the projective horizon: expand safely up to clamp limit
      horizonClamped = true;
      minX = clampMinX;
      maxX = clampMaxX;
      minY = clampMinY;
      maxY = clampMaxY;
      break;
    }
    if (p.x < clampMinX || p.x > clampMaxX || p.y < clampMinY || p.y > clampMaxY) {
      horizonClamped = true;
    }
    minX = Math.min(minX, Math.max(clampMinX, p.x));
    maxX = Math.max(maxX, Math.min(clampMaxX, p.x));
    minY = Math.min(minY, Math.max(clampMinY, p.y));
    maxY = Math.max(maxY, Math.min(clampMaxY, p.y));
  }

  const rawWidth = Math.max(1, maxX - minX);
  const rawHeight = Math.max(1, maxY - minY);
  const scaleFactor = Math.min(1, maxEdgePx / Math.max(rawWidth, rawHeight));

  const dstWidth = Math.max(1, Math.round(rawWidth * scaleFactor));
  const dstHeight = Math.max(1, Math.round(rawHeight * scaleFactor));

  const dstReferenceRect: Rect2D = {
    x: (0 - minX) * scaleFactor,
    y: (0 - minY) * scaleFactor,
    width: provRefW * scaleFactor,
    height: provRefH * scaleFactor,
  };

  const finalDstQuad: [Point2D, Point2D, Point2D, Point2D] = [
    { x: dstReferenceRect.x, y: dstReferenceRect.y },
    { x: dstReferenceRect.x + dstReferenceRect.width, y: dstReferenceRect.y },
    { x: dstReferenceRect.x + dstReferenceRect.width, y: dstReferenceRect.y + dstReferenceRect.height },
    { x: dstReferenceRect.x, y: dstReferenceRect.y + dstReferenceRect.height },
  ];

  const finalSolved = solveHomography3x3(quad, finalDstQuad);
  if (finalSolved.ok === false) return { ok: false, error: finalSolved.error };

  const feetPerPixel = refWidthFeet / dstReferenceRect.width;

  return {
    ok: true,
    canonicalSrcQuad: quad,
    dstWidth,
    dstHeight,
    dstReferenceRect,
    forwardHomography: finalSolved.forward,
    inverseHomography: finalSolved.inverse,
    feetPerPixel,
    horizonClamped,
    scaleFactor,
  };
}

export interface WarpedImageBuffer {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/**
 * Inverse-maps destination pixels (optionally restricted to `cropRect`) through
 * `inverseHomography` and samples `srcRgba` using bilinear interpolation.
 * Pure typed-array implementation: runs identically in Node tests and browser canvases.
 */
export function warpImageDataBilinear(
  srcRgba: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  inverseHomography: Mat3,
  dstWidth: number,
  dstHeight: number,
  cropRect?: Rect2D
): WarpedImageBuffer {
  const startX = cropRect ? Math.max(0, Math.min(dstWidth - 1, Math.floor(cropRect.x))) : 0;
  const startY = cropRect ? Math.max(0, Math.min(dstHeight - 1, Math.floor(cropRect.y))) : 0;
  const outWidth = cropRect
    ? Math.max(1, Math.min(dstWidth - startX, Math.round(cropRect.width)))
    : dstWidth;
  const outHeight = cropRect
    ? Math.max(1, Math.min(dstHeight - startY, Math.round(cropRect.height)))
    : dstHeight;

  const out = new Uint8ClampedArray(outWidth * outHeight * 4);
  const [h0, h1, h2, h3, h4, h5, h6, h7, h8] = inverseHomography;
  const maxSrcX = srcWidth - 1;
  const maxSrcY = srcHeight - 1;

  for (let row = 0; row < outHeight; row++) {
    const dy = startY + row + 0.5;
    const rowOffset = row * outWidth * 4;
    for (let col = 0; col < outWidth; col++) {
      const dx = startX + col + 0.5;
      const w = h6 * dx + h7 * dy + h8;
      if (Math.abs(w) < EPSILON) continue;
      const sx = (h0 * dx + h1 * dy + h2) / w - 0.5;
      const sy = (h3 * dx + h4 * dy + h5) / w - 0.5;

      if (sx < 0 || sy < 0 || sx > maxSrcX || sy > maxSrcY) continue;

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(x0 + 1, maxSrcX);
      const y1 = Math.min(y0 + 1, maxSrcY);
      const fx = sx - x0;
      const fy = sy - y0;
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const idx00 = (y0 * srcWidth + x0) * 4;
      const idx10 = (y0 * srcWidth + x1) * 4;
      const idx01 = (y1 * srcWidth + x0) * 4;
      const idx11 = (y1 * srcWidth + x1) * 4;

      const outIdx = rowOffset + col * 4;
      out[outIdx] = Math.round(
        srcRgba[idx00] * w00 + srcRgba[idx10] * w10 + srcRgba[idx01] * w01 + srcRgba[idx11] * w11
      );
      out[outIdx + 1] = Math.round(
        srcRgba[idx00 + 1] * w00 + srcRgba[idx10 + 1] * w10 + srcRgba[idx01 + 1] * w01 + srcRgba[idx11 + 1] * w11
      );
      out[outIdx + 2] = Math.round(
        srcRgba[idx00 + 2] * w00 + srcRgba[idx10 + 2] * w10 + srcRgba[idx01 + 2] * w01 + srcRgba[idx11 + 2] * w11
      );
      out[outIdx + 3] = Math.round(
        srcRgba[idx00 + 3] * w00 + srcRgba[idx10 + 3] * w10 + srcRgba[idx01 + 3] * w01 + srcRgba[idx11 + 3] * w11
      );
    }
  }

  return { width: outWidth, height: outHeight, data: out };
}

/**
 * Preserves exact real-world scale when an output bitmap is downsampled to fit
 * PlanarMTO's character storage budget (`feetPerPixelFinal = feetPerPixel / downsampleRatio`).
 */
export function adjustFeetPerPixelForDownsample(
  feetPerPixel: number,
  downsampleRatio: number
): number {
  if (!Number.isFinite(feetPerPixel) || feetPerPixel <= 0) {
    throw new Error('feetPerPixel must be a positive finite number.');
  }
  if (!Number.isFinite(downsampleRatio) || downsampleRatio <= 0 || downsampleRatio > 1) {
    throw new Error('downsampleRatio must be in (0, 1].');
  }
  return feetPerPixel / downsampleRatio;
}
