import type { PhotoRectificationMetadata, UnderlayImage } from '../types';
import { UNDERLAY_CHARACTER_BUDGET } from '../engine/projectBudget';
import {
  adjustFeetPerPixelForDownsample,
  warpImageDataBilinear,
  type Mat3,
  type Rect2D,
} from '../engine/imagePerspectiveTransform';

export const MAX_PHOTO_BYTES = 50 * 1024 * 1024; // 50 MB per site photo

const SUPPORTED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const SUPPORTED_IMAGE_EXT_RE = /\.(jpe?g|png|webp)$/i;
const HEIC_MIME_RE = /^image\/(heic|heif)(-sequence)?$/i;
const HEIC_EXT_RE = /\.(heic|heif)$/i;

export type PhotoFileValidationResult =
  | { ok: true }
  | { ok: false; error: string; isHeic?: boolean };

/**
 * Pure file-metadata validator for Elevation site photo ingestion (ELEV-PHOTO-R1-A).
 * Accepts JPG, PNG, WebP up to 50 MB and surfaces actionable guidance for iPhone HEIC/HEIF files.
 */
export function validatePhotoFile(file: {
  name: string;
  type: string;
  size: number;
}): PhotoFileValidationResult {
  const name = (file.name || '').trim();
  const type = (file.type || '').trim().toLowerCase();

  if (HEIC_MIME_RE.test(type) || HEIC_EXT_RE.test(name)) {
    return {
      ok: false,
      isHeic: true,
      error:
        'iPhone HEIC/HEIF photos are not supported directly by your browser. Convert or export the photo as JPG or PNG and retry.',
    };
  }

  const mimeOk = SUPPORTED_IMAGE_MIMES.has(type);
  const extOk = SUPPORTED_IMAGE_EXT_RE.test(name);
  if (!mimeOk && !extOk) {
    return {
      ok: false,
      error: 'Unsupported image format. Choose a JPG, PNG, or WebP site photo.',
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: 'Selected image file is empty.' };
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return { ok: false, error: 'Site photo exceeds the 50 MB per-file import limit.' };
  }

  return { ok: true };
}

export interface EncodedPhotoUnderlay {
  src: string;
  width: number;
  height: number;
  downsampleRatio: number;
  mime: string;
  encodedChars: number;
}

/**
 * Decodes an image File into an off-screen HTMLCanvasElement while respecting EXIF orientation
 * via `createImageBitmap` (with `HTMLImageElement` fallback).
 */
export async function decodePhotoToCanvas(file: File): Promise<{
  canvas: HTMLCanvasElement;
  originalWidth: number;
  originalHeight: number;
}> {
  const check = validatePhotoFile(file);
  if (check.ok === false) throw new Error(check.error);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    try {
      canvas.width = Math.max(1, bitmap.width);
      canvas.height = Math.max(1, bitmap.height);
      ctx.drawImage(bitmap, 0, 0);
      return {
        canvas,
        originalWidth: canvas.width,
        originalHeight: canvas.height,
      };
    } finally {
      bitmap.close();
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to decode site photo. Choose a valid JPG, PNG, or WebP image.'));
      el.src = url;
    });
    canvas.width = Math.max(1, img.naturalWidth);
    canvas.height = Math.max(1, img.naturalHeight);
    ctx.drawImage(img, 0, 0);
    return {
      canvas,
      originalWidth: canvas.width,
      originalHeight: canvas.height,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Renders a perspective-rectified HTMLCanvasElement from a source photo canvas using
 * `warpImageDataBilinear`, optionally cropped to `cropRect`.
 */
export function rectifyPhotoCanvas(
  srcCanvas: HTMLCanvasElement,
  inverseHomography: Mat3,
  dstWidth: number,
  dstHeight: number,
  cropRect?: Rect2D
): HTMLCanvasElement {
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) throw new Error('Canvas 2D context unavailable.');
  const srcData = srcCtx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);

  const warped = warpImageDataBilinear(
    srcData.data,
    srcCanvas.width,
    srcCanvas.height,
    inverseHomography,
    dstWidth,
    dstHeight,
    cropRect
  );

  const outCanvas = document.createElement('canvas');
  outCanvas.width = warped.width;
  outCanvas.height = warped.height;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) throw new Error('Canvas 2D context unavailable.');
  const outImageData = outCtx.createImageData(warped.width, warped.height);
  outImageData.data.set(warped.data);
  outCtx.putImageData(outImageData, 0, 0);
  return outCanvas;
}

/**
 * Adaptively downsamples and encodes a canvas into a WebP/JPEG data URL fitting `maxChars`
 * (defaults to `UNDERLAY_CHARACTER_BUDGET = 850_000`).
 */
