import test from 'node:test';
import assert from 'node:assert/strict';
import { measureFoundation } from '../src/engine/measurements/foundationMeasurements';
import {
  describeFoundationTakeoff,
  groupFoundationTakeoff,
} from '../src/engine/measurements/foundationTakeoff';
import { computeFoundationWallMiterPolygons } from '../src/engine/measurements/foundationDrafting';
import { createFoundationGeometryProvider } from '../src/components/foundation/foundationCanvasAdapter';
import {
  DEFAULT_FOUNDATION_DRAFT_OPTIONS,
  commitFoundationPadFooting,
  commitFoundationPier,
  commitFoundationSlab,
  commitFoundationSpecialist,
  commitFoundationWalls,
  deleteFoundationSelection,
  hasUnselectedEnclosedSlab,
  offsetWallSegmentByReference,
  polygonToWallSegments,
  resolveFoundationMovingIds,
  toggleSlabUnderLayer,
  toggleWallDrainage,
  toggleWallExteriorLayer,
  toggleWallStripFooting,
  translateFoundationEntities,
  updateFoundationWalls,
} from '../src/engine/measurements/foundation/foundationGraphController';
import { foundationWindowSelection } from '../src/engine/measurements/foundationSelection';
import { reconcileHistorySelection } from '../src/engine/historySelection';
import { measureFloor } from '../src/engine/measurements/floor/measureFloor';
import { deserializeProjectDocument, serializeProjectDocument } from '../src/engine/projectDocument';
import {
  detectClosedWallLoops,
  type WallEntity,
} from '../src/engine/measurements/foundation/foundationWallGraph';
import type { FoundationEntity } from '../src/engine/measurements/measurementTypes';
import { createBlankProject } from '../src/engine/samplePlans';
import { createProjectDocument } from '../src/engine/projectDocument';
import { addWorkspace, replaceSpecialistEntities } from '../src/engine/workspaceController';
import { buildProjectTakeoffReport } from '../src/engine/reporting/projectTakeoffEngine';

let seq = 0;
const nextId = () => `fdn_${++seq}`;

test('Foundation Option B: 90° closed rectangle corner deductions (walls + strip footings)', () => {
  // 20' x 10' exterior rectangle with 1'-thick (12") walls, 8' tall, and 2' x 1' strip footing
  const opts = {
    ...DEFAULT_FOUNDATION_DRAFT_OPTIONS,
    wallWidthFt: 1,
    wallHeightFt: 8,
    wallReference: 'exterior' as const,
    includeStripFooting: true,
    stripFootingWidthFt: 2,
    stripFootingDepthFt: 1,
  };
  const rect = [
    { x: 0, y: 0 },
    { x: 20, y: 0 },
    { x: 20, y: 10 },
    { x: 0, y: 10 },
  ];
  const segments = polygonToWallSegments(rect, opts.wallWidthFt, opts.wallReference);
  const { entities } = commitFoundationWalls([], segments, opts, nextId, 'Rectangle foundation');

  const measured = measureFoundation('ws-fdn', entities);
  const wallCY = measured.rows
    .filter((r) => r.code === 'foundation.wall.concrete' && r.status === 'measured')
    .reduce((sum, r) => sum + (r.status === 'measured' ? r.quantity : 0), 0);
  const stripCY = measured.rows
    .filter((r) => r.code === 'foundation.footing.strip.concrete' && r.status === 'measured')
    .reduce((sum, r) => sum + (r.status === 'measured' ? r.quantity : 0), 0);

  // Exact exterior 20x10 minus interior 18x8 = 56 SF plan area * 8 ft = 448 CF / 27 CY
  assert.ok(Math.abs(wallCY - 448 / 27) < 1e-6, `Expected ${(448 / 27).toFixed(4)} CY, got ${wallCY}`);
  // Centerline perimeter = 19 + 9 + 19 + 9 = 56 LF; 2' wide x 1' deep = 112 CF / 27 CY
  assert.ok(Math.abs(stripCY - 112 / 27) < 1e-6, `Expected ${(112 / 27).toFixed(4)} CY, got ${stripCY}`);
  assert.equal(measured.warnings.length, 0);
});

test('Foundation Option B: 45° angled bay-window walls measure cleanly with zero orthogonal errors', () => {
  const opts = {
    ...DEFAULT_FOUNDATION_DRAFT_OPTIONS,
    wallWidthFt: 8 / 12,
    wallHeightFt: 8,
    wallReference: 'centreline' as const,
    includeStripFooting: true,
    stripFootingWidthFt: 20 / 12,
    stripFootingDepthFt: 8 / 12,
  };
  const bayPoly = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 14, y: 4 }, // 45° angled wall
    { x: 14, y: 12 },
    { x: 0, y: 12 },
  ];
  const segments = polygonToWallSegments(bayPoly, opts.wallWidthFt, 'centreline');
  const { entities } = commitFoundationWalls([], segments, opts, nextId);

  const measured = measureFoundation('ws-fdn', entities);
  assert.equal(measured.warnings.length, 0);
  const wallRows = measured.rows.filter((r) => r.code === 'foundation.wall.concrete');
  assert.equal(wallRows.length, 5);
  assert.ok(wallRows.every((r) => r.status === 'measured' && r.quantity > 0));
});

test('Foundation Option B: T-junction auto-splits host wall and deducts branch half-width overlap', () => {
  const opts = {
    ...DEFAULT_FOUNDATION_DRAFT_OPTIONS,
    wallWidthFt: 1,
    wallHeightFt: 8,
    includeStripFooting: false,
  };
  // Main horizontal wall (0,0) -> (20,0)
  const step1 = commitFoundationWalls(
    [],
    [{ start: { x: 0, y: 0 }, end: { x: 20, y: 0 } }],
    opts,
    nextId
  );
  // Perpendicular branch wall (10,0) -> (10,10) meets midpoint of main wall
  const step2 = commitFoundationWalls(
    step1.entities,
    [{ start: { x: 10, y: 0 }, end: { x: 10, y: 10 } }],
    opts,
    nextId
  );

  const walls = step2.entities.filter((e): e is WallEntity => e.kind === 'foundationWall');
  assert.equal(walls.length, 3, 'Host wall should split into 2 segments at T-junction');

  const measured = measureFoundation('ws-fdn', step2.entities);
  const totalWallCY = measured.rows
    .filter((r) => r.code === 'foundation.wall.concrete' && r.status === 'measured')
    .reduce((sum, r) => sum + (r.status === 'measured' ? r.quantity : 0), 0);

  // Main wall: 20' * 1' * 8' = 160 CF; Branch wall: (10' - 0.5' half-width) * 1' * 8' = 76 CF -> 236 CF / 27
  assert.ok(
    Math.abs(totalWallCY - 236 / 27) < 1e-6,
    `Expected ${(236 / 27).toFixed(4)} CY, got ${totalWallCY}`
  );
});

