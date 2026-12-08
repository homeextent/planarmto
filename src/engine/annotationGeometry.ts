import type { CadAnnotation } from '../types';
import type { Point2D } from './cadMath';

export const ANNOTATION_MAX_TEXT_WIDTH_PX = 280;
export const ANNOTATION_PAD_X_PX = 8;
export const ANNOTATION_PAD_Y_PX = 4;
export const ANNOTATION_LINE_HEIGHT_FACTOR = 1.3;

export interface AnnotationPillLayout {
  fontSize: number;
  lineHeight: number;
  lines: string[];
  rectX: number;
  rectY: number;
  rectWidth: number;
  rectHeight: number;
}

/**
 * Pure multiline word-wrapping and pill geometry helper shared by CadCanvas rendering
 * (UWS-ANN-01) and Layer 1 Select & Move hit-testing (UWS-SEL-01) so rendered bounds
 * and clickable hit areas never drift apart.
 */
export function layoutAnnotationPill(
  ann: Pick<CadAnnotation, 'text' | 'fontSize'>,
  measureTextWidth: (text: string) => number,
  maxTextWidth = ANNOTATION_MAX_TEXT_WIDTH_PX
): AnnotationPillLayout {
  const fontSize = ann.fontSize || 14;
  const lineHeight = fontSize * ANNOTATION_LINE_HEIGHT_FACTOR;
  const lines: string[] = [];

  for (const paragraph of (ann.text || '').split('\n')) {
    if (!paragraph) {
      lines.push('');
      continue;
    }
    const words = paragraph.split(/\s+/);
    let currentLine = '';
    for (const word of words) {
      if (!word) continue;
      if (measureTextWidth(word) > maxTextWidth) {
        if (currentLine) {
          lines.push(currentLine);
          currentLine = '';
        }
        let chunk = '';
        for (const ch of word) {
          if (chunk && measureTextWidth(chunk + ch) > maxTextWidth) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        currentLine = chunk;
      } else {
        const candidate = currentLine ? `${currentLine} ${word}` : word;
        if (measureTextWidth(candidate) <= maxTextWidth) {
          currentLine = candidate;
        } else {
          lines.push(currentLine);
          currentLine = word;
        }
      }
    }
    lines.push(currentLine);
  }

  if (lines.length === 0) {
    lines.push('');
  }

  const textWidth = Math.max(fontSize, ...lines.map((line) => measureTextWidth(line)));
  const totalHeight = lines.length * lineHeight;

  return {
    fontSize,
    lineHeight,
    lines,
    rectX: -ANNOTATION_PAD_X_PX,
    rectY: -lineHeight + ANNOTATION_PAD_Y_PX,
    rectWidth: textWidth + ANNOTATION_PAD_X_PX * 2,
    rectHeight: totalHeight + ANNOTATION_PAD_Y_PX,
  };
}

/**
 * Hit-tests a screen-space point against a rotated annotation pill anchored at anchorScreen.
 */
export function isScreenPointInAnnotationPill(
  screenPoint: Point2D,
  anchorScreen: Point2D,
  rotationDeg: number,
  layout: AnnotationPillLayout,
  hitPaddingPx = 4
): boolean {
  const rad = -((rotationDeg || 0) * Math.PI) / 180;
  const dx = screenPoint.x - anchorScreen.x;
  const dy = screenPoint.y - anchorScreen.y;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const localX = dx * cos - dy * sin;
  const localY = dx * sin + dy * cos;

  return (
    localX >= layout.rectX - hitPaddingPx &&
    localX <= layout.rectX + layout.rectWidth + hitPaddingPx &&
    localY >= layout.rectY - hitPaddingPx &&
    localY <= layout.rectY + layout.rectHeight + hitPaddingPx
  );
}

/**
 * Returns the visually topmost annotation (reverse draw order) whose rotated,
 * word-wrapped pill contains screenPoint.
 */
export function hitTestAnnotations(
  annotations: readonly CadAnnotation[],
  screenPoint: Point2D,
  worldToScreen: (x: number, y: number) => Point2D,
  measureTextWidth: (text: string, fontSize: number) => number,
  hitPaddingPx = 4
): CadAnnotation | null {
  for (let i = annotations.length - 1; i >= 0; i--) {
    const ann = annotations[i];
    const fontSize = ann.fontSize || 14;
    const layout = layoutAnnotationPill(ann, (t) => measureTextWidth(t, fontSize));
    const anchor = worldToScreen(ann.x, ann.y);
    if (isScreenPointInAnnotationPill(screenPoint, anchor, ann.rotation || 0, layout, hitPaddingPx)) {
      return ann;
    }
  }
  return null;
}
