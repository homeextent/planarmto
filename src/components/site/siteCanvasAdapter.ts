/**
 * SITE-C1D-A — CadCanvas Adapter for Stage 1 Shared 2D Drafting Core.
 *
 * Bridges `SiteEntity[]` into `DraftingGeometryProvider` (`src/components/cad/`)
 * and maps Site tools to Stage 1 `DraftPrimitive` & `ToolConstraintSpec` with
 * zero duplicated polygon, Ortho, Hold-S, or OST loops.
 */

import type { ActiveTool } from '../../types';
import type { Point, SiteEntity } from '../../engine/measurements/measurementTypes';
import type { TrackingReference } from '../../engine/objectSnapTracking';
import type {
  DraftPrimitive,
  DraftingGeometryProvider,
  ToolConstraintSpec,
} from '../cad';

export function isSiteDrawingTool(tool: ActiveTool): boolean {
  return (
    tool === 'site_excavation' ||
    tool === 'site_trench' ||
    tool === 'site_fill' ||
    tool === 'site_hardscape' ||
    tool === 'site_landscape'
  );
}

/**
 * Map a Site drawing tool + active area sub-mode to a Stage 1 `DraftPrimitive`.
 * - `site_trench` → chained line segments (`requiresOrtho: false`, supports `Hold-S`).
 * - Area tools (`site_excavation`, `site_fill`, `site_hardscape`, `site_landscape`) →
 *   opposite-corner free-form rectangle (`isRectangleDiagonal: true`, `UWS-DRF-07`) or
 *   free-form polygon (`requiresOrtho: false`).
 */
export function resolveSitePrimitive(
  tool: ActiveTool,
  areaMode: 'rectangle' | 'polygon'
): { primitive: DraftPrimitive; chained: boolean; constraint: ToolConstraintSpec } | null {
  switch (tool) {
    case 'site_trench':
      return {
        primitive: 'line',
        chained: true,
        constraint: { requiresOrtho: false, isRectangleDiagonal: false },
      };
    case 'site_excavation':
    case 'site_fill':
    case 'site_hardscape':
    case 'site_landscape':
      return areaMode === 'polygon'
        ? {
            primitive: 'polygon',
            chained: false,
            constraint: { requiresOrtho: false, isRectangleDiagonal: false },
          }
        : {
            primitive: 'rectangle',
            chained: false,
            constraint: { requiresOrtho: false, isRectangleDiagonal: true },
          };
    default:
      return null;
  }
}

export interface SiteExcludedHandle {
  entityId: string;
  vertexIndex?: number;
  endpoint?: 'start' | 'end';
}

/**
 * Build a Stage 1 `DraftingGeometryProvider` from committed `SiteEntity[]`
 * and active draft points. Optionally excludes a vertex/endpoint currently
 * being dragged so direct handle dragging snaps cleanly to stationary geometry
 * without self-locking.
 */
export function createSiteGeometryProvider(
  entities: readonly SiteEntity[],
  draftPoints: readonly Point[],
  excludeHandle?: SiteExcludedHandle
): DraftingGeometryProvider {
  const vertices: TrackingReference[] = [];
  const seen = new Set<string>();
  const addVertex = (id: string, p: Point) => {
    const key = `${Math.round(p.x * 1e4)}:${Math.round(p.y * 1e4)}`;
    if (seen.has(key)) return;
    seen.add(key);
    vertices.push({ id, point: { x: p.x, y: p.y } });
  };

  const segments: [Point, Point][] = [];

  for (const e of entities) {
    if (e.kind === 'siteRegion') {
      const n = e.polygon.length;
      const excludedIdx =
        excludeHandle?.entityId === e.id ? excludeHandle.vertexIndex : undefined;
      for (let i = 0; i < n; i++) {
        const nextIdx = (i + 1) % n;
        if (i !== excludedIdx) {
          addVertex(`${e.id}:v:${i}`, e.polygon[i]);
        }
        if (i !== excludedIdx && nextIdx !== excludedIdx) {
          segments.push([e.polygon[i], e.polygon[nextIdx]]);
        }
      }
    } else if (e.kind === 'siteLine') {
      const excludedEnd =
        excludeHandle?.entityId === e.id ? excludeHandle.endpoint : undefined;
      if (excludedEnd !== 'start') addVertex(`${e.id}:s`, e.start);
      if (excludedEnd !== 'end') addVertex(`${e.id}:e`, e.end);
      if (!excludedEnd) {
        segments.push([e.start, e.end]);
      }
    } else if (e.kind === 'siteCount') {
      addVertex(`${e.id}:p`, e.point);
    }
  }

  return {
    getVertices: () => vertices,
    getSegments: () => segments,
    getDraftPoints: () => draftPoints,
  };
}
