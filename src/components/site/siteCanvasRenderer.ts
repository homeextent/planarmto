/**
 * SITE-C1D-A — Pure Site Workspace Canvas Rendering & Hit-Testing Module.
 *
 * Renders Site regions, physical-width trench ribbons, direct corner-vertex and
 * trench-endpoint handles, rigid-drag & handle-drag ghost previews, Stage 1 snap
 * markers / OST tracking guides, active draft previews, and marquee selection boxes.
 */

import type { Point, SiteEntity } from '../../engine/measurements/measurementTypes';
import type { DraftPrimitive, DraftingSnapResult } from '../cad';
import { isPointInPolygon } from '../../engine/cadMath';
import { rectanglePoints } from '../../engine/precisionDrafting';
import { projectedArea } from '../../engine/measurements/roofMeasurements';
import { segmentDistance } from '../../engine/measurements/roofEditing';
import { siteEntityLabel, siteFootprint } from '../../engine/measurements/site/siteController';
import { formatSiteQuantity } from '../../engine/measurements/site/siteTakeoff';

export type SiteHandleTarget =
  | { entityId: string; kind: 'vertex'; index: number }
  | { entityId: string; kind: 'endpoint'; end: 'start' | 'end' };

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
  } else if (target.kind === 'siteLine') {
    if (Math.hypot(target.start.x - world.x, target.start.y - world.y) <= tolerance) {
      return { entityId: target.id, kind: 'endpoint', end: 'start' };
    }
    if (Math.hypot(target.end.x - world.x, target.end.y - world.y) <= tolerance) {
      return { entityId: target.id, kind: 'endpoint', end: 'end' };
    }
  }
  return null;
}

export function hitTestSiteEntity(
  world: Point,
  entities: readonly SiteEntity[],
  tolerance: number
): SiteEntity | undefined {
  const reversed = [...entities].reverse();
  // Prefer linear trenches over overlapping area polygons
  const hitLine = reversed.find((e) => {
    if (e.kind !== 'siteLine') return false;
    const fp = siteFootprint(e);
    return (
      (fp && isPointInPolygon(world, fp)) ||
      segmentDistance(world, e.start, e.end).distance <= tolerance
    );
  });
  if (hitLine) return hitLine;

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
    const pts: Point[] =
      e.kind === 'siteRegion'
        ? e.polygon
        : e.kind === 'siteLine'
          ? [e.start, e.end]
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
} {
  if (entity.kind === 'siteLine') {
    return {
      stroke: '#f59e0b',
      fill: 'rgba(245, 158, 11, 0.22)',
    };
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
  }
  return {
    stroke: '#94a3b8',
    fill: 'rgba(148, 163, 184, 0.15)',
  };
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
  entities: readonly SiteEntity[];
  selectedIds: readonly string[];
  hoveredEntityId: string | null;
  hoveredHandle: SiteHandleTarget | null;
  activeTool: string;
  draftPrimitive: DraftPrimitive | null;
  draftVertices: readonly Point[];
  draftCursor: Point | null;
  draftSnap: DraftingSnapResult | null;
  marquee: { start: Point; end: Point } | null;
  movePreview: SiteMovePreview | null;
  handlePreview: SiteHandleDragPreview | null;
  metric: boolean;
  formatLength: (ft: number) => string;
}): void {
  const {
    ctx,
    worldToScreen,
    entities,
    selectedIds,
    hoveredEntityId,
    hoveredHandle,
    activeTool,
    draftPrimitive,
    draftVertices,
    draftCursor,
    draftSnap,
    marquee,
    movePreview,
    handlePreview,
    metric,
    formatLength,
  } = params;

  const selectedSet = new Set(selectedIds);

  // 1. Committed Site entities (regions first, trenches on top)
  const ordered = [
    ...entities.filter((e) => e.kind !== 'siteLine'),
    ...entities.filter((e) => e.kind === 'siteLine'),
  ];

  for (const e of ordered) {
    const isSelected = selectedSet.has(e.id);
    const isHovered = hoveredEntityId === e.id && activeTool === 'select';
    const isDimmed =
      Boolean(movePreview?.movedIds.has(e.id)) ||
      Boolean(handlePreview && handlePreview.entityId === e.id);
    const isExcluded = e.scopeApplicability?.status === 'excluded';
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
    } else if (e.kind === 'siteLine') {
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
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const s = worldToScreen(e.start.x, e.start.y);
      const t = worldToScreen(e.end.x, e.end.y);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(t.x, t.y);
      ctx.strokeStyle = isSelected ? '#38bdf8' : isHovered ? '#fef08a' : style.stroke;
      ctx.lineWidth = isSelected ? 3.5 : 2.5;
      ctx.stroke();

      const mx = (s.x + t.x) / 2;
      const my = (s.y + t.y) / 2;
      const lenFt = Math.hypot(e.end.x - e.start.x, e.end.y - e.start.y);
      const badge = `${siteEntityLabel(e)} · ${formatSiteQuantity(lenFt, 'LF', metric)}`;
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
      } else if (sel.kind === 'siteLine') {
        (['start', 'end'] as const).forEach((endKey) => {
          const pt = sel[endKey];
          const sp = worldToScreen(pt.x, pt.y);
          const hot =
            hoveredHandle?.entityId === sel.id &&
            hoveredHandle.kind === 'endpoint' &&
            hoveredHandle.end === endKey;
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
        const s = worldToScreen(e.start.x, e.start.y);
        const t = worldToScreen(e.end.x, e.end.y);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(t.x, t.y);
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
        const s = worldToScreen(ghostEntity.start.x, ghostEntity.start.y);
        const t = worldToScreen(ghostEntity.end.x, ghostEntity.end.y);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(t.x, t.y);
        ctx.stroke();
        badgeText = handlePreview.valid
          ? formatSiteQuantity(
              Math.hypot(ghostEntity.end.x - ghostEntity.start.x, ghostEntity.end.y - ghostEntity.start.y),
              'LF',
              metric
            )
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
      ctx.fillText(
        isRect
          ? `${formatLength(Math.abs(a.x - draftCursor.x))} × ${formatLength(Math.abs(a.y - draftCursor.y))}`
          : formatLength(Math.hypot(draftCursor.x - a.x, draftCursor.y - a.y)),
        q.x + 10,
        q.y - 14
      );
    }
    ctx.restore();
  }

  if (draftSnap && !handlePreview) {
    drawSnapGuidesAndMarker(ctx, worldToScreen, draftSnap);
  }
}
