/**
 * Stage 1 Shared 2D CAD Drafting Core — Draft Session Controller.
 *
 * Single state machine for `line`, `rectangle`, `polygon`, and open `polyline` primitives with:
 * - Duplicate and collinear vertex cleanup (polygon) / consecutive duplicate cleanup (polyline)
 * - Double-click micro-vertex guard (< 6px within 300ms)
 * - Uniform polygon closure via start-vertex click, Enter, or HUD `Finish polygon`
 * - Uniform open polyline finish via double-click, Enter, or HUD `Finish run`
 * - Clean Escape step-back / cancel
 */

import type { Point } from '../../engine/measurements/measurementTypes';
import { rectanglePoints } from '../../engine/precisionDrafting';

export type DraftPrimitive = 'line' | 'rectangle' | 'polygon' | 'polyline';

export interface ClickMeta {
  screenX: number;
  screenY: number;
  timeMs: number;
}

export interface DraftSessionState {
  primitive: DraftPrimitive | null;
  points: Point[];
  cursor: Point | null;
  lastClickMeta: ClickMeta | null;
  /** When true in `line` mode, committing a segment chains the next segment from its endpoint. */
  chained: boolean;
}

export interface DraftSessionConfig {
  doubleClickWindowMs?: number;
  microVertexPx?: number;
  duplicateEpsFt?: number;
  collinearEpsFt?: number;
}

export type DraftSessionAction =
  | { type: 'noop' }
  | { type: 'ignored_micro_vertex' }
  | { type: 'point_added'; point: Point; count: number }
  | { type: 'commit_line'; start: Point; end: Point }
  | { type: 'commit_rectangle'; start: Point; end: Point; corners: Point[] }
  | { type: 'commit_polygon'; vertices: Point[] }
  | { type: 'commit_polyline'; points: Point[] }
  | { type: 'error'; message: string };

const DEFAULT_DOUBLE_CLICK_MS = 300;
const DEFAULT_MICRO_VERTEX_PX = 6;
const DEFAULT_DUPLICATE_EPS_FT = 1e-5;
const DEFAULT_COLLINEAR_EPS_FT = 1e-6;

