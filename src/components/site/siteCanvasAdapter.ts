/**
 * SITE-C1D-A & SITE-C1D-B — CadCanvas Adapter for Stage 1 Shared 2D Drafting Core.
 *
 * Bridges `SiteEntity[]` into `DraftingGeometryProvider` (`src/components/cad/`)
 * and maps Site Phase 1 & Phase 2 tools to Stage 1 `DraftPrimitive` & `ToolConstraintSpec`
 * with zero duplicated polygon, Ortho, Hold-S, or OST loops.
 */

import type { ActiveTool } from '../../types';
import {
  getSiteLinePoints,
  type Point,
  type SiteEntity,
} from '../../engine/measurements/measurementTypes';
import type { TrackingReference } from '../../engine/objectSnapTracking';
import {
  isSiteDeckChildEdge,
  resolveDeckEdgeIndex,
  type SiteLinearTool,
} from '../../engine/measurements/site/siteController';
import type {
  DraftPrimitive,
  DraftingGeometryProvider,
  ToolConstraintSpec,
} from '../cad';

export function isSiteLinearTool(tool: ActiveTool): tool is SiteLinearTool {
  return (
    tool === 'site_trench' ||
    tool === 'site_retaining_wall' ||
    tool === 'site_fence' ||
    tool === 'site_curb' ||
    tool === 'site_drainage'
  );
}

export function isSitePointTool(tool: ActiveTool): boolean {
  return tool === 'site_count';
}

export function isSiteDeckEdgeTool(tool: ActiveTool): boolean {
  return tool === 'site_deck_edge';
}

export function isSiteDrawingTool(tool: ActiveTool): boolean {
  return (
    tool === 'site_excavation' ||
    tool === 'site_fill' ||
    tool === 'site_hardscape' ||
    tool === 'site_landscape' ||
    tool === 'site_deck' ||
    isSiteLinearTool(tool)
  );
}

/**
 * Map a Site drawing tool + active area sub-mode to a Stage 1 `DraftPrimitive`.
 * - Linear tools (`site_trench`, `site_retaining_wall`, `site_fence`, `site_curb`, `site_drainage`) →
 *   continuous open `'polyline'` (`requiresOrtho: false`, supports `Hold-S`, Enter / double-click / `Finish run`).
 * - Area tools (`site_excavation`, `site_fill`, `site_hardscape`, `site_landscape`, `site_deck`) →
 *   opposite-corner free-form rectangle (`isRectangleDiagonal: true`, `UWS-DRF-07`) or
 *   free-form polygon (`requiresOrtho: false`).
 */
export function resolveSitePrimitive(
  tool: ActiveTool,
  areaMode: 'rectangle' | 'polygon'
): { primitive: DraftPrimitive; chained: boolean; constraint: ToolConstraintSpec } | null {
  switch (tool) {
    case 'site_trench':
    case 'site_retaining_wall':
    case 'site_fence':
    case 'site_curb':
    case 'site_drainage':
      return {
        primitive: 'polyline',
        chained: false,
        constraint: { requiresOrtho: false, isRectangleDiagonal: false },
      };
    case 'site_excavation':
    case 'site_fill':
    case 'site_hardscape':
    case 'site_landscape':
    case 'site_deck':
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
 * being dragged (plus incident Deck child edges when dragging a Deck corner)
 * so direct handle dragging snaps cleanly to stationary geometry without self-locking.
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

  const excludedDeck =
    excludeHandle?.vertexIndex !== undefined
      ? entities.find(
          (e): e is Extract<SiteEntity, { kind: 'siteRegion' }> =>
            e.id === excludeHandle.entityId && e.kind === 'siteRegion' && e.purpose === 'deck'
        )
      : undefined;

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
      // Skip child deck edges incident to a dragged Deck corner vertex
      if (excludedDeck && isSiteDeckChildEdge(e) && e.parentId === excludedDeck.id) {
        const vIdx = excludeHandle!.vertexIndex!;
        const n = excludedDeck.polygon.length;
        const edgeIdx = resolveDeckEdgeIndex(e, excludedDeck.polygon);
        const prevEdgeIdx = (vIdx - 1 + n) % n;
        if (edgeIdx === vIdx || edgeIdx === prevEdgeIdx) {
          continue;
        }
      }
      const pts = getSiteLinePoints(e);
      let excludedIdx: number | undefined;
      if (excludeHandle?.entityId === e.id) {
        if (excludeHandle.vertexIndex !== undefined) {
          excludedIdx = excludeHandle.vertexIndex;
        } else if (excludeHandle.endpoint === 'start') {
          excludedIdx = 0;
        } else if (excludeHandle.endpoint === 'end') {
          excludedIdx = pts.length - 1;
        }
      }
      for (let i = 0; i < pts.length; i++) {
        if (i !== excludedIdx) {
          addVertex(`${e.id}:v:${i}`, pts[i]);
        }
      }
      for (let i = 0; i < pts.length - 1; i++) {
        if (i !== excludedIdx && i + 1 !== excludedIdx) {
          segments.push([pts[i], pts[i + 1]]);
        }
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
