/**
 * SITE-C1D-A & SITE-C1D-B — Pure Site Workspace Canvas Rendering & Hit-Testing Module.
 *
 * Renders Site regions (including Decks with synchronized Ledger/Railing/Open perimeter edges),
 * physical-width trench ribbons (with Start/End labels when sloped), linear structures
 * (retaining walls, fencing, curbs, site drainage), top-layer point features (`siteCount`),
 * direct corner-vertex & standalone-line endpoint handles, rigid-drag & handle-drag ghost
 * previews, Stage 1 snap markers / OST tracking guides, active draft previews, and marquee boxes.
 */

import {
  getSiteLinePoints,
  type Point,
  type SiteEntity,
} from '../../engine/measurements/measurementTypes';
import type { DraftPrimitive, DraftingSnapResult } from '../cad';
import { isPointInPolygon } from '../../engine/cadMath';
import { rectanglePoints } from '../../engine/precisionDrafting';
import { projectedArea } from '../../engine/measurements/roofMeasurements';
import { segmentDistance } from '../../engine/measurements/roofEditing';
import {
  isSiteDeckChildEdge,
  siteEntityLabel,
  siteFootprint,
} from '../../engine/measurements/site/siteController';
import {
  SITE_DECK_BEAM_PLACEMENT_LABELS,
  SITE_DECK_BEAM_SPEC_LABELS,
  SITE_DECK_EDGE_LABELS,
  SITE_UTILITY_SERVICE_LABELS,
  computeDeckFramingGeometry,
  getEnabledTrenchServices,
  siteLineLength,
  type SiteCountPurpose,
  type SiteDeckEdgePurpose,
} from '../../engine/measurements/site/siteMeasurements';
import {
  clipAxisLineToPolygon,
  type DimensionalJoistMaxStockFt,
} from '../../engine/measurements/joistSpanRules';
import { formatSiteQuantity } from '../../engine/measurements/site/siteTakeoff';

export type SiteHandleTarget =
  | { entityId: string; kind: 'vertex'; index: number }
  | { entityId: string; kind: 'line_vertex'; index: number };

export interface SiteMovePreview {
  entities: readonly SiteEntity[];
  movedIds: ReadonlySet<string>;
  dx: number;
  dy: number;
  valid: boolean;
  snapType: 'vertex' | 'edge' | 'grid' | 'free';
  snapPoint: Point | null;
  cursor: Point;
}

export interface SiteHandleDragPreview {
  entityId: string;
  target: SiteHandleTarget;
  entities: readonly SiteEntity[];
  valid: boolean;
  snap: DraftingSnapResult;
  cursor: Point;
}

export function hitTestSiteHandle(
  world: Point,
  entities: readonly SiteEntity[],
  selectedIds: readonly string[],
  tolerance: number
): SiteHandleTarget | null {
  if (selectedIds.length !== 1) return null;
  const target = entities.find((e) => e.id === selectedIds[0]);
  if (!target) return null;
  if (target.kind === 'siteRegion') {
    for (let i = 0; i < target.polygon.length; i++) {
      const p = target.polygon[i];
      if (Math.hypot(p.x - world.x, p.y - world.y) <= tolerance) {
        return { entityId: target.id, kind: 'vertex', index: i };
      }
    }
  } else if (target.kind === 'siteLine' && !isSiteDeckChildEdge(target)) {
    const pts = getSiteLinePoints(target);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (Math.hypot(p.x - world.x, p.y - world.y) <= tolerance) {
        return { entityId: target.id, kind: 'line_vertex', index: i };
      }
    }
  }
  return null;
}