test('Foundation Option B: 3-wall home addition + standalone slab & pad footing with zero false overlap errors', () => {
  const opts = {
    ...DEFAULT_FOUNDATION_DRAFT_OPTIONS,
    wallWidthFt: 8 / 12,
    wallHeightFt: 8,
    includeStripFooting: true,
  };
  const step1 = commitFoundationWalls(
    [],
    [
      { start: { x: 0, y: 0 }, end: { x: 16, y: 0 } },
      { start: { x: 16, y: 0 }, end: { x: 16, y: 12 } },
      { start: { x: 16, y: 12 }, end: { x: 0, y: 12 } },
    ],
    opts,
    nextId
  );
  const step2 = commitFoundationSlab(
    step1.entities,
    [
      { x: 0.5, y: 0.5 },
      { x: 15.5, y: 0.5 },
      { x: 15.5, y: 11.5 },
      { x: 0.5, y: 11.5 },
    ],
    opts,
    nextId
  );
  const step3 = commitFoundationPadFooting(
    step2.entities,
    [
      { x: 6, y: 5 },
      { x: 9, y: 5 },
      { x: 9, y: 8 },
      { x: 6, y: 8 },
    ],
    opts,
    nextId
  );

  const measured = measureFoundation('ws-fdn', step3.entities);
  assert.equal(measured.warnings.length, 0);
  assert.ok(measured.rows.some((r) => r.code === 'foundation.slab.concrete' && r.status === 'measured'));
  assert.ok(measured.rows.some((r) => r.code === 'foundation.footing.pad.concrete' && r.status === 'measured'));
  assert.ok(measured.rows.some((r) => r.code === 'foundation.footing.pad.count' && r.status === 'measured' && r.quantity === 1));
});

test('Foundation Option B: closed-loop interior slab detection (inset by wall half-thickness)', () => {
  const opts = {
    ...DEFAULT_FOUNDATION_DRAFT_OPTIONS,
    wallWidthFt: 1,
    wallHeightFt: 8,
    wallReference: 'exterior' as const,
    includeStripFooting: false,
  };
  const rect = [
    { x: 0, y: 0 },
    { x: 20, y: 0 },
    { x: 20, y: 10 },
    { x: 0, y: 10 },
  ];
  const segments = polygonToWallSegments(rect, opts.wallWidthFt, 'exterior');
  const { entities } = commitFoundationWalls([], segments, opts, nextId);
  const walls = entities.filter((e): e is WallEntity => e.kind === 'foundationWall');
  const loops = detectClosedWallLoops(walls);

  assert.equal(loops.length, 1);
  // Exterior 20x10 with 1'-thick walls => interior slab is 18 x 8 = 144 SF
  assert.ok(
    Math.abs(loops[0].interiorAreaSF - 144) < 1e-4,
    `Expected 144 SF interior area, got ${loops[0].interiorAreaSF}`
  );
});

