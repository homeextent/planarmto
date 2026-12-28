/**
 * Stage 2 Foundation Option B — Vertical Envelope, Horizontal Insulation & Drainage Coverage.
 *
 * Measures wall-attached and standalone waterproofing (SF), vertical/horizontal
 * insulation (SF + BF for foam materials), and perimeter drainage (LF) cleanly
 * at any angle without legacy orthogonal-only overlap errors.
 */

import type { FoundationEntity, Point, QuantityContribution } from './measurementTypes';
import { simplePolygon, projectedArea } from './roofMeasurements';

type Feature = FoundationEntity &
  ({ kind: 'foundationLine' } | { kind: 'foundationRegion'; purpose: 'insulation' });

const isFeature = (e: FoundationEntity): e is Feature =>
  e.kind === 'foundationLine' ||
  (e.kind === 'foundationRegion' && e.purpose === 'insulation');

const len = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

export function foundationCoverage(
  entities: FoundationEntity[]
): Array<{
  entity: Feature;
  code: string;
  unit: QuantityContribution['unit'];
  basis: string;
  value: number | null;
  reason: string;
}> {
  const features = entities.filter(isFeature);
  return features.flatMap((e) => {
    const c = e.foundation?.coverage;
    let reason =
      !c || !e.foundation?.material
        ? 'Confirm material and explicit coverage ownership'
        : '';

    let area: number | null = null;
    if ('start' in e) {
      if (e.purpose === 'drainage') {
        return [
          {
            entity: e,
            code: 'foundation.drainage.length',
            unit: 'LF' as const,
            basis: 'explicit horizontal plan route',
            value: reason ? null : len(e.start, e.end),
            reason,
          },
        ];
      }
      if (!e.heightFt || e.heightFt <= 0) {
        reason = reason || 'Confirm coverage height';
      }
      if (c?.openingTreatment === 'alreadyDeducted') {
        reason =
          reason || 'Use explicit net coverage segments with no remaining openings';
      }
      area = e.heightFt && e.heightFt > 0 ? len(e.start, e.end) * e.heightFt : null;
    } else if ('polygon' in e && simplePolygon(e.polygon)) {
      area = projectedArea(e.polygon);
    }

    const code =
      e.purpose === 'waterproofing'
        ? 'foundation.waterproofing.area'
        : 'foundation.insulation.area';

    const rows: Array<{
      entity: Feature;
      code: string;
      unit: QuantityContribution['unit'];
      basis: string;
      value: number | null;
      reason: string;
    }> = [
      {
        entity: e,
        code,
        unit: 'SF',
        basis: 'explicit ' + ('start' in e ? 'vertical' : 'horizontal') + ' coverage',
        value: reason ? null : area,
        reason: reason || 'Invalid coverage geometry',
      },
    ];

    if (
      e.purpose === 'insulation' &&
      c?.foam &&
      e.foundation?.material.trim().toLowerCase() !== 'rigid mineral wool'
    ) {
      const thickness = 'polygon' in e ? e.depthFt : c.thicknessFt;
      rows.push({
        entity: e,
        code: 'foundation.insulation.foam',
        unit: 'BF',
        basis: 'actual coverage SF × thickness inches',
        value: reason || area === null || !thickness ? null : area * thickness * 12,
        reason: reason || 'Missing foam thickness or coverage',
      });
    }

    return rows;
  });
}