export function hitTestSiteDeckEdge(
  world: Point,
  entities: readonly SiteEntity[],
  tolerance: number
): (Extract<SiteEntity, { kind: 'siteLine' }> & { purpose: SiteDeckEdgePurpose; parentId: string }) | undefined {
  let best:
    | (Extract<SiteEntity, { kind: 'siteLine' }> & { purpose: SiteDeckEdgePurpose; parentId: string })
    | undefined;
  let bestDist = tolerance;
  for (const e of entities) {
    if (!isSiteDeckChildEdge(e)) continue;
    const d = segmentDistance(world, e.start, e.end).distance;
    if (d <= bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return best;
}

export function hitTestSiteEntity(
  world: Point,
  entities: readonly SiteEntity[],
  tolerance: number
): SiteEntity | undefined {
  const reversed = [...entities].reverse();

  // 1. Highest priority: Site Point Features (`siteCount`) so markers over polygons/lines are cleanly selectable
  const hitCount = reversed.find(
    (e) =>
      e.kind === 'siteCount' &&
      Math.hypot(e.point.x - world.x, e.point.y - world.y) <= tolerance * 1.25
  );
  if (hitCount) return hitCount;

  // 2. Standalone linear entities (skip child deck edges so clicking deck edges selects the parent Deck)
  const hitLine = reversed.find((e) => {
    if (e.kind !== 'siteLine' || isSiteDeckChildEdge(e)) return false;
    const fp = siteFootprint(e);
    if (fp && isPointInPolygon(world, fp)) return true;
    const pts = getSiteLinePoints(e);
    const halfWidth = e.widthFt && e.widthFt > 0 ? e.widthFt / 2 : 0;
    const hitTol = Math.max(tolerance, halfWidth);
    for (let i = 0; i < pts.length - 1; i++) {
      if (segmentDistance(world, pts[i], pts[i + 1]).distance <= hitTol) {
        return true;
      }
    }
    return false;
  });
  if (hitLine) return hitLine;

  // 3. Site Regions (including Decks)
  return reversed.find(
    (e) => e.kind === 'siteRegion' && isPointInPolygon(world, e.polygon)
  );
}

export function siteWindowSelection(
  entities: readonly SiteEntity[],
  start: Point,
  end: Point
): string[] {
  const minX = Math.min(start.x, end.x);
  const maxX = Math.max(start.x, end.x);
  const minY = Math.min(start.y, end.y);
  const maxY = Math.max(start.y, end.y);
  const crossing = start.x > end.x;
  const inside = (p: Point) =>
    p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY;

  const hits: string[] = [];
  for (const e of entities) {
    if (isSiteDeckChildEdge(e)) continue;
    const pts: Point[] =
      e.kind === 'siteRegion'
        ? e.polygon
        : e.kind === 'siteLine'
          ? getSiteLinePoints(e)
          : [e.point];
    const match = crossing ? pts.some(inside) : pts.every(inside);
    if (match) hits.push(e.id);
  }
  return hits;
}

function styleForSiteEntity(entity: SiteEntity): {
  stroke: string;
  fill: string;
  dashed?: boolean;
  dashPattern?: number[];
  lineWidth?: number;
} {
  if (entity.kind === 'siteLine') {
    if (entity.purpose === 'trench') {
      return {
        stroke: '#f59e0b',
        fill: 'rgba(245, 158, 11, 0.22)',
      };
    }
    if (entity.purpose === 'retainingWall') {
      return {
        stroke: '#fb923c',
        fill: 'rgba(251, 146, 60, 0.22)',
        lineWidth: 4.5,
      };
    }
    if (entity.purpose === 'fence') {
      return {
        stroke: '#a3e635',
        fill: 'rgba(163, 230, 53, 0.18)',
        lineWidth: 2.5,
      };
    }
    if (entity.purpose === 'curb') {
      return {
        stroke: '#cbd5e1',
        fill: 'rgba(203, 213, 225, 0.18)',
        lineWidth: 3.5,
      };
    }
    if (entity.purpose === 'drainage') {
      return {
        stroke: '#22d3ee',
        fill: 'rgba(34, 211, 238, 0.18)',
        dashed: true,
        dashPattern: [7, 4],
        lineWidth: 2.75,
      };
    }
    if (entity.purpose === 'ledger') {
      return {
        stroke: '#f43f5e',
        fill: 'rgba(244, 63, 94, 0.2)',
        lineWidth: 4.25,
      };
    }
    if (entity.purpose === 'railing') {
      return {
        stroke: '#2dd4bf',
        fill: 'rgba(45, 212, 191, 0.2)',
        lineWidth: 3.5,
      };
    }
    if (entity.purpose === 'open') {
      return {
        stroke: '#94a3b8',
        fill: 'rgba(148, 163, 184, 0.12)',
        dashed: true,
        dashPattern: [5, 4],
        lineWidth: 1.5,
      };
    }
    return {
      stroke: '#f59e0b',
      fill: 'rgba(245, 158, 11, 0.22)',
    };
  }
  if (entity.kind === 'siteCount') {
    if (entity.purpose === 'catchBasin') {
      return { stroke: '#06b6d4', fill: 'rgba(6, 182, 212, 0.28)' };
    }
    if (entity.purpose === 'bollard') {
      return { stroke: '#f97316', fill: 'rgba(249, 115, 22, 0.30)' };
    }
    return { stroke: '#a78bfa', fill: 'rgba(167, 139, 250, 0.30)' };
  }
  if (entity.kind === 'siteRegion') {
    if (entity.purpose === 'excavation') {
      return {
        stroke: '#f43f5e',
        fill: 'rgba(244, 63, 94, 0.16)',
        dashed: true,
      };
    }
    if (entity.purpose === 'fill') {
      return {
        stroke: '#eab308',
        fill: 'rgba(234, 179, 8, 0.16)',
      };
    }
    if (entity.purpose === 'hardscape') {
      return {
        stroke: '#38bdf8',
        fill: 'rgba(56, 189, 248, 0.18)',
      };
    }
    if (entity.purpose === 'landscape') {
      return {
        stroke: '#10b981',
        fill: 'rgba(16, 185, 129, 0.17)',
      };
    }
    if (entity.purpose === 'deck') {
      return {
        stroke: '#a855f7',
        fill: 'rgba(168, 85, 247, 0.16)',
      };
    }
  }
  return {
    stroke: '#94a3b8',
    fill: 'rgba(148, 163, 184, 0.15)',
  };
}

function drawCountMarker(
  ctx: CanvasRenderingContext2D,
  sp: Point,
  purpose: SiteCountPurpose,
  stroke: string,
  fill: string,
  isSelected: boolean,
  isHovered: boolean,
  count?: number
): void {
  ctx.save();
  if (isSelected || isHovered) {
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, isSelected ? 13 : 11, 0, Math.PI * 2);
    ctx.fillStyle = isSelected ? 'rgba(56, 189, 248, 0.24)' : 'rgba(224, 242, 254, 0.16)';
    ctx.fill();
    ctx.strokeStyle = isSelected ? '#38bdf8' : '#e0f2fe';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  if (purpose === 'catchBasin') {
    // Square grate icon
    const r = 7;
    ctx.fillStyle = fill;
    ctx.fillRect(sp.x - r, sp.y - r, r * 2, r * 2);
    ctx.strokeStyle = isSelected ? '#38bdf8' : stroke;
    ctx.lineWidth = 2;
    ctx.strokeRect(sp.x - r, sp.y - r, r * 2, r * 2);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sp.x - r + 2, sp.y - 2);
    ctx.lineTo(sp.x + r - 2, sp.y - 2);
    ctx.moveTo(sp.x - r + 2, sp.y + 2);
    ctx.lineTo(sp.x + r - 2, sp.y + 2);
    ctx.stroke();
  } else if (purpose === 'bollard') {
    // Bold ring + filled core
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = isSelected ? '#38bdf8' : stroke;
    ctx.lineWidth = 2.25;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = stroke;
    ctx.fill();
  } else {
    // Post: circle + crosshair
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = isSelected ? '#38bdf8' : stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sp.x - 4, sp.y);
    ctx.lineTo(sp.x + 4, sp.y);
    ctx.moveTo(sp.x, sp.y - 4);
    ctx.lineTo(sp.x, sp.y + 4);
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }

  if (count !== undefined && count > 1) {
    const tag = `×${count}`;
    ctx.font = 'bold 10px monospace';
    const tw = ctx.measureText(tag).width + 6;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(sp.x + 8, sp.y - 14, tw, 14);
    ctx.strokeStyle = isSelected ? '#38bdf8' : stroke;
    ctx.lineWidth = 1;
    ctx.strokeRect(sp.x + 8, sp.y - 14, tw, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, sp.x + 8 + tw / 2, sp.y - 7);
  }
  ctx.restore();
}