test('Foundation Option B: stepped foundation wall heights + Footing Step Drop riser formula', () => {
  const opts = {
    ...DEFAULT_FOUNDATION_DRAFT_OPTIONS,
    wallWidthFt: 1,
    wallHeightFt: 8,
    includeStripFooting: true,
    stripFootingWidthFt: 2,
    stripFootingDepthFt: 1,
  };
  // Two walls meeting at (10,0): Wall A is 10' long @ 8' tall, Wall B is 10' long @ 4' tall
  const step1 = commitFoundationWalls(
    [],
    [
      { start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
      { start: { x: 10, y: 0 }, end: { x: 10, y: 10 } },
    ],
    opts,
    nextId
  );
  const walls = step1.entities.filter((e): e is WallEntity => e.kind === 'foundationWall');
  const wallB = walls[1];

  // Step Wall B down to 4' tall and add a 4' Footing Step Drop on its strip footing
  let entities = updateFoundationWalls(step1.entities, [wallB.id], { heightFt: 4 });
  entities = toggleWallStripFooting(
    entities,
    [wallB.id],
    { enabled: true, widthFt: 2, depthFt: 1, stepDropFt: 4 },
    nextId
  );

  const measured = measureFoundation('ws-fdn', entities);
  assert.equal(measured.warnings.length, 0);

  // Wall A (8' tall) claims corner: (10 + 0.5) * 1 * 8 = 84 CF
  // Wall B (4' tall) trims back: (10 - 0.5) * 1 * 4 = 38 CF -> total 122 CF / 27
  const totalWallCY = measured.rows
    .filter((r) => r.code === 'foundation.wall.concrete' && r.status === 'measured')
    .reduce((sum, r) => sum + (r.status === 'measured' ? r.quantity : 0), 0);
  assert.ok(Math.abs(totalWallCY - 122 / 27) < 1e-6);

  // Strip footing: 20 LF * 2' * 1' = 40 CF + step riser (w=2 * d=1 * stepDrop=4 = 8 CF) = 48 CF / 27
  const totalStripCY = measured.rows
    .filter((r) => r.code === 'foundation.footing.strip.concrete' && r.status === 'measured')
    .reduce((sum, r) => sum + (r.status === 'measured' ? r.quantity : 0), 0);
  assert.ok(
    Math.abs(totalStripCY - 48 / 27) < 1e-6,
    `Expected ${(48 / 27).toFixed(4)} CY with step drop, got ${totalStripCY}`
  );
});

test('Foundation Option B: per-wall attached layers, unquantified integrity & C.2 10-code retail pricing parity (earthworks migrated to Site)', () => {
  const opts = {
    ...DEFAULT_FOUNDATION_DRAFT_OPTIONS,
    wallWidthFt: 8 / 12,
    wallHeightFt: 8,
    includeStripFooting: true,
    includeUnderSlabInsulation: true,
    includeGranularBase: true,
  };

  let entities: FoundationEntity[] = [];
  // 1. Closed perimeter wall + strip footing
  const segs = polygonToWallSegments(
    [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 10 },
      { x: 0, y: 10 },
    ],
    opts.wallWidthFt,
    'exterior'
  );
  const wRes = commitFoundationWalls(entities, segs, opts, nextId);
  entities = wRes.entities;
  const wallIds = wRes.selectedIds;

  // 2. Toggle Waterproofing, Vertical Insulation (XPS -> SF + BF), and Drainage on all walls
  entities = toggleWallExteriorLayer(
    entities,
    wallIds,
    'waterproofing',
    { enabled: true, material: 'liquid-applied dampproofing' },
    nextId
  );
  entities = toggleWallExteriorLayer(
    entities,
    wallIds,
    'verticalInsulation',
    { enabled: true, material: 'xps', thicknessFt: 2 / 12 },
    nextId
  );
  entities = toggleWallDrainage(
    entities,
    wallIds,
    {
      enabled: true,
      material: 'perforated rigid pvc drainage pipe',
      diameterFt: 4 / 12,
      pipeMaterial: 'PVC',
      perforation: 'perforated',
    },
    nextId
  );

  // 3. Add interior slab (with under-slab insulation + granular base)
  const loops = detectClosedWallLoops(
    entities.filter((e): e is WallEntity => e.kind === 'foundationWall')
  );
  const sRes = commitFoundationSlab(entities, loops[0].interiorPolygon, opts, nextId);
  entities = sRes.entities;

  // 4. Add pad footing + standalone granular base (earthworks migrated to Site SITE-C1D-A)
  entities = commitFoundationPadFooting(
    entities,
    [
      { x: 5, y: 4 },
      { x: 7, y: 4 },
      { x: 7, y: 6 },
      { x: 5, y: 6 },
    ],
    opts,
    nextId
  ).entities;
  entities = commitFoundationSpecialist(
    entities,
    'foundation_granular',
    {
      polygon: [
        { x: 22, y: 0 },
        { x: 28, y: 0 },
        { x: 28, y: 6 },
        { x: 22, y: 6 },
      ],
    },
    opts,
    nextId
  ).entities;

  // Verify all 10 retained canonical C.2 foundation.* codes are measured
  const measured = measureFoundation('ws-fdn', entities);
  assert.equal(measured.warnings.length, 0);
  const codes = new Set(
    measured.rows.filter((r) => r.status === 'measured').map((r) => r.code)
  );
  const expectedCodes = [
    'foundation.wall.concrete',
    'foundation.footing.strip.concrete',
    'foundation.footing.pad.concrete',
    'foundation.footing.pad.count',
    'foundation.slab.concrete',
    'foundation.granular.volume',
    'foundation.insulation.area',
    'foundation.insulation.foam',
    'foundation.waterproofing.area',
    'foundation.drainage.length',
  ];
  for (const code of expectedCodes) {
    assert.ok(codes.has(code), `Missing expected C.2 quantity code: ${code}`);
  }

  // Verify legacy dev-era foundationTrench / excavation / backfill emit a migration warning and zero earthwork rows (no double-counting with Site)
  const legacyEarthworks: FoundationEntity[] = [
    {
      id: 'legacy_trench',
      physicalId: 'legacy_trench',
      assemblyId: 'legacy_trench',
      source: { reference: 'Legacy trench' },
      kind: 'foundationTrench',
      start: { x: 0, y: 0 },
      end: { x: 10, y: 0 },
      widthFt: 3,
      heightFt: 4,
      elevationFt: null,
      foundation: { version: 1, wallGraphVersion: 2, material: 'excavation', centrelineConfirmed: true },
    },
    {
      id: 'legacy_excav',
      physicalId: 'legacy_excav',
      assemblyId: 'legacy_excav',
      source: { reference: 'Legacy excavation' },
      kind: 'foundationRegion',
      purpose: 'excavation',
      polygon: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }],
      depthFt: 4,
      elevationFt: null,
      foundation: { version: 1, wallGraphVersion: 2, material: 'excavation' },
    },
  ];
  const legacyRes = measureFoundation('ws-fdn', legacyEarthworks);
  assert.equal(legacyRes.rows.length, 0);
  assert.equal(legacyRes.warnings.length, 2);
  assert.match(legacyRes.warnings[0], /Site workspace/i);

  // Verify drainage attributes flow into foundationTakeoff
  const grouped = groupFoundationTakeoff(measured.rows, entities, []);
  const drainRow = grouped.find((r) => r.code === 'foundation.drainage.length');
  assert.ok(drainRow);
  assert.match(describeFoundationTakeoff(drainRow, false), /PVC.*perforated/i);

  // Verify C.2 buildProjectTakeoffReport produces zero unmapped:: rows
  let doc = createProjectDocument(createBlankProject(), 'ws-floor');
  doc = addWorkspace(doc, 'ws-fdn', 'Main Foundation', 'foundation');
  doc = replaceSpecialistEntities(doc, 'ws-fdn', entities);
  const takeoff = buildProjectTakeoffReport(doc);
  assert.ok(takeoff.rows.length >= 7, `Expected >= 7 consolidated takeoff rows, got ${takeoff.rows.length}`);
  assert.ok(
    takeoff.rows.every((r) => r.isMapped && !r.materialVariantKey.startsWith('unmapped::')),
    'All foundation rows must map to canonical C.2 catalogue entries'
  );

  // Verify atomic cascade delete removes wall + its attached strip footing/waterproofing/insulation/drainage
  const afterDelete = deleteFoundationSelection(entities, [wallIds[0]]);
  assert.ok(
    !afterDelete.some(
      (e) => e.id === wallIds[0] || e.foundation?.attachedToWallId === wallIds[0]
    )
  );

  // Verify slab under-layer toggle works cleanly
  const afterToggle = toggleSlabUnderLayer(
    afterDelete,
    sRes.selectedIds[0],
    'insulation',
    { enabled: false, material: 'xps', depthFt: 2 / 12 },
    nextId
  );
  assert.ok(
    !afterToggle.some(
      (e) =>
        e.kind === 'foundationRegion' &&
        e.purpose === 'insulation' &&
        e.foundation?.attachedToWallId === sRes.selectedIds[0]
    )
  );

  // Verify missing input emits unquantified (never silent zero)
  const incompleteWall: FoundationEntity = {
    id: 'w_incomplete',
    physicalId: 'w_incomplete',
    assemblyId: 'w_incomplete',
    source: { reference: 'Incomplete draft' },
    kind: 'foundationWall',
    start: { x: 0, y: 0 },
    end: { x: 10, y: 0 },
    widthFt: 8 / 12,
    heightFt: null,
    elevationFt: null,
    foundation: { version: 1, wallGraphVersion: 2, material: 'poured concrete' },
  };
  const incompleteRes = measureFoundation('ws-fdn', [incompleteWall]);
  assert.equal(incompleteRes.rows[0].status, 'unquantified');
});

