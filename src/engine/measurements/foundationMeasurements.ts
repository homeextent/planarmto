/**
 * Stage 2 Foundation Option B — 2D Wall-Graph Measurement Engine.
 *
 * Replaces the legacy R5.12 3D orthogonal-prism collision engine with a
 * Floor-style 2D wall-graph measurement solver (`buildLinearGraph` +
 * `solveLinearGraphVolumes`), preserving the exact `measureFoundation()`
 * signature and all 12 C.2 `foundation.*` quantity codes (`CY`, `SF`, `LF`,
 * `EA`, `BF`) with zero changes to `src/engine/reporting/*`.
 */

import {
  foundationSlabFootprintEstimate,
  validateContributionSet,
  type FoundationEntity,
  type QuantityContribution,
} from './measurementTypes';
import { simplePolygon, projectedArea } from './roofMeasurements';
import { foundationDetails } from './foundationDetails';
import { foundationCoverage } from './foundationCoverage';
import { validateFoundationTopology } from './foundationTopology';
import {
  buildLinearGraph,
  pointDist,
  type LinearFoundationEntity,
} from './foundation/foundationWallGraph';
import { solveLinearGraphVolumes } from './foundation/foundationCornerMath';

export type FoundationVolumeBreakdown = {
  elementId: string;
  grossCY: number | null;
  deductionCY: number | null;
  additionalCY: number | null;
  netCY: number | null;
};

export type FoundationFootprintReference = {
  elementId: string;
  code: 'foundation.footing.pad.area' | 'foundation.slab.area';
  unit: 'SF';
  role: 'reference';
  grossSF: number | null;
  exclusionSF: number | null;
  netSF: number | null;
  reason?: string;
};

export type FoundationScopeDiagnostic = {
  elementId: string;
  physicalId: string;
  assemblyId: string;
  status: 'included' | 'excluded' | 'pending' | 'legacy';
  reason?: string;
};

