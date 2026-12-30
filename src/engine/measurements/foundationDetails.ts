/**
 * Stage 2 Foundation Option B — Parent-Owned Wall Opening & Slab Detail Deductions.
 * Supports arbitrary simple slab polygons (orthogonal or angled) using general 2D area.
 */

import type { FoundationEntity } from './measurementTypes';
import { simplePolygon, projectedArea } from './roofMeasurements';

export function foundationDetails(e: FoundationEntity): {
  deductionCF: number | null;
  deductionSF: number | null;
  additionalCF: number | null;
  hasDetails: boolean;
} {
  const f = e.foundation;
  const wall = f?.wallOpenings ?? [];
  const openings = f?.slabOpenings ?? [];
  const thick = f?.slabThickenings ?? [];
  const hasDetails = wall.length + openings.length + thick.length > 0;
  if (!hasDetails) return { deductionCF: 0, deductionSF: 0, additionalCF: 0, hasDetails };

  if ('start' in e && e.kind === 'foundationWall') {
    const length = Math.hypot(e.end.x - e.start.x, e.end.y - e.start.y);
    for (const [i, o] of wall.entries()) {
      if (
        o.offsetFt + o.widthFt > length + 1e-6 ||
        (e.heightFt !== null && o.sillFt + o.heightFt > e.heightFt + 1e-6)
      ) {
        throw Error('Wall opening outside parent: ' + o.id);
      }
      if (o.offsetFt <= 0 || o.offsetFt + o.widthFt >= length) {
        throw Error('Wall opening touches wall junction/end: ' + o.id);
      }
      for (const q of wall.slice(i + 1)) {
        if (
          Math.min(o.offsetFt + o.widthFt, q.offsetFt + q.widthFt) >
            Math.max(o.offsetFt, q.offsetFt) + 1e-6 &&
          Math.min(o.sillFt + o.heightFt, q.sillFt + q.heightFt) >
            Math.max(o.sillFt, q.sillFt) + 1e-6
        ) {
          throw Error('Overlapping wall openings');
        }
      }
    }
    const openingAreaSF = wall.reduce((n, o) => n + o.widthFt * o.heightFt, 0);
    return {
      deductionCF:
        e.widthFt === null || e.heightFt === null
          ? null
          : openingAreaSF * e.widthFt,
      deductionSF: e.heightFt === null ? null : openingAreaSF,
      additionalCF: 0,
      hasDetails,
    };
  }

  if ('polygon' in e && e.kind === 'slab') {
    if (!simplePolygon(e.polygon)) throw Error('Invalid slab polygon');
    const parentArea = projectedArea(e.polygon);
    let openingArea = 0;
    for (const o of openings) {
      if (!simplePolygon(o.polygon)) throw Error('Invalid slab opening: ' + o.id);
      openingArea += projectedArea(o.polygon);
    }
    if (openingArea >= parentArea) throw Error('Openings consume slab');

    let additionalCF = 0;
    for (const t of thick) {
      if (!simplePolygon(t.polygon)) throw Error('Invalid slab thickening: ' + t.id);
      if (e.depthFt !== null && t.basis === 'total' && t.depthFt <= e.depthFt) {
        throw Error('Total thickening must exceed base slab depth');
      }
      if (e.depthFt !== null) {
        const extraDepth = t.basis === 'total' ? t.depthFt - e.depthFt : t.depthFt;
        additionalCF += projectedArea(t.polygon) * extraDepth;
      }
    }

    return {
      deductionCF: e.depthFt === null ? null : openingArea * e.depthFt,
      deductionSF: openingArea,
      additionalCF: e.depthFt === null ? null : additionalCF,
      hasDetails,
    };
  }

  throw Error('Unsupported foundation detail parent');
}