test('Foundation Option B polish: mitered 2D wall corner polygons close 90° & 45° corners + granular default guard', () => {
  const opts = {
    ...DEFAULT_FOUNDATION_DRAFT_OPTIONS,
    wallWidthFt: 1,
    wallHeightFt: 8,
    includeStripFooting: false,
  };
  const rect = [
    { x: 0, y: 0 },
    { x: 20, y: 0 },
    { x: 20, y: 10 },
    { x: 0, y: 10 },
  ];
  const segs = polygonToWallSegments(rect, 1, 'exterior');
  const { entities } = commitFoundationWalls([], segs, opts, nextId);
  const miterMap = computeFoundationWallMiterPolygons(entities);
  assert.equal(miterMap.size, 4);
  // Every mitered wall corner must reach the exact exterior rectangle corners (0,0), (20,0), (20,10), (0,10)
  const allPts = [...miterMap.values()].flat();
  for (const corner of rect) {
    assert.ok(
      allPts.some((p) => Math.hypot(p.x - corner.x, p.y - corner.y) < 1e-5),
      `Expected closed exterior miter at (${corner.x}, ${corner.y})`
    );
  }

  // Granular default guard: even if caller passes blank material or 0 depth, canonical defaults apply
  const gran = commitFoundationSpecialist(
    [],
    'foundation_granular',
    { polygon: rect },
    { ...opts, granularMaterial: '   ', granularDepthFt: 0 },
    nextId
  );
  const gEnt = gran.entities[0];
  assert.equal(gEnt.foundation?.material, 'clear crushed stone');
  assert.equal('depthFt' in gEnt ? gEnt.depthFt : null, 0.5);
  const gRes = measureFoundation('ws-fdn', gran.entities);
  assert.equal(gRes.warnings.length, 0);
  assert.equal(gRes.rows[0].status, 'measured');

  // 3-wall open home addition exposes inside-corner & inside-wall-face snap vertices for slab OSNAP
  const addition = commitFoundationWalls(
    [],
    [
      { start: { x: 0, y: 0 }, end: { x: 16, y: 0 } },
      { start: { x: 16, y: 0 }, end: { x: 16, y: 12 } },
      { start: { x: 16, y: 12 }, end: { x: 0, y: 12 } },
    ],
    { ...opts, wallWidthFt: 1 },
    nextId
  );
  const provider = createFoundationGeometryProvider(addition.entities, []);
  const snapPts = provider.getVertices().map((r) => r.point);
  // Inside corners at (15.5, 0.5) and (15.5, 11.5) and inside wall-face free ends at (0, 0.5) and (0, 11.5)
  for (const expected of [
    { x: 15.5, y: 0.5 },
    { x: 15.5, y: 11.5 },
    { x: 0, y: 0.5 },
    { x: 0, y: 11.5 },
  ]) {
    assert.ok(
      snapPts.some((p) => Math.hypot(p.x - expected.x, p.y - expected.y) < 1e-5),
      `Expected inside-corner/face snap vertex at (${expected.x}, ${expected.y})`
    );
  }
});

test('Foundation single-wall Trace Justification offsets centerline by ±widthFt/2 for Exterior, Centreline, and Interior face', () => {
  const widthFt = 1; // 12" wall => half-width = 0.5 ft

  // 1. Horizontal segment (0,0) -> (20,0): right-hand perpendicular is (0, +1)
  const horizCenter = offsetWallSegmentByReference({ x: 0, y: 0 }, { x: 20, y: 0 }, widthFt, 'centreline');
  assert.deepEqual(horizCenter.start, { x: 0, y: 0 });
  assert.deepEqual(horizCenter.end, { x: 20, y: 0 });
  assert.deepEqual(horizCenter.offsetVector, { x: 0, y: 0 });

  const horizExt = offsetWallSegmentByReference({ x: 0, y: 0 }, { x: 20, y: 0 }, widthFt, 'exterior');
  assert.ok(Math.abs(horizExt.start.x - 0) < 1e-9 && Math.abs(horizExt.start.y - 0.5) < 1e-9);
  assert.ok(Math.abs(horizExt.end.x - 20) < 1e-9 && Math.abs(horizExt.end.y - 0.5) < 1e-9);

  const horizInt = offsetWallSegmentByReference({ x: 0, y: 0 }, { x: 20, y: 0 }, widthFt, 'interior');
  assert.ok(Math.abs(horizInt.start.x - 0) < 1e-9 && Math.abs(horizInt.start.y - -0.5) < 1e-9);
  assert.ok(Math.abs(horizInt.end.x - 20) < 1e-9 && Math.abs(horizInt.end.y - -0.5) < 1e-9);

  // 2. Vertical segment (20,0) -> (20,10): right-hand perpendicular is (-1, 0)
  const vertExt = offsetWallSegmentByReference({ x: 20, y: 0 }, { x: 20, y: 10 }, widthFt, 'exterior');
  assert.ok(Math.abs(vertExt.start.x - 19.5) < 1e-9 && Math.abs(vertExt.start.y - 0) < 1e-9);
  assert.ok(Math.abs(vertExt.end.x - 19.5) < 1e-9 && Math.abs(vertExt.end.y - 10) < 1e-9);

  const vertInt = offsetWallSegmentByReference({ x: 20, y: 0 }, { x: 20, y: 10 }, widthFt, 'interior');
  assert.ok(Math.abs(vertInt.start.x - 20.5) < 1e-9 && Math.abs(vertInt.start.y - 0) < 1e-9);
  assert.ok(Math.abs(vertInt.end.x - 20.5) < 1e-9 && Math.abs(vertInt.end.y - 10) < 1e-9);

  // 3. Angled 45° segment (0,0) -> (10,10): perpendicular magnitude is exactly widthFt / 2
  const diagExt = offsetWallSegmentByReference({ x: 0, y: 0 }, { x: 10, y: 10 }, widthFt, 'exterior');
  const expectedOffset = (widthFt * 0.5) / Math.SQRT2;
  assert.ok(Math.abs(diagExt.offsetVector.x - -expectedOffset) < 1e-9);
  assert.ok(Math.abs(diagExt.offsetVector.y - expectedOffset) < 1e-9);

  // 4. Commit justified wall into controller and verify stored centerline matches
  const opts = {
    ...DEFAULT_FOUNDATION_DRAFT_OPTIONS,
    wallWidthFt: widthFt,
    wallHeightFt: 8,
    wallReference: 'exterior' as const,
    includeStripFooting: false,
  };
  const committed = commitFoundationWalls([], [{ start: horizExt.start, end: horizExt.end }], opts, nextId);
  const wall = committed.entities.find((e): e is WallEntity => e.kind === 'foundationWall')!;
  assert.ok(Math.abs(wall.start.y - 0.5) < 1e-9);
  assert.ok(Math.abs(wall.end.y - 0.5) < 1e-9);
});

