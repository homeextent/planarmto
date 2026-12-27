/**
 * Stage 1 Shared 2D CAD Drafting Core — Dimension Input Controller.
 *
 * Rubber-band keyboard dimension entry delegating unit parsing to
 * `src/engine/precisionDrafting.ts` (`parseDimension`, `exactEndpoint`,
 * `exactRectangleCorner`, `rectanglePoints`).
 */

import type { Point } from '../../engine/measurements/measurementTypes';
import {
  exactEndpoint,
  exactRectangleCorner,
  parseDimension,
  rectanglePoints,
} from '../../engine/precisionDrafting';
import type { DraftSessionState } from './DraftSessionController';

export interface DimensionInputOptions {
  /** True when active workspace display units are metric (m/mm). */
  metric: boolean;
  /** Effective orthogonal constraint from `DraftingModifierController`. */
  effectiveOrtho: boolean;
}

export type DimensionResolveResult =
  | { ok: true; kind: 'point'; point: Point }
  | { ok: true; kind: 'rectangle'; end: Point; corners: Point[] }
  | { ok: false; error: string };

/**
 * Resolve a single length string (e.g. `24'`, `24' 6"`, `7.5m`, `3000mm`, `12`)
 * along the current rubber-band direction from `start` toward `cursor`.
 */
export function resolveLineDimension(
  start: Point,
  cursor: Point | null,
  rawInput: string,
  options: DimensionInputOptions
): DimensionResolveResult {
  const lengthFt = parseDimension(rawInput, options.metric);
  if (lengthFt === null) {
    return { ok: false, error: 'Enter a positive length (e.g. 24\', 24\' 6", or 7.5m).' };
  }
  if (!cursor) {
    return { ok: false, error: 'Move cursor to indicate direction before entering a length.' };
  }
  try {
    const point = exactEndpoint(start, cursor, lengthFt, options.effectiveOrtho);
    return { ok: true, kind: 'point', point };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to project length along direction.',
    };
  }
}

/**
 * Resolve a `width, depth` (or `width x depth`) string for an opposite-corner
 * rectangle from `start` into the quadrant indicated by `cursor`.
 */
export function resolveRectangleDimension(
  start: Point,
  cursor: Point | null,
  rawInput: string,
  options: DimensionInputOptions
): DimensionResolveResult {
  const parts = rawInput
    .trim()
    .split(/\s*(?:,|x|×)\s*/i)
    .filter(Boolean);
  if (parts.length !== 2) {
    return {
      ok: false,
      error: 'Enter width and depth separated by a comma or x (e.g. 40, 28 or 12m x 8m).',
    };
  }
  const widthFt = parseDimension(parts[0], options.metric);
  const depthFt = parseDimension(parts[1], options.metric);
  if (widthFt === null || depthFt === null) {
    return { ok: false, error: 'Enter positive width and depth values.' };
  }
  if (!cursor) {
    return {
      ok: false,
      error: 'Move cursor into the desired quadrant before entering rectangle dimensions.',
    };
  }
  try {
    const end = exactRectangleCorner(start, cursor, widthFt, depthFt);
    const corners = rectanglePoints(start, end);
    return { ok: true, kind: 'rectangle', end, corners };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : 'Unable to resolve rectangle opposite corner.',
    };
  }
}

/**
 * Resolve keyboard dimension entry against the active `DraftSessionState`.
 */
export function resolveDraftDimension(
  session: Readonly<DraftSessionState>,
  rawInput: string,
  options: DimensionInputOptions
): DimensionResolveResult {
  if (!session.primitive || session.points.length === 0) {
    return { ok: false, error: 'Place a starting point before entering exact dimensions.' };
  }
  const anchor = session.points[session.points.length - 1];
  if (session.primitive === 'rectangle') {
    return resolveRectangleDimension(anchor, session.cursor, rawInput, options);
  }
  return resolveLineDimension(anchor, session.cursor, rawInput, options);
}