export function measureFoundation(
  workspaceId: string,
  entities: FoundationEntity[]
): {
  rows: QuantityContribution[];
  warnings: string[];
  detailBreakdown: FoundationVolumeBreakdown[];
  footprintReferences: FoundationFootprintReference[];
  scopeDiagnostics: FoundationScopeDiagnostic[];
} {
  validateFoundationTopology(entities);

  const scopeDiagnostics: FoundationScopeDiagnostic[] = entities.map((e) => ({
    elementId: e.id,
    physicalId: e.physicalId,
    assemblyId: e.assemblyId,
    status: e.scopeApplicability?.status ?? 'legacy',
    ...(e.scopeApplicability && 'reason' in e.scopeApplicability
      ? { reason: e.scopeApplicability.reason }
      : {}),
  }));

  // Excluded geometry is retained in the project but does not participate in quantity ownership.
  const active = entities.filter((e) => e.scopeApplicability?.status !== 'excluded');

  const rows: QuantityContribution[] = [];
  const warnings: string[] = [];
  const detailBreakdown: FoundationVolumeBreakdown[] = [];
  const footprintReferences: FoundationFootprintReference[] = [];

  const add = (
    e: FoundationEntity,
    code: string,
    unit: QuantityContribution['unit'],
    basis: string,
    value: number | null,
    reason = 'Missing or unconfirmed foundation input'
  ) => {
    const base = {
      workspaceId,
      elementId: e.id,
      physicalId: e.physicalId,
      assemblyId: e.assemblyId,
      source: e.source,
      code,
      unit,
      basis:
        e.source.note === foundationSlabFootprintEstimate
          ? foundationSlabFootprintEstimate
          : basis,
    };
    let finalValue = value;
    let finalReason = reason;
    if (e.scopeApplicability?.status === 'pending') {
      finalValue = null;
      finalReason = 'Scope pending: ' + e.scopeApplicability.reason;
    }
    rows.push(
      finalValue === null
        ? { ...base, status: 'unquantified', reason: finalReason }
        : { ...base, status: 'measured', quantity: finalValue }
    );
  };

  // Build independent 2D wall-graph and strip-footing-graph solvers for corner/junction deductions.
  const measurableWalls = active.filter(
    (e): e is LinearFoundationEntity =>
      e.kind === 'foundationWall' &&
      e.scopeApplicability?.status !== 'pending' &&
      e.widthFt !== null &&
      e.widthFt > 0 &&
      e.heightFt !== null &&
      e.heightFt > 0 &&
      e.foundation?.material === 'poured concrete'
  );
  const wallVolumes = solveLinearGraphVolumes(buildLinearGraph(measurableWalls));

  const measurableStrips = active.filter(
    (e): e is LinearFoundationEntity =>
      e.kind === 'stripFooting' &&
      e.scopeApplicability?.status !== 'pending' &&
      e.widthFt !== null &&
      e.widthFt > 0 &&
      e.heightFt !== null &&
      e.heightFt > 0 &&
      e.foundation?.material === 'poured concrete'
  );
  const stripVolumes = solveLinearGraphVolumes(buildLinearGraph(measurableStrips));

  for (const e of active) {
    // Coverage features (`foundationLine` & horizontal insulation `foundationRegion`) handled below.
    if (e.kind === 'foundationLine' || ('polygon' in e && e.purpose === 'insulation')) {
      continue;
    }

    const code =
      e.kind === 'foundationTrench'
        ? 'foundation.excavation.volume'
        : e.kind === 'foundationWall'
          ? 'foundation.wall.concrete'
          : e.kind === 'stripFooting'
            ? 'foundation.footing.strip.concrete'
            : e.kind === 'padFooting'
              ? 'foundation.footing.pad.concrete'
              : e.kind === 'slab'
                ? 'foundation.slab.concrete'
                : 'purpose' in e && e.purpose === 'concrete'
                  ? 'foundation.region.concrete'
                  : 'foundation.' + ('purpose' in e ? e.purpose : 'unknown') + '.volume';

    const isConcrete = code.endsWith('.concrete');
    let reason: string | undefined;

    if (!e.foundation?.material) {
      reason = 'Select the construction material';
    } else if (isConcrete && e.foundation.material !== 'poured concrete') {
      reason = 'Unsupported concrete construction system';
    }

    if (e.scopeApplicability?.status === 'pending') {
      reason = 'Scope pending: ' + e.scopeApplicability.reason;
    }

    const details = foundationDetails(e);

    if (e.kind === 'foundationWall' || e.kind === 'stripFooting') {
      if (e.widthFt === null || e.widthFt <= 0) {
        reason ??= 'Enter the component width';
      }
      if (e.heightFt === null || e.heightFt <= 0) {
        reason ??= 'Enter the height or depth';
      }

      const solved =
        !reason
          ? e.kind === 'foundationWall'
            ? wallVolumes.get(e.id)
            : stripVolumes.get(e.id)
          : undefined;

      const grossCF = solved ? solved.netVolumeCF : null;
      const stepDropCF = solved ? solved.stepDropCF : 0;
      const deductionCF = details.deductionCF ?? 0;
      const additionalCF = (details.additionalCF ?? 0) + stepDropCF;
      const netCF =
        grossCF === null ? null : Math.max(0, grossCF - deductionCF + additionalCF);

      detailBreakdown.push({
        elementId: e.id,
        grossCY: grossCF === null ? null : grossCF / 27,
        deductionCY: grossCF === null ? null : deductionCF / 27,
        additionalCY: grossCF === null ? null : additionalCF / 27,
        netCY: netCF === null ? null : netCF / 27,
      });

      const basis =
        e.kind === 'stripFooting' && stepDropCF > 0
          ? '2D corner-deducted strip footing + stepped footing riser'
          : '2D wall-graph net concrete volume';

      add(e, code, 'CY', basis, netCF === null ? null : netCF / 27, reason);
      if (reason) warnings.push(e.id + ': ' + reason);
      continue;
    }

    if (e.kind === 'foundationTrench') {
      if (e.widthFt === null || e.widthFt <= 0) {
        reason ??= 'Enter the trench width';
      }
      if (e.heightFt === null || e.heightFt <= 0) {
        reason ??= 'Enter the trench depth';
      }
      const lengthFt = pointDist(e.start, e.end);
      const volumeCF =
        !reason && e.widthFt !== null && e.heightFt !== null
          ? lengthFt * e.widthFt * e.heightFt
          : null;

      detailBreakdown.push({
        elementId: e.id,
        grossCY: volumeCF === null ? null : volumeCF / 27,
        deductionCY: volumeCF === null ? null : 0,
        additionalCY: volumeCF === null ? null : 0,
        netCY: volumeCF === null ? null : volumeCF / 27,
      });

      add(
        e,
        code,
        'CY',
        'trench length × width × depth',
        volumeCF === null ? null : volumeCF / 27,
        reason
      );
      if (reason) warnings.push(e.id + ': ' + reason);
      continue;
    }

    // Polygon regions: `slab`, `padFooting`, `foundationRegion` (excavation, backfill, granular, concrete)
    if ('polygon' in e) {
      const validPoly = simplePolygon(e.polygon);
      if (!validPoly) {
        reason ??= 'Invalid foundation polygon';
      }
      if (e.depthFt === null || e.depthFt <= 0) {
        reason ??= 'Enter the thickness or depth';
      }
      const areaSF = validPoly ? projectedArea(e.polygon) : null;
      const grossCF =
        !reason && areaSF !== null && e.depthFt !== null ? areaSF * e.depthFt : null;
      const deductionCF = details.deductionCF ?? 0;
      const additionalCF = details.additionalCF ?? 0;
      const netCF =
        grossCF === null ? null : Math.max(0, grossCF - deductionCF + additionalCF);

      detailBreakdown.push({
        elementId: e.id,
        grossCY: grossCF === null ? null : grossCF / 27,
        deductionCY: grossCF === null ? null : deductionCF / 27,
        additionalCY: grossCF === null ? null : additionalCF / 27,
        netCY: netCF === null ? null : netCF / 27,
      });

      add(
        e,
        code,
        'CY',
        'net geometric installed volume',
        netCF === null ? null : netCF / 27,
        reason
      );

      if (e.kind === 'padFooting') {
        add(
          e,
          'foundation.footing.pad.count',
          'EA',
          'reference pad count',
          netCF === null ? null : 1,
          reason
        );
      }

      if (e.kind === 'padFooting' || e.kind === 'slab') {
        const confirmed = e.foundation?.material === 'poured concrete' && areaSF !== null;
        const grossSF = confirmed ? areaSF : null;
        const exclusionSF = confirmed
          ? (e.foundation?.slabOpenings ?? []).reduce(
              (sum, o) => sum + projectedArea(o.polygon),
              0
            )
          : null;
        const netSF =
          grossSF === null ||
          exclusionSF === null ||
          e.scopeApplicability?.status === 'pending'
            ? null
            : Math.max(0, grossSF - exclusionSF);

        footprintReferences.push({
          elementId: e.id,
          code: e.kind === 'slab' ? 'foundation.slab.area' : 'foundation.footing.pad.area',
          unit: 'SF',
          role: 'reference',
          grossSF,
          exclusionSF,
          netSF,
          ...(netSF === null
            ? {
                reason:
                  e.scopeApplicability?.status === 'pending'
                    ? e.scopeApplicability.reason
                    : 'Confirm material and valid footprint',
              }
            : {}),
        });
      }

      if (reason) warnings.push(e.id + ': ' + reason);
    }
  }

  for (const c of foundationCoverage(active)) {
    add(c.entity, c.code, c.unit, c.basis, c.value, c.reason);
    if (c.value === null) warnings.push(c.entity.id + ': ' + c.reason);
  }

  validateContributionSet(rows);
  return { rows, warnings, detailBreakdown, footprintReferences, scopeDiagnostics };
}