test('C.2 Takeoff Report splits Foundation Poured Concrete into distinct Footing, Wall, and Slab rows with zero unmapped rows', () => {
  const opts = {
    ...DEFAULT_FOUNDATION_DRAFT_OPTIONS,
    wallWidthFt: 8 / 12,
    wallHeightFt: 8,
    includeStripFooting: true,
    includeGranularBase: false,
  };
  const rect = [
    { x: 0, y: 0 },
    { x: 20, y: 0 },
    { x: 20, y: 10 },
    { x: 0, y: 10 },
  ];
  const wallRes = commitFoundationWalls([], polygonToWallSegments(rect, opts.wallWidthFt, 'exterior'), opts, nextId);
  const slabRes = commitFoundationSlab(wallRes.entities, rect, opts, nextId);
  const padRes = commitFoundationPadFooting(
    slabRes.entities,
    [
      { x: 8, y: 4 },
      { x: 12, y: 4 },
      { x: 12, y: 8 },
      { x: 8, y: 8 },
    ],
    opts,
    nextId
  );

  let doc = createProjectDocument(createBlankProject(), 'floor-1');
  doc = addWorkspace(doc, 'fdn-1', 'Main Foundation', 'foundation');
  doc = replaceSpecialistEntities(doc, 'fdn-1', padRes.entities);

  const report = buildProjectTakeoffReport(doc, { scopeMode: 'project' });
  const concreteRows = report.rows.filter(
    (r) => r.tradePackageId === 'foundation_concrete' && r.measurementUnit === 'CY'
  );

  assert.equal(concreteRows.length, 3, 'Expected 3 distinct concrete rows (Footing, Wall, Slab)');
  assert.ok(
    concreteRows.every((r) => r.isMapped && !r.catalogueKey.startsWith('unmapped::')),
    'Zero unmapped concrete rows allowed'
  );

  const footingRow = concreteRows.find((r) => r.catalogueKey === 'foundation.concrete.footing');
  const wallRow = concreteRows.find((r) => r.catalogueKey === 'foundation.concrete.wall');
  const slabRow = concreteRows.find((r) => r.catalogueKey === 'foundation.concrete.slab');

  assert.ok(footingRow, 'Expected Foundation Footing Concrete row');
  assert.ok(wallRow, 'Expected Foundation Wall Concrete row');
  assert.ok(slabRow, 'Expected Foundation Slab Concrete row');

  assert.equal(footingRow.constructionUse, 'Foundation Footing Concrete');
  assert.equal(wallRow.constructionUse, 'Foundation Wall Concrete');
  assert.equal(slabRow.constructionUse, 'Foundation Slab Concrete');

  // Footing row must consolidate both strip footings and pad footing contributions
  const footingCodes = new Set(footingRow.sourceProvenance.map((p) => p.specialistCode));
  assert.ok(footingCodes.has('foundation.footing.strip.concrete'));
  assert.ok(footingCodes.has('foundation.footing.pad.concrete'));
});