export async function encodeCanvasToPhotoUnderlay(
  sourceCanvas: HTMLCanvasElement,
  maxChars = UNDERLAY_CHARACTER_BUDGET,
  shouldContinue: () => boolean = () => true
): Promise<EncodedPhotoUnderlay> {
  const reduced = document.createElement('canvas');
  try {
    const maxDim = Math.max(sourceCanvas.width, sourceCanvas.height);
    const ratios = maxDim > 800 ? [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4] : [1, 0.8, 0.6];

    for (const ratio of ratios) {
      if (!shouldContinue()) throw new Error('Import cancelled.');
      let target = sourceCanvas;
      if (ratio !== 1) {
        reduced.width = Math.max(1, Math.floor(sourceCanvas.width * ratio));
        reduced.height = Math.max(1, Math.floor(sourceCanvas.height * ratio));
        const ctx = reduced.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(sourceCanvas, 0, 0, reduced.width, reduced.height);
        target = reduced;
      }

      for (const [mime, quality] of [
        ['image/webp', 0.9],
        ['image/jpeg', 0.9],
        ['image/webp', 0.82],
        ['image/jpeg', 0.82],
        ['image/webp', 0.74],
        ['image/jpeg', 0.74],
        ['image/jpeg', 0.66],
      ] as const) {
        if (!shouldContinue()) throw new Error('Import cancelled.');
        const blob = await new Promise<Blob | null>((resolve) =>
          target.toBlob(resolve, mime, quality)
        );
        if (!blob || blob.type !== mime || 4 * Math.ceil(blob.size / 3) + 32 > maxChars) continue;
        const src = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Photo encoding failed.'));
          reader.readAsDataURL(blob);
        });
        if (src.length <= maxChars) {
          return {
            src,
            width: target.width,
            height: target.height,
            downsampleRatio: target.width / sourceCanvas.width,
            mime,
            encodedChars: src.length,
          };
        }
      }
    }

    throw new Error(
      'Site photo cannot fit the available storage budget at a usable resolution. Crop tighter to the facade or free project storage.'
    );
  } finally {
    reduced.width = 0;
    reduced.height = 0;
  }
}

export interface BuildPhotoUnderlayInput {
  filename: string;
  originalWidth: number;
  originalHeight: number;
  encoded: EncodedPhotoUnderlay;
  rectification?: {
    feetPerPixelBeforeDownsample: number;
    metadata: PhotoRectificationMetadata;
  };
}

/**
 * Pure Schema v3 `UnderlayImage` constructor for Elevation site photos.
 * - Rectified photos adjust `feetPerPixel` for any budget downsampling and land as
 *   `preset_unverified` (`method: 'photo_rectification'`) requiring UTM-R1 verification.
 * - Flat / unrectified photos land as `uncalibrated` (`method: 'none'`).
 * - Always defaults to `isLocked: true` (`UWS-PRJ-11`).
 */
export function buildPhotoUnderlayImage(input: BuildPhotoUnderlayInput): UnderlayImage {
  const { filename, originalWidth, originalHeight, encoded, rectification } = input;

  if (rectification) {
    const adjustedFpp = adjustFeetPerPixelForDownsample(
      rectification.feetPerPixelBeforeDownsample,
      encoded.downsampleRatio
    );
    const scaleLabel =
      rectification.metadata.referencePresetLabel ||
      `Photo Deskew (${rectification.metadata.referenceWidthFeet.toFixed(2)}' × ${rectification.metadata.referenceHeightFeet.toFixed(2)}')`;

    return {
      src: encoded.src,
      worldX: 0,
      worldY: 0,
      feetPerPixel: adjustedFpp,
      opacity: 0.5,
      isVisible: true,
      isLocked: true,
      photoSource: {
        filename,
        originalWidth,
        originalHeight,
        width: encoded.width,
        height: encoded.height,
        rectified: true,
        rectification: rectification.metadata,
        downsampleRatio: encoded.downsampleRatio,
        mime: encoded.mime,
      },
      calibration: {
        status: 'preset_unverified',
        method: 'photo_rectification',
        scaleLabel,
      },
    };
  }

  return {
    src: encoded.src,
    worldX: 0,
    worldY: 0,
    feetPerPixel: 50 / encoded.width,
    opacity: 0.5,
    isVisible: true,
    isLocked: true,
    photoSource: {
      filename,
      originalWidth,
      originalHeight,
      width: encoded.width,
      height: encoded.height,
      rectified: false,
      downsampleRatio: encoded.downsampleRatio,
      mime: encoded.mime,
    },
    calibration: {
      status: 'uncalibrated',
      method: 'none',
    },
  };
}