function pointDistance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function signedPolygonArea(pts: readonly Point[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

/**
 * Strip consecutive duplicate vertices, wrap-around closing duplicate, and
 * collinear intermediate vertices while preserving all true corners.
 */
export function cleanDraftPolygonVertices(
  rawPoints: readonly Point[],
  duplicateEpsFt: number = DEFAULT_DUPLICATE_EPS_FT,
  collinearEpsFt: number = DEFAULT_COLLINEAR_EPS_FT
): Point[] {
  const deduped: Point[] = [];
  for (const pt of rawPoints) {
    if (
      deduped.length === 0 ||
      pointDistance(deduped[deduped.length - 1], pt) > duplicateEpsFt
    ) {
      deduped.push({ x: pt.x, y: pt.y });
    }
  }
  while (
    deduped.length > 1 &&
    pointDistance(deduped[0], deduped[deduped.length - 1]) <= duplicateEpsFt
  ) {
    deduped.pop();
  }
  if (deduped.length < 3) return deduped;

  let current = deduped;
  let removed = true;
  while (removed && current.length >= 3) {
    removed = false;
    const next: Point[] = [];
    for (let i = 0; i < current.length; i++) {
      const prev = current[(i - 1 + current.length) % current.length];
      const curr = current[i];
      const after = current[(i + 1) % current.length];
      const ux = curr.x - prev.x;
      const uy = curr.y - prev.y;
      const vx = after.x - curr.x;
      const vy = after.y - curr.y;
      const cross = Math.abs(ux * vy - uy * vx);
      const lenProduct = Math.hypot(ux, uy) * Math.hypot(vx, vy);
      const isCollinear =
        lenProduct <= duplicateEpsFt * duplicateEpsFt ||
        cross / lenProduct <= collinearEpsFt;
      if (isCollinear) {
        removed = true;
      } else {
        next.push(curr);
      }
    }
    current = next;
  }
  return current;
}

/**
 * Strip consecutive duplicate vertices from an open polyline while preserving
 * all intentional intermediate vertices and closed-loop runs (`points[0] === points[last]`).
 */
export function cleanDraftPolylinePoints(
  rawPoints: readonly Point[],
  duplicateEpsFt: number = DEFAULT_DUPLICATE_EPS_FT
): Point[] {
  const deduped: Point[] = [];
  for (const pt of rawPoints) {
    if (
      deduped.length === 0 ||
      pointDistance(deduped[deduped.length - 1], pt) > duplicateEpsFt
    ) {
      deduped.push({ x: pt.x, y: pt.y });
    }
  }
  return deduped;
}

export class DraftSessionController {
  private state: DraftSessionState = {
    primitive: null,
    points: [],
    cursor: null,
    lastClickMeta: null,
    chained: false,
  };

  private readonly doubleClickWindowMs: number;
  private readonly microVertexPx: number;
  private readonly duplicateEpsFt: number;
  private readonly collinearEpsFt: number;

  constructor(config: DraftSessionConfig = {}) {
    this.doubleClickWindowMs = config.doubleClickWindowMs ?? DEFAULT_DOUBLE_CLICK_MS;
    this.microVertexPx = config.microVertexPx ?? DEFAULT_MICRO_VERTEX_PX;
    this.duplicateEpsFt = config.duplicateEpsFt ?? DEFAULT_DUPLICATE_EPS_FT;
    this.collinearEpsFt = config.collinearEpsFt ?? DEFAULT_COLLINEAR_EPS_FT;
  }

  getState(): Readonly<DraftSessionState> {
    return this.state;
  }

  get points(): readonly Point[] {
    return this.state.points;
  }

  get anchor(): Point | null {
    return this.state.points.length > 0
      ? this.state.points[this.state.points.length - 1]
      : null;
  }

  get canClosePolygon(): boolean {
    return this.state.primitive === 'polygon' && this.state.points.length >= 3;
  }

  get canFinishPolyline(): boolean {
    return this.state.primitive === 'polyline' && this.state.points.length >= 2;
  }

  start(primitive: DraftPrimitive, options: { chained?: boolean } = {}): void {
    this.state = {
      primitive,
      points: [],
      cursor: null,
      lastClickMeta: null,
      chained: Boolean(options.chained),
    };
  }

  setCursor(point: Point | null): void {
    this.state = {
      ...this.state,
      cursor: point ? { x: point.x, y: point.y } : null,
    };
  }

  addPoint(
    worldPoint: Point,
    clickMeta?: ClickMeta,
    options: { isClosingVertex?: boolean } = {}
  ): DraftSessionAction {
    const { primitive, points, lastClickMeta } = this.state;
    if (!primitive) return { type: 'noop' };

    // Double-click micro-vertex guard
    if (clickMeta && lastClickMeta) {
      const dt = clickMeta.timeMs - lastClickMeta.timeMs;
      const screenDist = Math.hypot(
        clickMeta.screenX - lastClickMeta.screenX,
        clickMeta.screenY - lastClickMeta.screenY
      );
      if (dt >= 0 && dt <= this.doubleClickWindowMs && screenDist < this.microVertexPx) {
        if (primitive === 'polygon' && points.length >= 3) {
          return this.closePolygon();
        }
        if (primitive === 'polyline' && points.length >= 2) {
          return this.finishPolyline();
        }
        return { type: 'ignored_micro_vertex' };
      }
    }

    const nextClickMeta = clickMeta ?? null;

    if (primitive === 'line') {
      if (points.length === 0) {
        this.state = {
          ...this.state,
          points: [{ x: worldPoint.x, y: worldPoint.y }],
          lastClickMeta: nextClickMeta,
        };
        return { type: 'point_added', point: { ...worldPoint }, count: 1 };
      }
      const start = points[0];
      if (pointDistance(start, worldPoint) <= this.duplicateEpsFt) {
        return { type: 'error', message: 'Choose a distinct endpoint.' };
      }
      const end = { x: worldPoint.x, y: worldPoint.y };
      this.state = {
        ...this.state,
        points: this.state.chained ? [end] : [],
        lastClickMeta: nextClickMeta,
      };
      return { type: 'commit_line', start: { ...start }, end };
    }

    if (primitive === 'rectangle') {
      if (points.length === 0) {
        this.state = {
          ...this.state,
          points: [{ x: worldPoint.x, y: worldPoint.y }],
          lastClickMeta: nextClickMeta,
        };
        return { type: 'point_added', point: { ...worldPoint }, count: 1 };
      }
      const start = points[0];
      if (
        Math.abs(worldPoint.x - start.x) <= this.duplicateEpsFt ||
        Math.abs(worldPoint.y - start.y) <= this.duplicateEpsFt
      ) {
        return { type: 'error', message: 'Rectangle requires nonzero width and depth.' };
      }
      const end = { x: worldPoint.x, y: worldPoint.y };
      const corners = rectanglePoints(start, end);
      this.state = {
        ...this.state,
        points: [],
        lastClickMeta: nextClickMeta,
      };
      return { type: 'commit_rectangle', start: { ...start }, end, corners };
    }

    if (primitive === 'polygon') {
      // Polygon mode
      if (
        points.length >= 3 &&
        (options.isClosingVertex ||
          pointDistance(points[0], worldPoint) <= this.duplicateEpsFt)
      ) {
        return this.closePolygon();
      }

      if (
        points.length > 0 &&
        pointDistance(points[points.length - 1], worldPoint) <= this.duplicateEpsFt
      ) {
        return { type: 'ignored_micro_vertex' };
      }

      const nextPoints = [...points, { x: worldPoint.x, y: worldPoint.y }];
      this.state = {
        ...this.state,
        points: nextPoints,
        lastClickMeta: nextClickMeta,
      };
      return {
        type: 'point_added',
        point: { x: worldPoint.x, y: worldPoint.y },
        count: nextPoints.length,
      };
    }

    // Open polyline mode (never forces closure on points[0])
    if (
      points.length > 0 &&
      pointDistance(points[points.length - 1], worldPoint) <= this.duplicateEpsFt
    ) {
      return { type: 'ignored_micro_vertex' };
    }

    const nextPoints = [...points, { x: worldPoint.x, y: worldPoint.y }];
    this.state = {
      ...this.state,
      points: nextPoints,
      lastClickMeta: nextClickMeta,
    };
    return {
      type: 'point_added',
      point: { x: worldPoint.x, y: worldPoint.y },
      count: nextPoints.length,
    };
  }

  /** Finish active open polyline (invoked by double-click, Enter, or HUD `Finish run`). */
  finishPolyline(): DraftSessionAction {
    if (this.state.primitive !== 'polyline' || this.state.points.length < 2) {
      return { type: 'error', message: 'Add at least 2 distinct points to finish a run.' };
    }
    const cleaned = cleanDraftPolylinePoints(this.state.points, this.duplicateEpsFt);
    if (cleaned.length < 2) {
      return { type: 'error', message: 'Run requires at least 2 distinct points.' };
    }
    this.state = {
      ...this.state,
      points: [],
      lastClickMeta: null,
    };
    return { type: 'commit_polyline', points: cleaned };
  }

  /** Close active polygon (invoked by start-vertex click, Enter, or HUD `Finish polygon`). */
  closePolygon(): DraftSessionAction {
    if (this.state.primitive !== 'polygon' || this.state.points.length < 3) {
      return { type: 'error', message: 'Add at least 3 distinct corners to close a polygon.' };
    }
    const cleaned = cleanDraftPolygonVertices(
      this.state.points,
      this.duplicateEpsFt,
      this.collinearEpsFt
    );
    if (cleaned.length < 3 || Math.abs(signedPolygonArea(cleaned)) <= 1e-6) {
      return { type: 'error', message: 'Polygon must enclose a nonzero area.' };
    }
    this.state = {
      ...this.state,
      points: [],
      lastClickMeta: null,
    };
    return { type: 'commit_polygon', vertices: cleaned };
  }

  /** Remove the last placed vertex without cancelling the active primitive. */
  stepBack(): boolean {
    if (this.state.points.length === 0) return false;
    this.state = {
      ...this.state,
      points: this.state.points.slice(0, -1),
      lastClickMeta: null,
    };
    return true;
  }

  /** Cancel the active in-progress vertices while keeping the selected primitive. */
  cancel(): void {
    this.state = {
      ...this.state,
      points: [],
      cursor: null,
      lastClickMeta: null,
    };
  }

  reset(): void {
    this.state = {
      primitive: null,
      points: [],
      cursor: null,
      lastClickMeta: null,
      chained: false,
    };
  }
}