test('CAD-EDIT-R1: Foundation rigid translation keeps attached layers synced, resolves child clicks to parent, shifts slab details & preserves exact quantities', () => {
  const opts = {
    ...DEFAULT_FOUNDATION_DRAFT_OPTIONS,
    wallWidthFt: 8 / 12,
    wallHeightFt: 8,
    wallReference: 'exterior' as const,
    includeStripFooting: true,
    includeUnderSlabInsulation: true,
    includeGranularBase: true,
  };
  const rect = [
    { x: 0, y: 0 },
    { x: 24, y: 0 },
    { x: 24, y: 16 },
    { x: 0, y: 16 },
  ];
  let entities = commitFoundationWalls(
    [],
    polygonToWallSegments(rect, opts.wallWidthFt, 'exterior'),
    opts,
    nextId
  ).entities;
  const walls = entities.filter((e): e is WallEntity => e.kind === 'foundationWall');
  const wallIds = walls.map((w) => w.id);

  // Add wall opening, waterproofing, vertical insulation, and perimeter drainage
  entities = updateFoundationWalls(entities, [wallIds[0]], {
    wallOpenings: [{ id: nextId(), offsetFt: 4, widthFt: 3, sillFt: 3, heightFt: 3 }],
  });
  entities = toggleWallExteriorLayer(
    entities,
    wallIds,
    'waterproofing',
    { enabled: true, material: 'dampproofing' },
    nextId
  );
  entities = toggleWallExteriorLayer(
    entities,
    wallIds,
    'verticalInsulation',
    { enabled: true, material: 'xps', thicknessFt: 2 / 12 },
    nextId
  );
  entities = toggleWallDrainage(
    entities,
    wallIds,
    { enabled: true, material: 'perforated weeping tile' },
    nextId
  );

  // Add interior slab with slabOpening, slabThickening, under-slab insulation & granular base
  const loops = detectClosedWallLoops(walls);
  assert.equal(loops.length, 1);
  const slabRes = commitFoundationSlab(entities, loops[0].interiorPolygon, opts, nextId);
  const slabId = slabRes.selectedIds[0];
  entities = slabRes.entities.map((e) =>
    e.id === slabId && e.kind === 'slab'
      ? {
          ...e,
          foundation: {
            ...e.foundation!,
            slabOpenings: [
              {
                id: nextId(),
                polygon: [
                  { x: 4, y: 4 },
                  { x: 7, y: 4 },
                  { x: 7, y: 7 },
                  { x: 4, y: 7 },
                ],
              },
            ],
            slabThickenings: [
              {
                id: nextId(),
                polygon: [
                  { x: 10, y: 4 },
                  { x: 14, y: 4 },
                  { x: 14, y: 8 },
                  { x: 10, y: 8 },
                ],
                depthFt: 4 / 12,
                basis: 'additional',
              },
            ],
          },
        }
      : e
  );

  const beforeQty = measureFoundation('fdn-1', entities);

  // 1. Clicking an attached strip footing resolves UP to its parent wall + all attached layers
  const firstFooting = entities.find(
    (e) => e.kind === 'stripFooting' && e.foundation?.attachedToWallId === wallIds[0]
  )!;
  const resolvedChild = resolveFoundationMovingIds(entities, [firstFooting.id]);
  assert.deepEqual(resolvedChild.canonicalIds, [wallIds[0]]);
  assert.ok(resolvedChild.movedIds.has(wallIds[0]));
  assert.ok(resolvedChild.movedIds.has(firstFooting.id));
  const attachedLines = entities.filter((e) => e.foundation?.attachedToWallId === wallIds[0]);
  assert.ok(attachedLines.length >= 4);
  for (const child of attachedLines) {
    assert.ok(resolvedChild.movedIds.has(child.id));
  }

  // 2. Moving all 4 walls without the interior slab flags movedUnlinkedLoopOverSlab = true
  const wallsOnlyMove = translateFoundationEntities(entities, wallIds, 5.25, -3.5);
  assert.equal(wallsOnlyMove.ok, true);
  if (wallsOnlyMove.ok) {
    assert.equal(wallsOnlyMove.movedUnlinkedLoopOverSlab, true);
    assert.equal(hasUnselectedEnclosedSlab(entities, wallsOnlyMove.movedIds), true);
    // Every wall-attached child must have shifted identically with its parent wall
    for (const wid of wallIds) {
      const movedWall = wallsOnlyMove.entities.find((e) => e.id === wid)!;
      assert.ok('start' in movedWall);
      for (const child of wallsOnlyMove.entities.filter(
        (e) => e.foundation?.attachedToWallId === wid
      )) {
        assert.ok('start' in child);
        assert.deepEqual(child.start, movedWall.start);
        assert.deepEqual(child.end, movedWall.end);
      }
    }
    // Unselected slab stays stationary
    const origSlab = entities.find((e) => e.id === slabId)!;
    const sameSlab = wallsOnlyMove.entities.find((e) => e.id === slabId)!;
    assert.deepEqual(sameSlab, origSlab);
  }

  // 3. Moving walls + slab together shifts slab, slabOpenings, slabThickenings, under-layers & preserves exact quantities
  const allMoved = translateFoundationEntities(entities, [...wallIds, slabId], 5.25, -3.5);
  assert.equal(allMoved.ok, true);
  if (allMoved.ok) {
    assert.equal(allMoved.movedUnlinkedLoopOverSlab, false);
    const movedSlab = allMoved.entities.find((e) => e.id === slabId)!;
    assert.ok(movedSlab.kind === 'slab');
    assert.ok(Math.abs(movedSlab.foundation!.slabOpenings![0].polygon[0].x - 9.25) < 1e-9);
    assert.ok(Math.abs(movedSlab.foundation!.slabOpenings![0].polygon[0].y - 0.5) < 1e-9);
    assert.ok(Math.abs(movedSlab.foundation!.slabThickenings![0].polygon[0].x - 15.25) < 1e-9);
    for (const underLayer of allMoved.entities.filter(
      (e) => e.foundation?.attachedToWallId === slabId
    )) {
      assert.ok('polygon' in underLayer);
      assert.deepEqual(underLayer.polygon, movedSlab.polygon);
    }

    const afterQty = measureFoundation('fdn-1', allMoved.entities);
    assert.deepEqual(afterQty.rows, beforeQty.rows);
  }
});

