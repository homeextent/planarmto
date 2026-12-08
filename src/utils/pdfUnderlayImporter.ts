// PDF processing is independent of the active CAD workspace.
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PdfPageRotation } from '../types';
import { normalizePdfRotation } from '../engine/pdfScaleCalibration';

GlobalWorkerOptions.workerSrc = workerUrl;
export const MAX_PDF_BYTES = 80 * 1024 * 1024;
export async function openBlueprintPdf(file: File) {
  if (file.size > MAX_PDF_BYTES) throw new Error('PDF exceeds the 80 MB import limit.');
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
  try { return await task.promise; } catch (error) { await task.destroy(); throw error; }
}
export type BlueprintPdf = Awaited<ReturnType<typeof openBlueprintPdf>>;

export interface BlueprintPageMetadata {
  pageWidthPoints: number;
  pageHeightPoints: number;
  rotation: PdfPageRotation;
  userUnit: number;
}

export async function inspectBlueprintPageMetadata(
  pdf: BlueprintPdf,
  pageNumber: number
): Promise<BlueprintPageMetadata> {
  const page = await pdf.getPage(pageNumber);
  try {
    const base = page.getViewport({ scale: 1 });
    return {
      pageWidthPoints: base.width,
      pageHeightPoints: base.height,
      rotation: normalizePdfRotation(page.rotate),
      userUnit: typeof page.userUnit === 'number' && Number.isFinite(page.userUnit) && page.userUnit > 0 ? page.userUnit : 1,
    };
  } finally {
    page.cleanup();
  }
}

export interface RenderedBlueprintPage {
  src: string;
  width: number;
  height: number;
  pageWidthPoints: number;
  pageHeightPoints: number;
  rotation: PdfPageRotation;
  userUnit: number;
  renderScale: number;
  downsampleRatio: number;
  pdfTransform: [number, number, number, number, number, number];
  mime: string;
  encodedChars: number;
}

export async function renderBlueprintPage(
  pdf: BlueprintPdf,
  pageNumber: number,
  edge: number,
  maxChars = 850_000,
  shouldContinue: () => boolean = () => true
): Promise<RenderedBlueprintPage> {
  const page = await pdf.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const rotation = normalizePdfRotation(page.rotate);
  const userUnit = typeof page.userUnit === 'number' && Number.isFinite(page.userUnit) && page.userUnit > 0 ? page.userUnit : 1;
  const scale = Math.min(edge / Math.max(base.width, base.height), Math.sqrt(24_000_000 / (base.width * base.height)));
  const viewport = page.getViewport({ scale });
  const pdfTransform: [number, number, number, number, number, number] = [
    viewport.transform[0],
    viewport.transform[1],
    viewport.transform[2],
    viewport.transform[3],
    viewport.transform[4],
    viewport.transform[5],
  ];
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable.');
  try {
    await page.render({ canvasContext: context, viewport, background: '#ffffff' }).promise;
    const reduced = document.createElement('canvas');
    try {
      // Preserve the requested pixel dimensions first, then downsample in bounded steps.
      for (const ratio of (edge > 1000 ? [1, .9, .8, .7, .6, .5] : [1])) {
        if (!shouldContinue()) throw new Error('Import cancelled.');
        let target = canvas;
        if (ratio !== 1) {
          reduced.width = Math.max(1, Math.floor(canvas.width * ratio));
          reduced.height = Math.max(1, Math.floor(canvas.height * ratio));
          const ctx = reduced.getContext('2d');
          if (!ctx) throw new Error('Canvas unavailable.');
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(canvas, 0, 0, reduced.width, reduced.height);
          target = reduced;
        }
        for (const [mime, quality] of [['image/png', 1], ['image/webp', .95], ['image/jpeg', .92], ['image/webp', .85], ['image/jpeg', .85], ['image/webp', .78], ['image/jpeg', .78]] as const) {
          if (!shouldContinue()) throw new Error('Import cancelled.');
          const blob = await new Promise<Blob | null>(resolve => target.toBlob(resolve, mime, quality));
          if (!blob || blob.type !== mime || 4 * Math.ceil(blob.size / 3) + 32 > maxChars) continue;
          const src = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('Image encoding failed.'));
            reader.readAsDataURL(blob);
          });
          if (src.length <= maxChars) {
            return {
              src,
              width: target.width,
              height: target.height,
              pageWidthPoints: base.width,
              pageHeightPoints: base.height,
              rotation,
              userUnit,
              renderScale: scale,
              downsampleRatio: target.width / canvas.width,
              pdfTransform,
              mime,
              encodedChars: src.length,
            };
          }
        }
      }
      throw new Error('Sheet cannot fit the available image storage budget at a usable resolution. Free project storage or choose a less detailed sheet.');
    } finally { reduced.width = 0; reduced.height = 0; }
  } finally { canvas.width = 0; canvas.height = 0; page.cleanup(); }
}
