/**
 * Stage 3 Roof Overhaul — CadCanvas Adapter for Stage 1 Shared 2D Drafting Core.
 *
 * Bridges `RoofEntity[]` into `DraftingGeometryProvider` (`src/components/cad/`)
 * and provides tool-to-primitive & constraint mapping so `CadCanvas.tsx` hosts
 * Roof drafting cleanly with zero edits to Floor, Elevation, or Foundation paths.
 */

import type { ActiveTool } from '../../types';
import type { Point, RoofEntity } from '../../engine/measurements/measurementTypes';
import type { TrackingReference } from '../../engine/objectSnapTracking';
import type {
  DraftPrimitive,
  DraftingGeometryProvider,
  ToolConstraintSpec,
} from '../cad';

export function isRoofDrawingTool(tool: ActiveTool): boolean {
  return (
    tool === 'roof_generate' ||
    tool === 'roof_plane' ||
    tool === 'roof_opening' ||
    tool === 'roof_soffit' ||
    tool === 'roof_insulation'
  );
}

/**
 * Map a Roof drawing tool + active area/assembly sub-modes to a Stage 1 `DraftPrimitive`
 * and `ToolConstraintSpec`.
 *
 * - `roof_generate` (`rectangle`) → opposite-corner rectangle (`isRectangleDiagonal: true`).
 * - `roof_generate` (`polygon`) → orthogonal hip perimeter (`requiresOrtho: true`), so
 *   `DraftingModifierController` locks HUD badge to `'ortho_locked'` and `Hold-S` pauses
 *   snaps without contradicting the HUD.
 * - `roof_plane`, `roof_opening`, `roof_soffit`, `roof_insulation` → rectangle or freeform
 *   polygon (`requiresOrtho: false`, `Hold-S` supported).
 */
export function resolveRoofPrimitive(
  tool: ActiveTool,
  areaMode: 'rectangle' | 'polygon',
  assemblyMode: 'rectangle' | 'polygon'
): { primitive: DraftPrimitive; chained: boolean; constraint: ToolConstraintSpec } | null {
  switch (tool) {
    case 'roof_generate':
      return assemblyMode === 'polygon'
        ? {
            primitive: 'polygon',
            chained: false,
            constraint: { requiresOrtho: true, isRectangleDiagonal: false },
          }
        : {
            primitive: 'rectangle',
            chained: false,
            constraint: { requiresOrtho: false, isRectangleDiagonal: true },
          };
    case 'roof_plane':
    case 'roof_opening':
    case 'roof_soffit':
    case 'roof_insulation':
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
 * Build a Stage 1 `DraftingGeometryProvider` from committed `RoofEntity[]`
 * and active draft points. Deduplicates coincident vertices cleanly.
 */
export function createRoofGeometryProvider(
  entities: readonly RoofEntity[],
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

  for (const e of entities) {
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
    }
  }

  return {
    getVertices: () => vertices,
    getSegments: () => segments,
    getDraftPoints: () => draftPoints,
  };
}