test('FND-BLK-PIER-R1: CMU walls emit net SF (corners + openings deducted), zero wall concrete CY, and keep poured strip footings & dependent layers intact', () => {
  const cmuOpts = {
    ...DEFAULT_FOUNDATION_DRAFT_OPTIONS,
    wallMaterial: 'concrete block',
    wallWidthFt: 12 / 12,
    wallHeightFt: 8,
    wallReference: 'exterior' as const,
    includeStripFooting: true,
    stripFootingWidthFt: 2,
    stripFootingDepthFt: 1,
  };
  const rect = [
    { x: 0, y: 0 },
    { x: 20, y: 0 },
    { x: 20, y: 10 },
    { x: 0, y: 10 },
  ];
  const segs = polygonToWallSegments(rect, cmuOpts.wallWidthFt, 'exterior');
  let { entities, selectedIds: wallIds } = commitFoundationWalls([], segs, cmuOpts, nextId);

  // Strip footings attached to CMU walls MUST be locked to 'poured concrete'
  const attachedFootings = entities.filter((e) => e.kind === 'stripFooting');
  assert.equal(attachedFootings.length, 4);
  for (const f of attachedFootings) {
    assert.equal(f.foundation?.material, 'poured concrete');
  }

  // Add a 3' x 4' (12 SF) opening on wall 0
  entities = updateFoundationWalls(entities, [wallIds[0]], {
    wallOpenings: [{ id: nextId(), offsetFt: 4, widthFt: 3, sillFt: 3, heightFt: 4 }],
  });

  // Attach waterproofing, vertical XPS insulation, and perimeter drainage to CMU walls
  entities = toggleWallExteriorLayer(
    entities,
    wallIds,
    'waterproofing',
    { enabled: true, material: 'liquid-applied waterproofing' },
    nextId
  );
  entities = toggleWallExteriorLayer(
    entities,
    wallIds,
    'verticalInsulation',
    { enabled: true, material: 'xps', thicknessFt: 2 / 12 },
    nextId
  );
  entities = toggleWallDrainage(
    entities,
    wallIds,
    { enabled: true, material: 'perforated rigid pvc drainage pipe', diameterFt: 4 / 12 },
    nextId
  );

  // Closed-loop interior slab detection works identically on CMU walls (20x10 exterior, 1' walls => 18x8 = 144 SF)
  const loops = detectClosedWallLoops(
    entities.filter((e): e is WallEntity => e.kind === 'foundationWall')
  );
  assert.equal(loops.length, 1);
  assert.ok(Math.abs(loops[0].interiorAreaSF - 144) < 1e-4);

  const measured = measureFoundation('ws-fdn', entities);
  assert.equal(measured.warnings.length, 0);

  // Zero foundation.wall.concrete CY emitted for CMU walls
  assert.equal(
    measured.rows.filter((r) => r.code === 'foundation.wall.concrete').length,
    0
  );

  // Exact CMU net face area: 56 LF centerline * 8 ft = 448 SF - 12 SF opening = 436 SF
  const cmuSF = measured.rows
    .filter((r) => r.code === 'foundation.wall.cmu.12in.sf' && r.status === 'measured')
    .reduce((sum, r) => sum + (r.status === 'measured' ? r.quantity : 0), 0);
  assert.ok(Math.abs(cmuSF - 436) < 1e-6, `Expected 436 SF, got ${cmuSF}`);

  // Attached strip footing still emits exact 112/27 CY poured concrete
  const stripCY = measured.rows
    .filter((r) => r.code === 'foundation.footing.strip.concrete' && r.status === 'measured')
    .reduce((sum, r) => sum + (r.status === 'measured' ? r.quantity : 0), 0);
  assert.ok(Math.abs(stripCY - 112 / 27) < 1e-6);

  // Dependent layers emitted cleanly
  assert.ok(measured.rows.some((r) => r.code === 'foundation.waterproofing.area' && r.status === 'measured'));
  assert.ok(measured.rows.some((r) => r.code === 'foundation.insulation.area' && r.status === 'measured'));
  assert.ok(measured.rows.some((r) => r.code === 'foundation.insulation.foam' && r.status === 'measured'));
  assert.ok(measured.rows.some((r) => r.code === 'foundation.drainage.length' && r.status === 'measured'));

  // Group takeoff routes CMU under Masonry / Block with canonical label
  const grouped = groupFoundationTakeoff(measured.rows, entities, []);
  const cmuGroup = grouped.find((g) => g.code === 'foundation.wall.cmu.12in.sf');
  assert.ok(cmuGroup);
  assert.equal(cmuGroup.category, 'Masonry / Block');
  assert.equal(describeFoundationTakeoff(cmuGroup, false), '12" Concrete Block (CMU) Wall');

  // Re-toggling strip footing on CMU wall still locks strip footing to 'poured concrete'
  const retoggled = toggleWallStripFooting(
    entities,
    wallIds,
    { enabled: true, widthFt: 24 / 12, depthFt: 10 / 12 },
    nextId
  );
  for (const f of retoggled.filter((e) => e.kind === 'stripFooting')) {
    assert.equal(f.foundation?.material, 'poured concrete');
  }
});

test('FND-BLK-PIER-R1: mixed Poured Concrete + CMU T-junction deducts overlap & emits distinct nominal block widths (8", 10", custom)', () => {
  const pouredOpts = {
    ...DEFAULT_FOUNDATION_DRAFT_OPTIONS,
    wallMaterial: 'poured concrete',
    wallWidthFt: 1,
    wallHeightFt: 8,
    includeStripFooting: false,
  };
  const step1 = commitFoundationWalls(
    [],
    [{ start: { x: 0, y: 0 }, end: { x: 20, y: 0 } }],
    pouredOpts,
    nextId
  );
  // Perpendicular 8" CMU partition wall meeting midpoint (10,0) -> (10,10)
  const step2 = commitFoundationWalls(
    step1.entities,
    [{ start: { x: 10, y: 0 }, end: { x: 10, y: 10 } }],
    { ...pouredOpts, wallMaterial: 'concrete block', wallWidthFt: 8 / 12 },
    nextId
  );
  // Standalone 10" CMU wall and custom 6" CMU wall
  const step3 = commitFoundationWalls(
    step2.entities,
    [{ start: { x: 0, y: 20 }, end: { x: 10, y: 20 } }],
    { ...pouredOpts, wallMaterial: 'concrete block', wallWidthFt: 10 / 12 },
    nextId
  );
  const step4 = commitFoundationWalls(
    step3.entities,
    [{ start: { x: 0, y: 30 }, end: { x: 10, y: 30 } }],
    { ...pouredOpts, wallMaterial: 'concrete block', wallWidthFt: 6 / 12 },
    nextId
  );

  const measured = measureFoundation('ws-fdn', step4.entities);
  assert.equal(measured.warnings.length, 0);

  // Main poured wall: 20 * 1 * 8 = 160 CF / 27 CY
  const pouredCY = measured.rows
    .filter((r) => r.code === 'foundation.wall.concrete' && r.status === 'measured')
    .reduce((s, r) => s + (r.status === 'measured' ? r.quantity : 0), 0);
  assert.ok(Math.abs(pouredCY - 160 / 27) < 1e-6);

  // 8" CMU branch trims back by host half-width (0.5'): (10 - 0.5) * 8 = 76 SF
  const cmu8 = measured.rows.find((r) => r.code === 'foundation.wall.cmu.8in.sf');
  assert.ok(cmu8 && cmu8.status === 'measured');
  assert.ok(Math.abs(cmu8.quantity - 76) < 1e-6);

  const cmu10 = measured.rows.find((r) => r.code === 'foundation.wall.cmu.10in.sf');
  assert.ok(cmu10 && cmu10.status === 'measured' && Math.abs(cmu10.quantity - 80) < 1e-6);

  const cmuCustom = measured.rows.find((r) => r.code === 'foundation.wall.cmu.custom.sf');
  assert.ok(cmuCustom && cmuCustom.status === 'measured' && Math.abs(cmuCustom.quantity - 80) < 1e-6);
});