function drawEndMicroPill(
  ctx: CanvasRenderingContext2D,
  pt: Point,
  text: string,
  offsetY: number
): void {
  ctx.save();
  ctx.font = 'bold 9px system-ui, sans-serif';
  const tw = ctx.measureText(text).width + 8;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(pt.x - tw / 2, pt.y + offsetY - 7, tw, 14);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1;
  ctx.strokeRect(pt.x - tw / 2, pt.y + offsetY - 7, tw, 14);
  ctx.fillStyle = '#fef3c7';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, pt.x, pt.y + offsetY);
  ctx.restore();
}

function drawSnapGuidesAndMarker(
  ctx: CanvasRenderingContext2D,
  worldToScreen: (x: number, y: number) => Point,
  snap: DraftingSnapResult | null
): void {
  if (!snap) return;
  ctx.save();
  const pt = worldToScreen(snap.point.x, snap.point.y);

  // OST tracking dashed rays
  for (const guide of snap.trackingGuides) {
    const ref = worldToScreen(guide.reference.point.x, guide.reference.point.y);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(ref.x, ref.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  if (snap.acquiredPrimary) {
    const a = worldToScreen(snap.acquiredPrimary.point.x, snap.acquiredPrimary.point.y);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(a.x - 5, a.y);
    ctx.lineTo(a.x + 5, a.y);
    ctx.moveTo(a.x, a.y - 5);
    ctx.lineTo(a.x, a.y + 5);
    ctx.stroke();
  }

  if (snap.kind === 'vertex' || snap.kind === 'close_vertex') {
    ctx.strokeStyle = snap.kind === 'close_vertex' ? '#4ade80' : '#fbbf24';
    ctx.lineWidth = 2;
    ctx.strokeRect(pt.x - 5, pt.y - 5, 10, 10);
  } else if (snap.kind === 'edge') {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y - 6);
    ctx.lineTo(pt.x + 6, pt.y);
    ctx.lineTo(pt.x, pt.y + 6);
    ctx.lineTo(pt.x - 6, pt.y);
    ctx.closePath();
    ctx.stroke();
  } else if (snap.kind === 'ost_dual_intersection' || snap.kind === 'ost_guide') {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderSiteWorkspace(params: {
  ctx: CanvasRenderingContext2D;
  worldToScreen: (x: number, y: number) => Point;
  scalePxPerFt?: number;
  entities: readonly SiteEntity[];
  selectedIds: readonly string[];
  hoveredEntityId: string | null;
  hoveredHandle: SiteHandleTarget | null;
  identifiedEdgeIds?: readonly string[];
  hoveredDeckEdgeId?: string | null;
  pointPreview?: { point: Point; purpose: SiteCountPurpose } | null;
  activeTool: string;
  draftPrimitive: DraftPrimitive | null;
  draftVertices: readonly Point[];
  draftCursor: Point | null;
  draftSnap: DraftingSnapResult | null;
  marquee: { start: Point; end: Point } | null;
  movePreview: SiteMovePreview | null;
  handlePreview: SiteHandleDragPreview | null;
  metric: boolean;
  maxDimensionalJoistStockFt?: DimensionalJoistMaxStockFt;
  formatLength: (ft: number) => string;
}): void {
  const {
    ctx,
    worldToScreen,
    scalePxPerFt,
    entities,
    selectedIds,
    hoveredEntityId,
    hoveredHandle,
    identifiedEdgeIds = [],
    hoveredDeckEdgeId = null,
    pointPreview = null,
    activeTool,
    draftPrimitive,
    draftVertices,
    draftCursor,
    draftSnap,
    marquee,
    movePreview,
    handlePreview,
    metric,
    maxDimensionalJoistStockFt,
    formatLength,
  } = params;

  const selectedSet = new Set(selectedIds);
  const identifiedEdgeSet = new Set(identifiedEdgeIds);
  const entityById = new Map(entities.map((e) => [e.id, e]));
  const pxPerFt =
    scalePxPerFt && scalePxPerFt > 0
      ? scalePxPerFt
      : (() => {
          const p0 = worldToScreen(0, 0);
          const p1 = worldToScreen(1, 0);
          return Math.max(1, Math.hypot(p1.x - p0.x, p1.y - p0.y));
        })();

  // 1. Committed Site entities: regions -> standalone lines -> deck child edges -> point counts (top)
  const ordered = [
    ...entities.filter((e) => e.kind === 'siteRegion'),
    ...entities.filter((e) => e.kind === 'siteLine' && !isSiteDeckChildEdge(e)),
    ...entities.filter((e) => isSiteDeckChildEdge(e)),
    ...entities.filter((e) => e.kind === 'siteCount'),
  ];

  for (const e of ordered) {
    const isSelected = selectedSet.has(e.id);
    const isHovered = hoveredEntityId === e.id && activeTool === 'select';
    const isDeckEdge = isSiteDeckChildEdge(e);
    const parentDeck = isDeckEdge ? entityById.get(e.parentId) : undefined;
    const isParentSelected = Boolean(parentDeck && selectedSet.has(parentDeck.id));
    const isIdentifiedEdge = isDeckEdge && (identifiedEdgeSet.has(e.id) || hoveredDeckEdgeId === e.id);
    const isDimmed =
      Boolean(movePreview?.movedIds.has(e.id)) ||
      Boolean(
        handlePreview &&
          (handlePreview.entityId === e.id || (isDeckEdge && handlePreview.entityId === e.parentId))
      );
    const isExcluded =
      e.scopeApplicability?.status === 'excluded' ||
      parentDeck?.scopeApplicability?.status === 'excluded';
    const style = styleForSiteEntity(e);

    ctx.save();
    if (isDimmed) ctx.globalAlpha = 0.3;
    else if (isExcluded) ctx.globalAlpha = 0.45;

    if (e.kind === 'siteRegion') {
      const pts = e.polygon.map((p) => worldToScreen(p.x, p.y));
      if (pts.length >= 3) {
        ctx.beginPath();
        pts.forEach((p, idx) => (idx ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.closePath();
        ctx.fillStyle = style.fill;
        ctx.fill();
        ctx.strokeStyle = isSelected ? '#38bdf8' : isHovered ? '#e0f2fe' : style.stroke;
        ctx.lineWidth = isSelected ? 2.5 : isHovered ? 2 : 1.75;
        if (style.dashed || isExcluded) ctx.setLineDash([7, 4]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Non-interactive dashed deck support beam lines when structural framing is active
        if (
          e.purpose === 'deck' &&
          !isExcluded &&
          e.site?.deckFraming?.includeFraming
        ) {
          const calc = computeDeckFramingGeometry(e, entities, e.site.deckFraming, {
            maxDimensionalJoistStockFt,
          });
          const k = calc.effectiveBeamLines;
          if (k >= 1 && calc.spanDepthFt > 0.25) {
            const inset = Math.min(1.5, calc.spanDepthFt * 0.12);
            const jPositions: number[] = [];
            if (calc.hasLedger && calc.primaryLedgerJ !== null) {
              const ledgerNearMin =
                Math.abs(calc.primaryLedgerJ - calc.minJ) <=
                Math.abs(calc.primaryLedgerJ - calc.maxJ);
              const jLedger = ledgerNearMin ? calc.minJ : calc.maxJ;
              const jFar = ledgerNearMin ? calc.maxJ : calc.minJ;
              const dir = ledgerNearMin ? 1 : -1;
              for (let i = 1; i <= k; i++) {
                if (i < k) {
                  jPositions.push(jLedger + dir * (i / k) * calc.spanDepthFt);
                } else {
                  jPositions.push(jFar - dir * inset);
                }
              }
            } else if (k === 1) {
              jPositions.push((calc.minJ + calc.maxJ) / 2);
            } else {
              const usable = Math.max(0, calc.spanDepthFt - 2 * inset);
              for (let i = 0; i < k; i++) {
                jPositions.push(calc.minJ + inset + (i / (k - 1)) * usable);
              }
            }

            const beamLabel = `${SITE_DECK_BEAM_SPEC_LABELS[e.site.deckFraming.beamSpec]} ${
              SITE_DECK_BEAM_PLACEMENT_LABELS[e.site.deckFraming.beamPlacement]
            }`;
            ctx.save();
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
            ctx.lineWidth = 1.75;
            ctx.setLineDash([6, 4]);
            let labeled = false;
            for (const jPos of jPositions) {
              const segs = clipAxisLineToPolygon(e.polygon, calc.uJoist, calc.uDist, jPos);
              for (const seg of segs) {
                const s1 = worldToScreen(seg.start.x, seg.start.y);
                const s2 = worldToScreen(seg.end.x, seg.end.y);
                ctx.beginPath();
                ctx.moveTo(s1.x, s1.y);
                ctx.lineTo(s2.x, s2.y);
                ctx.stroke();

                if (!labeled && Math.hypot(s2.x - s1.x, s2.y - s1.y) >= 64) {
                  labeled = true;
                  const lx = (s1.x + s2.x) / 2;
                  const ly = (s1.y + s2.y) / 2;
                  ctx.save();
                  ctx.setLineDash([]);
                  ctx.font = '600 9px system-ui, sans-serif';
                  const lw = ctx.measureText(beamLabel).width + 8;
                  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
                  ctx.fillRect(lx - lw / 2, ly - 7, lw, 14);
                  ctx.fillStyle = '#fde68a';
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  ctx.fillText(beamLabel, lx, ly);
                  ctx.restore();
                }
              }
            }
            ctx.restore();
          }
        }

        // Centroid badge
        const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
        const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
        const areaSF = projectedArea(e.polygon);
        const label = siteEntityLabel(e);
        const sub = formatSiteQuantity(areaSF, 'SF', metric);
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const tw = Math.max(ctx.measureText(label).width, ctx.measureText(sub).width) + 14;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.fillRect(cx - tw / 2, cy - 16, tw, 32);
        ctx.strokeStyle = isSelected ? '#38bdf8' : style.stroke;
        ctx.lineWidth = 1;
        ctx.strokeRect(cx - tw / 2, cy - 16, tw, 32);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(label, cx, cy - 6);
        ctx.font = '10px monospace';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(sub, cx, cy + 7);
      }
    } else if (isDeckEdge) {
      const s = worldToScreen(e.start.x, e.start.y);
      const t = worldToScreen(e.end.x, e.end.y);
      const mx = (s.x + t.x) / 2;
      const my = (s.y + t.y) / 2;
      const edgeNum = (e.site?.deckEdgeIndex ?? 0) + 1;

      if (isIdentifiedEdge) {
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(t.x, t.y);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(t.x, t.y);
      ctx.strokeStyle = isIdentifiedEdge ? '#38bdf8' : style.stroke;
      ctx.lineWidth = isIdentifiedEdge ? 4.5 : (style.lineWidth ?? 2.5);
      if ((style.dashed || isExcluded) && !isIdentifiedEdge) {
        ctx.setLineDash(style.dashPattern ?? [5, 4]);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Show L / R pill for classified edges, or full Edge # badge when identified/hovered
      if (isIdentifiedEdge) {
        const lenFt = Math.hypot(e.end.x - e.start.x, e.end.y - e.start.y);
        const callout = `Edge ${edgeNum} · ${SITE_DECK_EDGE_LABELS[e.purpose].split(' ')[0]} · ${formatSiteQuantity(lenFt, 'LF', metric)}`;
        ctx.font = 'bold 10px monospace';
        const bw = ctx.measureText(callout).width + 12;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
        ctx.fillRect(mx - bw / 2, my - 20, bw, 18);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.25;
        ctx.strokeRect(mx - bw / 2, my - 20, bw, 18);
        ctx.fillStyle = '#e0f2fe';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(callout, mx, my - 11);
      } else if (e.purpose === 'ledger' || e.purpose === 'railing') {
        const pill = e.purpose === 'ledger' ? 'L' : 'R';
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fillRect(mx - 9, my - 9, 18, 18);
        ctx.strokeStyle = isParentSelected ? '#38bdf8' : style.stroke;
        ctx.lineWidth = 1.25;
        ctx.strokeRect(mx - 9, my - 9, 18, 18);
        ctx.fillStyle = e.purpose === 'ledger' ? '#fda4af' : '#99f6e4';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pill, mx, my);
      }
    } else if (e.kind === 'siteLine') {
      const pts = getSiteLinePoints(e);
      const spts = pts.map((p) => worldToScreen(p.x, p.y));

      // Continuous trench physical-width ribbon (zero overlapping boxes at bends)
      if (e.widthFt && e.widthFt > 0) {
        const fp = siteFootprint(e);
        if (fp) {
          const fpts = fp.map((p) => worldToScreen(p.x, p.y));
          ctx.beginPath();
          fpts.forEach((p, idx) => (idx ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          ctx.closePath();
          ctx.fillStyle = style.fill;
          ctx.fill();
          ctx.strokeStyle = isSelected ? '#38bdf8' : style.stroke;
          ctx.lineWidth = 1.25;
          ctx.lineJoin = 'miter';
          ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (spts.length >= 2) {
          // Single-pass round-join stroke fallback for closed loops, tight hairpins, or short-leg bends
          ctx.beginPath();
          spts.forEach((p, idx) => (idx ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          ctx.strokeStyle = style.fill;
          ctx.lineWidth = Math.max(4, e.widthFt * pxPerFt);
          ctx.lineJoin = 'round';
          ctx.lineCap = 'butt';
          ctx.stroke();
        }
      }

      // Single continuous stroked centreline / linear path
      ctx.beginPath();
      spts.forEach((p, idx) => (idx ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.strokeStyle = isSelected ? '#38bdf8' : isHovered ? '#fef08a' : style.stroke;
      ctx.lineWidth = isSelected ? (style.lineWidth ?? 2.5) + 1.25 : (style.lineWidth ?? 2.5);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (style.dashed || isExcluded) ctx.setLineDash(style.dashPattern ?? [7, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Fence post dots distributed across every leg without duplicating shared corner posts
      if (e.purpose === 'fence') {
        ctx.fillStyle = isSelected ? '#38bdf8' : style.stroke;
        for (let seg = 0; seg < spts.length - 1; seg++) {
          const a = spts[seg];
          const b = spts[seg + 1];
          const segPx = Math.hypot(b.x - a.x, b.y - a.y);
          const steps = Math.max(2, Math.min(18, Math.floor(segPx / 28)));
          const startStep = seg === 0 ? 0 : 1;
          for (let j = startStep; j <= steps; j++) {
            const frac = j / steps;
            ctx.beginPath();
            ctx.arc(a.x + (b.x - a.x) * frac, a.y + (b.y - a.y) * frac, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Single clean callout pill centered on the longest leg (avoids colliding with bend handles)
      let longestIdx = 0;
      let longestLen = -1;
      for (let i = 0; i < pts.length - 1; i++) {
        const segLen = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
        if (segLen > longestLen) {
          longestLen = segLen;
          longestIdx = i;
        }
      }
      const sBest = spts[longestIdx];
      const tBest = spts[longestIdx + 1];
      const mx = (sBest.x + tBest.x) / 2;
      const my = (sBest.y + tBest.y) / 2;
      const lenFt = siteLineLength(e);
      const trenchSvcs = e.purpose === 'trench' ? getEnabledTrenchServices(e) : [];
      const svcSuffix =
        trenchSvcs.length >= 2
          ? ` · Shared (${trenchSvcs.length} svc)`
          : trenchSvcs.length === 1
            ? ` · ${SITE_UTILITY_SERVICE_LABELS[trenchSvcs[0].service].short}`
            : '';
      const badge = `${siteEntityLabel(e)} · ${formatSiteQuantity(lenFt, 'LF', metric)}${svcSuffix}`;
      ctx.font = '600 10px monospace';
      const bw = ctx.measureText(badge).width + 10;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fillRect(mx - bw / 2, my - 18, bw, 16);
      ctx.strokeStyle = isSelected ? '#38bdf8' : style.stroke;
      ctx.lineWidth = 1;
      ctx.strokeRect(mx - bw / 2, my - 18, bw, 16);
      ctx.fillStyle = '#fef3c7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge, mx, my - 10);

      // Exactly one Start badge at points[0] and one End badge at points[last] for selected sloped trenches
      if (e.purpose === 'trench' && e.depthMode === 'sloped' && (isSelected || isHovered)) {
        drawEndMicroPill(ctx, spts[0], 'Start', -14);
        drawEndMicroPill(ctx, spts[spts.length - 1], 'End', -14);
      }
    } else if (e.kind === 'siteCount') {
      const sp = worldToScreen(e.point.x, e.point.y);
      drawCountMarker(ctx, sp, e.purpose, style.stroke, style.fill, isSelected, isHovered, e.count);
      if (isSelected || isHovered) {
        const label = `${siteEntityLabel(e)} (${e.count})`;
        ctx.font = '600 10px system-ui, sans-serif';
        const bw = ctx.measureText(label).width + 10;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.fillRect(sp.x - bw / 2, sp.y + 12, bw, 16);
        ctx.strokeStyle = isSelected ? '#38bdf8' : style.stroke;
        ctx.lineWidth = 1;
        ctx.strokeRect(sp.x - bw / 2, sp.y + 12, bw, 16);
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, sp.x, sp.y + 20);
      }
    }

    ctx.restore();
  }

  // 2. Direct Vertex / Endpoint Handles (single selected Site entity in Select & Move)
  if (activeTool === 'select' && selectedIds.length === 1 && !movePreview && !handlePreview) {
    const sel = entities.find((e) => e.id === selectedIds[0]);
    if (sel) {
      ctx.save();
      if (sel.kind === 'siteRegion') {
        sel.polygon.forEach((v, idx) => {
          const sp = worldToScreen(v.x, v.y);
          const hot =
            hoveredHandle?.entityId === sel.id &&
            hoveredHandle.kind === 'vertex' &&
            hoveredHandle.index === idx;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, hot ? 7 : 5.5, 0, Math.PI * 2);
          ctx.fillStyle = hot ? '#fbbf24' : '#ffffff';
          ctx.fill();
          ctx.strokeStyle = '#0284c7';
          ctx.lineWidth = 2;
          ctx.stroke();
        });
      } else if (sel.kind === 'siteLine' && !isSiteDeckChildEdge(sel)) {
        getSiteLinePoints(sel).forEach((pt, idx) => {
          const sp = worldToScreen(pt.x, pt.y);
          const hot =
            hoveredHandle?.entityId === sel.id &&
            hoveredHandle.kind === 'line_vertex' &&
            hoveredHandle.index === idx;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, hot ? 7 : 5.5, 0, Math.PI * 2);
          ctx.fillStyle = hot ? '#fbbf24' : '#ffffff';
          ctx.fill();
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 2;
          ctx.stroke();
        });
      }
      ctx.restore();
    }
  }

  // 3. Rigid-Drag Ghost Preview
  if (movePreview) {
    const ghostColor = movePreview.valid ? '#38bdf8' : '#f87171';
    const ghostFill = movePreview.valid
      ? 'rgba(56, 189, 248, 0.18)'
      : 'rgba(248, 113, 113, 0.2)';
    ctx.save();
    ctx.strokeStyle = ghostColor;
    ctx.fillStyle = ghostFill;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    for (const e of movePreview.entities) {
      if (!movePreview.movedIds.has(e.id)) continue;
      if (e.kind === 'siteRegion') {
        const pts = e.polygon.map((p) => worldToScreen(p.x, p.y));
        ctx.beginPath();
        pts.forEach((p, idx) => (idx ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (e.kind === 'siteLine') {
        const lpts = getSiteLinePoints(e).map((p) => worldToScreen(p.x, p.y));
        ctx.beginPath();
        lpts.forEach((p, idx) => (idx ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.lineJoin = 'round';
        ctx.stroke();
      } else if (e.kind === 'siteCount') {
        const sp = worldToScreen(e.point.x, e.point.y);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    if (movePreview.snapPoint) {
      const sp = worldToScreen(movePreview.snapPoint.x, movePreview.snapPoint.y);
      ctx.strokeStyle = movePreview.snapType === 'vertex' ? '#fbbf24' : '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    const cur = worldToScreen(movePreview.cursor.x, movePreview.cursor.y);
    const unitLabel = metric ? 'm' : 'ft';
    const factor = metric ? 0.3048 : 1;
    const badge = `ΔX ${(movePreview.dx * factor).toFixed(2)} · ΔY ${(movePreview.dy * factor).toFixed(2)} ${unitLabel}`;
    ctx.font = 'bold 11px monospace';
    const tw = ctx.measureText(badge).width;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(cur.x + 12, cur.y - 26, tw + 12, 20);
    ctx.strokeStyle = ghostColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(cur.x + 12, cur.y - 26, tw + 12, 20);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge, cur.x + 18, cur.y - 16);
    ctx.restore();
  }

  // 4. Direct Handle-Drag Ghost Preview
  if (handlePreview) {
    const ghostEntity = handlePreview.entities.find((e) => e.id === handlePreview.entityId);
    const ghostColor = handlePreview.valid ? '#38bdf8' : '#f87171';
    const ghostFill = handlePreview.valid
      ? 'rgba(56, 189, 248, 0.18)'
      : 'rgba(248, 113, 113, 0.22)';
    if (ghostEntity) {
      ctx.save();
      ctx.strokeStyle = ghostColor;
      ctx.fillStyle = ghostFill;
      ctx.lineWidth = 2.25;
      ctx.setLineDash([6, 4]);
      let badgeText = '';
      if (ghostEntity.kind === 'siteRegion') {
        const pts = ghostEntity.polygon.map((p) => worldToScreen(p.x, p.y));
        ctx.beginPath();
        pts.forEach((p, idx) => (idx ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        badgeText = handlePreview.valid
          ? formatSiteQuantity(projectedArea(ghostEntity.polygon), 'SF', metric)
          : 'Invalid polygon';
      } else if (ghostEntity.kind === 'siteLine') {
        const lpts = getSiteLinePoints(ghostEntity).map((p) => worldToScreen(p.x, p.y));
        ctx.beginPath();
        lpts.forEach((p, idx) => (idx ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.lineJoin = 'round';
        ctx.stroke();
        badgeText = handlePreview.valid
          ? formatSiteQuantity(siteLineLength(ghostEntity), 'LF', metric)
          : 'Invalid length';
      }
      ctx.setLineDash([]);
      const cur = worldToScreen(handlePreview.snap.point.x, handlePreview.snap.point.y);
      ctx.beginPath();
      ctx.arc(cur.x, cur.y, 6, 0, Math.PI * 2);
      ctx.fillStyle = handlePreview.valid ? '#fbbf24' : '#f87171';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = 'bold 11px monospace';
      const tw = ctx.measureText(badgeText).width;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(cur.x + 12, cur.y - 26, tw + 12, 20);
      ctx.strokeStyle = ghostColor;
      ctx.lineWidth = 1;
      ctx.strokeRect(cur.x + 12, cur.y - 26, tw + 12, 20);
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, cur.x + 18, cur.y - 16);
      ctx.restore();
    }
    drawSnapGuidesAndMarker(ctx, worldToScreen, handlePreview.snap);
  }

  // 5. Marquee Selection Box
  if (marquee) {
    const a = worldToScreen(marquee.start.x, marquee.start.y);
    const b = worldToScreen(marquee.end.x, marquee.end.y);
    const crossing = marquee.start.x > marquee.end.x;
    ctx.save();
    ctx.strokeStyle = crossing ? '#4ade80' : '#38bdf8';
    ctx.fillStyle = crossing ? 'rgba(74, 222, 128, 0.10)' : 'rgba(56, 189, 248, 0.10)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash(crossing ? [5, 4] : []);
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.restore();
  }

  // 6. Active Draft Preview
  if (draftVertices.length > 0 && draftPrimitive) {
    const isRect = draftPrimitive === 'rectangle';
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 2;
    const preview =
      isRect &&
      draftVertices.length === 1 &&
      draftCursor &&
      draftVertices[0].x !== draftCursor.x &&
      draftVertices[0].y !== draftCursor.y
        ? rectanglePoints(draftVertices[0], draftCursor)
        : [...draftVertices, ...(draftCursor ? [draftCursor] : [])];
    ctx.beginPath();
    preview
      .map((p) => worldToScreen(p.x, p.y))
      .forEach((p, idx) => (idx ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (isRect && preview.length === 4) {
      ctx.closePath();
      ctx.fill();
    }
    ctx.stroke();

    if (!isRect) {
      draftVertices.forEach((p, idx) => {
        const q = worldToScreen(p.x, p.y);
        ctx.fillStyle = idx === 0 ? '#4ade80' : '#38bdf8';
        ctx.fillRect(q.x - 3, q.y - 3, 6, 6);
      });
      if (draftPrimitive === 'polygon' && draftVertices.length >= 3) {
        const q = worldToScreen(draftVertices[0].x, draftVertices[0].y);
        ctx.strokeStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(q.x, q.y, 8, 0, Math.PI * 2);
        ctx.stroke();
        if (draftSnap?.kind === 'close_vertex') {
          ctx.fillStyle = '#4ade80';
          ctx.font = 'bold 11px sans-serif';
          ctx.fillText('CLOSE POLYGON', q.x + 12, q.y - 12);
        }
      }
    }

    if (draftCursor) {
      const a = draftVertices[draftVertices.length - 1];
      const q = worldToScreen(draftCursor.x, draftCursor.y);
      ctx.fillStyle = '#e0f2fe';
      ctx.font = '12px monospace';
      const segLen = Math.hypot(draftCursor.x - a.x, draftCursor.y - a.y);
      let labelText: string;
      if (isRect) {
        labelText = `${formatLength(Math.abs(a.x - draftCursor.x))} × ${formatLength(Math.abs(a.y - draftCursor.y))}`;
      } else if (draftPrimitive === 'polyline' && draftVertices.length >= 2) {
        let placedLen = 0;
        for (let i = 0; i < draftVertices.length - 1; i++) {
          placedLen += Math.hypot(
            draftVertices[i + 1].x - draftVertices[i].x,
            draftVertices[i + 1].y - draftVertices[i].y
          );
        }
        labelText = `${formatLength(segLen)} (Total ${formatLength(placedLen + segLen)})`;
      } else {
        labelText = formatLength(segLen);
      }
      ctx.fillText(labelText, q.x + 10, q.y - 14);
    }
    ctx.restore();
  }

  // 7. Single-Click Point Feature Ghost Preview (`site_count`)
  if (pointPreview) {
    const sp = worldToScreen(pointPreview.point.x, pointPreview.point.y);
    ctx.save();
    ctx.globalAlpha = 0.78;
    const st = styleForSiteEntity({
      id: '__preview',
      physicalId: '__preview',
      assemblyId: '__preview',
      source: { reference: 'preview' },
      kind: 'siteCount',
      purpose: pointPreview.purpose,
      point: pointPreview.point,
      count: 1,
    });
    drawCountMarker(ctx, sp, pointPreview.purpose, st.stroke, st.fill, false, true);
    ctx.restore();
  }

  if (draftSnap && !handlePreview) {
    drawSnapGuidesAndMarker(ctx, worldToScreen, draftSnap);
  }
}
