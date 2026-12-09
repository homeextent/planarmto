import type { ExteriorEnvelopeSpec, UnderlayImage } from '../../types';
import { getUnderlayCalibrationDisplay } from '../pdfScaleCalibration';
import { resolveExteriorEnvelope } from './floor/exteriorEnvelope';
import type { Point, QuantityContribution } from './measurementTypes';
import {
  DEFAULT_ELEVATION_ASSEMBLY_ENVELOPE,
  ELEVATION_EPS_AREA_SF,
  ELEVATION_EPS_COORD_FT,
  ELEVATION_LINEAR_CATEGORY_LABELS,
  ELEVATION_MIN_LENGTH_FT,
  computePolygonIntersectionArea,
  computeSegmentCollinearOverlapFt,
  isPolygonContainedIn,
  polygonArea,
  polygonBounds,
  polygonPerimeter,
  polylineLength,
  qualifyOpeningRectangle,
  replayElevationDivisions,
  type ElevationAssemblyRecord,
  type ElevationEntity,
  type ElevationLinearCategory,
  type ElevationLinearEntity,
  type ElevationMaterialRegion,
  type ElevationOpeningEntity,
  type ElevationSurfaceEntity,
} from './elevationModel';

export type ElevationLayerKey = 'cladding' | 'sheathing' | 'wrb';

export interface ElevationMeasurementIssue {
  severity: 'conflict' | 'unresolved' | 'advisory';
  entityId: string;
  assemblyId?: string;
  layer?: ElevationLayerKey | 'linear';
  message: string;
}

export interface ElevationRegionBreakdown {
  surfaceId: string;
  regionId: string;
  assemblyId: string;
  assemblyName: string;
  surfaceLabel: string;
  regionLabel: string;
  grossAreaSf: number;
  deductedOpeningAreaSf: Record<ElevationLayerKey, number>;
  netAreaSf: Record<ElevationLayerKey, number>;
  excluded: boolean;
  layerStatuses: Record<
    ElevationLayerKey,
    | { status: 'measured'; key: string; specification: string; netAreaSf: number }
    | { status: 'excluded'; reason: string }
    | { status: 'integrated'; reason: string }
    | { status: 'unresolved'; reason: string }
  >;
}

export interface ElevationGroupedAreaRow {
  code: string;
  layer: ElevationLayerKey;
  materialKey: string;
  specification: string;
  grossAreaSf: number;
  deductedAreaSf: number;
  netAreaSf: number;
  unit: 'SF';
  regionCount: number;
  byAssembly: Array<{
    assemblyId: string;
    assemblyName: string;
    grossAreaSf: number;
    deductedAreaSf: number;
    netAreaSf: number;
  }>;
}

export interface ElevationGroupedLinearRow {
  code: string;
  category: ElevationLinearCategory;
  categoryLabel: string;
  specification: string;
  totalLengthFt: number;
  unit: 'LF';
  sourceCount: number;
  includesDerivedOpeningTrim: boolean;
}

export interface ElevationOpeningSummary {
  count: number;
  totalAreaSf: number;
  totalPerimeterFt: number;
  byType: Array<{
    openingType: ElevationOpeningEntity['openingType'];
    count: number;
    areaSf: number;
    perimeterFt: number;
  }>;
}

export interface ElevationMeasurementLedger {
  workspaceId: string;
  /** Authoritative additive quantity contributions (measured & unquantified). */
  contributions: QuantityContribution[];
  /** Per-region diagnostic breakdown (includes gross, deducted, net, and status). */
  regions: ElevationRegionBreakdown[];
  /** Authoritative grouped net area rows (strictly excludes unresolved/conflicted rows). */
  claddingRows: ElevationGroupedAreaRow[];
  sheathingRows: ElevationGroupedAreaRow[];
  wrbRows: ElevationGroupedAreaRow[];
  /** Authoritative grouped linear trim/flashing rows (strictly excludes unresolved/conflicted rows). */
  linearRows: ElevationGroupedLinearRow[];
  /** Informational-only opening summary (never additive). */
  openingSummary: ElevationOpeningSummary;
  /** Aggregate net totals for measured authoritative rows only. */
  totals: {
    measuredCladdingNetSf: number;
    measuredSheathingNetSf: number;
    measuredWrbNetSf: number;
    measuredLinearFt: number;
    diagnosticHostGrossSf: number;
  };
  /** Explicit warnings, conflicts, unresolved rows, and calibration advisories. */
  issues: ElevationMeasurementIssue[];
  /** Integrated-WRB notices (informational, zero duplicate housewrap). */
  integratedWrbCount: number;
  /** Explicitly excluded surfaces/regions/linear features count. */
  excludedCount: number;
}

