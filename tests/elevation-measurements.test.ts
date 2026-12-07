import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankProject } from '../src/engine/samplePlans';
import {
  createProjectDocument,
  readProjectDocument,
  serializeProjectDocument,
} from '../src/engine/projectDocument';
import {
  addWorkspace,
  replaceElevationState,
  restoreWorkspaceSnapshot,
  workspaceHasCommittedGeometry,
} from '../src/engine/workspaceController';
import { reconcileHistorySelection } from '../src/engine/historySelection';
import {
  DEFAULT_ELEVATION_ASSEMBLY_ENVELOPE,
  DEFAULT_ELEVATION_OPENING_DEDUCTIONS,
  FULL_ENVELOPE_ELEVATION_DEFAULTS,
  computeElevationGeometryBounds,
  computePolygonIntersectionArea,
  divideElevationSurfaceRegion,
  isElevationDivisionRemovable,
  isPolygonContainedIn,
  moveElevationSurfaceDivision,
  polygonArea,
  pruneEmptyElevationAssemblies,
  removeElevationSurfaceDivision,
  resolveElevationDeletion,
  resolveElevationMovingEntityIds,
  selectElevationEntitiesInMarquee,
  splitSimplePolygonByLine,
  translateElevationEntities,
  validateElevationEntities,
  type ElevationAssemblyRecord,
  type ElevationEntity,
  type ElevationLinearEntity,
  type ElevationOpeningEntity,
  type ElevationSurfaceEntity,
} from '../src/engine/measurements/elevationModel';
import { measureElevationWorkspace } from '../src/engine/measurements/elevationMeasurements';
import {
  ObjectSnapTracking,
  TRACKING_DWELL_MS,
  type TrackingReference,
} from '../src/engine/objectSnapTracking';
import {
  ELEVATION_LINEAR_CATEGORY_COLORS,
  collectElevationTrackingReferences,
  ensureTargetElevationAssembly,
  resolveElevationDragDelta,
  resolveElevationPlacementPoint,
  toggleElevationSelectionId,
} from '../src/components/elevationCanvasHelpers';

