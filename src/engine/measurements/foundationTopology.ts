/**
 * Stage 2 Foundation Option B — 2D Wall-Graph Topology Validation.
 *
 * Validates structural Schema v3 foundation geometry, simple polygons,
 * non-zero linear runs, and parent-owned detail bounds without legacy
 * 3D orthogonal-prism or stale-perimeter locks.
 */

import { validateSpecialistEntities, type FoundationEntity } from './measurementTypes';
import { simplePolygon } from './roofMeasurements';
import { foundationDetails } from './foundationDetails';

export function validateFoundationTopology(entities: FoundationEntity[]): void {
  validateSpecialistEntities('foundation', entities);

  const ids = new Set(entities.map((e) => e.id));
  for (const e of entities) {
    if (!e.foundation) continue;
    if ('polygon' in e && !simplePolygon(e.polygon)) {
      throw Error('Invalid foundation polygon: ' + e.id);
    }
    if ('start' in e && e.kind !== 'foundationLine') {
      const length = Math.hypot(e.end.x - e.start.x, e.end.y - e.start.y);
      if (!Number.isFinite(length) || length <= 1e-8) {
        throw Error('Invalid foundation run: ' + e.id);
      }
    }
    for (const detail of [
      ...(e.foundation.wallOpenings ?? []),
      ...(e.foundation.slabOpenings ?? []),
      ...(e.foundation.slabThickenings ?? []),
    ]) {
      if (ids.has(detail.id)) {
        throw Error('Duplicate foundation entity or detail ID: ' + detail.id);
      }
      ids.add(detail.id);
    }
    foundationDetails(e);
  }
}