function normalizeSpecKey(value?: string): string {
  return (value ?? '').trim().toLowerCase();
}

function extractPolylineSegments(points: readonly Point[]): Array<[Point, Point]> {
  const segs: Array<[Point, Point]> = [];
  for (let i = 0; i < points.length - 1; i++) {
    segs.push([points[i], points[i + 1]]);
  }
  return segs;
}

function extractOpeningTrimSegments(
  opening: ElevationOpeningEntity
): Array<[Point, Point]> {
  const poly = opening.polygon;
  const allEdges: Array<[Point, Point]> = [];
  for (let i = 0; i < poly.length; i++) {
    allEdges.push([poly[i], poly[(i + 1) % poly.length]]);
  }
  if (opening.exteriorTrim?.profile !== 'head_and_jambs') {
    return allEdges;
  }
  // For qualified axis-aligned rectangles, omit the bottom sill edge (maxY in canvas Y-down)
  const b = polygonBounds(poly);
  const eps = ELEVATION_EPS_COORD_FT * 100;
  return allEdges.filter(([a, c]) => {
    const isBottomSill =
      Math.abs(a.y - b.maxY) <= eps && Math.abs(c.y - b.maxY) <= eps;
    return !isBottomSill;
  });
}

function segmentSetsOverlap(
  segsA: readonly [Point, Point][],
  segsB: readonly [Point, Point][]
): number {
  let total = 0;
  for (const [a1, a2] of segsA) {
    for (const [b1, b2] of segsB) {
      total += computeSegmentCollinearOverlapFt(a1, a2, b1, b2);
    }
  }
  return total;
}

/**
 * Pure authoritative Elevation measurement engine (ELEV-R1-B).
 * Preserves full internal Float64 precision, canonical feet/SF/LF units,
 * assembly-to-region inheritance, host-owned multi-region opening allocation,
 * integrated-WRB suppression, and strict exclusion of unresolved/conflicted rows.
 */