test('FND-BLK-PIER-R1: Foundation Helical Piers — specs, counts, scope applicability, rigid drag, marquee, Schema v3 round-trip & UX-HIST-01', () => {
  let entities: FoundationEntity[] = [];
  const p1 = commitFoundationPier(
    entities,
    { x: 4, y: 4 },
    { pierMaterial: 'helical pier standard', pierCount: 1 },
    nextId
  );
  entities = p1.entities;
  const p2 = commitFoundationPier(
    entities,
    { x: 12, y: 4 },
    { pierMaterial: 'helical pier heavy', pierCount: 4 },
    nextId
  );
  entities = p2.entities;
  const p3 = commitFoundationPier(
    entities,
    { x: 20, y: 4 },
    { pierMaterial: 'helical pier deck', pierCount: 6 },
    nextId
  );
  entities = p3.entities;
  const p4 = commitFoundationPier(
    entities,
    { x: 28, y: 4 },
    { pierMaterial: 'helical pier standard', pierCount: 2 },
    nextId
  );
  entities = p4.entities.map((e) =>
    e.id === p4.selectedIds[0]
      ? { ...e, scopeApplicability: { status: 'excluded', reason: 'Porch piers by deck contractor' } }
      : e
  );
  const p5 = commitFoundationPier(
    entities,
    { x: 32, y: 4 },
    { pierMaterial: 'helical pier deck', pierCount: 2 },
    nextId
  );
  entities = p5.entities.map((e) =>
    e.id === p5.selectedIds[0]
      ? { ...e, scopeApplicability: { status: 'pending', reason: 'Awaiting soil report' } }
      : e
  );

  const measured = measureFoundation('ws-fdn', entities);
  const stdRow = measured.rows.find((r) => r.code === 'foundation.pier.helical.standard.ea');
  const heavyRow = measured.rows.find((r) => r.code === 'foundation.pier.helical.heavy.ea');
  const deckMeasured = measured.rows.find(
    (r) => r.code === 'foundation.pier.helical.deck.ea' && r.status === 'measured'
  );
  const deckPending = measured.rows.find(
    (r) => r.code === 'foundation.pier.helical.deck.ea' && r.status === 'unquantified'
  );

  assert.ok(stdRow && stdRow.status === 'measured' && stdRow.quantity === 1);
  assert.ok(heavyRow && heavyRow.status === 'measured' && heavyRow.quantity === 4);
  assert.ok(deckMeasured && deckMeasured.status === 'measured' && deckMeasured.quantity === 6);
  assert.ok(deckPending && deckPending.status === 'unquantified' && /Awaiting soil report/.test(deckPending.reason));

  // Window & crossing marquee selection on 1-point foundationPier (never crashes on crossing!)
  assert.deepEqual(
    foundationWindowSelection(entities, { x: 0, y: 0 }, { x: 15, y: 10 }),
    [p1.selectedIds[0], p2.selectedIds[0]]
  );
  assert.deepEqual(
    foundationWindowSelection(entities, { x: 15, y: 10 }, { x: 0, y: 0 }),
    [p1.selectedIds[0], p2.selectedIds[0]]
  );
  assert.deepEqual(
    foundationWindowSelection(entities, { x: 100, y: 100 }, { x: 90, y: 90 }),
    []
  );

  // Rigid drag translates pier point atomically with invariant quantities
  const dragged = translateFoundationEntities(entities, [p1.selectedIds[0]], 3.5, -1.5);
  assert.equal(dragged.ok, true);
  if (dragged.ok) {
    const moved = dragged.entities.find((e) => e.id === p1.selectedIds[0])!;
    assert.ok(moved.kind === 'foundationPier');
    assert.equal(moved.point.x, 7.5);
    assert.equal(moved.point.y, 2.5);
  }

  // Schema v3 persistence round-trip & C.2 Takeoff Report routing (zero unmapped::, exclusion surfaced)
  let doc = createProjectDocument(createBlankProject(), 'ws-floor');
  doc = addWorkspace(doc, 'ws-fdn', 'Main Foundation', 'foundation');
  doc = replaceSpecialistEntities(doc, 'ws-fdn', entities);
  const restored = deserializeProjectDocument(serializeProjectDocument(doc));
  assert.deepEqual(restored, doc);

  const report = buildProjectTakeoffReport(restored);
  assert.ok(report.rows.every((r) => r.isMapped && !r.catalogueKey.startsWith('unmapped::')));
  assert.ok(
    report.rows.some(
      (r) =>
        r.catalogueKey === 'foundation.helical_pier' &&
        r.tradePackageId === 'foundation_concrete' &&
        r.measuredSubtotal === 4
    )
  );
  assert.ok(
    report.exclusions.some(
      (ex) => ex.reason === 'Porch piers by deck contractor' && ex.tradePackageId === 'foundation_concrete'
    )
  );

  // UX-HIST-01: Foundation history selection retention (single & multi-selection)
  const fdnWs = restored.workspaces.find((w) => w.id === 'ws-fdn')!;
  const singleSel = { type: 'foundation' as const, id: p1.selectedIds[0] };
  assert.deepEqual(reconcileHistorySelection(singleSel, fdnWs, fdnWs), singleSel);
  const multiSel = {
    type: 'foundation' as const,
    id: p1.selectedIds[0],
    ids: [p1.selectedIds[0], p2.selectedIds[0]],
  };
  assert.deepEqual(reconcileHistorySelection(multiSel, fdnWs, fdnWs), multiSel);
  const removedWs = {
    ...fdnWs,
    measurements: fdnWs.measurements.filter((e) => e.id !== p1.selectedIds[0]),
  };
  assert.deepEqual(reconcileHistorySelection(singleSel, removedWs, fdnWs), { type: 'none' });
});

test('FND-BLK-PIER-R1: read-tolerant legacy Floor helical_pier stamp deserializes cleanly and emits zero Floor C.1E / C.2 rows', () => {
  const legacyFloor = {
    ...createBlankProject(),
    stamps: [
      { id: 'legacy_hp_1', type: 'helical_pier' as const, x: 5, y: 5, parentType: 'canvas' as const },
      { id: 'legacy_hp_2', type: 'helical_pier' as const, x: 15, y: 5, parentType: 'canvas' as const },
    ],
  };
  const baseDoc = createProjectDocument(createBlankProject(), 'ws-floor');
  const legacyDoc = {
    ...baseDoc,
    workspaces: baseDoc.workspaces.map((w) =>
      w.id === 'ws-floor'
        ? {
            ...w,
            geometry: {
              ...w.geometry,
              stamps: legacyFloor.stamps,
            },
          }
        : w
    ),
  };
  const roundTripped = deserializeProjectDocument(serializeProjectDocument(legacyDoc));
  assert.equal(roundTripped.workspaces[0].geometry.stamps.length, 2);
  assert.equal(roundTripped.workspaces[0].geometry.stamps[0].type, 'helical_pier');

  const floorMeasured = measureFloor('ws-floor', legacyFloor);
  assert.equal(floorMeasured.rows.length, 0);

  const report = buildProjectTakeoffReport(roundTripped);
  assert.equal(report.rows.length, 0);
});
