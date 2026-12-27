/**
 * Stage 2 Foundation Option B — CadCanvas Adapter for Stage 1 Shared 2D Drafting Core.
 *
 * Bridges `FoundationEntity[]` into `DraftingGeometryProvider` (`src/components/cad/`)
 * and provides tool-to-primitive & constraint mapping so `CadCanvas.tsx` hosts
 * Foundation drafting cleanly without touching Floor, Roof, or Elevation paths.
 */

import type { ActiveTool } from '../../types';
import type { FoundationEntity, Point } from '../../engine/measurements/measurementTypes';
import { computeFoundationWallMiterPolygons } from '../../engine/measurements/foundationDrafting';
import type { TrackingReference } from '../../engine/objectSnapTracking';
import type {
  DraftPrimitive,
  DraftingGeometryProvider,
  ToolConstraintSpec,
} from '../cad';

export function isFoundationDrawingTool(tool: ActiveTool): boolean {
  return (
    tool === 'foundation_rectangle' ||
    tool === 'foundation_perimeter' ||
    tool === 'foundation_wall' ||
    tool === 'foundation_pad' ||
    tool === 'foundation_slab' ||
    tool === 'foundation_excavation' ||
    tool === 'foundation_trench' ||
    tool === 'foundation_backfill' ||
    tool === 'foundation_granular'
  );
}

/**
 * Map a Foundation tool + active rectangle/polygon sub-mode to a Stage 1 `DraftPrimitive`.
 */
export function resolveFoundationPrimitive(
  tool: ActiveTool,
  areaMode: 'rectangle' | 'polygon'
): { primitive: DraftPrimitive; chained: boolean; constraint: ToolConstraintSpec } | null {
  switch (tool) {
    case 'foundation_rectangle':
      return {
        primitive: 'rectangle',
        chained: false,
        constraint: { requiresOrtho: false, isRectangleDiagonal: true },
      };
    case 'foundation_perimeter':
      return {
        primitive: 'polygon',
        chained: false,
        constraint: { requiresOrtho: false, isRectangleDiagonal: false },
      };
    case 'foundation_wall':
      return {
        primitive: 'line',
        chained: true,
        constraint: { requiresOrtho: false, isRectangleDiagonal: false },
      };
    case 'foundation_trench':
      return {
        primitive: 'line',
        chained: false,
        constraint: { requiresOrtho: false, isRectangleDiagonal: false },
      };
    case 'foundation_slab':
    case 'foundation_pad':
    case 'foundation_excavation':
    case 'foundation_backfill':
    case 'foundation_granular':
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

/**
 * Build a Stage 1 `DraftingGeometryProvider` from committed `FoundationEntity[]`
 * and active draft points. Deduplicates coincident vertices cleanly.
 */
export function createFoundationGeometryProvider(
  entities: readonly FoundationEntity[],
  draftPoints: readonly Point[]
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
  const wallMiterMap = computeFoundationWallMiterPolygons(entities);

  for (const e of entities) {
    // Skip wall-attached child lines/footings so snap targets stay clean on parent walls
    if (e.foundation?.attachedToWallId) continue;

    if ('polygon' in e) {
      e.polygon.forEach((p, idx) => {
        addVertex(`${e.id}:v:${idx}`, p);
        const next = e.polygon[(idx + 1) % e.polygon.length];
        segments.push([p, next]);
      });
    } else if ('start' in e) {
      addVertex(`${e.id}:s`, e.start);
      addVertex(`${e.id}:e`, e.end);
      segments.push([e.start, e.end]);
      // Expose mitered interior/exterior wall-face corner vertices for slab/pad OSNAP & OST
      const miterPts = wallMiterMap.get(e.id);
      if (miterPts) {
        miterPts.forEach((mp, idx) => addVertex(`${e.id}:m:${idx}`, mp));
      }
    }
  }

  return {
    getVertices: () => vertices,
    getSegments: () => segments,
    getDraftPoints: () => draftPoints,
  };
}