export function measureElevationWorkspace(
  workspaceId: string,
  assemblies: readonly ElevationAssemblyRecord[] = [],
  entities: readonly ElevationEntity[] = [],
  underlay?: UnderlayImage
): ElevationMeasurementLedger {
  const assemblyById = new Map(assemblies.map((a) => [a.id, a]));
  const surfaces = entities.filter(
    (e): e is ElevationSurfaceEntity => e.kind === 'elevationSurface'
  );
  const openings = entities.filter(
    (e): e is ElevationOpeningEntity => e.kind === 'elevationOpening'
  );
  const linearFeatures = entities.filter(
    (e): e is ElevationLinearEntity => e.kind === 'elevationLinear'
  );

  const issues: ElevationMeasurementIssue[] = [];
  const contributions: QuantityContribution[] = [];
  let integratedWrbCount = 0;
  let excludedCount = 0;
  let diagnosticHostGrossSf = 0;

  if (underlay) {
    const cal = getUnderlayCalibrationDisplay(underlay);
    if (cal.needsVerification) {
      issues.push({
        severity: 'advisory',
        entityId: 'underlay_main',
        message: `Elevation sheet scale is ${cal.shortLabel.toLowerCase()} — verify with Tape Measure before relying on quantities.`,
      });
    }
  }

  // Group openings by hostSurfaceId
  const openingsByHostId = new Map<string, ElevationOpeningEntity[]>();
  for (const op of openings) {
    const list = openingsByHostId.get(op.hostSurfaceId) ?? [];
    list.push(op);
    openingsByHostId.set(op.hostSurfaceId, list);
  }

  // Pre-evaluate surface-level geometry coherence & opening validity
  interface EvaluatedRegion {
    surface: ElevationSurfaceEntity;
    region: ElevationMaterialRegion;
    assemblyName: string;
    grossAreaSf: number;
    deductedAreaSf: Record<ElevationLayerKey, number>;
    netAreaSf: Record<ElevationLayerKey, number>;
    resolved: ReturnType<typeof resolveExteriorEnvelope>;
    layerConflicts: Partial<Record<ElevationLayerKey, string>>;
    excluded: boolean;
  }

  const evaluatedRegions: EvaluatedRegion[] = [];

  for (const surface of surfaces) {
    const assembly = assemblyById.get(surface.assemblyId);
    const assemblyName = assembly?.name ?? 'Elevation';
    const hostGrossSf = polygonArea(surface.polygon);
    diagnosticHostGrossSf += hostGrossSf;

    if (surface.excluded) {
      excludedCount++;
      for (const region of surface.regions) {
        evaluatedRegions.push({
          surface,
          region,
          assemblyName,
          grossAreaSf: polygonArea(region.polygon),
          deductedAreaSf: { cladding: 0, sheathing: 0, wrb: 0 },
          netAreaSf: { cladding: 0, sheathing: 0, wrb: 0 },
          resolved: {
            sheathing: { status: 'excluded', reason: surface.exclusionReason || 'Host surface excluded' },
            wrb: { status: 'excluded', reason: surface.exclusionReason || 'Host surface excluded' },
            cladding: { status: 'excluded', reason: surface.exclusionReason || 'Host surface excluded' },
          },
          layerConflicts: {},
          excluded: true,
        });
      }
      continue;
    }

    // 1. Validate region partition coherence against host boundary (ELEV-B-C10)
    let partitionError: string | undefined;
    let regionAreaSum = 0;
    for (const reg of surface.regions) {
      const regArea = polygonArea(reg.polygon);
      regionAreaSum += regArea;
      if (!isPolygonContainedIn(reg.polygon, surface.polygon)) {
        partitionError = `Region "${reg.label || reg.id}" extends outside host elevation boundary "${surface.label || surface.id}".`;
        break;
      }
    }
    if (!partitionError) {
      for (let i = 0; i < surface.regions.length; i++) {
        for (let j = i + 1; j < surface.regions.length; j++) {
          const ov = computePolygonIntersectionArea(
            surface.regions[i].polygon,
            surface.regions[j].polygon
          );
          if (ov > ELEVATION_EPS_AREA_SF) {
            partitionError = `Material regions overlap by ${ov.toFixed(2)} SF on host "${surface.label || surface.id}".`;
            break;
          }
        }
        if (partitionError) break;
      }
    }
    if (!partitionError && Math.abs(regionAreaSum - hostGrossSf) > ELEVATION_EPS_AREA_SF) {
      partitionError = `Material regions total ${regionAreaSum.toFixed(2)} SF, which does not match host boundary ${hostGrossSf.toFixed(2)} SF.`;
    }
    if (!partitionError && surface.divisions && surface.divisions.length > 0) {
      const replay = replayElevationDivisions(
        surface.polygon,
        surface.divisions[0].targetRegionId,
        surface.divisions
      );
      if (replay.ok === false) {
        partitionError = `Division coherence error on "${surface.label || surface.id}": ${replay.reason}`;
      }
    }

    if (partitionError) {
      issues.push({
        severity: 'unresolved',
        entityId: surface.id,
        assemblyId: surface.assemblyId,
        message: partitionError,
      });
    }

    // 2. Validate host-owned openings (containment + per-layer overlap, ELEV-B-C02, ELEV-B-C07)
    const hostOpenings = openingsByHostId.get(surface.id) ?? [];
    const hostLayerErrors: Partial<Record<ElevationLayerKey, string>> = {};

    for (const op of hostOpenings) {
      if (!isPolygonContainedIn(op.polygon, surface.polygon)) {
        const msg = `Opening "${op.label || op.id}" extends outside host elevation boundary "${surface.label || surface.id}".`;
        issues.push({
          severity: 'unresolved',
          entityId: op.id,
          assemblyId: op.assemblyId,
          message: msg,
        });
        for (const layer of ['cladding', 'sheathing', 'wrb'] as const) {
          if (op.deductions[layer] === 'included' && !hostLayerErrors[layer]) {
            hostLayerErrors[layer] = msg;
          }
        }
      }
    }

    for (const layer of ['cladding', 'sheathing', 'wrb'] as const) {
      const activeOps = hostOpenings.filter((op) => op.deductions[layer] === 'included');
      for (let i = 0; i < activeOps.length; i++) {
        for (let j = i + 1; j < activeOps.length; j++) {
          const ov = computePolygonIntersectionArea(activeOps[i].polygon, activeOps[j].polygon);
          if (ov > ELEVATION_EPS_AREA_SF) {
            const msg = `Deducted openings "${activeOps[i].label || activeOps[i].id}" and "${activeOps[j].label || activeOps[j].id}" overlap by ${ov.toFixed(2)} SF on ${layer}.`;
            if (!hostLayerErrors[layer]) {
              hostLayerErrors[layer] = msg;
              issues.push({
                severity: 'conflict',
                entityId: surface.id,
                assemblyId: surface.assemblyId,
                layer,
                message: msg,
              });
            }
          }
        }
      }
    }

    // 3. Evaluate each region with assembly-level inheritance & opening allocation (ELEV-B-C03)
    const assemblyDefaults = assembly?.defaultEnvelope ?? DEFAULT_ELEVATION_ASSEMBLY_ENVELOPE;

    for (const region of surface.regions) {
      const grossAreaSf = polygonArea(region.polygon);

      if (region.excluded) {
        excludedCount++;
        evaluatedRegions.push({
          surface,
          region,
          assemblyName,
          grossAreaSf,
          deductedAreaSf: { cladding: 0, sheathing: 0, wrb: 0 },
          netAreaSf: { cladding: 0, sheathing: 0, wrb: 0 },
          resolved: {
            sheathing: { status: 'excluded', reason: region.exclusionReason || 'Region excluded' },
            wrb: { status: 'excluded', reason: region.exclusionReason || 'Region excluded' },
            cladding: { status: 'excluded', reason: region.exclusionReason || 'Region excluded' },
          },
          layerConflicts: {},
          excluded: true,
        });
        continue;
      }

      const baseSpec: ExteriorEnvelopeSpec = {
        sheathing: assemblyDefaults.sheathing ?? 'none',
        ...(assemblyDefaults.sheathingProduct
          ? { sheathingProduct: assemblyDefaults.sheathingProduct }
          : {}),
        wrb: assemblyDefaults.wrb ?? 'none',
        ...(assemblyDefaults.wrbProduct ? { wrbProduct: assemblyDefaults.wrbProduct } : {}),
        cladding: region.cladding,
        ...(region.claddingProduct ? { claddingProduct: region.claddingProduct } : {}),
      };
      const resolved = resolveExteriorEnvelope(baseSpec, region.envelopeOverride);

      const deductedAreaSf: Record<ElevationLayerKey, number> = {
        cladding: 0,
        sheathing: 0,
        wrb: 0,
      };
      const netAreaSf: Record<ElevationLayerKey, number> = {
        cladding: grossAreaSf,
        sheathing: grossAreaSf,
        wrb: grossAreaSf,
      };
      const layerConflicts: Partial<Record<ElevationLayerKey, string>> = {};

      for (const layer of ['cladding', 'sheathing', 'wrb'] as const) {
        if (partitionError) {
          layerConflicts[layer] = partitionError;
          continue;
        }
        if (hostLayerErrors[layer]) {
          layerConflicts[layer] = hostLayerErrors[layer];
          continue;
        }
        let deducted = 0;
        for (const op of hostOpenings) {
          if (op.deductions[layer] !== 'included') continue;
          deducted += computePolygonIntersectionArea(op.polygon, region.polygon);
        }
        deductedAreaSf[layer] = deducted;
        const rawNet = grossAreaSf - deducted;
        if (rawNet < -ELEVATION_EPS_AREA_SF) {
          const msg = `Opening deductions (${deducted.toFixed(2)} SF) exceed region gross area (${grossAreaSf.toFixed(2)} SF) on "${region.label || region.id}".`;
          layerConflicts[layer] = msg;
          issues.push({
            severity: 'unresolved',
            entityId: region.id,
            assemblyId: surface.assemblyId,
            layer,
            message: msg,
          });
        } else {
          netAreaSf[layer] = rawNet < 0 ? 0 : rawNet;
        }
      }

      evaluatedRegions.push({
        surface,
        region,
        assemblyName,
        grossAreaSf,
        deductedAreaSf,
        netAreaSf,
        resolved,
        layerConflicts,
        excluded: false,
      });
    }
  }

  // 4. Cross-host same-layer surface overlap protection (ELEV-B-C01, ELEV-B-C05)
  for (let i = 0; i < evaluatedRegions.length; i++) {
    const a = evaluatedRegions[i];
    if (a.excluded) continue;
    for (let j = i + 1; j < evaluatedRegions.length; j++) {
      const b = evaluatedRegions[j];
      if (b.excluded) continue;
      if (a.surface.id === b.surface.id) continue; // sibling regions checked above

      const ov = computePolygonIntersectionArea(a.region.polygon, b.region.polygon);
      if (ov <= ELEVATION_EPS_AREA_SF) continue;

      for (const layer of ['cladding', 'sheathing', 'wrb'] as const) {
        if (a.resolved[layer].status === 'measured' && b.resolved[layer].status === 'measured') {
          const msg = `Overlapping ${layer} coverage (${ov.toFixed(2)} SF) between "${a.surface.label || a.surface.id}" and "${b.surface.label || b.surface.id}".`;
          if (!a.layerConflicts[layer]) a.layerConflicts[layer] = msg;
          if (!b.layerConflicts[layer]) b.layerConflicts[layer] = msg;
          issues.push({
            severity: 'conflict',
            entityId: a.surface.id,
            assemblyId: a.surface.assemblyId,
            layer,
            message: msg,
          });
        }
      }
    }
  }

  // 5. Build authoritative area rows & contributions (strictly excluding unresolved/conflicted rows, ELEV-B-C05)
  const areaGroupMaps: Record<ElevationLayerKey, Map<string, ElevationGroupedAreaRow>> = {
    cladding: new Map(),
    sheathing: new Map(),
    wrb: new Map(),
  };

  const regionBreakdowns: ElevationRegionBreakdown[] = [];

  for (const ev of evaluatedRegions) {
    const layerStatuses = {} as ElevationRegionBreakdown['layerStatuses'];

    for (const layer of ['cladding', 'sheathing', 'wrb'] as const) {
      const res = ev.resolved[layer];
      const conflict = ev.layerConflicts[layer];
      const codePrefix =
        layer === 'cladding'
          ? 'elevation.cladding'
          : layer === 'sheathing'
          ? 'elevation.sheathing'
          : 'elevation.wrb';

      if (ev.excluded || res.status === 'excluded') {
        layerStatuses[layer] = {
          status: 'excluded',
          reason: res.status === 'excluded' ? res.reason : 'Excluded',
        };
        continue;
      }

      if (res.status === 'integrated') {
        integratedWrbCount++;
        layerStatuses[layer] = { status: 'integrated', reason: res.reason };
        continue;
      }

      if (conflict || res.status === 'unresolved') {
        const reason = conflict ?? (res.status === 'unresolved' ? res.reason : 'Unresolved');
        layerStatuses[layer] = { status: 'unresolved', reason };
        if (res.status === 'unresolved' && !conflict) {
          issues.push({
            severity: 'unresolved',
            entityId: ev.region.id,
            assemblyId: ev.surface.assemblyId,
            layer,
            message: `${ev.region.label || ev.surface.label || ev.region.id}: ${reason}`,
          });
        }
        contributions.push({
          workspaceId,
          elementId: ev.region.id,
          physicalId: ev.region.physicalId,
          assemblyId: ev.surface.assemblyId,
          code: `${codePrefix}.unresolved`,
          unit: 'SF',
          basis: `Elevation ${layer} net area`,
          source: { reference: `elevation:${ev.surface.id}:${ev.region.id}` },
          status: 'unquantified',
          reason,
        });
        continue;
      }

      // Measured authoritative contribution
      const net = ev.netAreaSf[layer];
      const code = `${codePrefix}.${res.key}`;
      layerStatuses[layer] = {
        status: 'measured',
        key: res.key,
        specification: res.specification,
        netAreaSf: net,
      };
      contributions.push({
        workspaceId,
        elementId: ev.region.id,
        physicalId: ev.region.physicalId,
        assemblyId: ev.surface.assemblyId,
        code,
        unit: 'SF',
        basis: `Elevation ${layer} net area (Gross − Deducted Openings)`,
        source: { reference: `elevation:${ev.surface.id}:${ev.region.id}` },
        status: 'measured',
        quantity: net,
      });

      const groupKey = `${code}::${res.specification}`;
      const map = areaGroupMaps[layer];
      let row = map.get(groupKey);
      if (!row) {
        row = {
          code,
          layer,
          materialKey: res.key,
          specification: res.specification,
          grossAreaSf: 0,
          deductedAreaSf: 0,
          netAreaSf: 0,
          unit: 'SF',
          regionCount: 0,
          byAssembly: [],
        };
        map.set(groupKey, row);
      }
      row.grossAreaSf += ev.grossAreaSf;
      row.deductedAreaSf += ev.deductedAreaSf[layer];
      row.netAreaSf += net;
      row.regionCount += 1;

      let asmRow = row.byAssembly.find((a) => a.assemblyId === ev.surface.assemblyId);
      if (!asmRow) {
        asmRow = {
          assemblyId: ev.surface.assemblyId,
          assemblyName: ev.assemblyName,
          grossAreaSf: 0,
          deductedAreaSf: 0,
          netAreaSf: 0,
        };
        row.byAssembly.push(asmRow);
      }
      asmRow.grossAreaSf += ev.grossAreaSf;
      asmRow.deductedAreaSf += ev.deductedAreaSf[layer];
      asmRow.netAreaSf += net;
    }

    regionBreakdowns.push({
      surfaceId: ev.surface.id,
      regionId: ev.region.id,
      assemblyId: ev.surface.assemblyId,
      assemblyName: ev.assemblyName,
      surfaceLabel: ev.surface.label || 'Elevation Surface',
      regionLabel: ev.region.label || 'Material Region',
      grossAreaSf: ev.grossAreaSf,
      deductedOpeningAreaSf: ev.deductedAreaSf,
      netAreaSf: ev.netAreaSf,
      excluded: ev.excluded,
      layerStatuses,
    });
  }

  // 6. Linear features + opt-in opening trim with duplicate-overlap prevention (ELEV-B-C07, ELEV-B-C12)
  interface LinearCandidate {
    id: string;
    physicalId: string;
    assemblyId: string;
    category: ElevationLinearCategory;
    materialNorm: string;
    specification: string;
    lengthFt: number;
    segments: Array<[Point, Point]>;
    isDerivedOpeningTrim: boolean;
    sourceRef: string;
    conflictReason?: string;
  }

  const linearCandidates: LinearCandidate[] = [];

  for (const lf of linearFeatures) {
    if (lf.excluded) {
      excludedCount++;
      continue;
    }
    const lenFt = polylineLength(lf.points);
    const matTrimmed = lf.material?.trim() || '';
    const spec = matTrimmed
      ? `${ELEVATION_LINEAR_CATEGORY_LABELS[lf.category]} — ${matTrimmed}`
      : ELEVATION_LINEAR_CATEGORY_LABELS[lf.category];
    linearCandidates.push({
      id: lf.id,
      physicalId: lf.physicalId,
      assemblyId: lf.assemblyId,
      category: lf.category,
      materialNorm: normalizeSpecKey(matTrimmed),
      specification: spec,
      lengthFt: lenFt,
      segments: extractPolylineSegments(lf.points),
      isDerivedOpeningTrim: false,
      sourceRef: `elevation:linear:${lf.id}`,
    });
  }

  // Informational opening summary + opt-in geometry-derived opening trim
  const openingTypeMap = new Map<
    ElevationOpeningEntity['openingType'],
    { openingType: ElevationOpeningEntity['openingType']; count: number; areaSf: number; perimeterFt: number }
  >();
  let totalOpeningAreaSf = 0;
  let totalOpeningPerimeterFt = 0;

  for (const op of openings) {
    const areaSf = polygonArea(op.polygon);
    const perimFt = polygonPerimeter(op.polygon);
    totalOpeningAreaSf += areaSf;
    totalOpeningPerimeterFt += perimFt;

    let typeEntry = openingTypeMap.get(op.openingType);
    if (!typeEntry) {
      typeEntry = { openingType: op.openingType, count: 0, areaSf: 0, perimeterFt: 0 };
      openingTypeMap.set(op.openingType, typeEntry);
    }
    typeEntry.count += 1;
    typeEntry.areaSf += areaSf;
    typeEntry.perimeterFt += perimFt;

    if (op.exteriorTrim?.applicability === 'included') {
      const matTrimmed = op.exteriorTrim.material?.trim() || '';
      if (!matTrimmed) {
        const msg = `Opening "${op.label || op.id}" has exterior trim included without a material specification.`;
        issues.push({
          severity: 'unresolved',
          entityId: op.id,
          assemblyId: op.assemblyId,
          layer: 'linear',
          message: msg,
        });
        contributions.push({
          workspaceId,
          elementId: `${op.id}:trim`,
          physicalId: `${op.physicalId}:trim`,
          assemblyId: op.assemblyId,
          code: 'elevation.linear.opening_trim.unresolved',
          unit: 'LF',
          basis: 'Geometry-derived opening exterior trim',
          source: { reference: `elevation:opening:${op.id}` },
          status: 'unquantified',
          reason: msg,
        });
        continue;
      }

      let trimLengthFt: number;
      if (op.exteriorTrim.profile === 'head_and_jambs') {
        const rect = qualifyOpeningRectangle(op.polygon);
        if (!rect.qualified) {
          const msg = `Opening "${op.label || op.id}" is irregular — head-and-jamb trim requires an axis-aligned rectangular opening. Use full perimeter or trace explicit linear trim.`;
          issues.push({
            severity: 'unresolved',
            entityId: op.id,
            assemblyId: op.assemblyId,
            layer: 'linear',
            message: msg,
          });
          contributions.push({
            workspaceId,
            elementId: `${op.id}:trim`,
            physicalId: `${op.physicalId}:trim`,
            assemblyId: op.assemblyId,
            code: 'elevation.linear.opening_trim.unresolved',
            unit: 'LF',
            basis: 'Geometry-derived opening exterior trim (head & jambs)',
            source: { reference: `elevation:opening:${op.id}` },
            status: 'unquantified',
            reason: msg,
          });
          continue;
        }
        trimLengthFt = rect.headAndJambsFt;
      } else {
        trimLengthFt = perimFt;
      }

      const profileSuffix = op.exteriorTrim.profile === 'head_and_jambs' ? ' (Head & Jambs)' : ' (Full Perimeter)';
      linearCandidates.push({
        id: `${op.id}:trim`,
        physicalId: `${op.physicalId}:trim`,
        assemblyId: op.assemblyId,
        category: 'opening_trim',
        materialNorm: normalizeSpecKey(matTrimmed),
        specification: `${ELEVATION_LINEAR_CATEGORY_LABELS.opening_trim} — ${matTrimmed}${profileSuffix}`,
        lengthFt: trimLengthFt,
        segments: extractOpeningTrimSegments(op),
        isDerivedOpeningTrim: true,
        sourceRef: `elevation:opening:${op.id}`,
      });
    }
  }

  // Pairwise collinear overlap conflict detection across linear candidates (ELEV-B-C12)
  for (let i = 0; i < linearCandidates.length; i++) {
    const a = linearCandidates[i];
    for (let j = i + 1; j < linearCandidates.length; j++) {
      const b = linearCandidates[j];
      const sameMaterial = a.materialNorm === b.materialNorm;
      const sameCategory = a.category === b.category;
      const derivedVsManualOverlap =
        a.isDerivedOpeningTrim !== b.isDerivedOpeningTrim &&
        (sameCategory || (sameMaterial && a.materialNorm.length > 0));
      const sameManualGroup = !a.isDerivedOpeningTrim && !b.isDerivedOpeningTrim && sameCategory && sameMaterial;

      if (!derivedVsManualOverlap && !sameManualGroup) continue;

      const overlapFt = segmentSetsOverlap(a.segments, b.segments);
      if (overlapFt > ELEVATION_MIN_LENGTH_FT) {
        const msg = `Duplicate linear trim overlap (${overlapFt.toFixed(2)} LF) between "${a.specification}" and "${b.specification}".`;
        if (!a.conflictReason) a.conflictReason = msg;
        if (!b.conflictReason) b.conflictReason = msg;
        issues.push({
          severity: 'conflict',
          entityId: a.id,
          assemblyId: a.assemblyId,
          layer: 'linear',
          message: msg,
        });
      }
    }
  }

  const linearGroupMap = new Map<string, ElevationGroupedLinearRow>();
  for (const cand of linearCandidates) {
    const code = `elevation.linear.${cand.category}`;
    if (cand.conflictReason) {
      contributions.push({
        workspaceId,
        elementId: cand.id,
        physicalId: cand.physicalId,
        assemblyId: cand.assemblyId,
        code: `${code}.unresolved`,
        unit: 'LF',
        basis: 'Elevation exterior linear measurement',
        source: { reference: cand.sourceRef },
        status: 'unquantified',
        reason: cand.conflictReason,
      });
      continue;
    }

    contributions.push({
      workspaceId,
      elementId: cand.id,
      physicalId: cand.physicalId,
      assemblyId: cand.assemblyId,
      code,
      unit: 'LF',
      basis: cand.isDerivedOpeningTrim
        ? 'Geometry-derived opening exterior trim'
        : 'Explicit exterior linear measurement',
      source: { reference: cand.sourceRef },
      status: 'measured',
      quantity: cand.lengthFt,
    });

    const key = `${code}::${cand.specification}`;
    let row = linearGroupMap.get(key);
    if (!row) {
      row = {
        code,
        category: cand.category,
        categoryLabel: ELEVATION_LINEAR_CATEGORY_LABELS[cand.category],
        specification: cand.specification,
        totalLengthFt: 0,
        unit: 'LF',
        sourceCount: 0,
        includesDerivedOpeningTrim: false,
      };
      linearGroupMap.set(key, row);
    }
    row.totalLengthFt += cand.lengthFt;
    row.sourceCount += 1;
    if (cand.isDerivedOpeningTrim) row.includesDerivedOpeningTrim = true;
  }

  const claddingRows = [...areaGroupMaps.cladding.values()];
  const sheathingRows = [...areaGroupMaps.sheathing.values()];
  const wrbRows = [...areaGroupMaps.wrb.values()];
  const linearRows = [...linearGroupMap.values()];

  return {
    workspaceId,
    contributions,
    regions: regionBreakdowns,
    claddingRows,
    sheathingRows,
    wrbRows,
    linearRows,
    openingSummary: {
      count: openings.length,
      totalAreaSf: totalOpeningAreaSf,
      totalPerimeterFt: totalOpeningPerimeterFt,
      byType: [...openingTypeMap.values()],
    },
    totals: {
      measuredCladdingNetSf: claddingRows.reduce((s, r) => s + r.netAreaSf, 0),
      measuredSheathingNetSf: sheathingRows.reduce((s, r) => s + r.netAreaSf, 0),
      measuredWrbNetSf: wrbRows.reduce((s, r) => s + r.netAreaSf, 0),
      measuredLinearFt: linearRows.reduce((s, r) => s + r.totalLengthFt, 0),
      diagnosticHostGrossSf,
    },
    issues,
    integratedWrbCount,
    excludedCount,
  };
}