function approx(actual: number, expected: number, eps = 1e-6, msg?: string) {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${msg ? msg + ': ' : ''}expected ${expected}, got ${actual}`
  );
}

function makeBenchmarkHostSurface(): ElevationSurfaceEntity {
  // 40 ft x 10 ft rectangle (canvas Y-down: y=0 top, y=10 bottom)
  const poly = [
    { x: 0, y: 0 },
    { x: 40, y: 0 },
    { x: 40, y: 10 },
    { x: 0, y: 10 },
  ];
  return {
    kind: 'elevationSurface',
    id: 'surf-main',
    physicalId: 'phys-surf-main',
    assemblyId: 'asm-front',
    label: 'Front Elevation Wall',
    polygon: poly,
    regions: [
      {
        id: 'reg-upper',
        physicalId: 'phys-reg-upper',
        label: 'Upper Vinyl',
        polygon: poly,
        cladding: 'vinyl_siding',
      },
    ],
    divisions: [],
  };
}

test('Principal 400 SF Benchmark: 40x10 host, 4ft horizontal division, 3x4 crossing opening, Full Envelope & division move', () => {
  const assembly: ElevationAssemblyRecord = {
    id: 'asm-front',
    name: 'Front Elevation',
    defaultEnvelope: { ...FULL_ENVELOPE_ELEVATION_DEFAULTS }, // 7/16" OSB + Separate Housewrap
  };

  // 1. Horizontal division 4 ft above lower boundary (y = 10 - 4 = 6)
  // Cut from left (x=0, y=6) to right (x=40, y=6):
  // positive side is y < 6 (upper 40x6 = 240 SF), negative side is y > 6 (lower 40x4 = 160 SF)
  const split = divideElevationSurfaceRegion(
    makeBenchmarkHostSurface(),
    'reg-upper',
    { x: 0, y: 6 },
    { x: 40, y: 6 },
    {
      divisionId: 'div-horiz-1',
      newRegionId: 'reg-lower',
      newRegionPhysicalId: 'phys-reg-lower',
    },
    'brick_veneer'
  );
  assert.equal(split.ok, true);
  if (!split.ok) throw new Error('Expected split to succeed');

  const dividedHost = split.surface;
  dividedHost.regions = dividedHost.regions.map((r) =>
    r.id === 'reg-lower' ? { ...r, label: 'Lower Brick' } : r
  );

  // Verify gross areas
  const upperReg = dividedHost.regions.find((r) => r.id === 'reg-upper')!;
  const lowerReg = dividedHost.regions.find((r) => r.id === 'reg-lower')!;
  approx(polygonArea(dividedHost.polygon), 400, 1e-6, 'host gross');
  approx(polygonArea(upperReg.polygon), 240, 1e-6, 'upper vinyl gross');
  approx(polygonArea(lowerReg.polygon), 160, 1e-6, 'lower brick gross');

  // 2. One 3 ft x 4 ft opening crossing the y=6 material division equally (y=4..8, x=10..13)
  const crossingOpening: ElevationOpeningEntity = {
    kind: 'elevationOpening',
    id: 'op-1',
    physicalId: 'phys-op-1',
    assemblyId: 'asm-front',
    hostSurfaceId: 'surf-main',
    openingType: 'window',
    label: 'W1',
    polygon: [
      { x: 10, y: 4 },
      { x: 13, y: 4 },
      { x: 13, y: 8 },
      { x: 10, y: 8 },
    ],
    deductions: { ...DEFAULT_ELEVATION_OPENING_DEDUCTIONS },
  };

  const ledger = measureElevationWorkspace('ws-elev-1', [assembly], [dividedHost, crossingOpening]);
  assert.equal(ledger.issues.length, 0);

  const vinylRow = ledger.claddingRows.find((r) => r.materialKey === 'vinyl_siding')!;
  const brickRow = ledger.claddingRows.find((r) => r.materialKey === 'brick_veneer')!;
  assert.ok(vinylRow && brickRow);

  approx(vinylRow.grossAreaSf, 240, 1e-6, 'vinyl gross');
  approx(vinylRow.deductedAreaSf, 6, 1e-6, 'vinyl deduction');
  approx(vinylRow.netAreaSf, 234, 1e-6, 'vinyl net');

  approx(brickRow.grossAreaSf, 160, 1e-6, 'brick gross');
  approx(brickRow.deductedAreaSf, 6, 1e-6, 'brick deduction');
  approx(brickRow.netAreaSf, 154, 1e-6, 'brick net');

  approx(ledger.totals.measuredCladdingNetSf, 388, 1e-6, 'total net cladding');
  approx(ledger.totals.measuredSheathingNetSf, 388, 1e-6, 'continuous sheathing');
  approx(ledger.totals.measuredWrbNetSf, 388, 1e-6, 'separate WRB');

  // 3. Move division from 4 ft to 5 ft above lower boundary (y = 5):
  // Upper vinyl: 40x5 = 200 gross; opening y=4..5 (1x3 = 3 SF) -> 197 SF net
  // Lower brick: 40x5 = 200 gross; opening y=5..8 (3x3 = 9 SF) -> 191 SF net
  // Total net cladding, sheathing, WRB all remain exactly 388 SF!
  const moved = moveElevationSurfaceDivision(
    dividedHost,
    'div-horiz-1',
    { x: 0, y: 5 },
    { x: 40, y: 5 }
  );
  assert.equal(moved.ok, true);
  if (!moved.ok) throw new Error('Expected move to succeed');

  // ELEV-B-C09: region IDs, physicalIds, labels, and claddings preserved
  assert.deepEqual(
    moved.surface.regions.map((r) => ({ id: r.id, physicalId: r.physicalId, cladding: r.cladding })),
    [
      { id: 'reg-upper', physicalId: 'phys-reg-upper', cladding: 'vinyl_siding' },
      { id: 'reg-lower', physicalId: 'phys-reg-lower', cladding: 'brick_veneer' },
    ]
  );

  const movedLedger = measureElevationWorkspace(
    'ws-elev-1',
    [assembly],
    [moved.surface, crossingOpening]
  );
  const movedVinyl = movedLedger.claddingRows.find((r) => r.materialKey === 'vinyl_siding')!;
  const movedBrick = movedLedger.claddingRows.find((r) => r.materialKey === 'brick_veneer')!;
  approx(movedVinyl.grossAreaSf, 200, 1e-6, 'moved vinyl gross');
  approx(movedVinyl.deductedAreaSf, 3, 1e-6, 'moved vinyl deduction');
  approx(movedVinyl.netAreaSf, 197, 1e-6, 'moved vinyl net');
  approx(movedBrick.grossAreaSf, 200, 1e-6, 'moved brick gross');
  approx(movedBrick.deductedAreaSf, 9, 1e-6, 'moved brick deduction');
  approx(movedBrick.netAreaSf, 191, 1e-6, 'moved brick net');
  approx(movedLedger.totals.measuredCladdingNetSf, 388, 1e-6, 'moved total net cladding');
  approx(movedLedger.totals.measuredSheathingNetSf, 388, 1e-6, 'moved total sheathing');
  approx(movedLedger.totals.measuredWrbNetSf, 388, 1e-6, 'moved total WRB');
});

test('ELEV-B-C09 / ELEV-B-C04: repeated subdivision preserves unaffected region, gabled & concave math, rejects multi-chord cut', () => {
  const split1 = divideElevationSurfaceRegion(
    makeBenchmarkHostSurface(),
    'reg-upper',
    { x: 0, y: 6 },
    { x: 40, y: 6 },
    { divisionId: 'div-1', newRegionId: 'reg-lower', newRegionPhysicalId: 'phys-reg-lower' },
    'brick_veneer'
  );
  assert.equal(split1.ok, true);
  if (!split1.ok) throw new Error('Expected split1 to succeed');

  // Subdivide lower region vertically at x=20; upper region must remain completely untouched
  const split2 = divideElevationSurfaceRegion(
    split1.surface,
    'reg-lower',
    { x: 20, y: 6 },
    { x: 20, y: 10 },
    { divisionId: 'div-2', newRegionId: 'reg-lower-b', newRegionPhysicalId: 'phys-reg-lower-b' },
    'stucco'
  );
  assert.equal(split2.ok, true);
  if (!split2.ok) throw new Error('Expected split2 to succeed');

  const upperAfter = split2.surface.regions.find((r) => r.id === 'reg-upper')!;
  assert.equal(upperAfter.cladding, 'vinyl_siding');
  approx(polygonArea(upperAfter.polygon), 240, 1e-6);
  approx(
    split2.surface.regions.reduce((s, r) => s + polygonArea(r.polygon), 0),
    400,
    1e-6
  );

  // Gabled pentagon (20 ft wide, 8 ft wall + 5 ft peak = 160 + 50 = 210 SF)
  const gablePoly = [
    { x: 0, y: 13 },
    { x: 20, y: 13 },
    { x: 20, y: 5 },
    { x: 10, y: 0 },
    { x: 0, y: 5 },
  ];
  approx(polygonArea(gablePoly), 210, 1e-6, 'gable area');
  const gableSplit = splitSimplePolygonByLine(gablePoly, { x: -1, y: 5 }, { x: 21, y: 5 });
  assert.equal(gableSplit.ok, true);
  if (gableSplit.ok) {
    const areas = gableSplit.polygons.map(polygonArea).sort((a, b) => a - b);
    approx(areas[0], 50, 1e-6, 'gable triangle');
    approx(areas[1], 160, 1e-6, 'gable lower wall');
  }

  // Concave U-shape: horizontal cut across both prongs crosses 4 edges -> must be explicitly rejected
  const uShape = [
    { x: 0, y: 0 },
    { x: 3, y: 0 },
    { x: 3, y: 7 },
    { x: 7, y: 7 },
    { x: 7, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ];
  approx(polygonArea(uShape), 100 - 28, 1e-6, 'concave U area');
  const unsupportedCut = splitSimplePolygonByLine(uShape, { x: -1, y: 3 }, { x: 11, y: 3 });
  assert.equal(unsupportedCut.ok, false);

  // Exact concave intersection area via ear-clipping + triangle clipping
  const probeRect = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 5 },
    { x: 0, y: 5 },
  ];
  approx(computePolygonIntersectionArea(uShape, probeRect), 30, 1e-6, 'concave U intersection');
});

test('ELEV-B-C02 / ELEV-B-C05: boundary-touching door at grade passes; out-of-bounds & overlapping openings excluded from additive totals', () => {
  const assembly: ElevationAssemblyRecord = {
    id: 'asm-front',
    name: 'Front',
    defaultEnvelope: { ...DEFAULT_ELEVATION_ASSEMBLY_ENVELOPE },
  };
  const host = makeBenchmarkHostSurface();

  // Door flush with bottom edge y=10 (3 ft x 7 ft = 21 SF)
  const gradeDoor: ElevationOpeningEntity = {
    kind: 'elevationOpening',
    id: 'op-door',
    physicalId: 'phys-door',
    assemblyId: 'asm-front',
    hostSurfaceId: 'surf-main',
    openingType: 'door',
    polygon: [
      { x: 5, y: 3 },
      { x: 8, y: 3 },
      { x: 8, y: 10 },
      { x: 5, y: 10 },
    ],
    deductions: { ...DEFAULT_ELEVATION_OPENING_DEDUCTIONS },
  };
  assert.equal(isPolygonContainedIn(gradeDoor.polygon, host.polygon), true);
  const okLedger = measureElevationWorkspace('ws-1', [assembly], [host, gradeDoor]);
  assert.equal(okLedger.issues.length, 0);
  approx(okLedger.totals.measuredCladdingNetSf, 379, 1e-6);

  // Out-of-bounds opening (extends past x=40) -> unresolved & excluded from additive totals
  const oobOpening: ElevationOpeningEntity = {
    ...gradeDoor,
    id: 'op-oob',
    physicalId: 'phys-oob',
    polygon: [
      { x: 38, y: 2 },
      { x: 42, y: 2 },
      { x: 42, y: 6 },
      { x: 38, y: 6 },
    ],
  };
  const oobLedger = measureElevationWorkspace('ws-1', [assembly], [host, oobOpening]);
  assert.ok(oobLedger.issues.some((i) => i.severity === 'unresolved'));
  assert.equal(oobLedger.totals.measuredCladdingNetSf, 0);
  approx(oobLedger.totals.diagnosticHostGrossSf, 400, 1e-6);

  // Overlapping deducted openings -> conflict & excluded from additive totals (never double-deducted)
  const overlapOp: ElevationOpeningEntity = {
    ...gradeDoor,
    id: 'op-overlap',
    physicalId: 'phys-overlap',
    polygon: [
      { x: 6, y: 4 },
      { x: 10, y: 4 },
      { x: 10, y: 8 },
      { x: 6, y: 8 },
    ],
  };
  const overlapLedger = measureElevationWorkspace('ws-1', [assembly], [host, gradeDoor, overlapOp]);
  assert.ok(overlapLedger.issues.some((i) => i.severity === 'conflict'));
  assert.equal(overlapLedger.totals.measuredCladdingNetSf, 0);
});

test('ELEV-B-C03 / ELEV-B-C11: integrated-WRB suppression & regional override preservation', () => {
  const assembly: ElevationAssemblyRecord = {
    id: 'asm-front',
    name: 'Front',
    defaultEnvelope: {
      sheathing: 'integrated_wrb_sheathing',
      wrb: 'separate_housewrap', // engine must suppress standalone WRB
    },
  };
  const host = makeBenchmarkHostSurface();
  // Regional override explicitly excludes sheathing on this region
  host.regions[0].envelopeOverride = { sheathing: 'none', wrb: 'none' };

  const overriddenLedger = measureElevationWorkspace('ws-1', [assembly], [host]);
  assert.equal(overriddenLedger.totals.measuredSheathingNetSf, 0);
  assert.equal(overriddenLedger.totals.measuredWrbNetSf, 0);
  approx(overriddenLedger.totals.measuredCladdingNetSf, 400, 1e-6);

  // Without regional override -> integrated WRB sheathing emits 400 SF sheathing and 0 SF standalone WRB
  delete host.regions[0].envelopeOverride;
  const integratedLedger = measureElevationWorkspace('ws-1', [assembly], [host]);
  approx(integratedLedger.totals.measuredSheathingNetSf, 400, 1e-6);
  assert.equal(integratedLedger.totals.measuredWrbNetSf, 0);
  assert.equal(integratedLedger.integratedWrbCount, 1);
});

test('ELEV-B-C07 / ELEV-B-C12: per-layer deductions, informational perimeter, head-and-jamb qualification & duplicate linear conflict', () => {
  const assembly: ElevationAssemblyRecord = {
    id: 'asm-front',
    name: 'Front',
    defaultEnvelope: { ...FULL_ENVELOPE_ELEVATION_DEFAULTS },
  };
  const host = makeBenchmarkHostSurface();

  // Rectangular 3x4 window: perimeter = 14 LF, head & jambs = 3 + 4 + 4 = 11 LF
  // Deduct from cladding only (exclude from sheathing & WRB)
  const rectWin: ElevationOpeningEntity = {
    kind: 'elevationOpening',
    id: 'op-rect',
    physicalId: 'phys-rect',
    assemblyId: 'asm-front',
    hostSurfaceId: 'surf-main',
    openingType: 'window',
    polygon: [
      { x: 10, y: 2 },
      { x: 13, y: 2 },
      { x: 13, y: 6 },
      { x: 10, y: 6 },
    ],
    deductions: { cladding: 'included', sheathing: 'excluded', wrb: 'excluded' },
    exteriorTrim: {
      applicability: 'included',
      profile: 'head_and_jambs',
      material: '1x4 PVC',
    },
  };

  const ledger = measureElevationWorkspace('ws-1', [assembly], [host, rectWin]);
  approx(ledger.totals.measuredCladdingNetSf, 388, 1e-6);
  approx(ledger.totals.measuredSheathingNetSf, 400, 1e-6);
  approx(ledger.totals.measuredWrbNetSf, 400, 1e-6);
  approx(ledger.openingSummary.totalPerimeterFt, 14, 1e-6, 'informational perimeter');
  approx(ledger.totals.measuredLinearFt, 11, 1e-6, 'head & jambs trim');

  // Overlapping manual linear trim along the same head edge with same material -> conflict excluded!
  const dupLinear: ElevationEntity = {
    kind: 'elevationLinear',
    id: 'lin-dup',
    physicalId: 'phys-lin-dup',
    assemblyId: 'asm-front',
    category: 'opening_trim',
    points: [
      { x: 10, y: 2 },
      { x: 13, y: 2 },
    ],
    material: '1x4 PVC',
  };
  const dupLedger = measureElevationWorkspace('ws-1', [assembly], [host, rectWin, dupLinear]);
  assert.ok(dupLedger.issues.some((i) => i.severity === 'conflict' && i.layer === 'linear'));
  assert.equal(dupLedger.totals.measuredLinearFt, 0);

  // Irregular triangular opening requesting head_and_jambs -> unresolved (never inferred)
  const triOpening: ElevationOpeningEntity = {
    kind: 'elevationOpening',
    id: 'op-tri',
    physicalId: 'phys-tri',
    assemblyId: 'asm-front',
    hostSurfaceId: 'surf-main',
    openingType: 'gable_vent',
    polygon: [
      { x: 20, y: 6 },
      { x: 24, y: 6 },
      { x: 22, y: 3 },
    ],
    deductions: { ...DEFAULT_ELEVATION_OPENING_DEDUCTIONS },
    exteriorTrim: {
      applicability: 'included',
      profile: 'head_and_jambs',
      material: '1x4 PVC',
    },
  };
  const triLedger = measureElevationWorkspace('ws-1', [assembly], [host, triOpening]);
  assert.ok(triLedger.issues.some((i) => i.severity === 'unresolved' && i.entityId === 'op-tri'));
  assert.equal(triLedger.totals.measuredLinearFt, 0);
});

test('ELEV-B-C06 / ELEV-B-C08: Schema v3 persistence, cross-assembly rejection, Undo/Redo selection retention & Locate bounds', () => {
  let doc = createProjectDocument(createBlankProject(), 'ws-floor-1');
  doc = addWorkspace(doc, 'ws-elev-1', 'Front Sheet', 'elevation');

  const asmA: ElevationAssemblyRecord = {
    id: 'asm-a',
    name: 'North Elevation',
    defaultEnvelope: { ...DEFAULT_ELEVATION_ASSEMBLY_ENVELOPE },
  };
  const asmB: ElevationAssemblyRecord = {
    id: 'asm-b',
    name: 'South Elevation',
    defaultEnvelope: { ...DEFAULT_ELEVATION_ASSEMBLY_ENVELOPE },
  };
  const host = { ...makeBenchmarkHostSurface(), assemblyId: 'asm-a' };

  // Cross-assembly opening host reference must be rejected by Schema v3 validation
  const badOpening: ElevationOpeningEntity = {
    kind: 'elevationOpening',
    id: 'op-bad',
    physicalId: 'phys-op-bad',
    assemblyId: 'asm-b', // different assembly than host!
    hostSurfaceId: 'surf-main',
    openingType: 'window',
    polygon: [
      { x: 5, y: 2 },
      { x: 8, y: 2 },
      { x: 8, y: 6 },
      { x: 5, y: 6 },
    ],
    deductions: { ...DEFAULT_ELEVATION_OPENING_DEDUCTIONS },
  };
  assert.throws(
    () => replaceElevationState(doc, 'ws-elev-1', [asmA, asmB], [host, badOpening]),
    /different assembly/i
  );

  // Valid state persists cleanly through Schema v3 serialize/deserialize
  const updated = replaceElevationState(doc, 'ws-elev-1', [asmA, asmB], [host]);
  const wsBefore = updated.workspaces.find((w) => w.id === 'ws-elev-1')!;
  assert.equal(workspaceHasCommittedGeometry(wsBefore), true);

  const reopened = readProjectDocument(JSON.parse(serializeProjectDocument(updated)));
  const wsReopened = reopened.workspaces.find((w) => w.id === 'ws-elev-1')!;
  assert.equal(wsReopened.elevationEntities?.length, 1);

  // Locate bounds derived purely from geometry
  const bounds = computeElevationGeometryBounds(wsReopened.elevationEntities ?? [], {
    assemblyId: 'asm-a',
  });
  assert.deepEqual(bounds, { minX: 0, minY: 0, maxX: 40, maxY: 10, width: 40, height: 10 });

  // Undo/Redo selection retention (reconcileHistorySelection)
  const kept = reconcileHistorySelection(
    { type: 'elevation', id: 'surf-main', regionId: 'reg-upper' },
    wsReopened,
    wsBefore
  );
  assert.deepEqual(kept, { type: 'elevation', id: 'surf-main', regionId: 'reg-upper' });

  const clearedDoc = restoreWorkspaceSnapshot(updated, 'ws-elev-1', {
    view: createBlankProject(),
    measurements: [],
    elevationAssemblies: [],
    elevationEntities: [],
  });
  const wsCleared = clearedDoc.workspaces.find((w) => w.id === 'ws-elev-1')!;
  assert.deepEqual(
    reconcileHistorySelection(
      { type: 'elevation', id: 'surf-main', regionId: 'reg-upper' },
      wsCleared,
      wsBefore
    ),
    { type: 'none' }
  );
});

test('Walkthrough adjustments: leaf division merge, atomic hosted-linear deletion & directional marquee selection', () => {
  // 1. Leaf division removal & non-leaf protection (ELEV-B-C08, ELEV-B-C09)
  const split1 = divideElevationSurfaceRegion(
    makeBenchmarkHostSurface(),
    'reg-upper',
    { x: 0, y: 6 },
    { x: 40, y: 6 },
    { divisionId: 'div-1', newRegionId: 'reg-lower', newRegionPhysicalId: 'phys-reg-lower' },
    'brick_veneer'
  );
  assert.equal(split1.ok, true);
  if (!split1.ok) throw new Error('Expected split1');

  const split2 = divideElevationSurfaceRegion(
    split1.surface,
    'reg-lower',
    { x: 20, y: 6 },
    { x: 20, y: 10 },
    { divisionId: 'div-2', newRegionId: 'reg-lower-b', newRegionPhysicalId: 'phys-reg-lower-b' },
    'stucco'
  );
  assert.equal(split2.ok, true);
  if (!split2.ok) throw new Error('Expected split2');

  // div-1 has child division div-2 -> not removable until div-2 is removed
  assert.equal(isElevationDivisionRemovable(split2.surface, 'div-1'), false);
  assert.equal(isElevationDivisionRemovable(split2.surface, 'div-2'), true);
  const blockedRemove = removeElevationSurfaceDivision(split2.surface, 'div-1');
  assert.equal(blockedRemove.ok, false);

  // Removing leaf div-2 merges reg-lower-b back into reg-lower while keeping reg-upper untouched
  const afterRemove2 = removeElevationSurfaceDivision(split2.surface, 'div-2');
  assert.equal(afterRemove2.ok, true);
  if (!afterRemove2.ok) throw new Error('Expected remove div-2');
  assert.equal(afterRemove2.surface.regions.length, 2);
  assert.equal(afterRemove2.surface.regions.find((r) => r.id === 'reg-upper')?.cladding, 'vinyl_siding');
  assert.equal(afterRemove2.surface.regions.find((r) => r.id === 'reg-lower')?.cladding, 'brick_veneer');
  approx(polygonArea(afterRemove2.surface.regions.find((r) => r.id === 'reg-lower')!.polygon), 160, 1e-6);

  // Removing div-1 restores single 400 SF reg-upper with vinyl_siding
  const afterRemove1 = removeElevationSurfaceDivision(afterRemove2.surface, 'div-1');
  assert.equal(afterRemove1.ok, true);
  if (!afterRemove1.ok) throw new Error('Expected remove div-1');
  assert.equal(afterRemove1.surface.regions.length, 1);
  assert.equal(afterRemove1.surface.regions[0].id, 'reg-upper');
  assert.equal(afterRemove1.surface.regions[0].cladding, 'vinyl_siding');
  approx(polygonArea(afterRemove1.surface.regions[0].polygon), 400, 1e-6);

  // 2. Host surface deletion atomically removes hosted openings AND hosted linear features (leaving unhosted intact)
  const host = makeBenchmarkHostSurface();
  const hostedOpening: ElevationOpeningEntity = {
    kind: 'elevationOpening',
    id: 'op-1',
    physicalId: 'phys-op-1',
    assemblyId: 'asm-front',
    hostSurfaceId: 'surf-main',
    openingType: 'window',
    polygon: [
      { x: 5, y: 2 },
      { x: 8, y: 2 },
      { x: 8, y: 6 },
      { x: 5, y: 6 },
    ],
    deductions: { ...DEFAULT_ELEVATION_OPENING_DEDUCTIONS },
  };
  const hostedLinear: ElevationEntity = {
    kind: 'elevationLinear',
    id: 'lin-hosted',
    physicalId: 'phys-lin-hosted',
    assemblyId: 'asm-front',
    hostSurfaceId: 'surf-main',
    category: 'trim_band',
    points: [
      { x: 0, y: 6 },
      { x: 40, y: 6 },
    ],
  };
  const standaloneLinear: ElevationEntity = {
    kind: 'elevationLinear',
    id: 'lin-standalone',
    physicalId: 'phys-lin-standalone',
    assemblyId: 'asm-front',
    category: 'corner_trim',
    points: [
      { x: 50, y: 0 },
      { x: 50, y: 10 },
    ],
  };
  const allEntities: ElevationEntity[] = [host, hostedOpening, hostedLinear, standaloneLinear];
  const delPlan = resolveElevationDeletion(allEntities, ['surf-main']);
  assert.equal(delPlan.requiresReview, true);
  assert.equal(delPlan.dependentOpeningCount, 1);
  assert.equal(delPlan.dependentLinearCount, 1);
  assert.equal(delPlan.removeIds.has('surf-main'), true);
  assert.equal(delPlan.removeIds.has('op-1'), true);
  assert.equal(delPlan.removeIds.has('lin-hosted'), true);
  assert.equal(delPlan.removeIds.has('lin-standalone'), false);

  // 3. Directional marquee: L->R window requires full containment; R->L crossing selects touched items
  const windowPartial = selectElevationEntitiesInMarquee(
    allEntities,
    { x: -1, y: -1 },
    { x: 20, y: 12 }
  );
  assert.deepEqual(windowPartial, ['op-1']);

  const crossingPartial = selectElevationEntitiesInMarquee(
    allEntities,
    { x: 20, y: 12 },
    { x: -1, y: -1 }
  );
  assert.deepEqual(crossingPartial.sort(), ['lin-hosted', 'op-1', 'surf-main']);

  // 4. Multi-elevation assembly default creation (Elevation 1 -> Elevation 2) & category color coverage
  const first = ensureTargetElevationAssembly([], '');
  assert.equal(first.assemblies.length, 1);
  assert.equal(first.assemblies[0].name, 'Elevation 1');
  const second = ensureTargetElevationAssembly(first.assemblies, '');
  assert.equal(second.assemblies.length, 2);
  assert.equal(second.assemblies[1].name, 'Elevation 2');
  const reused = ensureTargetElevationAssembly(second.assemblies, first.assemblyId);
  assert.equal(reused.assemblies.length, 2);
  assert.equal(reused.assemblyId, first.assemblyId);
  assert.equal(ELEVATION_LINEAR_CATEGORY_COLORS.trim_band, '#fb7185');
  assert.equal(ELEVATION_LINEAR_CATEGORY_COLORS.flashing, '#22d3ee');
});

test('Elevation OST, sticky vertex/edge OSNAP, polygon-close safeguard & hold-S override', () => {
  const host = makeBenchmarkHostSurface(); // (0,0)-(40,0)-(40,10)-(0,10)
  const entities: ElevationEntity[] = [host];
  const scale = 20; // 20 px per ft
  const tracking = new ObjectSnapTracking<TrackingReference>();
  const lockedRef: { current: TrackingReference | null } = { current: null };

  // 1. Sticky vertex OSNAP: capture within 15px (0.5 ft = 10px), hold at 24px (1.2 ft), break out > 30px (1.8 ft)
  const cap = resolveElevationPlacementPoint(
    { x: 0.4, y: 0.3 },
    entities,
    [],
    scale,
    tracking,
    lockedRef,
    { tool: 'elevation_surface_polygon', gridSnap: true, gridSnapSize: 1, ortho: false }
  );
  assert.equal(cap.type, 'vertex');
  assert.deepEqual(cap.point, { x: 0, y: 0 });

  const held = resolveElevationPlacementPoint(
    { x: 1.2, y: 0 },
    entities,
    [],
    scale,
    tracking,
    lockedRef,
    { tool: 'elevation_surface_polygon', gridSnap: true, gridSnapSize: 1, ortho: false }
  );
  assert.equal(held.type, 'vertex');
  assert.deepEqual(held.point, { x: 0, y: 0 });

  const broken = resolveElevationPlacementPoint(
    { x: 2.0, y: 5.0 },
    entities,
    [],
    scale,
    tracking,
    lockedRef,
    { tool: 'elevation_surface_polygon', gridSnap: true, gridSnapSize: 1, ortho: false }
  );
  assert.notEqual(broken.type, 'vertex');
  assert.equal(lockedRef.current, null);

  // 2. Direct edge snap onto top edge (y=0) at x=15, y=0.3 (6px <= 12px)
  const edgeSnap = resolveElevationPlacementPoint(
    { x: 15, y: 0.3 },
    entities,
    [],
    scale,
    tracking,
    lockedRef,
    { tool: 'elevation_linear', gridSnap: true, gridSnapSize: 1, ortho: false }
  );
  assert.equal(edgeSnap.type, 'edge');
  approx(edgeSnap.point.x, 15, 1e-6);
  approx(edgeSnap.point.y, 0, 1e-6);

  // 3. 250ms hover acquires tracking reference at (40,0); moving vertically to (40.2, 20) projects guide
  const refs = collectElevationTrackingReferences(entities, []);
  const delay = tracking.hover({ x: 40, y: 0 }, scale, refs, 1000);
  assert.equal(delay, TRACKING_DWELL_MS);
  const done = tracking.hover({ x: 40, y: 0 }, scale, refs, 1000 + TRACKING_DWELL_MS);
  assert.equal(done, null);
  assert.ok(tracking.acquired);

  const guided = resolveElevationPlacementPoint(
    { x: 40.2, y: 20 },
    entities,
    [
      { x: 10, y: 20 },
      { x: 20, y: 30 },
      { x: 30, y: 30 },
    ],
    scale,
    tracking,
    lockedRef,
    { tool: 'elevation_surface_polygon', gridSnap: true, gridSnapSize: 1, ortho: false }
  );
  assert.equal(guided.type, 'tracking');
  assert.equal(guided.trackingAxis, 'x');
  assert.equal(guided.point.x, 40);
  // Tracking alone must never close a polygon
  assert.equal(guided.isClosingVertex, false);

  // Direct capture on vertex 0 with >= 3 draft points sets isClosingVertex = true
  const closing = resolveElevationPlacementPoint(
    { x: 10.1, y: 20.1 },
    entities,
    [
      { x: 10, y: 20 },
      { x: 20, y: 30 },
      { x: 30, y: 30 },
    ],
    scale,
    tracking,
    lockedRef,
    { tool: 'elevation_surface_polygon', gridSnap: true, gridSnapSize: 1, ortho: false }
  );
  assert.equal(closing.type, 'vertex');
  assert.equal(closing.isClosingVertex, true);

  // 3b. Near-horizontal travel with Ortho OFF intersects acquired reference (40,0) into exact 90° corner (40,20)
  lockedRef.current = null;
  const corner90 = resolveElevationPlacementPoint(
    { x: 40.15, y: 20.15 },
    entities,
    [
      { x: 0, y: 15 },
      { x: 0, y: 20 },
    ],
    scale,
    tracking,
    lockedRef,
    { tool: 'elevation_surface_polygon', gridSnap: true, gridSnapSize: 1, ortho: false }
  );
  assert.equal(corner90.type, 'tracking');
  assert.deepEqual(corner90.point, { x: 40, y: 20 });

  // 3c. Floor snapAngle parity with Ortho OFF (angleSnapIncrement = 15° snaps near-45° cleanly; hold-S bypasses)
  const snapped45 = resolveElevationPlacementPoint(
    { x: 10, y: 29.5 },
    entities,
    [{ x: 0, y: 20 }],
    scale,
    tracking,
    lockedRef,
    { tool: 'elevation_linear', gridSnap: false, gridSnapSize: 1, ortho: false, angleSnapIncrement: 15 }
  );
  approx(snapped45.point.x - 0, snapped45.point.y - 20, 1e-6, '45° snapAngle with Ortho OFF');

  // 3d. Auto-pruning empty Elevation Assemblies
  const pruned = pruneEmptyElevationAssemblies(
    [
      { id: 'asm-front', name: 'Elevation 1' },
      { id: 'asm-empty', name: 'Elevation 2' },
    ],
    entities
  );
  assert.deepEqual(
    pruned.map((a) => a.id),
    ['asm-front']
  );

  // 4. Hold-S override bypasses vertex, edge, tracking, and grid snaps
  tracking.setOverride(true);
  const bypassed = resolveElevationPlacementPoint(
    { x: 0.25, y: 0.25 },
    entities,
    [],
    scale,
    tracking,
    lockedRef,
    { tool: 'elevation_surface_polygon', gridSnap: true, gridSnapSize: 1, ortho: false }
  );
  assert.equal(bypassed.type, 'free');
  assert.deepEqual(bypassed.point, { x: 0.25, y: 0.25 });
  assert.equal(bypassed.acquired, null);
});

test('ELEV-R1-C: Host surface atomic drag preserves IDs, divisions, hosted dependents, and prevents multi-select double-translation', () => {
  const assemblies: ElevationAssemblyRecord[] = [{ id: 'asm-1', name: 'Front Elevation' }];
  const baseSurf: ElevationSurfaceEntity = {
    kind: 'elevationSurface',
    id: 'surf-1',
    physicalId: 'phys-surf-1',
    assemblyId: 'asm-1',
    polygon: [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 10 },
      { x: 0, y: 10 },
    ],
    regions: [
      {
        id: 'reg-top',
        physicalId: 'phys-reg-top',
        polygon: [
          { x: 0, y: 0 },
          { x: 20, y: 0 },
          { x: 20, y: 10 },
          { x: 0, y: 10 },
        ],
        cladding: 'vinyl_siding',
      },
    ],
    divisions: [],
  };
  const split = divideElevationSurfaceRegion(
    baseSurf,
    'reg-top',
    { x: -1, y: 5 },
    { x: 21, y: 5 },
    { divisionId: 'div-1', newRegionId: 'reg-bot', newRegionPhysicalId: 'phys-reg-bot' },
    'brick_veneer'
  );
  assert.equal(split.ok, true);
  if (!split.ok) return;

  const hostedOp: ElevationOpeningEntity = {
    kind: 'elevationOpening',
    id: 'op-1',
    physicalId: 'phys-op-1',
    assemblyId: 'asm-1',
    hostSurfaceId: 'surf-1',
    openingType: 'window',
    polygon: [
      { x: 4, y: 1 },
      { x: 8, y: 1 },
      { x: 8, y: 4 },
      { x: 4, y: 4 },
    ],
    deductions: { ...DEFAULT_ELEVATION_OPENING_DEDUCTIONS },
  };
  const hostedLin: ElevationLinearEntity = {
    kind: 'elevationLinear',
    id: 'lin-hosted',
    physicalId: 'phys-lin-hosted',
    assemblyId: 'asm-1',
    hostSurfaceId: 'surf-1',
    category: 'trim_band',
    points: [
      { x: 0, y: 5 },
      { x: 20, y: 5 },
    ],
  };
  const unhostedLin: ElevationLinearEntity = {
    kind: 'elevationLinear',
    id: 'lin-free',
    physicalId: 'phys-lin-free',
    assemblyId: 'asm-1',
    category: 'corner_trim',
    points: [
      { x: 25, y: 0 },
      { x: 25, y: 10 },
    ],
  };

  const entities: ElevationEntity[] = [split.surface, hostedOp, hostedLin, unhostedLin];
  const beforeLedger = measureElevationWorkspace('ws-elev', assemblies, entities);

  // 1. Drag host surface alone -> moves surface, regions, divisions, hosted opening & hosted linear; unhosted linear stays put
  const movedHost = translateElevationEntities(entities, ['surf-1'], 12.5, -4.25);
  assert.equal(movedHost.ok, true);
  if (!movedHost.ok) return;
  validateElevationEntities(movedHost.entities, assemblies);

  const mSurf = movedHost.entities[0] as ElevationSurfaceEntity;
  const mOp = movedHost.entities[1] as ElevationOpeningEntity;
  const mHostLin = movedHost.entities[2] as ElevationLinearEntity;
  const mFreeLin = movedHost.entities[3] as ElevationLinearEntity;

  assert.equal(mSurf.id, 'surf-1');
  assert.equal(mSurf.physicalId, 'phys-surf-1');
  assert.deepEqual(
    mSurf.regions.map((r) => r.id),
    ['reg-top', 'reg-bot']
  );
  approx(mSurf.polygon[0].x, 12.5);
  approx(mSurf.polygon[0].y, -4.25);
  approx(mSurf.divisions![0].start.y, 0.75);
  approx(mOp.polygon[0].x, 16.5);
  approx(mOp.polygon[0].y, -3.25);
  approx(mHostLin.points[0].x, 12.5);
  approx(mHostLin.points[0].y, 0.75);
  assert.equal(mHostLin.hostSurfaceId, 'surf-1');
  // Unhosted linear remained stationary
  approx(mFreeLin.points[0].x, 25);
  approx(mFreeLin.points[0].y, 0);

  const afterLedger = measureElevationWorkspace('ws-elev', assemblies, movedHost.entities);
  approx(afterLedger.totals.measuredCladdingNetSf, beforeLedger.totals.measuredCladdingNetSf, 1e-6);

  // 2. Multi-item drag selecting host surface AND its hosted dependents AND unhosted linear -> zero double-translation
  const multiSet = resolveElevationMovingEntityIds(entities, ['surf-1', 'op-1', 'lin-hosted', 'lin-free']);
  assert.equal(multiSet.movedIds.size, 4);
  const movedMulti = translateElevationEntities(entities, ['surf-1', 'op-1', 'lin-hosted', 'lin-free'], 5, 3);
  assert.equal(movedMulti.ok, true);
  if (!movedMulti.ok) return;
  validateElevationEntities(movedMulti.entities, assemblies);
  const mmOp = movedMulti.entities[1] as ElevationOpeningEntity;
  const mmHostLin = movedMulti.entities[2] as ElevationLinearEntity;
  const mmFreeLin = movedMulti.entities[3] as ElevationLinearEntity;
  approx(mmOp.polygon[0].x, 9, 1e-6, 'Hosted opening must translate once, not twice');
  approx(mmOp.polygon[0].y, 4, 1e-6);
  approx(mmHostLin.points[0].x, 5, 1e-6, 'Hosted linear must translate once, not twice');
  approx(mmHostLin.points[0].y, 8, 1e-6);
  approx(mmFreeLin.points[0].x, 30, 1e-6);
  approx(mmFreeLin.points[0].y, 3, 1e-6);
});

test('ELEV-R1-C: Opening drag recomputes multi-region deductions and enforces strict original-host containment & unconditional overlap blocking', () => {
  const assemblies: ElevationAssemblyRecord[] = [{ id: 'asm-1', name: 'Elevation 1' }];
  const baseSurf: ElevationSurfaceEntity = {
    kind: 'elevationSurface',
    id: 'surf-1',
    physicalId: 'phys-surf-1',
    assemblyId: 'asm-1',
    polygon: [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 10 },
      { x: 0, y: 10 },
    ],
    regions: [
      {
        id: 'reg-upper',
        physicalId: 'phys-reg-upper',
        polygon: [
          { x: 0, y: 0 },
          { x: 20, y: 0 },
          { x: 20, y: 10 },
          { x: 0, y: 10 },
        ],
        cladding: 'vinyl_siding',
      },
    ],
    divisions: [],
  };
  const split = divideElevationSurfaceRegion(
    baseSurf,
    'reg-upper',
    { x: 0, y: 5 },
    { x: 20, y: 5 },
    { divisionId: 'div-1', newRegionId: 'reg-lower', newRegionPhysicalId: 'phys-reg-lower' },
    'brick_veneer'
  );
  assert.equal(split.ok, true);
  if (!split.ok) return;

  const secondSurf: ElevationSurfaceEntity = {
    kind: 'elevationSurface',
    id: 'surf-2',
    physicalId: 'phys-surf-2',
    assemblyId: 'asm-1',
    polygon: [
      { x: 30, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 10 },
      { x: 30, y: 10 },
    ],
    regions: [
      {
        id: 'reg-s2',
        physicalId: 'phys-reg-s2',
        polygon: [
          { x: 30, y: 0 },
          { x: 50, y: 0 },
          { x: 50, y: 10 },
          { x: 30, y: 10 },
        ],
        cladding: 'vinyl_siding',
      },
    ],
    divisions: [],
  };

  // Opening 4x4 initially wholly inside upper region (y: 0.5..4.5)
  const op1: ElevationOpeningEntity = {
    kind: 'elevationOpening',
    id: 'op-1',
    physicalId: 'phys-op-1',
    assemblyId: 'asm-1',
    hostSurfaceId: 'surf-1',
    openingType: 'window',
    polygon: [
      { x: 2, y: 0.5 },
      { x: 6, y: 0.5 },
      { x: 6, y: 4.5 },
      { x: 2, y: 4.5 },
    ],
    deductions: { ...DEFAULT_ELEVATION_OPENING_DEDUCTIONS },
  };
  // Second opening with ALL deductions excluded (tests unconditional geometric overlap blocking)
  const op2: ElevationOpeningEntity = {
    kind: 'elevationOpening',
    id: 'op-2',
    physicalId: 'phys-op-2',
    assemblyId: 'asm-1',
    hostSurfaceId: 'surf-1',
    openingType: 'door',
    polygon: [
      { x: 12, y: 2 },
      { x: 16, y: 2 },
      { x: 16, y: 10 },
      { x: 12, y: 10 },
    ],
    deductions: { cladding: 'excluded', sheathing: 'excluded', wrb: 'excluded' },
  };

  const entities: ElevationEntity[] = [split.surface, secondSurf, op1, op2];

  // 1. Move op1 down +2.5 ft -> straddles y=5 division (8 SF vinyl + 8 SF brick deducted)
  const straddle = translateElevationEntities(entities, ['op-1'], 0, 2.5);
  assert.equal(straddle.ok, true);
  if (!straddle.ok) return;
  const ledger = measureElevationWorkspace('ws-elev', assemblies, straddle.entities);
  const brickRow = ledger.claddingRows.find((r) => r.materialKey === 'brick_veneer')!;
  const vinylRow = ledger.claddingRows.find((r) => r.materialKey === 'vinyl_siding')!;
  approx(brickRow.deductedAreaSf, 8, 1e-6);
  approx(brickRow.netAreaSf, 92, 1e-6);
  // Vinyl includes surf-1 upper (100 - 8 = 92) + surf-2 (200) = 292
  approx(vinylRow.deductedAreaSf, 8, 1e-6);
  approx(vinylRow.netAreaSf, 292, 1e-6);

  // 2. Move op1 flush to bottom edge (y: 6..10) -> valid (boundary-touching doors/openings allowed)
  const flush = translateElevationEntities(entities, ['op-1'], 0, 5.5);
  assert.equal(flush.ok, true);

  // 3. Move op1 outside original host (even wholly inside surf-2 in the same assembly!) -> strictly rejected
  const crossHost = translateElevationEntities(entities, ['op-1'], 32, 0);
  assert.equal(crossHost.ok, false);
  if (!crossHost.ok) {
    assert.match(crossHost.reason, /host elevation surface/i);
  }

  // 4. Move op1 to overlap op2 (even though op2 has all deductions excluded) -> strictly rejected
  const overlap = translateElevationEntities(entities, ['op-1'], 9, 2);
  assert.equal(overlap.ok, false);
  if (!overlap.ok) {
    assert.match(overlap.reason, /overlaps an existing opening/i);
  }
});

test('ELEV-R1-C: Linear drag reconciles same-assembly hostSurfaceId, detaches in empty space, blocks cross-assembly drops, and preserves ELEV-B-C12 conflict checks', () => {
  const assemblies: ElevationAssemblyRecord[] = [
    { id: 'asm-1', name: 'Elevation 1' },
    { id: 'asm-2', name: 'Elevation 2' },
  ];
  const surf1: ElevationSurfaceEntity = {
    kind: 'elevationSurface',
    id: 'surf-1',
    physicalId: 'phys-surf-1',
    assemblyId: 'asm-1',
    polygon: [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 10 },
      { x: 0, y: 10 },
    ],
    regions: [
      {
        id: 'reg-1',
        physicalId: 'phys-reg-1',
        polygon: [
          { x: 0, y: 0 },
          { x: 20, y: 0 },
          { x: 20, y: 10 },
          { x: 0, y: 10 },
        ],
        cladding: 'vinyl_siding',
      },
    ],
    divisions: [],
  };
  const surf2OtherAsm: ElevationSurfaceEntity = {
    kind: 'elevationSurface',
    id: 'surf-2',
    physicalId: 'phys-surf-2',
    assemblyId: 'asm-2',
    polygon: [
      { x: 30, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 10 },
      { x: 30, y: 10 },
    ],
    regions: [
      {
        id: 'reg-2',
        physicalId: 'phys-reg-2',
        polygon: [
          { x: 30, y: 0 },
          { x: 50, y: 0 },
          { x: 50, y: 10 },
          { x: 30, y: 10 },
        ],
        cladding: 'vinyl_siding',
      },
    ],
    divisions: [],
  };
  const linFree: ElevationLinearEntity = {
    kind: 'elevationLinear',
    id: 'lin-1',
    physicalId: 'phys-lin-1',
    assemblyId: 'asm-1',
    category: 'trim_band',
    points: [
      { x: 0, y: 14 },
      { x: 10, y: 14 },
    ],
  };
  const linExisting: ElevationLinearEntity = {
    kind: 'elevationLinear',
    id: 'lin-2',
    physicalId: 'phys-lin-2',
    assemblyId: 'asm-1',
    hostSurfaceId: 'surf-1',
    category: 'trim_band',
    points: [
      { x: 0, y: 5 },
      { x: 10, y: 5 },
    ],
  };

  const entities: ElevationEntity[] = [surf1, surf2OtherAsm, linFree, linExisting];

  // 1. Drag unhosted lin-1 onto same-assembly surf-1 -> binds hostSurfaceId = 'surf-1'
  const ontoHost = translateElevationEntities(entities, ['lin-1'], 2, -6);
  assert.equal(ontoHost.ok, true);
  if (!ontoHost.ok) return;
  validateElevationEntities(ontoHost.entities, assemblies);
  const boundLin = ontoHost.entities[2] as ElevationLinearEntity;
  assert.equal(boundLin.hostSurfaceId, 'surf-1');
  assert.equal(boundLin.assemblyId, 'asm-1');

  // 2. Drag bound lin-1 off surf-1 into empty space -> detaches hostSurfaceId, preserves asm-1
  const intoEmpty = translateElevationEntities(ontoHost.entities, ['lin-1'], 0, 8);
  assert.equal(intoEmpty.ok, true);
  if (!intoEmpty.ok) return;
  validateElevationEntities(intoEmpty.entities, assemblies);
  const detachedLin = intoEmpty.entities[2] as ElevationLinearEntity;
  assert.equal(detachedLin.hostSurfaceId, undefined);
  assert.equal(detachedLin.assemblyId, 'asm-1');

  // 3. Drag lin-1 onto surf-2 (different assembly asm-2) -> atomically blocked (wholly inside & partial crossing)
  const ontoOtherAsm = translateElevationEntities(ontoHost.entities, ['lin-1'], 32, 0);
  assert.equal(ontoOtherAsm.ok, false);
  if (!ontoOtherAsm.ok) {
    assert.match(ontoOtherAsm.reason, /different elevation assembly/i);
  }
  const crossingOtherAsm = translateElevationEntities(ontoHost.entities, ['lin-1'], 22, 0);
  assert.equal(crossingOtherAsm.ok, false);
  if (!crossingOtherAsm.ok) {
    assert.match(crossingOtherAsm.reason, /different elevation assembly/i);
  }
  // Pre-move state remains untouched
  assert.equal((ontoHost.entities[2] as ElevationLinearEntity).hostSurfaceId, 'surf-1');
  approx((ontoHost.entities[2] as ElevationLinearEntity).points[0].x, 2, 1e-6);

  // 4. Drag lin-1 directly onto lin-2 (collinear overlap) -> ELEV-B-C12 conflict flagged in ledger
  const ontoDuplicate = translateElevationEntities(entities, ['lin-1'], 0, -9);
  assert.equal(ontoDuplicate.ok, true);
  if (!ontoDuplicate.ok) return;
  const ledger = measureElevationWorkspace('ws-elev', assemblies, ontoDuplicate.entities);
  assert.ok(ledger.issues.some((i) => i.severity === 'conflict' && i.layer === 'linear'));
});

test('ELEV-R1-C: Drag snapping (stationary vertex/edge/grid + Hold-S override) and Shift+click selection toggle', () => {
  const surfStationary: ElevationSurfaceEntity = {
    kind: 'elevationSurface',
    id: 'surf-a',
    physicalId: 'phys-a',
    assemblyId: 'asm-1',
    polygon: [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ],
    regions: [
      {
        id: 'reg-a',
        physicalId: 'phys-reg-a',
        polygon: [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 10, y: 10 },
          { x: 0, y: 10 },
        ],
        cladding: 'vinyl_siding',
      },
    ],
    divisions: [],
  };
  const surfMoving: ElevationSurfaceEntity = {
    kind: 'elevationSurface',
    id: 'surf-b',
    physicalId: 'phys-b',
    assemblyId: 'asm-1',
    polygon: [
      { x: 20, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 10 },
      { x: 20, y: 10 },
    ],
    regions: [
      {
        id: 'reg-b',
        physicalId: 'phys-reg-b',
        polygon: [
          { x: 20, y: 0 },
          { x: 30, y: 0 },
          { x: 30, y: 10 },
          { x: 20, y: 10 },
        ],
        cladding: 'vinyl_siding',
      },
    ],
    divisions: [],
  };
  const entities: ElevationEntity[] = [surfStationary, surfMoving];
  const scale = 20; // 20 px/ft -> 15px = 0.75 ft, 12px = 0.60 ft

  // 1. Vertex snap: moving surf-b left by -9.7, +0.2 brings its (20,0) corner within 0.36ft (7.2px <= 15px) of (10,0)
  const vSnap = resolveElevationDragDelta(-9.7, 0.2, entities, ['surf-b'], scale, {
    ortho: false,
    snapOverridden: false,
    gridSnap: true,
    gridSnapSize: 1,
  });
  assert.equal(vSnap.snapType, 'vertex');
  approx(vSnap.dx, -10, 1e-6);
  approx(vSnap.dy, 0, 1e-6);

  // 2. Edge snap: moving surf-b left by -9.75, +4.0 brings its (20,0) corner within 0.25ft (5px <= 12px) of edge x=10
  const eSnap = resolveElevationDragDelta(-9.75, 4.0, entities, ['surf-b'], scale, {
    ortho: false,
    snapOverridden: false,
    gridSnap: false,
    gridSnapSize: 1,
  });
  assert.equal(eSnap.snapType, 'edge');
  approx(eSnap.dx, -10, 1e-6);
  approx(eSnap.dy, 4.0, 1e-6);

  // 3. Hold-S override bypasses vertex, edge, and grid snaps
  const free = resolveElevationDragDelta(-9.7, 0.2, entities, ['surf-b'], scale, {
    ortho: false,
    snapOverridden: true,
    gridSnap: true,
    gridSnapSize: 1,
  });
  assert.equal(free.snapType, 'free');
  approx(free.dx, -9.7, 1e-6);
  approx(free.dy, 0.2, 1e-6);

  // 4. Shift+click toggling adds and removes Elevation IDs cleanly
  const s1 = toggleElevationSelectionId({ type: 'elevation', id: 'surf-a', regionId: 'reg-a' }, { type: 'elevation', id: 'surf-b', regionId: 'reg-b' });
  assert.deepEqual(s1, { type: 'elevation', ids: ['surf-a', 'surf-b'] });
  const s2 = toggleElevationSelectionId(s1, { type: 'elevation', id: 'surf-b', regionId: 'reg-b' });
  assert.deepEqual(s2, { type: 'elevation', id: 'surf-a' });
  const s3 = toggleElevationSelectionId(s2, { type: 'elevation', id: 'surf-a', regionId: 'reg-a' });
  assert.deepEqual(s3, { type: 'none' });
});

test('UX-POLISH-R1 / UWS-DRF-07: elevation rect tools allow free-form opposite-corner placement with ortho or 15° angle snap', () => {
  const existingSurface: ElevationSurfaceEntity = {
    kind: 'elevationSurface',
    id: 'surf-snap',
    physicalId: 'phys-snap',
    assemblyId: 'asm-1',
    polygon: [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 8 },
      { x: 0, y: 8 },
    ],
    regions: [
      {
        id: 'reg-snap',
        physicalId: 'phys-reg-snap',
        polygon: [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 10, y: 8 },
          { x: 0, y: 8 },
        ],
        cladding: 'vinyl_siding',
      },
    ],
    divisions: [],
  };
  const draft = [{ x: 2, y: 2 }];
  const rawCorner = { x: 17.3, y: 9.4 }; // diagonal ~26.2° (not 0°/90° and not a 15° multiple)
  const scale = 20;

  for (const tool of ['elevation_surface_rect', 'elevation_opening_rect'] as const) {
    // 1. Ortho enabled: rect opposite corner remains free-form (width, height), not collapsed to 0°/90°
    const orthoTracking = new ObjectSnapTracking<TrackingReference>();
    const orthoRes = resolveElevationPlacementPoint(
      rawCorner,
      [],
      draft,
      scale,
      orthoTracking,
      { current: null },
      { tool, gridSnap: false, gridSnapSize: 1, ortho: true, angleSnapIncrement: 15 }
    );
    approx(orthoRes.point.x, rawCorner.x, 1e-6, `${tool} ortho free-form x`);
    approx(orthoRes.point.y, rawCorner.y, 1e-6, `${tool} ortho free-form y`);
    assert.equal(orthoRes.type, 'free');

    // 2. 15° angle snap enabled (ortho off): rect opposite corner still remains free-form
    const angleTracking = new ObjectSnapTracking<TrackingReference>();
    const angleRes = resolveElevationPlacementPoint(
      rawCorner,
      [],
      draft,
      scale,
      angleTracking,
      { current: null },
      { tool, gridSnap: false, gridSnapSize: 1, ortho: false, angleSnapIncrement: 15 }
    );
    approx(angleRes.point.x, rawCorner.x, 1e-6, `${tool} angleSnap free-form x`);
    approx(angleRes.point.y, rawCorner.y, 1e-6, `${tool} angleSnap free-form y`);
    assert.equal(angleRes.type, 'free');

    // 3. Vertex OSNAP still works on rect tools
    const snapTracking = new ObjectSnapTracking<TrackingReference>();
    const snapRes = resolveElevationPlacementPoint(
      { x: 10.2, y: 8.15 }, // within 15px (0.75ft) of (10, 8)
      [existingSurface],
      draft,
      scale,
      snapTracking,
      { current: null },
      { tool, gridSnap: true, gridSnapSize: 1, ortho: true, angleSnapIncrement: 15 }
    );
    assert.equal(snapRes.type, 'vertex');
    approx(snapRes.point.x, 10, 1e-6, `${tool} vertex snap x`);
    approx(snapRes.point.y, 8, 1e-6, `${tool} vertex snap y`);
  }

  // 4. Polygon tool still honors Ortho 90° constraint
  const polyTracking = new ObjectSnapTracking<TrackingReference>();
  const polyOrtho = resolveElevationPlacementPoint(
    rawCorner,
    [],
    draft,
    scale,
    polyTracking,
    { current: null },
    {
      tool: 'elevation_surface_polygon',
      gridSnap: false,
      gridSnapSize: 1,
      ortho: true,
      angleSnapIncrement: 15,
    }
  );
  approx(polyOrtho.point.x, rawCorner.x, 1e-6, 'polygon ortho x');
  approx(polyOrtho.point.y, draft[0].y, 1e-6, 'polygon ortho collapses y to anchor');
});
