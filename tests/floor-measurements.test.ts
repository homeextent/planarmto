import test from 'node:test';
import assert from 'node:assert/strict';
import type { Aperture, CadNode, CadWall } from '../src/types';
import { createBlankProject } from '../src/engine/samplePlans';
import {
  calculatePolygonPerimeter,
  convertPolygonToCenterlineNodes,
  detectRoomFaces,
  getApertureGeometry,
  getCollinearExteriorWallRun,
  getNetInteriorPolygon,
  healCollinearWallsAtNodes,
} from '../src/engine/cadMath';
import { filterFloorMeasurementResult, measureFloor } from '../src/engine/measurements/floor/measureFloor';
import { computeFloorPlatformFraming } from '../src/engine/measurements/floor/platformMeasurements';
import { clipAxisLineToPolygon } from '../src/engine/measurements/joistSpanRules';
import {
  FLOOR_CATEGORY_REGISTRY,
  FLOOR_MASTER_TRADES,
  aggregateCategorySubtotals,
} from '../src/engine/measurements/floor/floorCategoryRegistry';
import {
  computePartitionEndpointSetbacks,
  resolveStudLengthSpec,
} from '../src/engine/measurements/floor/wallMeasurements';
import { computePartitionVisualEndpointOffsets } from '../src/components/floor/floorWallVisuals';
import {
  computeFloorGableCanvasOverlays,
  findCollinearExteriorWallRun,
  reconcileFloorGablesAfterWallMerge,
  reconcileFloorGablesAfterWallSplit,
  reconcileFloorGablesAfterWallTopology,
} from '../src/engine/measurements/floor/gableMeasurements';
import { detectFloorExteriorShells } from '../src/engine/measurements/floorShell';
import { validateContributionSet } from '../src/engine/measurements/measurementTypes';
import type { FloorplanState } from '../src/types';

function makeExteriorWallSlice(): FloorplanState {
  const base = createBlankProject();
  return {
    ...base,
    nodes: [
      { id: 'n1', x: 0, y: 0 },
      { id: 'n2', x: 16, y: 0 },
    ],
    walls: [
      {
        id: 'w1',
        startNodeId: 'n1',
        endNodeId: 'n2',
        thickness: 6.5 / 12,
        height: 9,
        wallType: 'exterior_2x6',
        customStudSpacing: 16,
        finishExterior: 'vinyl_siding',
        insulationType: 'mineral_wool_batt_r22',
      },
    ],
    apertures: [
      {
        id: 'ap1',
        wallId: 'w1',
        offset: 6.5,
        width: 3,
        height: 4,
        sillHeight: 3,
        type: 'window_standard',
        exteriorTrim: 'brickmold',
      },
    ],
  };
}

test('FLR-02/FLR-03 vertical slice: 16x9 exterior 2x6 wall with 3x4 window produces exact 132 SF net layers and 48 LF plates', () => {
  const state = makeExteriorWallSlice();
  const result = measureFloor('floor-main', state);

  // Every emitted row must satisfy the shared C.1A QuantityContribution contract
  validateContributionSet(result.rows);

  const byCode = (code: string) =>
    result.measuredGroups.find((g) => g.code === code);
  const infoByCode = (code: string) =>
    result.informationalGroups.find((g) => g.code === code);

  // Gross = 16 * 9 = 144 SF; Window = 3 * 4 = 12 SF; Net = 132.000000 SF
  assert.equal(byCode('floor.wall.exterior.sheathing.sf')?.quantity, 132);
  assert.equal(byCode('floor.wall.exterior.housewrap.sf')?.quantity, 132);
  assert.equal(byCode('floor.wall.cladding.vinyl_siding.sf')?.quantity, 132);
  assert.equal(byCode('floor.wall.insulation.mineral_wool_batt_r22.sf')?.quantity, 132);
  assert.equal(byCode('floor.wall.drywall.12.sf')?.quantity, 132); // 1 face for exterior wall

  // Physical plates: 3 × 16.0 = 48.000000 LF
  assert.equal(byCode('floor.wall.plates.lf')?.quantity, 48);
  assert.equal(byCode('floor.wall.plates.lf')?.unit, 'LF');

  // Primary wall studs promoted to Measured Material Quantities (informational: false)
  // 16' @ 16" O.C. = 11 field + 2 free ends + 2 trimmers/kings = 15 EA; 9' wall -> 104-5/8" Precut
  const studs = byCode('floor.wall.studs.count');
  assert.ok(studs);
  assert.equal(studs.informational, false);
  assert.equal(studs.unit, 'EA');
  assert.equal(studs.quantity, 15);
  assert.equal(studs.specification, '2x6 SPF · 104-5/8" Precut @ 16" O.C.');
  assert.equal(infoByCode('floor.wall.studs.count'), undefined);
});

test('Fixture F01 — 4-Wall Rectangular Enclosure with Window (20x15, 9ft, 16" O.C.) rolls up into single unified rows with exact face separation', () => {
  const base = createBlankProject();
  const nodes = [
    { id: 'c1', x: 0, y: 0 },
    { id: 'c2', x: 20, y: 0 },
    { id: 'c3', x: 20, y: 15 },
    { id: 'c4', x: 0, y: 15 },
  ];
  const walls = [
    { id: 'wN', startNodeId: 'c1', endNodeId: 'c2', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
    { id: 'wE', startNodeId: 'c2', endNodeId: 'c3', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
    { id: 'wS', startNodeId: 'c3', endNodeId: 'c4', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
    { id: 'wW', startNodeId: 'c4', endNodeId: 'c1', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
  ];
  const state: FloorplanState = {
    ...base,
    nodes,
    walls,
    rooms: detectRoomFaces(nodes, walls, [], 9),
    apertures: [
      { id: 'win1', wallId: 'wN', offset: 8.5, width: 3, height: 4, sillHeight: 3, type: 'window_standard', exteriorTrim: 'brickmold' },
    ],
  };

  const result = measureFloor('floor-f01', state);
  validateContributionSet(result.rows);

  // Strict rollup invariant: exactly 1 row for studs and exactly 1 row for plates (zero fragmentation)
  const studRows = result.measuredGroups.filter((g) => g.code === 'floor.wall.studs.count');
  const plateRows = result.measuredGroups.filter((g) => g.code === 'floor.wall.plates.lf');
  assert.equal(studRows.length, 1);
  assert.equal(plateRows.length, 1);

  // Perimeter = 70 LF -> Plates = 3 × 70 = 210.00 LF
  assert.equal(plateRows[0].quantity, 210);
  // Studs = 4×3 (12 corners) + 2×14 (28 on 20' walls) + 2×11 (22 on 15' walls) + 2 (window) = 64 EA
  assert.equal(studRows[0].quantity, 64);
  assert.equal(studRows[0].specification, '2x6 SPF · 104-5/8" Precut @ 16" O.C.');
  assert.equal(studRows[0].informational, false);

  // Physical wall-face geometry separation (FLR-04C):
  // Exterior face = (70 + 4 * 6.5/12) * 9 - 12 = 637.50 SF
  // Cavity (centerline) = 70 * 9 - 12 = 618.00 SF
  // Interior drywall = (70 - 4 * 6.5/12) * 9 - 12 = 598.50 SF
  const byCode = (code: string) => result.measuredGroups.filter((g) => g.code === code);
  for (const code of [
    'floor.wall.exterior.sheathing.sf',
    'floor.wall.exterior.housewrap.sf',
    'floor.wall.cladding.vinyl_siding.sf',
  ]) {
    const matches = byCode(code);
    assert.equal(matches.length, 1, `Expected single aggregated row for ${code}`);
    assert.ok(Math.abs(matches[0].quantity - 637.5) < 1e-2);
  }
  assert.ok(Math.abs(byCode('floor.wall.insulation.mineral_wool_batt_r22.sf')[0].quantity - 618) < 1e-6);
  assert.ok(Math.abs(byCode('floor.wall.drywall.12.sf')[0].quantity - 598.5) < 1e-2);
});

test('Precut and stock stud length resolution handles 8ft, 9ft, 10ft, custom heights, and explicit override', () => {
  assert.equal(resolveStudLengthSpec(8), '92-5/8" Precut');
  assert.equal(resolveStudLengthSpec(9), '104-5/8" Precut');
  assert.equal(resolveStudLengthSpec(10), '116-5/8" Precut');
  assert.equal(resolveStudLengthSpec(11), '12\' Stock (cut to 127.5")');
  assert.equal(resolveStudLengthSpec(14), '14\' Stock (cut to 163.5")');
  assert.equal(resolveStudLengthSpec(9, "10' Stock"), "10' Stock");

  const wall8ft = makeExteriorWallSlice();
  wall8ft.walls[0].height = 8;
  const result8 = measureFloor('floor-main', wall8ft);
  const studs8 = result8.measuredGroups.find((g) => g.code === 'floor.wall.studs.count');
  assert.ok(studs8);
  assert.equal(studs8.informational, false);
  assert.match(studs8.specification, /2x6 SPF · 92-5\/8" Precut @ 16" O\.C\./);
});

test('FLR-02 interior 2x4 partition emits 2 faces drywall, 3x plates, optional acoustic batt, and zero exterior layers', () => {
  const base = createBlankProject();
  const state: FloorplanState = {
    ...base,
    nodes: [
      { id: 'n1', x: 0, y: 0 },
      { id: 'n2', x: 10, y: 0 },
    ],
    walls: [
      {
        id: 'w_int',
        startNodeId: 'n1',
        endNodeId: 'n2',
        thickness: 4.5 / 12,
        height: 8,
        wallType: 'interior_2x4',
        customStudSpacing: 16,
        finishExterior: 'none',
        insulationType: 'none',
        soundInsulated: true,
      },
    ],
  };

  const result = measureFloor('floor-main', state);
  validateContributionSet(result.rows);

  assert.equal(result.measuredGroups.find((g) => g.code === 'floor.wall.exterior.sheathing.sf'), undefined);
  assert.equal(result.measuredGroups.find((g) => g.code === 'floor.wall.exterior.housewrap.sf'), undefined);
  assert.equal(result.measuredGroups.find((g) => g.code === 'floor.wall.plates.lf')?.quantity, 30);
  // 2 faces × (10 × 8) = 160 SF
  assert.equal(result.measuredGroups.find((g) => g.code === 'floor.wall.drywall.12.sf')?.quantity, 160);
  // Acoustic sound batt: 1 × (10 × 8) = 80 SF
  assert.equal(result.measuredGroups.find((g) => g.code === 'floor.wall.insulation.acoustic.sf')?.quantity, 80);
});

test('FLR-02 separates spray foam informational BF, garage 5/8 Type X drywall, and excludes foundation_wall', () => {
  const base = createBlankProject();
  const state: FloorplanState = {
    ...base,
    nodes: [
      { id: 'n1', x: 0, y: 0 },
      { id: 'n2', x: 12, y: 0 },
      { id: 'n3', x: 0, y: 10 },
      { id: 'n4', x: 10, y: 10 },
      { id: 'n5', x: 0, y: 20 },
      { id: 'n6', x: 10, y: 20 },
    ],
    walls: [
      {
        id: 'w_foam',
        startNodeId: 'n1',
        endNodeId: 'n2',
        thickness: 6.5 / 12,
        height: 8,
        wallType: 'exterior_2x6',
        finishExterior: 'brick_veneer',
        insulationType: 'closed_cell_foam_wall_r22',
        insulationDepthInches: 3.5,
      },
      {
        id: 'w_gar',
        startNodeId: 'n3',
        endNodeId: 'n4',
        thickness: 6.5 / 12,
        height: 8,
        wallType: 'garage_separation',
        finishExterior: 'none',
        insulationType: 'mineral_wool_batt_r22',
      },
      {
        id: 'w_fdn',
        startNodeId: 'n5',
        endNodeId: 'n6',
        thickness: 10 / 12,
        height: 8,
        wallType: 'foundation_wall',
        finishExterior: 'none',
      },
    ],
  };

  const result = measureFloor('floor-main', state);
  validateContributionSet(result.rows);

  // Spray foam: 12 × 8 = 96 SF measured, 96 × 3.5 = 336 BF informational
  assert.equal(result.measuredGroups.find((g) => g.code === 'floor.wall.insulation.closed_cell_foam_wall_r22.sf')?.quantity, 96);
  const foamBf = result.informationalGroups.find((g) => g.code === 'floor.wall.insulation.closed_cell_foam_wall_r22.bf');
  assert.ok(foamBf);
  assert.equal(foamBf.unit, 'BF');
  assert.equal(foamBf.quantity, 336);
  assert.equal(foamBf.informational, true);

  // Brick veneer cladding separate from vinyl
  assert.equal(result.measuredGroups.find((g) => g.code === 'floor.wall.cladding.brick_veneer.sf')?.quantity, 96);

  // Garage separation uses 5/8" Type X (2 faces × 80 = 160 SF)
  assert.equal(result.measuredGroups.find((g) => g.code === 'floor.wall.drywall.58_type_x.sf')?.quantity, 160);

  // Cross-workspace boundary: foundation_wall emits ZERO Floor ledger rows
  assert.equal(result.rows.some((r) => r.elementId === 'w_fdn'), false);
});

test('Mixed-height exterior walls group all Exterior Wall Studs rows contiguously right below Exterior Wall Plates', () => {
  const base = createBlankProject();
  const state: FloorplanState = {
    ...base,
    nodes: [
      { id: 'c1', x: 0, y: 0 },
      { id: 'c2', x: 20, y: 0 },
      { id: 'c3', x: 20, y: 15 },
      { id: 'c4', x: 0, y: 15 },
    ],
    walls: [
      { id: 'wN', startNodeId: 'c1', endNodeId: 'c2', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
      { id: 'wE', startNodeId: 'c2', endNodeId: 'c3', thickness: 6.5 / 12, height: 10, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
      { id: 'wS', startNodeId: 'c3', endNodeId: 'c4', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
      { id: 'wW', startNodeId: 'c4', endNodeId: 'c1', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    ],
  };

  const result = measureFloor('floor-mixed', state);
  validateContributionSet(result.rows);

  const codes = result.measuredGroups.map((g) => g.code);
  const plateIdx = codes.indexOf('floor.wall.plates.lf');
  const firstStudIdx = codes.indexOf('floor.wall.studs.count');
  const lastStudIdx = codes.lastIndexOf('floor.wall.studs.count');
  assert.equal(plateIdx, 0);
  assert.equal(firstStudIdx, 1);
  assert.equal(lastStudIdx, 2);
  assert.match(result.measuredGroups[1].specification, /104-5\/8" Precut/);
  assert.match(result.measuredGroups[2].specification, /116-5\/8" Precut/);
});

function makeClosed20x15ExteriorShell(
  platformSystem: '2x10_spf' | '2x12_spf' | 'i_joist' | 'floor_truss' | 'slab_on_grade' = '2x10_spf',
  joistSpacingInches: 12 | 16 | 19.2 | 24 = 16
): FloorplanState {
  const base = createBlankProject();
  const thickness = 6.5 / 12;
  // 20' x 15' exterior face -> offset centerlines inward by t/2 so exteriorFacePolygon is exact 20' x 15'
  const exteriorPts = [
    { x: 0, y: 0 },
    { x: 20, y: 0 },
    { x: 20, y: 15 },
    { x: 0, y: 15 },
  ];
  const centerlines = convertPolygonToCenterlineNodes(exteriorPts, thickness, 'exterior_face');
  const nodes = centerlines.map((p, i) => ({ id: `p${i + 1}`, x: p.x, y: p.y }));
  const walls = [
    { id: 'pw1', startNodeId: 'p1', endNodeId: 'p2', thickness, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
    { id: 'pw2', startNodeId: 'p2', endNodeId: 'p3', thickness, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
    { id: 'pw3', startNodeId: 'p3', endNodeId: 'p4', thickness, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
    { id: 'pw4', startNodeId: 'p4', endNodeId: 'p1', thickness, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
  ];
  const rooms = detectRoomFaces(nodes, walls, [], 9);
  return {
    ...base,
    nodes,
    walls,
    rooms,
    floorPlatform: {
      system: platformSystem,
      subfloor: 'osb_34_tg',
      joistSpacingInches,
      rimBoard: true,
    },
  };
}

test('FLR-04 Test A: Closed 20x15 exterior shell emits exact 300 SF subfloor, OBC-split bounded joists (32 EA @ 16" O.C. / 22 EA @ 24" O.C. with 1 auto bearing line & 10\' stock), and 70 LF rim board ahead of wall framing', () => {
  const state16 = makeClosed20x15ExteriorShell('2x10_spf', 16);
  const result16 = measureFloor('floor-p16', state16);
  validateContributionSet(result16.rows);

  assert.equal(result16.shell.status, 'closed');
  assert.equal(result16.excludedItems.length, 0);
  assert.equal(result16.unquantifiedRows.length, 0);

  const subfloor = result16.measuredGroups.find((g) => g.code === 'floor.platform.subfloor.sf');
  const joistCount = result16.measuredGroups.find((g) => g.code === 'floor.platform.joists.count');
  const joistLf = result16.measuredGroups.find((g) => g.code === 'floor.platform.joists.lf');
  const rim = result16.measuredGroups.find((g) => g.code === 'floor.platform.rim_board.lf');

  assert.ok(subfloor && joistCount && joistLf && rim);
  assert.ok(Math.abs(subfloor.quantity - 300) < 1e-6);
  // 15' short span exceeds 14.0' OBC max for 2x10 SPF @ 16" O.C. -> 1 auto bearing line (2 bays of 7.5' + 1.0' drop lap = 8.5' -> 10' stock)
  assert.equal(joistCount.quantity, 32);
  assert.ok(Math.abs(joistLf.quantity - 240) < 1e-6);
  assert.ok(Math.abs(rim.quantity - 70) < 1e-6);
  assert.equal(subfloor.specification, '3/4" T&G OSB');
  assert.equal(joistCount.specification, '2x10 SPF · 10\' Stock @ 16" O.C.');
  assert.equal(joistLf.specification, '2x10 SPF · 10\' Stock @ 16" O.C.');

  // FAMILY_ORDER invariant: 01_floor_subfloor -> 02_floor_framing (count, lf, rim) -> 03_exterior_wall_framing
  assert.equal(result16.measuredGroups[0].code, 'floor.platform.subfloor.sf');
  assert.equal(result16.measuredGroups[1].code, 'floor.platform.joists.count');
  assert.equal(result16.measuredGroups[2].code, 'floor.platform.joists.lf');
  assert.equal(result16.measuredGroups[3].code, 'floor.platform.rim_board.lf');
  assert.equal(result16.measuredGroups[4].code, 'floor.wall.plates.lf');

  // Changing spacing to 24" O.C. dynamically updates to 22 EA (11 runs x 2 bays) / 165.00 LF (raw geometric LF preserved)
  const state24 = makeClosed20x15ExteriorShell('2x10_spf', 24);
  const result24 = measureFloor('floor-p24', state24);
  validateContributionSet(result24.rows);
  const joistCount24 = result24.measuredGroups.find((g) => g.code === 'floor.platform.joists.count');
  const joistLf24 = result24.measuredGroups.find((g) => g.code === 'floor.platform.joists.lf');
  assert.ok(joistCount24 && joistLf24);
  assert.equal(joistCount24.quantity, 22);
  assert.equal(joistCount24.specification, '2x10 SPF · 10\' Stock @ 24" O.C.');
  assert.ok(Math.abs(joistLf24.quantity - 165) < 1e-6);
});

test('FLR-04 Test B: Closed 20x15 shell with slab_on_grade emits zero framed platform rows and explicit Foundation R5.12 exclusion', () => {
  const state = makeClosed20x15ExteriorShell('slab_on_grade');
  const result = measureFloor('floor-slab', state);
  validateContributionSet(result.rows);

  assert.equal(result.measuredGroups.some((g) => g.code.startsWith('floor.platform.')), false);
  assert.equal(result.excludedItems.length, 3);
  assert.match(result.excludedItems[0].reason, /Foundation R5\.12/);
  assert.ok(result.excludedItems.some((e) => e.code === 'floor.platform.rim_envelope.sheathing.sf'));
});

test('FLR-04 Test C: Open unclosed wall chain emits unquantified floor platform diagnostic and Family 11 elevated room foam BF', () => {
  const openState = makeExteriorWallSlice();
  const openResult = measureFloor('floor-open', openState);
  validateContributionSet(openResult.rows);

  assert.equal(openResult.shell.status, 'open');
  assert.equal(openResult.unquantifiedRows.length, 2);
  assert.match(openResult.unquantifiedRows[0].reason, /not fully closed/i);
  assert.ok(openResult.unquantifiedRows.some((r) => r.code === 'floor.platform.rim_envelope.sheathing.sf'));

  // Family 11: Room floor cavity spray foam emits measured SF + informational BF
  const insulated = makeClosed20x15ExteriorShell('2x10_spf');
  insulated.rooms[0].floorInsulationType = 'closed_cell_foam_floor_r31';
  insulated.rooms[0].floorInsulationDepthInches = 5;
  const insResult = measureFloor('floor-ins', insulated);
  validateContributionSet(insResult.rows);
  const floorInsSf = insResult.measuredGroups.find((g) => g.code === 'floor.platform.insulation.closed_cell_foam_floor_r31.sf');
  const floorInsBf = insResult.informationalGroups.find((g) => g.code === 'floor.platform.insulation.closed_cell_foam_floor_r31.bf');
  assert.ok(floorInsSf && floorInsBf);
  assert.ok(floorInsSf.quantity > 250);
  assert.ok(Math.abs(floorInsBf.quantity - floorInsSf.quantity * 5) < 1e-6);
  assert.equal(floorInsBf.informational, true);
});

function makeTwoIndependentShells(): FloorplanState {
  const base = createBlankProject();
  const t = 6.5 / 12;
  // Shell 1: 20' x 15' at origin (0,0)-(20,15)
  const ext1 = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 15 }, { x: 0, y: 15 }];
  const cl1 = convertPolygonToCenterlineNodes(ext1, t, 'exterior_face');
  const nodes1 = cl1.map((p, i) => ({ id: `a${i + 1}`, x: p.x, y: p.y }));
  const walls1 = [
    { id: 'aw1', startNodeId: 'a1', endNodeId: 'a2', thickness: t, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
    { id: 'aw2', startNodeId: 'a2', endNodeId: 'a3', thickness: t, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
    { id: 'aw3', startNodeId: 'a3', endNodeId: 'a4', thickness: t, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
    { id: 'aw4', startNodeId: 'a4', endNodeId: 'a1', thickness: t, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
  ];

  // Shell 2: 14' x 12' physically separated at (30,0)-(44,12)
  const ext2 = [{ x: 30, y: 0 }, { x: 44, y: 0 }, { x: 44, y: 12 }, { x: 30, y: 12 }];
  const cl2 = convertPolygonToCenterlineNodes(ext2, t, 'exterior_face');
  const nodes2 = cl2.map((p, i) => ({ id: `b${i + 1}`, x: p.x, y: p.y }));
  const walls2 = [
    { id: 'bw1', startNodeId: 'b1', endNodeId: 'b2', thickness: t, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
    { id: 'bw2', startNodeId: 'b2', endNodeId: 'b3', thickness: t, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
    { id: 'bw3', startNodeId: 'b3', endNodeId: 'b4', thickness: t, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
    { id: 'bw4', startNodeId: 'b4', endNodeId: 'b1', thickness: t, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
  ];

  const nodes = [...nodes1, ...nodes2];
  const walls = [...walls1, ...walls2];
  const rooms = detectRoomFaces(nodes, walls, [], 9);
  return {
    ...base,
    nodes,
    walls,
    rooms,
  };
}

test('FLR-04B Test A: Two independent shells (20x15 as 2x12_spf, 14x12 as 2x10_spf) emit separate joist rows and combined subfloor/rim totals', () => {
  const state = makeTwoIndependentShells();
  // Assign 2x12_spf exclusively to Shell 1 (nodes a1..a4); Shell 2 stays default 2x10_spf
  state.floorPlatformAssemblies = [
    {
      id: 'shell:a1',
      anchorNodeIds: ['a1', 'a2', 'a3', 'a4'],
      platform: { system: '2x12_spf', subfloor: 'osb_34_tg', joistSpacingInches: 16, rimBoard: true },
    },
  ];

  const result = measureFloor('floor-multi', state);
  validateContributionSet(result.rows);

  assert.equal(result.shells.length, 2);
  assert.equal(result.excludedItems.length, 0);

  const subfloor = result.measuredGroups.find((g) => g.code === 'floor.platform.subfloor.sf');
  const rimGroups = result.measuredGroups.filter((g) => g.code === 'floor.platform.rim_board.lf');
  const joistCounts = result.measuredGroups.filter((g) => g.code === 'floor.platform.joists.count');
  const joistLfs = result.measuredGroups.filter((g) => g.code === 'floor.platform.joists.lf');

  assert.ok(subfloor && rimGroups.length === 2);
  assert.ok(Math.abs(subfloor.quantity - 468) < 1e-6); // 300 + 168
  const rim2x12 = rimGroups.find((g) => g.specification === '1-1/8" × 11-1/4" Rim Board');
  const rim2x10 = rimGroups.find((g) => g.specification === '1-1/8" × 9-1/4" Rim Board');
  assert.ok(rim2x12 && rim2x10);
  assert.ok(Math.abs(rim2x12.quantity - 70) < 1e-6);
  assert.ok(Math.abs(rim2x10.quantity - 52) < 1e-6);
  assert.ok(Math.abs(rimGroups.reduce((s, g) => s + g.quantity, 0) - 122) < 1e-6); // 70 + 52
  assert.equal(joistCounts.length, 2);
  assert.equal(joistLfs.length, 2);

  const j2x12Count = joistCounts.find((g) => g.specification.includes('2x12 SPF'));
  const j2x10Count = joistCounts.find((g) => g.specification.includes('2x10 SPF'));
  const j2x12Lf = joistLfs.find((g) => g.specification.includes('2x12 SPF'));
  const j2x10Lf = joistLfs.find((g) => g.specification.includes('2x10 SPF'));

  assert.ok(j2x12Count && j2x10Count && j2x12Lf && j2x10Lf);
  assert.equal(j2x12Count.quantity, 16);
  assert.equal(j2x12Count.specification, '2x12 SPF · 16\' Stock @ 16" O.C.');
  assert.ok(Math.abs(j2x12Lf.quantity - 240) < 1e-6);

  assert.equal(j2x10Count.quantity, 12); // ceil(14 / (16/12)) + 1 = ceil(10.5) + 1 = 12
  assert.equal(j2x10Count.specification, '2x10 SPF · 12\' Stock @ 16" O.C.');
  assert.ok(Math.abs(j2x10Lf.quantity - 144) < 1e-6); // 12 * 12'
});

test('FLR-04B Test B: Subdividing Shell 1 with an interior 2x4 partition keeps 2 assemblies and preserves Shell 1 2x12_spf override', () => {
  const state = makeTwoIndependentShells();
  state.floorPlatformAssemblies = [
    {
      id: 'shell:a1',
      anchorNodeIds: ['a1', 'a2', 'a3', 'a4'],
      platform: { system: '2x12_spf', subfloor: 'osb_34_tg', joistSpacingInches: 16, rimBoard: true },
    },
  ];

  // Split Shell 1 top wall (a1-a2) and bottom wall (a3-a4) with a vertical interior 2x4 partition at x = 10
  const a1 = state.nodes.find((n) => n.id === 'a1')!;
  const a3 = state.nodes.find((n) => n.id === 'a3')!;
  const t = 6.5 / 12;
  state.nodes.push({ id: 'mTop', x: 10, y: a1.y }, { id: 'mBot', x: 10, y: a3.y });
  state.walls = [
    ...state.walls.filter((w) => w.id !== 'aw1' && w.id !== 'aw3'),
    { id: 'aw1_l', startNodeId: 'a1', endNodeId: 'mTop', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'aw1_r', startNodeId: 'mTop', endNodeId: 'a2', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'aw3_r', startNodeId: 'a3', endNodeId: 'mBot', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'aw3_l', startNodeId: 'mBot', endNodeId: 'a4', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'int_div', startNodeId: 'mTop', endNodeId: 'mBot', thickness: 4.5 / 12, height: 9, wallType: 'interior_2x4', customStudSpacing: 16, finishExterior: 'none', insulationType: 'none' },
  ];
  state.rooms = detectRoomFaces(state.nodes, state.walls, [], 9);

  const result = measureFloor('floor-subdiv', state);
  validateContributionSet(result.rows);

  // 3 rooms total (2 inside Shell 1, 1 inside Shell 2), still strictly 2 independent Floor Assemblies
  assert.equal(state.rooms.length, 3);
  assert.equal(result.shells.length, 2);
  const j2x12Count = result.measuredGroups.find(
    (g) => g.code === 'floor.platform.joists.count' && g.specification.includes('2x12 SPF')
  );
  assert.ok(j2x12Count);
  assert.equal(j2x12Count.quantity, 16);
});

test('FLR-04B Test C: Mixed slab_on_grade (Shell 1) + framed 2x10_spf (Shell 2) emits Foundation R5.12 exclusion for Shell 1 and full framed takeoff for Shell 2', () => {
  const state = makeTwoIndependentShells();
  state.floorPlatformAssemblies = [
    {
      id: 'shell:a1',
      anchorNodeIds: ['a1', 'a2', 'a3', 'a4'],
      platform: { system: 'slab_on_grade' },
    },
  ];

  const result = measureFloor('floor-mixed-slab', state);
  validateContributionSet(result.rows);

  assert.equal(result.shells.length, 2);
  assert.equal(result.excludedItems.length, 3);
  assert.match(result.excludedItems[0].reason, /Foundation R5\.12/);
  assert.ok(result.excludedItems.some((e) => e.code === 'floor.platform.rim_envelope.sheathing.sf'));

  const subfloor = result.measuredGroups.find((g) => g.code === 'floor.platform.subfloor.sf');
  const joistCount = result.measuredGroups.find((g) => g.code === 'floor.platform.joists.count');
  const joistLf = result.measuredGroups.find((g) => g.code === 'floor.platform.joists.lf');
  const rim = result.measuredGroups.find((g) => g.code === 'floor.platform.rim_board.lf');

  assert.ok(subfloor && joistCount && joistLf && rim);
  assert.ok(Math.abs(subfloor.quantity - 168) < 1e-6);
  assert.equal(joistCount.quantity, 12);
  assert.ok(Math.abs(joistLf.quantity - 144) < 1e-6);
  assert.ok(Math.abs(rim.quantity - 52) < 1e-6);
});

function makeExterior10x10Baseline(): FloorplanState {
  const base = createBlankProject();
  const t = 6.5 / 12;
  const ext = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
  const cl = convertPolygonToCenterlineNodes(ext, t, 'exterior_face');
  const nodes = cl.map((p, i) => ({ id: `b10_${i + 1}`, x: p.x, y: p.y }));
  const walls = [
    { id: 'w10_1', startNodeId: 'b10_1', endNodeId: 'b10_2', thickness: t, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_2', startNodeId: 'b10_2', endNodeId: 'b10_3', thickness: t, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_3', startNodeId: 'b10_3', endNodeId: 'b10_4', thickness: t, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_4', startNodeId: 'b10_4', endNodeId: 'b10_1', thickness: t, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, finishExterior: 'vinyl_siding' as const, insulationType: 'mineral_wool_batt_r22' },
  ];
  return {
    ...base,
    nodes,
    walls,
    rooms: detectRoomFaces(nodes, walls, [], 9),
  };
}

test('FLR-04C Test A: 10x10 exterior-traced baseline separates exact 360.00 SF exterior, 340.50 SF cavity, and 321.00 SF interior drywall', () => {
  const state = makeExterior10x10Baseline();
  const result = measureFloor('floor-10x10', state);
  validateContributionSet(result.rows);

  const byCode = (code: string) => result.measuredGroups.find((g) => g.code === code);
  assert.ok(Math.abs((byCode('floor.platform.subfloor.sf')?.quantity ?? 0) - 100) < 1e-6);
  assert.equal(byCode('floor.platform.joists.count')?.quantity, 9);
  assert.ok(Math.abs((byCode('floor.platform.joists.lf')?.quantity ?? 0) - 90) < 1e-6);
  assert.ok(Math.abs((byCode('floor.platform.rim_board.lf')?.quantity ?? 0) - 40) < 1e-6);
  assert.equal(byCode('floor.wall.studs.count')?.quantity, 40);
  assert.ok(Math.abs((byCode('floor.wall.plates.lf')?.quantity ?? 0) - 113.5) < 1e-6);

  // True physical face separation:
  assert.ok(Math.abs((byCode('floor.wall.exterior.sheathing.sf')?.quantity ?? 0) - 360) < 1e-6);
  assert.ok(Math.abs((byCode('floor.wall.exterior.housewrap.sf')?.quantity ?? 0) - 360) < 1e-6);
  assert.ok(Math.abs((byCode('floor.wall.cladding.vinyl_siding.sf')?.quantity ?? 0) - 360) < 1e-6);
  assert.ok(Math.abs((byCode('floor.wall.insulation.mineral_wool_batt_r22.sf')?.quantity ?? 0) - 340.5) < 1e-6);
  assert.ok(Math.abs((byCode('floor.wall.drywall.12.sf')?.quantity ?? 0) - 321) < 1e-2);
});

test('FLR-04C Test B: 6-wall concave L-shape preserves exact mitered exterior face area (70 LF x 9ft = 630 SF) across reflex corner', () => {
  const base = createBlankProject();
  const t = 6.5 / 12;
  // 20' x 15' with 10' x 5' notch -> exterior perimeter = 20+10+10+5+10+15 = 70 LF, footprint = 250 SF
  const extL = [
    { x: 0, y: 0 },
    { x: 20, y: 0 },
    { x: 20, y: 10 },
    { x: 10, y: 10 },
    { x: 10, y: 15 },
    { x: 0, y: 15 },
  ];
  const cl = convertPolygonToCenterlineNodes(extL, t, 'exterior_face');
  const nodes = cl.map((p, i) => ({ id: `l${i + 1}`, x: p.x, y: p.y }));
  const walls = nodes.map((n, i) => ({
    id: `lw${i + 1}`,
    startNodeId: n.id,
    endNodeId: nodes[(i + 1) % nodes.length].id,
    thickness: t,
    height: 9,
    wallType: 'exterior_2x6' as const,
    customStudSpacing: 16 as const,
    finishExterior: 'vinyl_siding' as const,
    insulationType: 'mineral_wool_batt_r22',
  }));
  const state: FloorplanState = {
    ...base,
    nodes,
    walls,
    rooms: detectRoomFaces(nodes, walls, [], 9),
  };

  const result = measureFloor('floor-lshape', state);
  validateContributionSet(result.rows);
  assert.ok(Math.abs(result.shell.grossFootprintAreaSf - 250) < 1e-4);
  assert.ok(Math.abs(result.shell.exteriorPerimeterLf - 70) < 1e-4);
  const sheathing = result.measuredGroups.find((g) => g.code === 'floor.wall.exterior.sheathing.sf');
  assert.ok(sheathing);
  assert.ok(Math.abs(sheathing.quantity - 630) < 1e-3);
});

test('FLR-04C Test C: Selection scope filter includes marquee corner studs (40 EA), isolates single wall, and computes unit-safe category subtotals', () => {
  const state = makeExterior10x10Baseline();
  const full = measureFloor('floor-scope', state);

  // Single wall selection: strictly 1 wall's quantities, zero platform
  const singleWallScope = filterFloorMeasurementResult(full, {
    kind: 'selection',
    label: '1 Wall',
    selectedWallIds: ['w10_1'],
    selectedRoomIds: [],
    selectedNodeIds: [],
    selectedElementIds: ['w10_1'],
    owningShellIds: [],
    includeOwningShellPlatform: false,
  });
  assert.equal(singleWallScope.measuredGroups.some((g) => g.code.startsWith('floor.platform.')), false);
  assert.ok(Math.abs((singleWallScope.measuredGroups.find((g) => g.code === 'floor.wall.exterior.sheathing.sf')?.quantity ?? 0) - 90) < 1e-6);

  // Marquee selection of all 4 walls + room (even without explicit node IDs): automatically attributes all 4 corner nodes -> 40 EA studs!
  const marqueeScope = filterFloorMeasurementResult(full, {
    kind: 'selection',
    label: full.shell.label,
    selectedWallIds: ['w10_1', 'w10_2', 'w10_3', 'w10_4'],
    selectedRoomIds: state.rooms.map((r) => r.id),
    selectedNodeIds: [],
    selectedElementIds: ['w10_1', 'w10_2', 'w10_3', 'w10_4', ...state.rooms.map((r) => r.id)],
    owningShellIds: [full.shell.id],
    includeOwningShellPlatform: true,
  });
  assert.equal(marqueeScope.measuredGroups.find((g) => g.code === 'floor.wall.studs.count')?.quantity, 40);
  assert.ok(Math.abs((marqueeScope.measuredGroups.find((g) => g.code === 'floor.platform.subfloor.sf')?.quantity ?? 0) - 100) < 1e-6);

  // Unit-safe category subtotals never mix EA + LF
  const multi = makeTwoIndependentShells();
  multi.floorPlatformAssemblies = [
    {
      id: 'shell:a1',
      anchorNodeIds: ['a1', 'a2', 'a3', 'a4'],
      platform: { system: '2x12_spf', subfloor: 'osb_34_tg', joistSpacingInches: 16, rimBoard: true },
    },
  ];
  const multiRes = measureFloor('floor-subtotals', multi);
  const joistGroups = multiRes.measuredGroups.filter((g) => g.categoryId === 'floor_joists');
  const subtotals = aggregateCategorySubtotals(joistGroups);
  assert.equal(subtotals.length, 2);
  assert.deepEqual(subtotals[0], { unit: 'EA', total: 28 }); // 16 + 12
  assert.equal(subtotals[1].unit, 'LF');
  assert.ok(Math.abs(subtotals[1].total - 384) < 1e-6); // 240 + 144
});

test('FLR-04C Test D: Decoupled assembly naming persists across interior partition splits and rooms default neutrally without Living Room guessing', () => {
  const state = makeExterior10x10Baseline();
  // Undivided shell: neutral structural assembly label + neutral Space 1 (no Living Room!)
  assert.equal(state.rooms[0].name, 'Space 1');
  const res1 = measureFloor('floor-naming', state);
  assert.equal(res1.shell.label, 'Floor Assembly 1');

  // Rename assembly to "Main House"
  state.floorPlatformAssemblies = [
    {
      id: res1.shell.id,
      name: 'Main House',
      anchorNodeIds: res1.shell.nodeIds,
      platform: { system: '2x12_spf', subfloor: 'osb_34_tg', joistSpacingInches: 16, rimBoard: true },
    },
  ];

  // Subdivide with an interior 2x4 partition
  const n1 = state.nodes.find((n) => n.id === 'b10_1')!;
  const n3 = state.nodes.find((n) => n.id === 'b10_3')!;
  const t = 6.5 / 12;
  state.nodes.push({ id: 'm1', x: 5, y: n1.y }, { id: 'm2', x: 5, y: n3.y });
  state.walls = [
    ...state.walls.filter((w) => w.id !== 'w10_1' && w.id !== 'w10_3'),
    { id: 'w10_1a', startNodeId: 'b10_1', endNodeId: 'm1', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_1b', startNodeId: 'm1', endNodeId: 'b10_2', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_3a', startNodeId: 'b10_3', endNodeId: 'm2', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_3b', startNodeId: 'm2', endNodeId: 'b10_4', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w_int_div', startNodeId: 'm1', endNodeId: 'm2', thickness: 4.5 / 12, height: 9, wallType: 'interior_2x4', customStudSpacing: 16, finishExterior: 'none', insulationType: 'none' },
  ];
  state.rooms = detectRoomFaces(state.nodes, state.walls, state.rooms, 9);

  assert.equal(state.rooms.length, 2);
  assert.ok(state.rooms.every((r) => /^Room \d+$/.test(r.name)));
  const res2 = measureFloor('floor-naming', state);
  assert.equal(res2.shells.length, 1);
  assert.equal(res2.shell.label, 'Main House');
});

test('FLR-05 Test A: 10x10x9 exterior baseline emits exact room finishes (79.51 SF flooring/ceiling, 321 SF wall paint, 35.67 LF baseboard) and opt-in board-tied resilient channel (71.33 LF @ 16" / 53.50 LF @ 24")', () => {
  const state = makeExterior10x10Baseline();
  assert.equal(state.rooms[0].includeResilientChannel, false);

  const resDefault = measureFloor('floor-flr05-a', state);
  validateContributionSet(resDefault.rows);
  const byCode = (res: typeof resDefault, code: string) => res.measuredGroups.find((g) => g.code === code);

  assert.ok(Math.abs((byCode(resDefault, 'floor.finish.flooring.hardwood.sf')?.quantity ?? 0) - 79.51) < 0.02);
  assert.ok(Math.abs((byCode(resDefault, 'floor.ceiling.drywall.12.sf')?.quantity ?? 0) - 79.51) < 0.02);
  assert.equal(byCode(resDefault, 'floor.ceiling.resilient_channel.lf'), undefined);
  assert.ok(Math.abs((byCode(resDefault, 'floor.wall.drywall.12.sf')?.quantity ?? 0) - 321) < 0.02);
  assert.ok(Math.abs((byCode(resDefault, 'floor.finish.paint.walls.sf')?.quantity ?? 0) - 321) < 0.02);
  assert.ok(Math.abs((byCode(resDefault, 'floor.finish.paint.ceiling.sf')?.quantity ?? 0) - 79.51) < 0.02);
  assert.ok(Math.abs((byCode(resDefault, 'floor.trim.baseboard.lf')?.quantity ?? 0) - 35.67) < 0.02);

  // Paint & Coatings header subtotal = 321.00 + 79.51 = 400.51 SF
  const paintGroups = resDefault.measuredGroups.filter((g) => g.categoryId === 'paint_coatings');
  const paintSub = aggregateCategorySubtotals(paintGroups);
  assert.equal(paintSub.length, 1);
  assert.equal(paintSub[0].unit, 'SF');
  assert.ok(Math.abs(paintSub[0].total - 400.51) < 0.02);

  // Opt-in Resilient Channel with 1/2" ceiling board -> 16" O.C. -> 8 runs × 8.9167' = 71.33 LF
  state.rooms[0].includeResilientChannel = true;
  state.rooms[0].ceilingDrywallType = 'drywall_12';
  const resRc16 = measureFloor('floor-flr05-rc16', state);
  validateContributionSet(resRc16.rows);
  const rc16 = byCode(resRc16, 'floor.ceiling.resilient_channel.lf');
  assert.ok(rc16);
  assert.match(rc16.specification, /16" O\.C\./);
  assert.ok(Math.abs(rc16.quantity - 71.33) < 0.02);

  // Switching ceiling board to 5/8" Type X -> 24" O.C. -> 6 runs × 8.9167' = 53.50 LF
  state.rooms[0].ceilingDrywallType = 'drywall_58';
  const resRc24 = measureFloor('floor-flr05-rc24', state);
  validateContributionSet(resRc24.rows);
  const rc24 = byCode(resRc24, 'floor.ceiling.resilient_channel.lf');
  assert.ok(rc24);
  assert.match(rc24.specification, /24" O\.C\./);
  assert.ok(Math.abs(rc24.quantity - 53.5) < 0.02);
});

test('FLR-05 Test B: Subdivided 2-room shell with 32" passage door, window, and wet-room Greenboard deducts door on both sides, preserves 1:1 drywall/paint parity, and scopes single-room drywall', () => {
  const state = makeExterior10x10Baseline();
  const n1 = state.nodes.find((n) => n.id === 'b10_1')!;
  const n3 = state.nodes.find((n) => n.id === 'b10_3')!;
  const t = 6.5 / 12;
  state.nodes.push({ id: 'm1', x: 5, y: n1.y }, { id: 'm2', x: 5, y: n3.y });
  state.walls = [
    ...state.walls.filter((w) => w.id !== 'w10_1' && w.id !== 'w10_3'),
    { id: 'w10_1a', startNodeId: 'b10_1', endNodeId: 'm1', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_1b', startNodeId: 'm1', endNodeId: 'b10_2', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_3a', startNodeId: 'b10_3', endNodeId: 'm2', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_3b', startNodeId: 'm2', endNodeId: 'b10_4', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w_int_div', startNodeId: 'm1', endNodeId: 'm2', thickness: 4.5 / 12, height: 9, wallType: 'interior_2x4', customStudSpacing: 16, finishExterior: 'none', insulationType: 'none' },
  ];
  state.rooms = detectRoomFaces(state.nodes, state.walls, [], 9);
  assert.equal(state.rooms.length, 2);
  // Make Room 2 a wet room with Greenboard
  state.rooms[1].wallDrywallType = 'drywall_greenboard_12';

  // Baseline baseboard before apertures
  const resNoOpen = measureFloor('floor-flr05-b0', state);
  const baseNoOpen = resNoOpen.measuredGroups.find((g) => g.code === 'floor.trim.baseboard.lf')!.quantity;

  // Add 32" (2.6667') passage door on shared interior partition + 36"x48" window on exterior wall
  state.apertures = [
    { id: 'door1', wallId: 'w_int_div', offset: 3, width: 32 / 12, height: 80 / 12, type: 'door_passage' },
    { id: 'win1', wallId: 'w10_1a', offset: 1, width: 3, height: 4, sillHeight: 3, type: 'window_standard' },
  ];

  const res = measureFloor('floor-flr05-b1', state);
  validateContributionSet(res.rows);

  // Door deducted on BOTH sides of shared partition (2 × 32/12 = 5.3333 LF); window NOT deducted from baseboard
  const baseWithOpen = res.measuredGroups.find((g) => g.code === 'floor.trim.baseboard.lf')!.quantity;
  assert.ok(Math.abs((baseNoOpen - baseWithOpen) - (64 / 12)) < 1e-4);

  // Drywall total (Standard + Greenboard) equals Wall Paint total 1:1 (zero double-counting)
  const stdDrywall = res.measuredGroups.find((g) => g.code === 'floor.wall.drywall.12.sf')?.quantity ?? 0;
  const greenDrywall = res.measuredGroups.find((g) => g.code === 'floor.wall.drywall.greenboard_12.sf')?.quantity ?? 0;
  const wallPaint = res.measuredGroups.find((g) => g.code === 'floor.finish.paint.walls.sf')?.quantity ?? 0;
  assert.ok(stdDrywall > 0 && greenDrywall > 0);
  assert.ok(Math.abs((stdDrywall + greenDrywall) - wallPaint) < 1e-6);

  // Selecting Room 2 alone surfaces Room 2's Greenboard wall drywall via roomId provenance
  const room2Scope = filterFloorMeasurementResult(res, {
    kind: 'selection',
    label: state.rooms[1].name,
    selectedWallIds: [],
    selectedRoomIds: [state.rooms[1].id],
    selectedNodeIds: [],
    selectedElementIds: [state.rooms[1].id],
    owningShellIds: [res.shell.id],
    includeOwningShellPlatform: true,
  });
  const scopedGreen = room2Scope.measuredGroups.find((g) => g.code === 'floor.wall.drywall.greenboard_12.sf');
  assert.ok(scopedGreen);
  assert.ok(Math.abs(scopedGreen.quantity - greenDrywall) < 1e-6);
  assert.equal(room2Scope.measuredGroups.find((g) => g.code === 'floor.wall.drywall.12.sf'), undefined);
});

test('FLR-05 Test C: Mixed flooring and Vaulted (1.18x) ceiling across two independent assemblies roll up and filter cleanly by scope', () => {
  const state = makeTwoIndependentShells();
  assert.equal(state.rooms.length, 2);
  state.rooms[0].floorFinish = 'hardwood';
  state.rooms[0].ceilingType = 'flat';
  state.rooms[1].floorFinish = 'porcelain_tile';
  state.rooms[1].ceilingType = 'vaulted';

  const full = measureFloor('floor-flr05-c', state);
  validateContributionSet(full.rows);

  const hw = full.measuredGroups.find((g) => g.code === 'floor.finish.flooring.hardwood.sf');
  const tile = full.measuredGroups.find((g) => g.code === 'floor.finish.flooring.porcelain_tile.sf');
  assert.ok(hw && tile);

  // Assembly 2 scope isolates Porcelain Tile and Vaulted 1.18× ceiling area
  const shell2 = full.shells[1];
  const asm2 = filterFloorMeasurementResult(full, { kind: 'assembly', shellId: shell2.id });
  assert.equal(asm2.measuredGroups.find((g) => g.code === 'floor.finish.flooring.hardwood.sf'), undefined);
  const asm2Tile = asm2.measuredGroups.find((g) => g.code === 'floor.finish.flooring.porcelain_tile.sf')!;
  const asm2Ceiling = asm2.measuredGroups.find((g) => g.code === 'floor.ceiling.drywall.12.sf')!;
  assert.ok(Math.abs(asm2Ceiling.quantity - asm2Tile.quantity * 1.18) < 1e-4);
});

test('FLR-05B Test A: T-junction interior partition framing deduction on 10x10 box yields exact 26.75 LF plates, 6 field studs, and 80.25 SF acoustic cavity', () => {
  const state = makeExterior10x10Baseline();
  const n1 = state.nodes.find((n) => n.id === 'b10_1')!;
  const n3 = state.nodes.find((n) => n.id === 'b10_3')!;
  const t = 6.5 / 12;
  state.nodes.push({ id: 'm1', x: 5, y: n1.y }, { id: 'm2', x: 5, y: n3.y });
  state.walls = [
    ...state.walls.filter((w) => w.id !== 'w10_1' && w.id !== 'w10_3'),
    { id: 'w10_1a', startNodeId: 'b10_1', endNodeId: 'm1', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_1b', startNodeId: 'm1', endNodeId: 'b10_2', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_3a', startNodeId: 'b10_3', endNodeId: 'm2', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_3b', startNodeId: 'm2', endNodeId: 'b10_4', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w_part', startNodeId: 'm1', endNodeId: 'm2', thickness: 4.5 / 12, height: 9, wallType: 'interior_2x4', customStudSpacing: 16, finishExterior: 'none', insulationType: 'sound_batt' },
  ];
  state.rooms = detectRoomFaces(state.nodes, state.walls, [], 9);

  const nodeMap = new Map(state.nodes.map((n) => [n.id, n]));
  const partWall = state.walls.find((w) => w.id === 'w_part')!;
  const extWall = state.walls.find((w) => w.id === 'w10_2')!;

  const partSetbacks = computePartitionEndpointSetbacks(partWall, state.walls, nodeMap, false);
  assert.ok(Math.abs(partSetbacks.startSetback - 3.25 / 12) < 1e-6);
  assert.ok(Math.abs(partSetbacks.endSetback - 3.25 / 12) < 1e-6);

  const extSetbacks = computePartitionEndpointSetbacks(extWall, state.walls, nodeMap, true);
  assert.deepEqual(extSetbacks, { startSetback: 0, endSetback: 0 });

  const res = measureFloor('floor-flr05b-a', state);
  validateContributionSet(res.rows);

  const intPlates = res.measuredGroups.find(
    (g) => g.family === '04_interior_wall_framing' && g.code === 'floor.wall.plates.lf'
  );
  const intStuds = res.measuredGroups.find(
    (g) => g.family === '04_interior_wall_framing' && g.code === 'floor.wall.studs.count'
  );
  const acoustic = res.measuredGroups.find((g) => g.code === 'floor.wall.insulation.acoustic.sf');

  assert.ok(intPlates && intStuds && acoustic);
  // Clear framing length = 9.458333 - 6.5/12 = 8.916667' -> 3 * 8.916667 = 26.75 LF
  assert.ok(Math.abs(intPlates.quantity - 26.75) < 1e-4);
  // Field studs = ceil(8.916667 / (16/12)) - 1 = 7 - 1 = 6 EA
  assert.equal(intStuds.quantity, 6);
  // Clear acoustic cavity = 8.916667 * 9' = 80.25 SF
  assert.ok(Math.abs(acoustic.quantity - 80.25) < 1e-4);
});

test('FLR-05B Test B: Secondary 4.5" partition meeting a 4.5" interior partition and 6.5" exterior wall deducts 2.25" and 3.25" respectively', () => {
  const state = makeExterior10x10Baseline();
  const n1 = state.nodes.find((n) => n.id === 'b10_1')!;
  const n2 = state.nodes.find((n) => n.id === 'b10_2')!;
  const n3 = state.nodes.find((n) => n.id === 'b10_3')!;
  const t = 6.5 / 12;
  state.nodes.push(
    { id: 'mTop', x: 5, y: n1.y },
    { id: 'mBot', x: 5, y: n3.y },
    { id: 'mMid', x: 5, y: 5 },
    { id: 'mRight', x: n2.x, y: 5 }
  );
  state.walls = [
    ...state.walls.filter((w) => w.id !== 'w10_1' && w.id !== 'w10_2' && w.id !== 'w10_3'),
    { id: 'w10_1a', startNodeId: 'b10_1', endNodeId: 'mTop', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_1b', startNodeId: 'mTop', endNodeId: 'b10_2', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_2a', startNodeId: 'b10_2', endNodeId: 'mRight', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_2b', startNodeId: 'mRight', endNodeId: 'b10_3', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_3a', startNodeId: 'b10_3', endNodeId: 'mBot', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_3b', startNodeId: 'mBot', endNodeId: 'b10_4', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'p_v1', startNodeId: 'mTop', endNodeId: 'mMid', thickness: 4.5 / 12, height: 9, wallType: 'interior_2x4', customStudSpacing: 16, finishExterior: 'none', insulationType: 'none' },
    { id: 'p_v2', startNodeId: 'mMid', endNodeId: 'mBot', thickness: 4.5 / 12, height: 9, wallType: 'interior_2x4', customStudSpacing: 16, finishExterior: 'none', insulationType: 'none' },
    { id: 'p_h', startNodeId: 'mMid', endNodeId: 'mRight', thickness: 4.5 / 12, height: 9, wallType: 'interior_2x4', customStudSpacing: 16, finishExterior: 'none', insulationType: 'none' },
  ];

  const nodeMap = new Map(state.nodes.map((n) => [n.id, n]));
  const pH = state.walls.find((w) => w.id === 'p_h')!;
  const sb = computePartitionEndpointSetbacks(pH, state.walls, nodeMap, false);
  assert.ok(Math.abs(sb.startSetback - 2.25 / 12) < 1e-6);
  assert.ok(Math.abs(sb.endSetback - 3.25 / 12) < 1e-6);
});

test('FLR-05B Test C: Collinear exterior wall run selection walks split facades and auto-heal merges walls while preserving hosted window world position', () => {
  const state = makeExterior10x10Baseline();
  const n1 = state.nodes.find((n) => n.id === 'b10_1')!;
  const n3 = state.nodes.find((n) => n.id === 'b10_3')!;
  const t = 6.5 / 12;
  state.nodes.push({ id: 'm1', x: 5, y: n1.y }, { id: 'm2', x: 5, y: n3.y });
  state.walls = [
    ...state.walls.filter((w) => w.id !== 'w10_1' && w.id !== 'w10_3'),
    { id: 'w10_1a', startNodeId: 'b10_1', endNodeId: 'm1', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_1b', startNodeId: 'm1', endNodeId: 'b10_2', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_3a', startNodeId: 'b10_3', endNodeId: 'm2', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_3b', startNodeId: 'm2', endNodeId: 'b10_4', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w_part', startNodeId: 'm1', endNodeId: 'm2', thickness: 4.5 / 12, height: 9, wallType: 'interior_2x4', customStudSpacing: 16, finishExterior: 'none', insulationType: 'none' },
  ];
  state.rooms = detectRoomFaces(state.nodes, state.walls, [], 9);

  // Place a 3' window on the right half (w10_1b) at offset 1.0' from m1
  state.apertures = [
    { id: 'win_right', wallId: 'w10_1b', offset: 1.0, width: 3, height: 4, sillHeight: 3, type: 'window_standard' },
  ];

  // Record exact world coordinates of the window before healing
  const preNodeMap = new Map(state.nodes.map((n) => [n.id, n]));
  const preWinGeom = getApertureGeometry(state.apertures[0], state.walls.find((w) => w.id === 'w10_1b')!, preNodeMap)!;

  // Part D1: Clicking either half of the split top exterior wall selects both collinear segments
  const run = getCollinearExteriorWallRun('w10_1a', state.walls, state.nodes, state.rooms);
  assert.deepEqual(run.sort(), ['w10_1a', 'w10_1b']);

  // Part D2: Delete w_part and auto-heal m1 & m2
  const remainingWalls = state.walls.filter((w) => w.id !== 'w_part');
  const healed = healCollinearWallsAtNodes(state.nodes, remainingWalls, state.apertures, ['m1', 'm2']);
  assert.equal(healed.walls.length, 4);
  assert.equal(healed.nodes.length, 4);
  assert.equal(healed.apertures.length, 1);

  const postNodeMap = new Map(healed.nodes.map((n) => [n.id, n]));
  const healedHostWall = healed.walls.find((w) => w.id === healed.apertures[0].wallId)!;
  assert.ok(healedHostWall);
  const postWinGeom = getApertureGeometry(healed.apertures[0], healedHostWall, postNodeMap)!;

  // Window remains locked at its exact world coordinates after auto-heal
  assert.ok(Math.abs(postWinGeom.start.x - preWinGeom.start.x) < 1e-6);
  assert.ok(Math.abs(postWinGeom.start.y - preWinGeom.start.y) < 1e-6);
  assert.ok(Math.abs(postWinGeom.end.x - preWinGeom.end.x) < 1e-6);
  assert.ok(Math.abs(postWinGeom.end.y - preWinGeom.end.y) < 1e-6);
});

test('FLR-05C Test A: Stepped room with near-collinear split node produces zero miter spike and accurate ~36 LF net baseboard (never 976 LF)', () => {
  // Reproduces a ~14.33' x 3.83' room with a 0.01' (0.08 deg) near-collinear inline split node
  // and mixed 6.5" exterior vs 4.5" interior wall thickness that previously spiked getNetInteriorPolygon by ~940 LF.
  const pts = [
    { x: 0, y: 0 },
    { x: 7.0, y: 0.01 }, // slight 0.08 deg drift at inline split node
    { x: 14.33, y: 0 },
    { x: 14.33, y: 3.83 },
    { x: 0, y: 3.83 },
  ];
  const thicknesses = [6.5 / 12, 4.5 / 12, 6.5 / 12, 4.5 / 12, 6.5 / 12];
  const netPoly = getNetInteriorPolygon(pts, thicknesses);
  const netPerim = calculatePolygonPerimeter(netPoly);
  // Expected net perimeter is ~34.4 LF (strictly between 30 and 40 LF — zero 900+ LF miter spike!)
  assert.ok(netPerim > 30 && netPerim < 40, `Expected ~34-36 LF perimeter, got ${netPerim}`);
});

test('FLR-05C Test B: Explicit spray foam depth (R-22 @ 3.5", R-31 @ 5.5", custom 4.0") computes exact BF with informational flag preserved', () => {
  const state = makeExterior10x10Baseline();
  state.walls.forEach((w) => {
    w.insulationType = 'closed_cell_foam_wall_r22';
    w.insulationDepthInches = undefined; // default R-22 -> 3.5"
  });
  state.rooms[0].floorInsulationType = 'closed_cell_foam_floor_r31';
  state.rooms[0].floorInsulationDepthInches = undefined; // default R-31 -> 5.5"

  const resDefault = measureFloor('floor-foam-default', state);
  validateContributionSet(resDefault.rows);
  const wallBf35 = resDefault.informationalGroups.find(
    (g) => g.code === 'floor.wall.insulation.closed_cell_foam_wall_r22.bf'
  );
  const floorBf55 = resDefault.informationalGroups.find(
    (g) => g.code === 'floor.platform.insulation.closed_cell_foam_floor_r31.bf'
  );
  assert.ok(wallBf35 && floorBf55);
  assert.equal(wallBf35.informational, true);
  assert.equal(floorBf55.informational, true);
  assert.match(wallBf35.specification, /3\.50"/);
  assert.match(floorBf55.specification, /5\.50"/);
  assert.ok(Math.abs(wallBf35.quantity - 340.5 * 3.5) < 0.05);
  assert.ok(Math.abs(floorBf55.quantity - 79.5069 * 5.5) < 0.1);

  // Explicit user depth override: 4.0" on walls
  state.walls.forEach((w) => {
    w.insulationDepthInches = 4;
  });
  const resCustom = measureFloor('floor-foam-custom', state);
  const wallBf40 = resCustom.informationalGroups.find(
    (g) => g.code === 'floor.wall.insulation.closed_cell_foam_wall_r22.bf'
  );
  assert.ok(wallBf40);
  assert.match(wallBf40.specification, /4\.00"/);
  assert.ok(Math.abs(wallBf40.quantity - 340.5 * 4.0) < 0.05);
});

test('FLR-05C Test C: Every registered floor category maps to a valid Master Trade', () => {
  const validTrades = new Set(FLOOR_MASTER_TRADES.map((t) => t.id));
  for (const cat of FLOOR_CATEGORY_REGISTRY) {
    assert.ok(validTrades.has(cat.masterTradeId), `Invalid masterTradeId ${cat.masterTradeId} on ${cat.id}`);
  }
});

test('FLR-06 Test A: Fixture F01 36"x48" window emits 1 EA / 12.00 SF, 14.00 LF interior casing, 14.00 LF exterior trim, and 6.50 LF 2-Ply 2x8 header', () => {
  const state = makeClosed20x15ExteriorShell();
  state.apertures = [
    { id: 'f01_win', wallId: 'pw1', offset: 6, width: 3.0, height: 4.0, sillHeight: 3.0, type: 'window_standard' },
  ];
  const res = measureFloor('floor-flr06-f01', state);
  validateContributionSet(res.rows);

  const winCount = res.measuredGroups.find((g) => g.code === 'floor.opening.window.count');
  const winArea = res.measuredGroups.find((g) => g.code === 'floor.opening.window.area.sf');
  const winCasing = res.measuredGroups.find((g) => g.code === 'floor.trim.casing.window.lf');
  const extTrim = res.measuredGroups.find((g) => g.code === 'floor.opening.exterior_trim.fin.lf');
  const header2x8 = res.measuredGroups.find((g) => g.code === 'floor.structural.header.2x8.lf');

  assert.ok(winCount && winArea && winCasing && extTrim && header2x8);
  assert.equal(winCount.quantity, 1);
  assert.equal(winCount.categoryId, 'window_schedule');
  assert.ok(Math.abs(winArea.quantity - 12.0) < 1e-6);
  assert.ok(Math.abs(winCasing.quantity - 14.0) < 1e-6);
  assert.ok(Math.abs(extTrim.quantity - 14.0) < 1e-6);
  // Default 2-Ply 2x8 SPF: 2 × (3.0' + 0.25' bearing) = 6.50 LF
  assert.ok(Math.abs(header2x8.quantity - 6.5) < 1e-6);
  assert.equal(header2x8.categoryId, 'structural_headers_beams');
});

test('FLR-06 Test B: Header ply math (2-Ply 2x8, 2-Ply/3-Ply LVL, Span Only) and interior vs exterior opening rules on subdivided 10x10 box', () => {
  const state = makeExterior10x10Baseline();
  const n1 = state.nodes.find((n) => n.id === 'b10_1')!;
  const n3 = state.nodes.find((n) => n.id === 'b10_3')!;
  const t = 6.5 / 12;
  state.nodes.push({ id: 'm1', x: 5, y: n1.y }, { id: 'm2', x: 5, y: n3.y });
  state.walls = [
    ...state.walls.filter((w) => w.id !== 'w10_1' && w.id !== 'w10_3'),
    { id: 'w10_1a', startNodeId: 'b10_1', endNodeId: 'm1', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_1b', startNodeId: 'm1', endNodeId: 'b10_2', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_3a', startNodeId: 'b10_3', endNodeId: 'm2', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_3b', startNodeId: 'm2', endNodeId: 'b10_4', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w_int', startNodeId: 'm1', endNodeId: 'm2', thickness: 4.5 / 12, height: 9, wallType: 'interior_2x4', customStudSpacing: 16, finishExterior: 'none', insulationType: 'none' },
  ];
  state.rooms = detectRoomFaces(state.nodes, state.walls, [], 9);

  state.apertures = [
    // 32"x80" interior passage door on non-bearing 2x4 partition -> 0 header, 0 ext trim, 32.00 LF interior casing
    { id: 'ap_int_door', wallId: 'w_int', offset: 3, width: 32 / 12, height: 80 / 12, type: 'door_passage' },
    // 36"x80" exterior door on exterior wall (default 2-Ply 2x8) -> 6.50 LF header, 16.3333 LF ext trim, 16.3333 LF int casing
    { id: 'ap_ext_door', wallId: 'w10_2', offset: 2, width: 3.0, height: 80 / 12, type: 'door_exterior', exteriorTrim: 'brickmold' },
    // 36"x48" window on exterior wall @ Span Only -> 3.25 LF span_only header, 14.00 LF ext trim, 14.00 LF int casing
    { id: 'ap_win', wallId: 'w10_4', offset: 2, width: 3.0, height: 4.0, sillHeight: 3.0, type: 'window_standard', headerSpec: 'span_only' },
  ];

  const res = measureFloor('floor-flr06-sub', state);
  validateContributionSet(res.rows);

  // Verify interior passage door emits ZERO header and ZERO exterior trim
  const intDoorRows = res.rows.filter((r) => r.elementId === 'ap_int_door');
  assert.equal(intDoorRows.filter((r) => r.family === '05_opening_headers').length, 0);
  assert.equal(intDoorRows.filter((r) => r.family === '19_exterior_opening_trim').length, 0);
  const intDoorCasing = intDoorRows.find((r) => r.code === 'floor.trim.casing.door.lf');
  assert.ok(intDoorCasing && intDoorCasing.status === 'measured');
  // 2 sides × (2 × 80/12 + 32/12) = 2 × 16.0 = 32.00 LF
  assert.ok(Math.abs(intDoorCasing.quantity - 32.0) < 1e-6);

  // Exterior door @ default 2-Ply 2x8 -> 6.50 LF
  const extHeader = res.measuredGroups.find((g) => g.code === 'floor.structural.header.2x8.lf');
  assert.ok(extHeader);
  assert.ok(Math.abs(extHeader.quantity - 6.5) < 1e-6);

  // Window @ Span Only -> 3.25 LF
  const spanOnlyHeader = res.measuredGroups.find((g) => g.code === 'floor.structural.header.span_only.lf');
  assert.ok(spanOnlyHeader);
  assert.ok(Math.abs(spanOnlyHeader.quantity - 3.25) < 1e-6);

  // Exterior brickmold on exterior door: 2 × 80/12 + 3 = 16.3333 LF
  const brickmold = res.measuredGroups.find((g) => g.code === 'floor.opening.exterior_trim.brickmold.lf');
  assert.ok(brickmold);
  assert.ok(Math.abs(brickmold.quantity - (2 * (80 / 12) + 3.0)) < 1e-6);

  // Total door casing: 32.00 (int) + 16.3333 (ext) = 48.3333 LF
  const totalDoorCasing = res.measuredGroups.find((g) => g.code === 'floor.trim.casing.door.lf');
  assert.ok(totalDoorCasing);
  assert.ok(Math.abs(totalDoorCasing.quantity - (32.0 + 2 * (80 / 12) + 3.0)) < 1e-6);

  // Hardware sets: 1 Interior Passage + 1 Exterior Entry Lockset
  const hwGroups = res.measuredGroups.filter((g) => g.code === 'floor.opening.hardware.count');
  assert.equal(hwGroups.length, 2);

  // Scope filtering: single-opening selection returns strictly that opening
  const onlyIntDoor = filterFloorMeasurementResult(res, {
    kind: 'selection',
    label: 'Passage Door 32" × 80"',
    selectedWallIds: [],
    selectedRoomIds: [],
    selectedNodeIds: [],
    selectedElementIds: ['ap_int_door'],
    owningShellIds: [],
    includeOwningShellPlatform: false,
  });
  assert.ok(onlyIntDoor.rows.every((r) => r.elementId === 'ap_int_door'));
  assert.equal(onlyIntDoor.measuredGroups.find((g) => g.code === 'floor.opening.window.count'), undefined);

  // Scope filtering: single-wall selection (w10_2) includes its hosted exterior door
  const onlyExtWall = filterFloorMeasurementResult(res, {
    kind: 'selection',
    label: '1 Wall',
    selectedWallIds: ['w10_2'],
    selectedRoomIds: [],
    selectedNodeIds: [],
    selectedElementIds: ['w10_2'],
    owningShellIds: [],
    includeOwningShellPlatform: false,
  });
  assert.ok(onlyExtWall.measuredGroups.find((g) => g.code === 'floor.structural.header.2x8.lf'));
  assert.equal(onlyExtWall.measuredGroups.find((g) => g.code === 'floor.opening.window.count'), undefined);
});

test('FLR-06 Test C: Zero 6.0 SF window billing floor, Garage Bay 2-Ply/3-Ply LVL headers & Cased Opening zero-hardware rule', () => {
  const state = makeClosed20x15ExteriorShell();
  state.apertures = [
    // Small 18"x24" window -> exact 3.00 SF (strictly never 6.00 SF)
    { id: 'win_small', wallId: 'pw1', offset: 1, width: 1.5, height: 2.0, sillHeight: 5.0, type: 'window_standard' },
    // 9'x8' Garage Bay @ 2-Ply LVL -> 18.50 LF LVL, 0 LF interior casing, 25.00 LF exterior trim
    { id: 'gar_2ply', wallId: 'pw2', offset: 2, width: 9.0, height: 8.0, type: 'door_garage', headerSpec: '2ply_lvl' },
    // 36"x80" Cased Opening on exterior wall -> 0 hardware sets, 16.3333 LF interior casing
    { id: 'cased_1', wallId: 'pw3', offset: 2, width: 3.0, height: 80 / 12, type: 'cased_opening' },
  ];

  const res2 = measureFloor('floor-flr06-c1', state);
  validateContributionSet(res2.rows);

  const smallWinArea = res2.measuredGroups.find((g) => g.code === 'floor.opening.window.area.sf');
  assert.ok(smallWinArea);
  assert.ok(Math.abs(smallWinArea.quantity - 3.0) < 1e-6);

  const lvl2 = res2.measuredGroups.find((g) => g.code === 'floor.structural.header.lvl.lf');
  assert.ok(lvl2);
  assert.ok(Math.abs(lvl2.quantity - 18.5) < 1e-6);

  // Garage bay has 0 LF interior casing by default; only cased_1 emits door casing (16.3333 LF)
  const garRows = res2.rows.filter((r) => r.elementId === 'gar_2ply');
  assert.equal(garRows.filter((r) => r.code === 'floor.trim.casing.door.lf').length, 0);
  const garExtTrim = garRows.find((r) => r.code === 'floor.opening.exterior_trim.fin.lf');
  assert.ok(garExtTrim && garExtTrim.status === 'measured');
  assert.ok(Math.abs(garExtTrim.quantity - 25.0) < 1e-6);

  // Cased opening has 0 hardware sets
  const casedRows = res2.rows.filter((r) => r.elementId === 'cased_1');
  assert.equal(casedRows.filter((r) => r.code === 'floor.opening.hardware.count').length, 0);

  // Switch Garage Bay to 3-Ply LVL -> 3 × 9.25' = 27.75 LF
  state.apertures[1].headerSpec = '3ply_lvl';
  const res3 = measureFloor('floor-flr06-c2', state);
  const lvl3 = res3.measuredGroups.find((g) => g.code === 'floor.structural.header.lvl.lf');
  assert.ok(lvl3);
  assert.ok(Math.abs(lvl3.quantity - 27.75) < 1e-6);
});

test('FLR-07 Test A: Carpentry & Structural beam ply math (3-Ply 2x10, 3-Ply 2x12, 2-Ply LVL), columns, and stair flights', () => {
  const state = makeClosed20x15ExteriorShell();
  state.stamps = [
    { id: 'b1', type: 'beam_segment', x: 10, y: 7.5, parentType: 'canvas', length: 12, beamSpec: '3ply_2x10' },
    { id: 'b2', type: 'beam_segment', x: 10, y: 5.0, parentType: 'canvas', length: 10, beamSpec: '3ply_2x12' },
    { id: 'b3', type: 'beam_segment', x: 10, y: 10.0, parentType: 'canvas', length: 14, beamSpec: '2ply_lvl' },
    { id: 'c1', type: 'column_post', x: 6, y: 7.5, parentType: 'canvas', columnSpec: 'telepost_steel' },
    { id: 'c2', type: 'column_post', x: 14, y: 7.5, parentType: 'canvas', columnSpec: 'wood_6x6' },
    { id: 's1', type: 'stair_run', x: 4, y: 4, parentType: 'canvas', stairRisers: 15, stairWidth: 3.5 },
  ];

  const res = measureFloor('floor-flr07-struct', state);
  validateContributionSet(res.rows);

  const b2x10 = res.measuredGroups.find((g) => g.code === 'floor.structural.beam.2x10.lf');
  const b2x12 = res.measuredGroups.find((g) => g.code === 'floor.structural.beam.2x12.lf');
  const blvl = res.measuredGroups.find((g) => g.code === 'floor.structural.beam.lvl.lf');
  const colSteel = res.measuredGroups.find((g) => g.code === 'floor.structural.column.telepost_steel.count');
  const colWood = res.measuredGroups.find((g) => g.code === 'floor.structural.column.wood_6x6.count');
  const stair = res.measuredGroups.find((g) => g.code === 'floor.stair.flight.count');

  assert.ok(b2x10 && b2x12 && blvl && colSteel && colWood && stair);
  assert.ok(Math.abs(b2x10.quantity - 36.0) < 1e-6);
  assert.ok(Math.abs(b2x12.quantity - 30.0) < 1e-6);
  assert.ok(Math.abs(blvl.quantity - 28.0) < 1e-6);
  assert.equal(b2x10.categoryId, 'structural_headers_beams');
  assert.equal(colSteel.quantity, 1);
  assert.equal(colWood.quantity, 1);
  assert.equal(stair.quantity, 1);
  assert.equal(stair.categoryId, 'stairs_railings');
  assert.match(stair.specification, /15 Risers · 42" W/);
});

test('FLR-07 Test B: All 16 Electrical & Lighting devices across 4 sub-categories and all 5 Plumbing fixtures quantify cleanly', () => {
  const state = makeClosed20x15ExteriorShell();
  const elecTypes = [
    'switch_std', 'switch_dimmer', 'switch_3way',
    'outlet_std', 'outlet_gfci', 'outlet_240v', 'outlet_ev',
    'light_fixture', 'light_coach', 'light_soffit', 'light_potlight',
    'fan_ceiling', 'fan_exhaust', 'fan_rangehood',
    'electrical_panel', 'alarm_smoke_co',
  ] as const;
  const plumbTypes = [
    'plumbing_toilet', 'plumbing_sink', 'plumbing_shower', 'plumbing_tub', 'plumbing_water_heater',
  ] as const;

  state.stamps = [
    ...elecTypes.map((type, idx) => ({
      id: `el_${idx}`,
      type,
      x: 5 + (idx % 4),
      y: 5 + Math.floor(idx / 4),
      parentType: 'canvas' as const,
      ...(type === 'electrical_panel' ? { panelType: 'main' as const, panelAmperage: '200A' as const } : {}),
    })),
    ...plumbTypes.map((type, idx) => ({
      id: `pl_${idx}`,
      type,
      x: 14 + (idx % 2),
      y: 5 + Math.floor(idx / 2),
      parentType: 'canvas' as const,
      ...(type === 'plumbing_water_heater' ? { heaterType: 'tankless' as const } : {}),
    })),
  ];

  const res = measureFloor('floor-flr07-mep', state);
  validateContributionSet(res.rows);

  const byCat = (catId: string) =>
    res.measuredGroups.filter((g) => g.categoryId === catId).reduce((sum, g) => sum + g.quantity, 0);

  assert.equal(byCat('electrical_switches'), 3);
  assert.equal(byCat('electrical_outlets'), 4);
  assert.equal(byCat('electrical_lighting'), 7);
  assert.equal(byCat('electrical_panels_safety'), 2);
  assert.equal(byCat('plumbing_fixtures'), 5);

  const panel = res.measuredGroups.find((g) => g.code === 'floor.mep.electrical.panel.count');
  assert.ok(panel && panel.specification === '200A Main Panel');
  const wh = res.measuredGroups.find((g) => g.code === 'floor.mep.plumbing.water_heater.count');
  assert.ok(wh && /Tankless/.test(wh.specification));
});

test('FLR-07 Test C: Point-in-polygon room & shell attribution with exterior wall fallback scopes fixtures cleanly across fixture/room/assembly/level', () => {
  const state = makeExterior10x10Baseline();
  const n1 = state.nodes.find((n) => n.id === 'b10_1')!;
  const n3 = state.nodes.find((n) => n.id === 'b10_3')!;
  const t = 6.5 / 12;
  state.nodes.push({ id: 'm1', x: 5, y: n1.y }, { id: 'm2', x: 5, y: n3.y });
  state.walls = [
    ...state.walls.filter((w) => w.id !== 'w10_1' && w.id !== 'w10_3'),
    { id: 'w10_1a', startNodeId: 'b10_1', endNodeId: 'm1', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_1b', startNodeId: 'm1', endNodeId: 'b10_2', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_3a', startNodeId: 'b10_3', endNodeId: 'm2', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w10_3b', startNodeId: 'm2', endNodeId: 'b10_4', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    { id: 'w_int', startNodeId: 'm1', endNodeId: 'm2', thickness: 4.5 / 12, height: 9, wallType: 'interior_2x4', customStudSpacing: 16, finishExterior: 'none', insulationType: 'none' },
  ];
  state.rooms = detectRoomFaces(state.nodes, state.walls, [], 9);
  const leftRoom = state.rooms.find((r) => r.centroid.x < 5)!;
  const rightRoom = state.rooms.find((r) => r.centroid.x > 5)!;

  state.stamps = [
    { id: 'st_left_toilet', type: 'plumbing_toilet', x: 2.5, y: 5.0, parentType: 'canvas' },
    { id: 'st_right_switch', type: 'switch_std', x: 7.5, y: 5.0, parentType: 'canvas' },
    // Exterior wall-mounted coach light slightly outside top exterior wall (within 1.0' shell fallback)
    { id: 'st_ext_coach', type: 'light_coach', x: 2.5, y: -0.3, parentType: 'canvas' },
  ];

  const res = measureFloor('floor-flr07-scope', state);
  validateContributionSet(res.rows);

  // Room 1 selection surfaces toilet, excludes right room's switch
  const room1Scope = filterFloorMeasurementResult(res, {
    kind: 'selection',
    label: leftRoom.name,
    selectedWallIds: [],
    selectedRoomIds: [leftRoom.id],
    selectedNodeIds: [],
    selectedElementIds: [leftRoom.id],
    owningShellIds: [res.shell.id],
    includeOwningShellPlatform: true,
  });
  assert.ok(room1Scope.measuredGroups.find((g) => g.code === 'floor.mep.plumbing.toilet.count'));
  assert.equal(room1Scope.measuredGroups.find((g) => g.code === 'floor.mep.electrical.switch_std.count'), undefined);

  // Single fixture selection isolates strictly that fixture
  const singleFixture = filterFloorMeasurementResult(res, {
    kind: 'selection',
    label: 'Standard Switch',
    selectedWallIds: [],
    selectedRoomIds: [],
    selectedNodeIds: [],
    selectedElementIds: ['st_right_switch'],
    owningShellIds: [],
    includeOwningShellPlatform: false,
  });
  assert.equal(singleFixture.rows.length, 1);
  assert.equal(singleFixture.rows[0].elementId, 'st_right_switch');

  // Assembly scope includes all 3 stamps (including exterior coach light via 1.0' shell fallback)
  const asmScope = filterFloorMeasurementResult(res, { kind: 'assembly', shellId: res.shell.id });
  assert.ok(asmScope.measuredGroups.find((g) => g.code === 'floor.mep.plumbing.toilet.count'));
  assert.ok(asmScope.measuredGroups.find((g) => g.code === 'floor.mep.electrical.switch_std.count'));
  assert.ok(asmScope.measuredGroups.find((g) => g.code === 'floor.mep.electrical.light_coach.count'));
  assert.ok(rightRoom.id !== leftRoom.id);
});

test('FLR-07B Test A: North American door handing (LH/RH Inswing/Outswing) groups doors accurately and toggles deterministically on swing/hinge flips', () => {
  const state = makeClosed20x15ExteriorShell();
  state.apertures = [
    { id: 'ext_1', wallId: 'pw1', offset: 2, width: 3.0, height: 80 / 12, type: 'door_exterior', swingSide: 'inward', hingeSide: 'left' },
    { id: 'ext_2', wallId: 'pw1', offset: 10, width: 3.0, height: 80 / 12, type: 'door_exterior', swingSide: 'outward', hingeSide: 'right' },
    { id: 'pass_1', wallId: 'pw2', offset: 2, width: 32 / 12, height: 80 / 12, type: 'door_passage', swingSide: 'inward', hingeSide: 'left' },
    { id: 'pass_2', wallId: 'pw2', offset: 8, width: 32 / 12, height: 80 / 12, type: 'door_passage', swingSide: 'inward', hingeSide: 'right' },
  ];

  const res = measureFloor('floor-flr07b-handing', state);
  validateContributionSet(res.rows);

  const doorGroups = res.measuredGroups.filter((g) => g.code === 'floor.opening.door.count');
  assert.equal(doorGroups.length, 4);

  const extSpecs = doorGroups.filter((g) => g.specification.startsWith('Exterior Door')).map((g) => g.specification);
  assert.ok(extSpecs.some((s) => /Inswing/.test(s)));
  assert.ok(extSpecs.some((s) => /Outswing/.test(s)));
  assert.ok(extSpecs.some((s) => /LH/.test(s)) && extSpecs.some((s) => /RH/.test(s)));

  const passSpecs = doorGroups.filter((g) => g.specification.startsWith('Passage Door')).map((g) => g.specification);
  assert.ok(passSpecs.some((s) => /· LH$/.test(s)));
  assert.ok(passSpecs.some((s) => /· RH$/.test(s)));

  // Flipping hingeSide on pass_2 makes both passage doors identical -> rolls up into 1 unified 2 EA row
  state.apertures[3].hingeSide = 'left';
  const resGrouped = measureFloor('floor-flr07b-handing-2', state);
  const groupedPass = resGrouped.measuredGroups.filter(
    (g) => g.code === 'floor.opening.door.count' && g.specification.startsWith('Passage Door')
  );
  assert.equal(groupedPass.length, 1);
  assert.equal(groupedPass[0].quantity, 2);
});

test('FLR-07B Test B: Support column height spec (10\'-0" H EA), stair tread metadata, and all 10 HVAC & Mechanical stamps with exterior assembly attribution', () => {
  const state = makeClosed20x15ExteriorShell();
  const hvacTypes = [
    'hvac_furnace',
    'hvac_ac_condenser',
    'hvac_heat_pump_outdoor',
    'hvac_heat_pump_head',
    'hvac_air_handler',
    'hvac_hrv_erv',
    'hvac_baseboard_heater',
    'hvac_thermostat',
    'hvac_gas_fireplace',
    'hvac_dryer_vent',
  ] as const;

  state.stamps = [
    { id: 'col_10', type: 'column_post', x: 10, y: 7.5, parentType: 'canvas', columnSpec: 'wood_6x6', columnHeight: 10 },
    { id: 'stair_42', type: 'stair_run', x: 5, y: 7.5, parentType: 'canvas', stairRisers: 14, stairWidth: 42 / 12, stairTreadRunInches: 10 },
    ...hvacTypes.map((type, idx) => ({
      id: `hv_${idx}`,
      type,
      // Place outdoor condenser, outdoor heat pump, and dryer vent just outside the exterior perimeter (<= 1.0' fallback)
      x: type === 'hvac_ac_condenser' || type === 'hvac_heat_pump_outdoor' || type === 'hvac_dryer_vent' ? 2 + idx * 1.5 : 8 + (idx % 4),
      y: type === 'hvac_ac_condenser' || type === 'hvac_heat_pump_outdoor' || type === 'hvac_dryer_vent' ? -0.4 : 4 + Math.floor(idx / 4) * 2,
      parentType: 'canvas' as const,
    })),
  ];

  const res = measureFloor('floor-flr07b-hvac', state);
  validateContributionSet(res.rows);

  const col = res.measuredGroups.find((g) => g.code === 'floor.structural.column.wood_6x6.count');
  assert.ok(col);
  assert.equal(col.quantity, 1);
  assert.equal(col.unit, 'EA');
  assert.match(col.specification, /6x6 Wood Support Post · 10'-0" H/);

  const stairRow = res.rows.find((r) => r.elementId === 'stair_42');
  assert.ok(stairRow && stairRow.status === 'measured');
  assert.match(stairRow.specification, /14 Risers · 42" W/);
  assert.match(stairRow.basis, /10" tread run/);

  // All 10 HVAC stamps emit under hvac_mechanical and attribute to the owning assembly (including outdoor units!)
  const asm = filterFloorMeasurementResult(res, { kind: 'assembly', shellId: res.shell.id });
  const hvacTotal = asm.measuredGroups
    .filter((g) => g.categoryId === 'hvac_mechanical')
    .reduce((sum, g) => sum + g.quantity, 0);
  assert.equal(hvacTotal, 10);
});

test('RIM-ENV-R1 Test A: Conventional 2x10 (9-1/4") and 2x12 (11-1/4") automatically derive rim-band exterior envelope and combined category subtotals', () => {
  const state = makeClosed20x15ExteriorShell(); // 70 LF exterior perimeter, 9' walls -> 630 SF wall face
  const res2x10 = measureFloor('floor-rim-2x10', state);
  validateContributionSet(res2x10.rows);

  const expected2x10RimSf = 70 * (9.25 / 12);
  const wallSheathing = res2x10.measuredGroups.find((g) => g.code === 'floor.wall.exterior.sheathing.sf');
  const rimSheathing = res2x10.measuredGroups.find((g) => g.code === 'floor.platform.rim_envelope.sheathing.sf');
  const rimWrb = res2x10.measuredGroups.find((g) => g.code === 'floor.platform.rim_envelope.housewrap.sf');
  const rimCladding = res2x10.measuredGroups.find((g) => g.code === 'floor.platform.rim_envelope.cladding.vinyl_siding.sf');
  const rimBoard = res2x10.measuredGroups.find((g) => g.code === 'floor.platform.rim_board.lf');

  assert.ok(wallSheathing && rimSheathing && rimWrb && rimCladding && rimBoard);
  assert.equal(rimBoard.specification, '1-1/8" × 9-1/4" Rim Board');
  assert.ok(Math.abs(wallSheathing.quantity - 630) < 1e-6);
  assert.ok(Math.abs(rimSheathing.quantity - expected2x10RimSf) < 1e-6);
  assert.ok(Math.abs(rimWrb.quantity - expected2x10RimSf) < 1e-6);
  assert.ok(Math.abs(rimCladding.quantity - expected2x10RimSf) < 1e-6);

  // Combined category subtotal in exterior_wall_sheathing = wall (630) + rim band (53.9583...)
  const sheathingCatTotal = res2x10.measuredGroups
    .filter((g) => g.categoryId === 'exterior_wall_sheathing')
    .reduce((sum, g) => sum + g.quantity, 0);
  assert.ok(Math.abs(sheathingCatTotal - (630 + expected2x10RimSf)) < 1e-6);

  // Switch to 2x12_spf -> 11-1/4" rim band and 1-1/8" × 11-1/4" rim board
  state.floorPlatform = { system: '2x12_spf', subfloor: 'osb_34_tg', joistSpacingInches: 16, rimBoard: true };
  const res2x12 = measureFloor('floor-rim-2x12', state);
  validateContributionSet(res2x12.rows);
  const expected2x12RimSf = 70 * (11.25 / 12);
  assert.equal(
    res2x12.measuredGroups.find((g) => g.code === 'floor.platform.rim_board.lf')?.specification,
    '1-1/8" × 11-1/4" Rim Board'
  );
  assert.ok(
    Math.abs(
      (res2x12.measuredGroups.find((g) => g.code === 'floor.platform.rim_envelope.sheathing.sf')?.quantity ?? 0) -
        expected2x12RimSf
    ) < 1e-6
  );

  // Single-wall selection retains wall-only scope (no shell rim-band mixed in)
  const singleWall = filterFloorMeasurementResult(res2x10, {
    kind: 'selection',
    label: '1 Wall',
    selectedWallIds: ['pw1'],
    selectedRoomIds: [],
    selectedNodeIds: [],
    selectedElementIds: ['pw1'],
    owningShellIds: [],
    includeOwningShellPlatform: false,
  });
  assert.equal(
    singleWall.measuredGroups.find((g) => g.code === 'floor.platform.rim_envelope.sheathing.sf'),
    undefined
  );
  assert.ok(singleWall.measuredGroups.find((g) => g.code === 'floor.wall.exterior.sheathing.sf'));
});

test('RIM-ENV-R1 Test B: Engineered I-Joist and Floor Truss preserve primary LF & informational EA run counts with Depth Unspecified until confirmed, then resolve structural specs & rim-band SF', () => {
  const state = makeClosed20x15ExteriorShell();
  state.floorPlatform = { system: 'i_joist', subfloor: 'osb_34_tg', joistSpacingInches: 16, rimBoard: true };

  // Unconfirmed depth: engineered joists emit primary LF + informational EA run count with Depth Unspecified; rim-band envelope is unquantified
  const unconfirmed = measureFloor('floor-rim-ijoist-unconfirmed', state);
  validateContributionSet(unconfirmed.rows);
  const unconfJoistsLf = unconfirmed.measuredGroups.find((g) => g.code === 'floor.platform.joists.i_joist.lf');
  const unconfJoistRuns = unconfirmed.informationalGroups.find(
    (g) => g.code === 'floor.platform.joists.engineered.count'
  );
  const unconfRim = unconfirmed.measuredGroups.find((g) => g.code === 'floor.platform.rim_board.lf');
  assert.ok(unconfJoistsLf && unconfJoistRuns && unconfRim);
  assert.equal(unconfirmed.measuredGroups.find((g) => g.code === 'floor.platform.joists.count'), undefined);
  assert.ok(Math.abs(unconfJoistsLf.quantity - 240) < 1e-6);
  assert.equal(unconfJoistsLf.specification, 'Engineered I-Joist (Depth Unspecified) @ 16" O.C.');
  assert.equal(unconfJoistsLf.specification.includes('Stock'), false);
  assert.equal(unconfJoistRuns.quantity, 16);
  assert.equal(unconfJoistRuns.informational, true);
  assert.equal(unconfRim.specification, '1-1/8" Rim Board (Depth Unspecified)');
  assert.equal(
    unconfirmed.measuredGroups.find((g) => g.code === 'floor.platform.rim_envelope.sheathing.sf'),
    undefined
  );
  assert.ok(
    unconfirmed.unquantifiedRows.some(
      (r) => r.code === 'floor.platform.rim_envelope.sheathing.sf' && /Confirmed framing depth required/i.test(r.reason)
    )
  );

  // Confirm 11-7/8" depth -> resolves structural specs and rim-band SF (zero arbitrary stock text)
  state.floorPlatform.framingDepthInches = 11.875;
  const confirmed = measureFloor('floor-rim-ijoist-confirmed', state);
  validateContributionSet(confirmed.rows);
  assert.equal(
    confirmed.measuredGroups.find((g) => g.code === 'floor.platform.joists.i_joist.lf')?.specification,
    '11-7/8" Engineered I-Joist @ 16" O.C.'
  );
  assert.equal(
    confirmed.measuredGroups.find((g) => g.code === 'floor.platform.rim_board.lf')?.specification,
    '1-1/8" × 11-7/8" Rim Board'
  );
  const expectedSf = 70 * (11.875 / 12);
  assert.ok(
    Math.abs(
      (confirmed.measuredGroups.find((g) => g.code === 'floor.platform.rim_envelope.sheathing.sf')?.quantity ?? 0) -
        expectedSf
    ) < 1e-6
  );

  // Floor truss 16" + exceptional 18" band height override
  state.floorPlatform = {
    system: 'floor_truss',
    subfloor: 'osb_34_tg',
    joistSpacingInches: 16,
    rimBoard: true,
    framingDepthInches: 16,
    rimEnvelope: { bandHeightInches: 18 },
  };
  const trussRes = measureFloor('floor-rim-truss', state);
  validateContributionSet(trussRes.rows);
  const trussLf = trussRes.measuredGroups.find((g) => g.code === 'floor.platform.joists.floor_truss.lf');
  assert.ok(trussLf);
  assert.equal(trussLf.specification, '16" Floor Truss @ 16" O.C.');
  assert.ok(Math.abs(trussLf.quantity - 240) < 1e-6);
  assert.equal(
    trussRes.informationalGroups.find((g) => g.code === 'floor.platform.joists.engineered.count')?.quantity,
    16
  );
  assert.ok(
    Math.abs(
      (trussRes.measuredGroups.find((g) => g.code === 'floor.platform.rim_envelope.sheathing.sf')?.quantity ?? 0) -
        70 * (18 / 12)
    ) < 1e-6
  );
});

test('RIM-ENV-R1 Test C: Mixed wall cladding, integrated WRB duplicate suppression, explicit none cladding exclusion, and rim-band overrides', () => {
  const state = makeClosed20x15ExteriorShell(); // pw1 (20'), pw2 (15'), pw3 (20'), pw4 (15')
  // Front wall (pw1, 20'): Brick Veneer + Integrated WRB Sheathing (ZIP System) -> NO standalone housewrap!
  state.walls[0].finishExterior = 'brick_veneer';
  state.walls[0].exteriorEnvelope = {
    sheathing: 'integrated_wrb_sheathing',
    sheathingProduct: 'ZIP System',
    wrb: 'separate_housewrap', // Engine MUST suppress duplicate standalone housewrap even if passed!
    cladding: 'brick_veneer',
  };
  // Right wall (pw2, 15'): Fiber Cement + 5/8" Plywood + Separate WRB
  state.walls[1].finishExterior = 'fiber_cement';
  state.walls[1].exteriorEnvelope = {
    sheathing: 'plywood_5_8',
    wrb: 'separate_housewrap',
    cladding: 'fiber_cement',
  };
  // Rear wall (pw3, 20'): Explicit cladding 'none' -> excluded, NEVER silent vinyl_siding!
  state.walls[2].finishExterior = 'none';
  state.walls[2].exteriorEnvelope = {
    sheathing: 'osb_1_2',
    wrb: 'none',
    cladding: 'none',
  };
  // Left wall (pw4, 15'): Standard defaults (7/16" OSB + Housewrap + Vinyl Siding)

  const res = measureFloor('floor-rim-mixed', state);
  validateContributionSet(res.rows);

  const bandFt = 9.25 / 12;
  // Integrated WRB wall (pw1) + excluded WRB wall (pw3) emit ZERO housewrap; only pw2 (15') + pw4 (15') = 30 LF emit WRB
  const wallWrb = res.measuredGroups.find((g) => g.code === 'floor.wall.exterior.housewrap.sf');
  const rimWrb = res.measuredGroups.find((g) => g.code === 'floor.platform.rim_envelope.housewrap.sf');
  assert.ok(wallWrb && rimWrb);
  assert.ok(Math.abs(wallWrb.quantity - 30 * 9) < 1e-6);
  assert.ok(Math.abs(rimWrb.quantity - 30 * bandFt) < 1e-6);

  // Mixed rim-band cladding follows adjoining walls exactly: 20' brick, 15' fiber cement, 15' vinyl, 0' for pw3 ('none')
  const rimBrick = res.measuredGroups.find((g) => g.code === 'floor.platform.rim_envelope.cladding.brick_veneer.sf');
  const rimFiber = res.measuredGroups.find((g) => g.code === 'floor.platform.rim_envelope.cladding.fiber_cement.sf');
  const rimVinyl = res.measuredGroups.find((g) => g.code === 'floor.platform.rim_envelope.cladding.vinyl_siding.sf');
  assert.ok(rimBrick && rimFiber && rimVinyl);
  assert.ok(Math.abs(rimBrick.quantity - 20 * bandFt) < 1e-6);
  assert.ok(Math.abs(rimFiber.quantity - 15 * bandFt) < 1e-6);
  assert.ok(Math.abs(rimVinyl.quantity - 15 * bandFt) < 1e-6);

  // Wall pw3 explicit 'none' cladding does NOT fall back to vinyl_siding (only pw4 = 15' × 9' = 135 SF)
  const wallVinyl = res.measuredGroups.find((g) => g.code === 'floor.wall.cladding.vinyl_siding.sf');
  assert.ok(wallVinyl);
  assert.ok(Math.abs(wallVinyl.quantity - 15 * 9) < 1e-6);

  // Product name preserved on integrated WRB sheathing specification
  const rimZip = res.measuredGroups.find(
    (g) => g.code === 'floor.platform.rim_envelope.sheathing.sf' && g.specification === 'Integrated WRB Sheathing — ZIP System'
  );
  assert.ok(rimZip);
  assert.ok(Math.abs(rimZip.quantity - 20 * bandFt) < 1e-6);

  // Explicit platform-level rim-band exclusion removes all rim-band envelope rows & records exclusion
  state.floorPlatform = {
    system: '2x10_spf',
    subfloor: 'osb_34_tg',
    joistSpacingInches: 16,
    rimBoard: true,
    rimEnvelope: { excluded: true },
  };
  const excludedRes = measureFloor('floor-rim-excluded', state);
  validateContributionSet(excludedRes.rows);
  assert.equal(
    excludedRes.measuredGroups.filter((g) => g.code.startsWith('floor.platform.rim_envelope.')).length,
    0
  );
  assert.ok(excludedRes.excludedItems.some((e) => e.code === 'floor.platform.rim_envelope.sheathing.sf'));
});

function makeClosedGableBoxState(subdivideTop = false): FloorplanState {
  const base = createBlankProject();
  const thickness = 6.5 / 12;
  // Exterior face 24' x 16' => centerline inset by thickness/2 on each side
  const half = thickness / 2;
  const x0 = half;
  const x1 = 24 - half;
  const xMid = 12;
  const y0 = half;
  const y1 = 16 - half;

  const nodes = subdivideTop
    ? [
        { id: 'gn1', x: x0, y: y0 },
        { id: 'gn_mid', x: xMid, y: y0 },
        { id: 'gn2', x: x1, y: y0 },
        { id: 'gn3', x: x1, y: y1 },
        { id: 'gn4', x: x0, y: y1 },
      ]
    : [
        { id: 'gn1', x: x0, y: y0 },
        { id: 'gn2', x: x1, y: y0 },
        { id: 'gn3', x: x1, y: y1 },
        { id: 'gn4', x: x0, y: y1 },
      ];

  const baseWall = {
    thickness,
    height: 9,
    wallType: 'exterior_2x6' as const,
    finishExterior: 'vinyl_siding' as const,
    exteriorEnvelope: {
      sheathing: 'osb_7_16' as const,
      wrb: 'separate_housewrap' as const,
      cladding: 'vinyl_siding' as const,
    },
    insulationType: 'mineral_wool_batt_r22',
  };

  const walls = subdivideTop
    ? [
        { id: 'gw_top_a', startNodeId: 'gn1', endNodeId: 'gn_mid', ...baseWall },
        { id: 'gw_top_b', startNodeId: 'gn_mid', endNodeId: 'gn2', ...baseWall },
        { id: 'gw_right', startNodeId: 'gn2', endNodeId: 'gn3', ...baseWall },
        { id: 'gw_bottom', startNodeId: 'gn3', endNodeId: 'gn4', ...baseWall },
        { id: 'gw_left', startNodeId: 'gn4', endNodeId: 'gn1', ...baseWall },
      ]
    : [
        { id: 'gw_top', startNodeId: 'gn1', endNodeId: 'gn2', ...baseWall },
        { id: 'gw_right', startNodeId: 'gn2', endNodeId: 'gn3', ...baseWall },
        { id: 'gw_bottom', startNodeId: 'gn3', endNodeId: 'gn4', ...baseWall },
        { id: 'gw_left', startNodeId: 'gn4', endNodeId: 'gn1', ...baseWall },
      ];

  return {
    ...base,
    nodes,
    walls,
    rooms: detectRoomFaces(nodes, walls, [], 9),
    floorPlatform: {
      system: '2x10_spf',
      subfloor: 'osb_34_tg',
      joistSpacingInches: 16,
      rimBoard: true,
    },
  };
}

test('GABLE-ENV-R1: symmetrical triangular gable math, subdivided run single-assembly ownership, zero framing/schedule duplication', () => {
  const singleState = makeClosedGableBoxState(false);
  // Add a Floor window on the top wall to confirm Floor apertures are NOT double-deducted from gable
  singleState.apertures = [
    { id: 'ap_floor_1', wallId: 'gw_top', type: 'window_standard', offset: 8, width: 4, height: 5 },
  ];
  singleState.floorGables = [
    { id: 'g1', label: 'Front Gable', wallIds: ['gw_top'], pitchRise: 6 },
  ];
  const resSingle = measureFloor('floor-gable-1', singleState);
  validateContributionSet(resSingle.rows);

  // 24' span @ 6:12 => rise = 6', gross = 24 * 6 / 2 = 72.00 SF
  const gSheath = resSingle.measuredGroups.find((g) => g.code === 'floor.gable.envelope.sheathing.sf');
  const gWrb = resSingle.measuredGroups.find((g) => g.code === 'floor.gable.envelope.housewrap.sf');
  const gClad = resSingle.measuredGroups.find((g) => g.code === 'floor.gable.envelope.cladding.sf');
  assert.ok(gSheath && gWrb && gClad);
  assert.ok(Math.abs(gSheath.quantity - 72) < 1e-6);
  assert.ok(Math.abs(gWrb.quantity - 72) < 1e-6);
  assert.ok(Math.abs(gClad.quantity - 72) < 1e-6);
  // Separate from wall and rim-band rows
  assert.ok(resSingle.measuredGroups.some((g) => g.code === 'floor.wall.exterior.sheathing.sf'));
  assert.ok(resSingle.measuredGroups.some((g) => g.code === 'floor.platform.rim_envelope.sheathing.sf'));
  // Zero inferred gable framing rows and unchanged 1 window schedule
  assert.equal(resSingle.rows.filter((r) => r.entityType === 'gable' && r.family === '03_exterior_wall_framing').length, 0);
  const winGroup = resSingle.measuredGroups.find((g) => g.family === '17_windows' && g.unit === 'EA');
  assert.ok(winGroup && winGroup.quantity === 1);

  // Subdivided collinear exterior run produces the EXACT same single 72 SF gable (zero overlap)
  const splitState = makeClosedGableBoxState(true);
  splitState.floorGables = reconcileFloorGablesAfterWallSplit(
    [{ id: 'g1', label: 'Front Gable', wallIds: ['gw_top'], pitchRise: 6 }],
    'gw_top',
    ['gw_top_a', 'gw_top_b']
  );
  const resSplit = measureFloor('floor-gable-split', splitState);
  validateContributionSet(resSplit.rows);
  const gSplitSheath = resSplit.measuredGroups.find((g) => g.code === 'floor.gable.envelope.sheathing.sf');
  assert.ok(gSplitSheath);
  assert.ok(Math.abs(gSplitSheath.quantity - 72) < 1e-6);

  // Merge reconciliation collapses back to surviving wall cleanly
  const mergedGables = reconcileFloorGablesAfterWallMerge(splitState.floorGables, 'gw_top_b', 'gw_top_a');
  assert.deepEqual(mergedGables?.[0].wallIds, ['gw_top_a']);

  // Selection scope: selecting either subdivided exterior wall surfaces the gable assembly
  const selRes = filterFloorMeasurementResult(resSplit, {
    kind: 'selection',
    label: '1 Wall',
    selectedWallIds: ['gw_top_b'],
    selectedRoomIds: [],
    selectedNodeIds: [],
    selectedElementIds: ['gw_top_b'],
    owningShellIds: [resSplit.shell.id],
    includeOwningShellPlatform: false,
  });
  const selGable = selRes.measuredGroups.find((g) => g.code === 'floor.gable.envelope.sheathing.sf');
  assert.ok(selGable && Math.abs(selGable.quantity - 72) < 1e-6);
});

test('GABLE-C01 & GABLE-C01-A1: opening deductions, explicit confirmed zero net area, excessive deduction unresolved', () => {
  const state = makeClosedGableBoxState(false);
  // 24' @ 6:12 = 72 SF gross. Deductions: 2'x3' rect (6 SF) + 4 SF custom = 10 SF => 62 SF net
  state.floorGables = [
    {
      id: 'g-open',
      label: 'Front Gable',
      wallIds: ['gw_top'],
      pitchRise: 6,
      openings: [
        { id: 'op1', label: 'Louver', widthFt: 2, heightFt: 3 },
        { id: 'op2', label: 'Round Vent', customAreaSf: 4 },
      ],
    },
  ];
  const res = measureFloor('floor-gable-openings', state);
  validateContributionSet(res.rows);
  const gSheath = res.measuredGroups.find((g) => g.code === 'floor.gable.envelope.sheathing.sf');
  assert.ok(gSheath && Math.abs(gSheath.quantity - 62) < 1e-6);
  // No window/door schedule generated
  assert.equal(res.measuredGroups.filter((g) => g.family === '17_windows' || g.family === '18_doors_cased_openings').length, 0);

  // Confirmed explicit zero net area (opening === 72 SF) -> explicitly measured quantity 0
  state.floorGables = [
    {
      id: 'g-zero',
      label: 'Full Glazed Gable',
      wallIds: ['gw_top'],
      pitchRise: 6,
      openings: [{ id: 'op_full', label: 'Full Gable Glazing', customAreaSf: 72 }],
    },
  ];
  const resZero = measureFloor('floor-gable-zero', state);
  validateContributionSet(resZero.rows);
  const zeroSheath = resZero.measuredGroups.find((g) => g.code === 'floor.gable.envelope.sheathing.sf');
  assert.ok(zeroSheath);
  assert.equal(zeroSheath.quantity, 0);
  assert.equal(resZero.unquantifiedRows.filter((r) => r.entityType === 'gable').length, 0);

  // Excessive deduction (73 SF > 72 SF) -> unresolved (never silently clamped to 0)
  state.floorGables = [
    {
      id: 'g-excess',
      label: 'Excess Opening Gable',
      wallIds: ['gw_top'],
      pitchRise: 6,
      openings: [{ id: 'op_excess', customAreaSf: 73 }],
    },
  ];
  const resExcess = measureFloor('floor-gable-excess', state);
  validateContributionSet(resExcess.rows);
  assert.equal(resExcess.measuredGroups.filter((g) => g.code.startsWith('floor.gable.envelope.')).length, 0);
  assert.ok(
    resExcess.unquantifiedRows.some(
      (r) => r.entityType === 'gable' && r.reason.includes('exceed gross gable area')
    )
  );
});

test('GABLE-C02: partial-span coverage, cross-subset overlap prevention, covered-wall spec inheritance, integrated WRB & topology invalidation', () => {
  const state = makeClosedGableBoxState(true);
  // Make gw_top_a (0'..12') Brick Veneer + Integrated WRB, and gw_top_b (12'..24') Vinyl Siding + Separate Housewrap
  state.walls = state.walls.map((w) =>
    w.id === 'gw_top_a'
      ? {
          ...w,
          finishExterior: 'brick_veneer',
          exteriorEnvelope: {
            sheathing: 'integrated_wrb_sheathing',
            wrb: 'integrated',
            cladding: 'brick_veneer',
          },
        }
      : w
  );
  const shells = detectFloorExteriorShells(state.nodes, state.walls, state.rooms);
  const run = findCollinearExteriorWallRun('gw_top_a', state, shells);
  assert.ok(run);

  // 1. Two non-overlapping partial gables on the same 24' run:
  //    Gable A: [0', 10'] @ 6:12 => 12.5 SF, covers only gw_top_a (Brick + Integrated WRB -> zero housewrap!)
  //    Gable B: [14', 24'] @ 6:12 => 12.5 SF, covers only gw_top_b (Vinyl + Separate Housewrap)
  state.floorGables = [
    {
      id: 'g-part-a',
      label: 'Left Partial Gable',
      wallIds: ['gw_top_a', 'gw_top_b'],
      pitchRise: 6,
      startOffsetFt: 0,
      spanOverrideFt: 10,
      anchorStart: { ...run.startPt },
      anchorDirection: { ...run.dir },
    },
    {
      id: 'g-part-b',
      label: 'Right Partial Gable',
      wallIds: ['gw_top_a', 'gw_top_b'],
      pitchRise: 6,
      startOffsetFt: 14,
      spanOverrideFt: 10,
      anchorStart: { ...run.startPt },
      anchorDirection: { ...run.dir },
    },
  ];
  const resDual = measureFloor('floor-gable-dual-partial', state);
  validateContributionSet(resDual.rows);
  assert.equal(resDual.unquantifiedRows.filter((r) => r.entityType === 'gable').length, 0);
  const gBrick = resDual.measuredGroups.find(
    (g) => g.code === 'floor.gable.envelope.cladding.sf' && g.specification === 'Brick / Stone Veneer'
  );
  const gVinyl = resDual.measuredGroups.find(
    (g) => g.code === 'floor.gable.envelope.cladding.sf' && g.specification === 'Vinyl Horizontal / Lap Siding'
  );
  const gWrb = resDual.measuredGroups.find((g) => g.code === 'floor.gable.envelope.housewrap.sf');
  assert.ok(gBrick && Math.abs(gBrick.quantity - 12.5) < 1e-6);
  assert.ok(gVinyl && Math.abs(gVinyl.quantity - 12.5) < 1e-6);
  // Only Gable B emits standalone housewrap (Gable A has integrated WRB)
  assert.ok(gWrb && Math.abs(gWrb.quantity - 12.5) < 1e-6);

  // 2. Overlapping gables referencing different wall subsets ([gw_top_a] vs [gw_top_a, gw_top_b]) are BOTH flagged unquantified
  state.floorGables = [
    { id: 'g-ov-1', wallIds: ['gw_top_a'], pitchRise: 6 },
    { id: 'g-ov-2', wallIds: ['gw_top_a', 'gw_top_b'], pitchRise: 6, startOffsetFt: 8, spanOverrideFt: 8 },
  ];
  const resOverlap = measureFloor('floor-gable-overlap', state);
  validateContributionSet(resOverlap.rows);
  assert.equal(resOverlap.measuredGroups.filter((g) => g.code.startsWith('floor.gable.envelope.')).length, 0);
  assert.equal(
    resOverlap.unquantifiedRows.filter((r) => r.entityType === 'gable' && r.reason.includes('overlapping')).length,
    2
  );

  // 3. Mixed inherited materials across a full-run gable -> conflicting layers unresolved until overridden
  state.floorGables = [{ id: 'g-mix', wallIds: ['gw_top_a', 'gw_top_b'], pitchRise: 6 }];
  const resMixed = measureFloor('floor-gable-mixed', state);
  assert.equal(resMixed.unquantifiedRows.filter((r) => r.entityType === 'gable').length, 3);

  // Override sheathing to integrated WRB + cladding to fiber_cement -> resolves all 3 layers cleanly with zero standalone WRB
  state.floorGables = [
    {
      id: 'g-mix',
      wallIds: ['gw_top_a', 'gw_top_b'],
      pitchRise: 6,
      envelopeOverride: {
        sheathing: 'integrated_wrb_sheathing',
        wrb: 'integrated',
        cladding: 'fiber_cement',
      },
    },
  ];
  const resResolved = measureFloor('floor-gable-mixed-resolved', state);
  validateContributionSet(resResolved.rows);
  assert.equal(resResolved.unquantifiedRows.filter((r) => r.entityType === 'gable').length, 0);
  assert.equal(resResolved.measuredGroups.filter((g) => g.code === 'floor.gable.envelope.housewrap.sf').length, 0);
  const gFiber = resResolved.measuredGroups.find(
    (g) => g.code === 'floor.gable.envelope.cladding.sf' && g.specification === 'Fiber Cement Siding'
  );
  assert.ok(gFiber && Math.abs(gFiber.quantity - 72) < 1e-6);

  // 4. Topology invalidation: moving anchorStart for partial gable -> unresolved (never silently shifted)
  state.floorGables = [
    {
      id: 'g-moved',
      wallIds: ['gw_top_a', 'gw_top_b'],
      pitchRise: 6,
      startOffsetFt: 2,
      spanOverrideFt: 10,
      anchorStart: { x: run.startPt.x + 2, y: run.startPt.y },
      anchorDirection: { ...run.dir },
    },
  ];
  const resMoved = measureFloor('floor-gable-moved', state);
  assert.ok(
    resMoved.unquantifiedRows.some((r) => r.entityType === 'gable' && r.reason.includes('moved'))
  );

  // 5. Mixed wall heights along covered span -> stepped gable unresolved
  const steppedState = makeClosedGableBoxState(true);
  steppedState.walls = steppedState.walls.map((w) => (w.id === 'gw_top_b' ? { ...w, height: 10 } : w));
  steppedState.floorGables = [{ id: 'g-step', wallIds: ['gw_top_a', 'gw_top_b'], pitchRise: 6 }];
  const resStep = measureFloor('floor-gable-stepped', steppedState);
  assert.ok(
    resStep.unquantifiedRows.some((r) => r.entityType === 'gable' && r.reason.includes('mixed exterior wall heights'))
  );

  // 6. Deleted supporting wall -> unresolved (never silently shortened) & open shell -> unresolved
  const deletedState = makeClosedGableBoxState(true);
  deletedState.walls = deletedState.walls.filter((w) => w.id !== 'gw_top_b');
  deletedState.floorGables = [{ id: 'g-del', wallIds: ['gw_top_a', 'gw_top_b'], pitchRise: 6 }];
  const resDel = measureFloor('floor-gable-deleted', deletedState);
  assert.ok(
    resDel.unquantifiedRows.some((r) => r.entityType === 'gable' && r.reason.includes('deleted or is missing'))
  );
});

test('GABLE-C02: reconcileFloorGablesAfterWallTopology handles partition split, heal merge, partial deletion, and complete room deletion', () => {
  const single = makeClosedGableBoxState(false);
  const split = makeClosedGableBoxState(true);
  const initialGables = [{ id: 'g-topo', label: 'Front Gable', wallIds: ['gw_top'], pitchRise: 6 }];

  // 1. Partition / split reconciliation: gw_top -> [gw_top_a, gw_top_b]
  const afterSplit = reconcileFloorGablesAfterWallTopology(
    initialGables,
    single.nodes,
    single.walls,
    split.nodes,
    split.walls
  );
  assert.deepEqual(afterSplit?.[0].wallIds, ['gw_top_a', 'gw_top_b']);
  const resSplit = measureFloor('floor-topo-split', { ...split, floorGables: afterSplit });
  const splitSheath = resSplit.measuredGroups.find((g) => g.code === 'floor.gable.envelope.sheathing.sf');
  assert.ok(splitSheath && Math.abs(splitSheath.quantity - 72) < 1e-6);

  // 2. Heal / merge reconciliation: [gw_top_a, gw_top_b] -> [gw_top] (as in healCollinearWallsAtNodes)
  const afterHeal = reconcileFloorGablesAfterWallTopology(
    afterSplit,
    split.nodes,
    split.walls,
    single.nodes,
    single.walls,
    { removeCompletelyDeleted: true }
  );
  assert.deepEqual(afterHeal?.[0].wallIds, ['gw_top']);
  const resHealed = measureFloor('floor-topo-heal', { ...single, floorGables: afterHeal });
  assert.equal(resHealed.unquantifiedRows.filter((r) => r.entityType === 'gable').length, 0);
  const healedSheath = resHealed.measuredGroups.find((g) => g.code === 'floor.gable.envelope.sheathing.sf');
  assert.ok(healedSheath && Math.abs(healedSheath.quantity - 72) < 1e-6);

  // 3. Partial wall deletion: deleting gw_top_b while gw_top_a survives retains gable as unresolved (GABLE-C02)
  const partialWalls = split.walls.filter((w) => w.id !== 'gw_top_b');
  const afterPartialDel = reconcileFloorGablesAfterWallTopology(
    afterSplit,
    split.nodes,
    split.walls,
    split.nodes,
    partialWalls,
    { removeCompletelyDeleted: true }
  );
  assert.equal(afterPartialDel?.length, 1);
  assert.deepEqual(afterPartialDel?.[0].wallIds, ['gw_top_a', 'gw_top_b']);

  // 4. Complete room/assembly deletion: deleting ALL walls of the room removes orphaned gables cleanly
  const afterCompleteDel = reconcileFloorGablesAfterWallTopology(
    afterSplit,
    split.nodes,
    split.walls,
    [],
    [],
    { removeCompletelyDeleted: true }
  );
  assert.equal(afterCompleteDel, undefined);
});

test('Addition tie-in workflow: interior_2x4 perimeter walls keep closed Floor Platform footprint while excluding exterior envelope, rim-band & gables', () => {
  // 20' x 15' addition: North/East/South are exterior_2x6, West tie-in wall is interior_2x4
  const state = makeClosedGableBoxState(false);
  state.walls = state.walls.map((w) =>
    w.id === 'gw_left'
      ? {
          ...w,
          wallType: 'interior_2x4',
          thickness: 4.5 / 12,
          finishExterior: 'none',
          exteriorEnvelope: undefined,
          insulationType: 'none',
        }
      : w
  );
  state.rooms = detectRoomFaces(state.nodes, state.walls, [], 9);

  // Attach gable on the North exterior wall (gw_top) and attempt one on the West interior tie-in wall (gw_left)
  state.floorGables = [
    { id: 'g-north', label: 'North Gable', wallIds: ['gw_top'], pitchRise: 6 },
    { id: 'g-west-int', label: 'Invalid Tie-In Gable', wallIds: ['gw_left'], pitchRise: 6 },
  ];

  const res = measureFloor('floor-addition-tie-in', state);
  validateContributionSet(res.rows);

  // 1. Closed shell footprint preserved -> subfloor & joists still measured
  assert.equal(res.shell.status, 'closed');
  assert.ok(res.measuredGroups.some((g) => g.code === 'floor.platform.subfloor.sf' && g.quantity > 300));

  // 2. Interior tie-in wall (gw_left) emits ZERO exterior sheathing, WRB, cladding, or rim-band envelope
  assert.equal(
    res.rows.filter(
      (r) =>
        (r.elementId === 'gw_left' || r.wallId === 'gw_left') &&
        (r.family === '06_exterior_sheathing' ||
          r.family === '07_housewrap' ||
          r.family === '08_exterior_cladding')
    ).length,
    0
  );
  // Interior tie-in wall emits interior 2x4 framing instead of exterior 2x6 framing
  assert.ok(
    res.rows.some(
      (r) =>
        r.elementId === 'gw_left' &&
        r.family === '04_interior_wall_framing' &&
        r.code === 'floor.wall.plates.lf'
    )
  );

  // 3. North exterior gable measures cleanly (exact mitered exterior span) and produces a North compass canvas overlay,
  //    while the tie-in interior wall cannot host a gable (flagged unquantified)
  const northSpan = res.shell.wallExteriorFaceLengths['gw_top'];
  const expectedNorthArea = (northSpan * northSpan * 6) / 48;
  const northGable = res.measuredGroups.find((g) => g.code === 'floor.gable.envelope.sheathing.sf');
  assert.ok(northGable && Math.abs(northGable.quantity - expectedNorthArea) < 1e-6);
  assert.ok(res.unquantifiedRows.some((r) => r.elementId === 'g-west-int'));

  const overlays = computeFloorGableCanvasOverlays(state, res.shells);
  const northOv = overlays.find((o) => o.gableId === 'g-north');
  assert.ok(northOv);
  assert.equal(northOv.orientationLabel, 'North');
  assert.equal(overlays.some((o) => o.gableId === 'g-west-int'), false);
});

test('FLR-TRIM-R1: 36"x48" window interior trim modes (omitted/picture_frame, stool_apron, none) emit exact net LF quantities without altering other opening or wall quantities', () => {
  const runCase = (mode?: 'picture_frame' | 'stool_apron' | 'none') => {
    const state = makeClosed20x15ExteriorShell();
    state.apertures = [
      {
        id: 'win_trim',
        wallId: 'pw1',
        offset: 6,
        width: 3.0,
        height: 4.0,
        sillHeight: 3.0,
        type: 'window_standard',
        ...(mode !== undefined ? { windowInteriorTrim: mode } : {}),
      },
    ];
    const res = measureFloor(`floor-trim-${mode ?? 'omitted'}`, state);
    validateContributionSet(res.rows);
    return res;
  };

  const resOmitted = runCase(undefined);
  const resPicture = runCase('picture_frame');
  const resStoolApron = runCase('stool_apron');
  const resNone = runCase('none');

  const groupQty = (res: ReturnType<typeof measureFloor>, code: string) =>
    res.measuredGroups.find((g) => g.code === code)?.quantity;

  // 1. Omitted resolves to 4-Side Picture Frame: 2 × (3 + 4) = 14 LF casing, no stool/apron
  for (const res of [resOmitted, resPicture]) {
    const casingRow = res.rows.find((r) => r.code === 'floor.trim.casing.window.lf');
    assert.ok(casingRow && casingRow.status === 'measured');
    assert.equal(casingRow.physicalId, 'aperture:win_trim:interior_casing');
    assert.equal(casingRow.family, '16_interior_trim_baseboard');
    assert.equal(casingRow.categoryId, 'interior_trim_baseboard');
    assert.equal(casingRow.source.reference, 'aperture:win_trim');
    assert.ok(Math.abs(casingRow.quantity - 14.0) < 1e-9);
    assert.equal(groupQty(res, 'floor.trim.stool.window.lf'), undefined);
    assert.equal(groupQty(res, 'floor.trim.apron.window.lf'), undefined);
  }

  // 2. Stool & Apron: 3 + 2×4 = 11 LF casing, 3 LF stool, 3 LF apron (distinct specs & physical IDs)
  const saCasing = resStoolApron.rows.find((r) => r.code === 'floor.trim.casing.window.lf');
  const saStool = resStoolApron.rows.find((r) => r.code === 'floor.trim.stool.window.lf');
  const saApron = resStoolApron.rows.find((r) => r.code === 'floor.trim.apron.window.lf');
  assert.ok(saCasing && saCasing.status === 'measured');
  assert.ok(saStool && saStool.status === 'measured');
  assert.ok(saApron && saApron.status === 'measured');
  assert.equal(saCasing.physicalId, 'aperture:win_trim:interior_casing');
  assert.equal(saStool.physicalId, 'aperture:win_trim:window_stool');
  assert.equal(saApron.physicalId, 'aperture:win_trim:window_apron');
  assert.notEqual(saStool.specification, saApron.specification);
  assert.notEqual(saStool.specification, saCasing.specification);
  for (const row of [saCasing, saStool, saApron]) {
    assert.equal(row.family, '16_interior_trim_baseboard');
    assert.equal(row.categoryId, 'interior_trim_baseboard');
    assert.equal(row.unit, 'LF');
    assert.equal(row.source.reference, 'aperture:win_trim');
  }
  assert.ok(Math.abs(saCasing.quantity - 11.0) < 1e-9);
  assert.ok(Math.abs(saStool.quantity - 3.0) < 1e-9);
  assert.ok(Math.abs(saApron.quantity - 3.0) < 1e-9);

  // 3. None / Drywall Return: excludes all window interior casing, stool, and apron; infers zero drywall
  assert.equal(groupQty(resNone, 'floor.trim.casing.window.lf'), undefined);
  assert.equal(groupQty(resNone, 'floor.trim.stool.window.lf'), undefined);
  assert.equal(groupQty(resNone, 'floor.trim.apron.window.lf'), undefined);
  assert.equal(
    resNone.rows.filter(
      (r) => r.elementId === 'win_trim' && r.family === '16_interior_trim_baseboard'
    ).length,
    0
  );

  // 4. Unaffected quantities across all 4 modes: schedule, area, header, exterior trim, sheathing, drywall
  const baselineSheathing = groupQty(resOmitted, 'floor.wall.exterior.sheathing.sf');
  const baselineDrywall = groupQty(resOmitted, 'floor.wall.drywall.12.sf');
  for (const res of [resOmitted, resPicture, resStoolApron, resNone]) {
    assert.equal(groupQty(res, 'floor.opening.window.count'), 1);
    assert.ok(Math.abs((groupQty(res, 'floor.opening.window.area.sf') ?? 0) - 12.0) < 1e-9);
    assert.ok(Math.abs((groupQty(res, 'floor.structural.header.2x8.lf') ?? 0) - 6.5) < 1e-9);
    assert.ok(Math.abs((groupQty(res, 'floor.opening.exterior_trim.fin.lf') ?? 0) - 14.0) < 1e-9);
    assert.equal(groupQty(res, 'floor.wall.exterior.sheathing.sf'), baselineSheathing);
    assert.equal(groupQty(res, 'floor.wall.drywall.12.sf'), baselineDrywall);
  }
});

test('FLR-TRIM-R1: mixed window trim configurations roll up casing into one unified group and preserve door casing', () => {
  const state = makeClosed20x15ExteriorShell();
  state.apertures = [
    { id: 'w_pf', wallId: 'pw1', offset: 2, width: 3.0, height: 4.0, sillHeight: 3.0, type: 'window_standard', windowInteriorTrim: 'picture_frame' },
    { id: 'w_sa', wallId: 'pw1', offset: 8, width: 3.0, height: 4.0, sillHeight: 3.0, type: 'window_standard', windowInteriorTrim: 'stool_apron' },
    { id: 'w_none', wallId: 'pw1', offset: 14, width: 3.0, height: 4.0, sillHeight: 3.0, type: 'window_standard', windowInteriorTrim: 'none' },
    { id: 'd_ext', wallId: 'pw2', offset: 5, width: 3.0, height: 80 / 12, type: 'door_exterior' },
  ];

  const res = measureFloor('floor-trim-mixed', state);
  validateContributionSet(res.rows);

  const casingGroups = res.measuredGroups.filter((g) => g.code === 'floor.trim.casing.window.lf');
  assert.equal(casingGroups.length, 1);
  assert.ok(Math.abs(casingGroups[0].quantity - 25.0) < 1e-9); // 14 + 11 + 0
  assert.deepEqual(casingGroups[0].sourceElementIds, ['w_pf', 'w_sa']);

  const stoolGroup = res.measuredGroups.find((g) => g.code === 'floor.trim.stool.window.lf');
  const apronGroup = res.measuredGroups.find((g) => g.code === 'floor.trim.apron.window.lf');
  assert.ok(stoolGroup && Math.abs(stoolGroup.quantity - 3.0) < 1e-9);
  assert.deepEqual(stoolGroup.sourceElementIds, ['w_sa']);
  assert.ok(apronGroup && Math.abs(apronGroup.quantity - 3.0) < 1e-9);
  assert.deepEqual(apronGroup.sourceElementIds, ['w_sa']);

  // Door casing and window schedule unaffected
  const doorCasing = res.measuredGroups.find((g) => g.code === 'floor.trim.casing.door.lf');
  assert.ok(doorCasing && Math.abs(doorCasing.quantity - (2 * (80 / 12) + 3.0)) < 1e-9);
  assert.equal(res.measuredGroups.find((g) => g.code === 'floor.opening.window.count')?.quantity, 3);
  assert.ok(Math.abs((res.measuredGroups.find((g) => g.code === 'floor.opening.window.area.sf')?.quantity ?? 0) - 36.0) < 1e-9);
});

test('QA-B1-01: getApertureGeometry uses canonical start-jamb offset across short and long walls', () => {
  const nodes: CadNode[] = [
    { id: 'n1', x: 0, y: 0 },
    { id: 'n2', x: 5, y: 0 },
  ];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const shortWall: CadWall = {
    id: 'w_short',
    startNodeId: 'n1',
    endNodeId: 'n2',
    thickness: 4.5 / 12,
    height: 8,
    wallType: 'interior_2x4',
    customStudSpacing: 16,
    finishExterior: 'none',
    insulationType: 'none',
  };

  // 3' door on a 5' wall (wallLen < 2 * width) must move freely across [0, 2]
  const apLeft: Aperture = { id: 'd1', wallId: 'w_short', offset: 0.25, width: 3, height: 80 / 12, type: 'door_passage' };
  const gLeft = getApertureGeometry(apLeft, shortWall, nodeMap)!;
  assert.ok(Math.abs(gLeft.start.x - 0.25) < 1e-9);
  assert.ok(Math.abs(gLeft.center.x - 1.75) < 1e-9);
  assert.ok(Math.abs(gLeft.end.x - 3.25) < 1e-9);

  const apRight: Aperture = { ...apLeft, offset: 1.75 };
  const gRight = getApertureGeometry(apRight, shortWall, nodeMap)!;
  assert.ok(Math.abs(gRight.start.x - 1.75) < 1e-9);
  assert.ok(Math.abs(gRight.center.x - 3.25) < 1e-9);
  assert.ok(Math.abs(gRight.end.x - 4.75) < 1e-9);

  // Out-of-bounds offsets clamp cleanly to [0, wallLen - width]
  const gLow = getApertureGeometry({ ...apLeft, offset: -1 }, shortWall, nodeMap)!;
  assert.ok(Math.abs(gLow.start.x - 0) < 1e-9 && Math.abs(gLow.end.x - 3) < 1e-9);
  const gHigh = getApertureGeometry({ ...apLeft, offset: 4 }, shortWall, nodeMap)!;
  assert.ok(Math.abs(gHigh.start.x - 2) < 1e-9 && Math.abs(gHigh.end.x - 5) < 1e-9);
});

test('QA-B1-02: healCollinearWallsAtNodes preserves exact world coordinates across normal and reversed wall segments', () => {
  const nodes: CadNode[] = [
    { id: 'nA', x: 0, y: 0 },
    { id: 'm1', x: 5, y: 0 },
    { id: 'nB', x: 10, y: 0 },
  ];
  // Both segments reversed relative to merged nA -> nB
  const walls: CadWall[] = [
    { id: 'w1', startNodeId: 'm1', endNodeId: 'nA', thickness: 4.5 / 12, height: 8, wallType: 'interior_2x4', customStudSpacing: 16, finishExterior: 'none', insulationType: 'none' },
    { id: 'w2', startNodeId: 'nB', endNodeId: 'm1', thickness: 4.5 / 12, height: 8, wallType: 'interior_2x4', customStudSpacing: 16, finishExterior: 'none', insulationType: 'none' },
  ];
  const apertures: Aperture[] = [
    { id: 'ap1', wallId: 'w1', offset: 0.5, width: 3.0, height: 80 / 12, type: 'door_passage' },
    { id: 'ap2', wallId: 'w2', offset: 0.75, width: 2.5, height: 4.0, sillHeight: 3.0, type: 'window_standard' },
  ];

  const preMap = new Map(nodes.map((n) => [n.id, n]));
  const preG1 = getApertureGeometry(apertures[0], walls[0], preMap)!;
  const preG2 = getApertureGeometry(apertures[1], walls[1], preMap)!;

  const healed = healCollinearWallsAtNodes(nodes, walls, apertures, ['m1']);
  assert.equal(healed.walls.length, 1);
  assert.equal(healed.nodes.length, 2);

  const postMap = new Map(healed.nodes.map((n) => [n.id, n]));
  const healedWall = healed.walls[0];
  const postG1 = getApertureGeometry(healed.apertures.find((a) => a.id === 'ap1')!, healedWall, postMap)!;
  const postG2 = getApertureGeometry(healed.apertures.find((a) => a.id === 'ap2')!, healedWall, postMap)!;

  const spanOf = (g: { start: { x: number }; end: { x: number } }) => [Math.min(g.start.x, g.end.x), Math.max(g.start.x, g.end.x)];
  const [pre1Min, pre1Max] = spanOf(preG1);
  const [post1Min, post1Max] = spanOf(postG1);
  assert.ok(Math.abs(post1Min - pre1Min) < 1e-6 && Math.abs(post1Max - pre1Max) < 1e-6);

  const [pre2Min, pre2Max] = spanOf(preG2);
  const [post2Min, post2Max] = spanOf(postG2);
  assert.ok(Math.abs(post2Min - pre2Min) < 1e-6 && Math.abs(post2Max - pre2Max) < 1e-6);
});

test('QA-B2-01: vinyl_board_batten emits distinct cladding rows separate from vinyl_siding and new window styles emit clean labels', () => {
  const state = makeClosed20x15ExteriorShell();
  state.walls = state.walls.map((w, idx) => ({
    ...w,
    exteriorEnvelope: {
      sheathing: 'osb_7_16',
      wrb: 'separate_housewrap',
      cladding: idx % 2 === 0 ? 'vinyl_siding' : 'vinyl_board_batten',
    },
  }));
  state.apertures = [
    { id: 'win_sh', wallId: state.walls[0].id, offset: 2, width: 3, height: 4, sillHeight: 3, type: 'window_standard', windowStyle: 'single_hung' },
    { id: 'win_dh', wallId: state.walls[0].id, offset: 7, width: 3, height: 4, sillHeight: 3, type: 'window_standard', windowStyle: 'double_hung' },
    { id: 'win_aw', wallId: state.walls[0].id, offset: 12, width: 3, height: 2, sillHeight: 5, type: 'window_standard', windowStyle: 'awning' },
  ];

  const res = measureFloor('floor-qa-b2', state);
  validateContributionSet(res.rows);

  const lapRow = res.measuredGroups.find(
    (g) => g.code === 'floor.wall.cladding.vinyl_siding.sf' && g.specification === 'Vinyl Horizontal / Lap Siding'
  );
  const bbRow = res.measuredGroups.find(
    (g) => g.code === 'floor.wall.cladding.vinyl_board_batten.sf' && g.specification === 'Vinyl Board & Batten / Vertical Siding'
  );
  assert.ok(lapRow && lapRow.quantity > 0, 'Expected Vinyl Horizontal / Lap Siding row');
  assert.ok(bbRow && bbRow.quantity > 0, 'Expected Vinyl Board & Batten / Vertical Siding row');

  const winSpecs = res.rows
    .filter((r) => r.code === 'floor.opening.window.count')
    .map((r) => r.specification)
    .sort();
  assert.deepEqual(winSpecs, [
    '36" × 24" Awning Window',
    '36" × 48" Double-Hung Window',
    '36" × 48" Single-Hung Window',
  ]);
});

test('WETROOM-R1 Test A: Room tile underlayment (none/ditra/ditra_heat), custom coverage %, 240V opt-in, and custom shower footprint deduction', () => {
  const state = makeExterior10x10Baseline();
  const room = state.rooms[0];
  room.name = 'Primary Ensuite';
  room.floorFinish = 'porcelain_tile';
  // 1. Existing/omitted tileUnderlaymentMode must evaluate strictly as 'none' (no silent DITRA)
  const baseRes = measureFloor('floor-wetroom-a', state);
  validateContributionSet(baseRes.rows);
  const baseTile = baseRes.measuredGroups.find((g) => g.code === 'floor.finish.flooring.porcelain_tile.sf')!;
  const baseCeil = baseRes.measuredGroups.find((g) => g.code === 'floor.ceiling.drywall.12.sf')!;
  assert.ok(baseTile.quantity > 70, 'Expected net interior tile SF');
  assert.equal(baseRes.rows.filter((r) => r.code.startsWith('floor.wetroom.')).length, 0);
  assert.equal(baseRes.rows.filter((r) => r.code === 'floor.mep.electrical.radiant_thermostat.count').length, 0);

  // 2. ditra_uncoupling emits Schluter-DITRA membrane at full netRoomFloorSf; prefab shower does NOT deduct
  room.tileUnderlaymentMode = 'ditra_uncoupling';
  state.stamps = [
    {
      id: 'sh_prefab',
      type: 'plumbing_shower',
      x: 5,
      y: 5,
      parentType: 'room',
      parentId: room.id,
      showerMode: 'prefab',
    },
  ];
  const ditraRes = measureFloor('floor-wetroom-a', state);
  validateContributionSet(ditraRes.rows);
  const ditraTile = ditraRes.measuredGroups.find((g) => g.code === 'floor.finish.flooring.porcelain_tile.sf')!;
  const ditraMem = ditraRes.measuredGroups.find((g) => g.code === 'floor.wetroom.membrane.ditra.sf')!;
  assert.ok(Math.abs(ditraTile.quantity - baseTile.quantity) < 1e-9);
  assert.ok(Math.abs(ditraMem.quantity - baseTile.quantity) < 1e-9);
  assert.equal(ditraMem.categoryId, 'wet_room_tile');
  assert.equal(ditraMem.specification, 'Schluter-DITRA Uncoupling Membrane');

  // 3. Switching shower to custom_tiled (5' x 3' = 15 SF) deducts 15 SF from room flooring, membrane & heating cable, NOT ceiling
  room.tileUnderlaymentMode = 'ditra_heat';
  room.heatedFloorCoveragePct = undefined; // default 80%
  room.heatedFloorDedicated240v = false;
  state.stamps[0] = {
    ...state.stamps[0],
    showerMode: 'custom_tiled',
    showerWidth: 5.0,
    showerDepth: 3.0,
  };
  const heat80Res = measureFloor('floor-wetroom-a', state);
  validateContributionSet(heat80Res.rows);
  const expectedNetFloor = baseTile.quantity - 15;
  const heatTile = heat80Res.measuredGroups.find((g) => g.code === 'floor.finish.flooring.porcelain_tile.sf')!;
  const heatCeil = heat80Res.measuredGroups.find((g) => g.code === 'floor.ceiling.drywall.12.sf')!;
  const heatMem = heat80Res.measuredGroups.find((g) => g.code === 'floor.wetroom.membrane.ditra_heat.sf')!;
  const heatCable = heat80Res.measuredGroups.find((g) => g.code === 'floor.wetroom.heating_cable.ditra_heat.sf')!;
  const thermo = heat80Res.measuredGroups.find((g) => g.code === 'floor.mep.electrical.radiant_thermostat.count')!;
  assert.ok(Math.abs(heatTile.quantity - expectedNetFloor) < 1e-9);
  assert.ok(Math.abs(heatCeil.quantity - baseCeil.quantity) < 1e-9, 'Ceiling area must remain full net room polygon');
  assert.ok(Math.abs(heatMem.quantity - expectedNetFloor) < 1e-9);
  assert.ok(Math.abs(heatCable.quantity - expectedNetFloor * 0.8) < 1e-9);
  assert.equal(thermo.quantity, 1);
  assert.equal(thermo.family, '21_electrical_lighting');
  assert.equal(thermo.categoryId, 'electrical_switches');
  assert.equal(heat80Res.measuredGroups.find((g) => g.code === 'floor.mep.electrical.heated_floor_240v.count'), undefined);

  // 4. Custom coverage 65% + opt-in 240V circuit callout
  room.heatedFloorCoveragePct = 65;
  room.heatedFloorDedicated240v = true;
  const heat65Res = measureFloor('floor-wetroom-a', state);
  validateContributionSet(heat65Res.rows);
  const cable65 = heat65Res.measuredGroups.find((g) => g.code === 'floor.wetroom.heating_cable.ditra_heat.sf')!;
  const circuit240 = heat65Res.measuredGroups.find((g) => g.code === 'floor.mep.electrical.heated_floor_240v.count')!;
  assert.ok(Math.abs(cable65.quantity - expectedNetFloor * 0.65) < 1e-9);
  assert.equal(circuit240.quantity, 1);
  assert.equal(circuit240.family, '21_electrical_lighting');
  assert.equal(circuit240.categoryId, 'electrical_outlets');

  // 5. Scope filtering: room selection includes BOTH room heated floor rows AND custom shower fixture rows
  const roomScoped = filterFloorMeasurementResult(heat65Res, {
    kind: 'selection',
    label: 'Primary Ensuite',
    selectedWallIds: [],
    selectedRoomIds: [room.id],
    selectedNodeIds: [],
    selectedElementIds: [room.id],
    owningShellIds: [],
    includeOwningShellPlatform: false,
  });
  assert.ok(roomScoped.measuredGroups.some((g) => g.code === 'floor.wetroom.membrane.ditra_heat.sf'));
  assert.ok(roomScoped.measuredGroups.some((g) => g.code === 'floor.mep.electrical.radiant_thermostat.count'));
  assert.ok(roomScoped.measuredGroups.some((g) => g.code === 'floor.mep.electrical.heated_floor_240v.count'));
  assert.ok(roomScoped.measuredGroups.some((g) => g.code === 'floor.wetroom.shower.wall_tile.sf'));
  assert.ok(roomScoped.measuredGroups.some((g) => g.code === 'floor.mep.plumbing.shower.count'));
});

test('WETROOM-R1 Test B: Parametric custom shower 2/3-wall math, tiled ceiling, pan/drain/curb/barrier-free, waterproofing, tile edge, glass, niches, shelves & benches', () => {
  const state = makeExterior10x10Baseline();
  const room = state.rooms[0];

  // Case 1: 3-wall alcove 60"x36" (5'x3') x 8' H, tiled ceiling, custom tiled pan, kerdi_line drain, barrier_free, kerdi_sheet, tile edge, door_inline 78" H, 2 niches, 1 corner shelf, built_in_kerdi bench
  state.stamps = [
    {
      id: 'sh_custom_1',
      type: 'plumbing_shower',
      x: 5,
      y: 5,
      parentType: 'room',
      parentId: room.id,
      showerMode: 'custom_tiled',
      showerWidth: 5.0,
      showerDepth: 3.0,
      showerWallCount: 3,
      showerTileHeight: 8.0,
      showerTileCeiling: true,
      showerPanType: 'custom_tiled',
      showerDrainType: 'kerdi_line',
      showerCurbType: 'barrier_free',
      showerWaterproofing: 'kerdi_sheet',
      showerIncludeTileEdge: true,
      showerGlassType: 'door_inline',
      showerGlassHeight: 6.5,
      showerNicheCount: 2,
      showerCornerShelfCount: 1,
      showerBenchType: 'built_in_kerdi',
    },
  ];
  const res1 = measureFloor('floor-wetroom-b1', state);
  validateContributionSet(res1.rows);
  const byCode1 = (code: string) => res1.measuredGroups.find((g) => g.code === code);

  assert.equal(byCode1('floor.mep.plumbing.shower.count')?.quantity, 1);
  assert.equal(byCode1('floor.mep.plumbing.shower.count')?.specification, 'Shower Valve & Trim');
  // 3 walls: (5 + 2*3) * 8 = 88 SF + ceiling 5*3 = 15 SF => 103 SF
  assert.ok(Math.abs((byCode1('floor.wetroom.shower.wall_tile.sf')?.quantity ?? 0) - 103) < 1e-9);
  // Pan mosaic: 5*3 = 15 SF
  assert.ok(Math.abs((byCode1('floor.wetroom.shower.floor_tile.sf')?.quantity ?? 0) - 15) < 1e-9);
  // Waterproofing: 103 + 15 = 118 SF
  assert.ok(Math.abs((byCode1('floor.wetroom.waterproofing.kerdi.sf')?.quantity ?? 0) - 118) < 1e-9);
  // Barrier-free: 0 curb, basis notes Barrier-Free (Recessed Subfloor)
  assert.equal(byCode1('floor.wetroom.shower.curb.count'), undefined);
  const panRow1 = res1.rows.find((r) => r.code === 'floor.wetroom.shower.floor_tile.sf')!;
  const wpRow1 = res1.rows.find((r) => r.code === 'floor.wetroom.waterproofing.kerdi.sf')!;
  assert.match(panRow1.basis, /Barrier-Free \(Recessed Subfloor\)/);
  assert.match(wpRow1.basis, /Barrier-Free \(Recessed Subfloor\)/);
  // Drain, tile edge, glass, niche, shelf, bench
  assert.equal(byCode1('floor.wetroom.shower.drain.kerdi_line.count')?.quantity, 1);
  assert.ok(Math.abs((byCode1('floor.wetroom.shower.tile_edge.lf')?.quantity ?? 0) - 16) < 1e-9);
  const glass1 = byCode1('floor.wetroom.shower.glass.door_inline.count')!;
  assert.equal(glass1.quantity, 1);
  assert.equal(
    glass1.specification,
    '10mm Frameless Shower Glass — Hinged Door + Inline Panel (10mm Clear Tempered, Hinges & Standard D-Handle, 78" H)'
  );
  assert.equal(byCode1('floor.wetroom.shower.niche.count')?.quantity, 2);
  assert.equal(byCode1('floor.wetroom.shower.corner_shelf.count')?.quantity, 1);
  assert.equal(byCode1('floor.wetroom.shower.bench.kerdi.count')?.quantity, 1);

  // Case 2: 2-wall corner 48"x36" (4'x3') x 7.5' H, no ceiling, prefab_pan (suppresses drain & curb), liquid_applied, tile edge disabled, corner_90 80" H, folding_teak bench
  state.stamps = [
    {
      id: 'sh_custom_2',
      type: 'plumbing_shower',
      x: 5,
      y: 5,
      parentType: 'room',
      parentId: room.id,
      showerMode: 'custom_tiled',
      showerWidth: 4.0,
      showerDepth: 3.0,
      showerWallCount: 2,
      showerTileHeight: 7.5,
      showerTileCeiling: false,
      showerPanType: 'prefab_pan',
      showerDrainType: 'kerdi_square', // must be suppressed on prefab_pan
      showerCurbType: 'curbed', // must be suppressed on prefab_pan
      showerWaterproofing: 'liquid_applied',
      showerIncludeTileEdge: false,
      showerGlassType: 'corner_90',
      showerGlassHeight: 80 / 12,
      showerBenchType: 'folding_teak',
    },
  ];
  const res2 = measureFloor('floor-wetroom-b2', state);
  validateContributionSet(res2.rows);
  const byCode2 = (code: string) => res2.measuredGroups.find((g) => g.code === code);

  // 2 walls: (4 + 3) * 7.5 = 52.5 SF; waterproofing = 52.5 SF (prefab pan excluded)
  assert.ok(Math.abs((byCode2('floor.wetroom.shower.wall_tile.sf')?.quantity ?? 0) - 52.5) < 1e-9);
  assert.ok(Math.abs((byCode2('floor.wetroom.waterproofing.liquid.sf')?.quantity ?? 0) - 52.5) < 1e-9);
  assert.equal(byCode2('floor.wetroom.shower.floor_tile.sf'), undefined);
  assert.equal(byCode2('floor.mep.plumbing.shower_pan.count')?.quantity, 1);
  assert.equal(byCode2('floor.mep.plumbing.shower_pan.count')?.family, '22_plumbing_fixtures');
  assert.equal(byCode2('floor.wetroom.shower.drain.kerdi_square.count'), undefined);
  assert.equal(byCode2('floor.wetroom.shower.curb.count'), undefined);
  assert.equal(byCode2('floor.wetroom.shower.tile_edge.lf'), undefined);
  assert.equal(byCode2('floor.wetroom.shower.bench.folding_teak.count')?.quantity, 1);
  const glass2 = byCode2('floor.wetroom.shower.glass.corner_90.count')!;
  assert.equal(
    glass2.specification,
    '10mm Frameless Shower Glass — 90° Corner Enclosure (10mm Clear Tempered, Hinges & Standard D-Handle, 80" H)'
  );

  // Case 3: curbed custom pan with default kerdi_square drain + fixed_panel glass + waterproofing none
  state.stamps = [
    {
      id: 'sh_custom_3',
      type: 'plumbing_shower',
      x: 5,
      y: 5,
      parentType: 'room',
      parentId: room.id,
      showerMode: 'custom_tiled',
      showerWaterproofing: 'none',
      showerGlassType: 'fixed_panel',
    },
  ];
  const res3 = measureFloor('floor-wetroom-b3', state);
  validateContributionSet(res3.rows);
  const byCode3 = (code: string) => res3.measuredGroups.find((g) => g.code === code);
  assert.equal(byCode3('floor.wetroom.shower.drain.kerdi_square.count')?.quantity, 1);
  assert.equal(byCode3('floor.wetroom.shower.curb.count')?.quantity, 1);
  assert.equal(byCode3('floor.wetroom.waterproofing.kerdi.sf'), undefined);
  assert.equal(byCode3('floor.wetroom.waterproofing.liquid.sf'), undefined);
  assert.equal(
    byCode3('floor.wetroom.shower.glass.fixed_panel.count')?.specification,
    '10mm Frameless Shower Glass — Fixed Panel (10mm Clear Tempered, Hinges & Standard D-Handle, 78" H)'
  );
});

test('Floor Visual Offsets: interior-to-exterior T-junction, interior-to-interior T-junction host & branch, L-corners (2x4 & mixed 2x4/2x6), and free endpoint', () => {
  const tExt = 6.5 / 12;
  const t2x4 = 4.5 / 12;
  const t2x6Int = 6.5 / 12;

  // 1. Interior-to-Exterior T-junction (and exterior pass-through)
  {
    const nodes: CadNode[] = [
      { id: 'n1', x: 0, y: 0 },
      { id: 'm1', x: 5, y: 0 },
      { id: 'n2', x: 10, y: 0 },
      { id: 'n3', x: 10, y: 10 },
      { id: 'm2', x: 5, y: 10 },
      { id: 'n4', x: 0, y: 10 },
    ];
    const walls: CadWall[] = [
      { id: 'e1a', startNodeId: 'n1', endNodeId: 'm1', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e1b', startNodeId: 'm1', endNodeId: 'n2', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e2', startNodeId: 'n2', endNodeId: 'n3', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e3a', startNodeId: 'n3', endNodeId: 'm2', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e3b', startNodeId: 'm2', endNodeId: 'n4', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e4', startNodeId: 'n4', endNodeId: 'n1', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'p_mid', startNodeId: 'm1', endNodeId: 'm2', thickness: t2x4, height: 9, wallType: 'interior_2x4' },
    ];
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const pMid = walls.find((w) => w.id === 'p_mid')!;
    const e1a = walls.find((w) => w.id === 'e1a')!;

    const pVis = computePartitionVisualEndpointOffsets(pMid, walls, nodeMap, false);
    assert.ok(Math.abs(pVis.startOffset - -3.25 / 12) < 1e-6);
    assert.ok(Math.abs(pVis.endOffset - -3.25 / 12) < 1e-6);
    assert.deepEqual(computePartitionVisualEndpointOffsets(e1a, walls, nodeMap, true), {
      startOffset: 0,
      endOffset: 0,
    });
  }

  // 2. Interior-to-Interior T-junction (continuous host halves meet flush at 0; branch retracts -2.25")
  {
    const nodes: CadNode[] = [
      { id: 'n1', x: 0, y: 0 },
      { id: 'mTop', x: 5, y: 0 },
      { id: 'n2', x: 10, y: 0 },
      { id: 'mRight', x: 10, y: 5 },
      { id: 'n3', x: 10, y: 10 },
      { id: 'mBot', x: 5, y: 10 },
      { id: 'n4', x: 0, y: 10 },
      { id: 'mMid', x: 5, y: 5 },
    ];
    const walls: CadWall[] = [
      { id: 'e1a', startNodeId: 'n1', endNodeId: 'mTop', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e1b', startNodeId: 'mTop', endNodeId: 'n2', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e2a', startNodeId: 'n2', endNodeId: 'mRight', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e2b', startNodeId: 'mRight', endNodeId: 'n3', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e3a', startNodeId: 'n3', endNodeId: 'mBot', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e3b', startNodeId: 'mBot', endNodeId: 'n4', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e4', startNodeId: 'n4', endNodeId: 'n1', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'p_v1', startNodeId: 'mTop', endNodeId: 'mMid', thickness: t2x4, height: 9, wallType: 'interior_2x4' },
      { id: 'p_v2', startNodeId: 'mMid', endNodeId: 'mBot', thickness: t2x4, height: 9, wallType: 'interior_2x4' },
      { id: 'p_h', startNodeId: 'mMid', endNodeId: 'mRight', thickness: t2x4, height: 9, wallType: 'interior_2x4' },
    ];
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const pv1 = walls.find((w) => w.id === 'p_v1')!;
    const pv2 = walls.find((w) => w.id === 'p_v2')!;
    const ph = walls.find((w) => w.id === 'p_h')!;

    const v1Off = computePartitionVisualEndpointOffsets(pv1, walls, nodeMap, false);
    const v2Off = computePartitionVisualEndpointOffsets(pv2, walls, nodeMap, false);
    const hOff = computePartitionVisualEndpointOffsets(ph, walls, nodeMap, false);

    assert.ok(Math.abs(v1Off.startOffset - -3.25 / 12) < 1e-6);
    assert.equal(v1Off.endOffset, 0);
    assert.equal(v2Off.startOffset, 0);
    assert.ok(Math.abs(v2Off.endOffset - -3.25 / 12) < 1e-6);
    assert.ok(Math.abs(hOff.startOffset - -2.25 / 12) < 1e-6);
    assert.ok(Math.abs(hOff.endOffset - -3.25 / 12) < 1e-6);
  }

  // 3a. Interior-to-Interior 90° L-corner (equal-thickness 2x4 bathroom corner) + FLR-05B invariance
  {
    const nodes: CadNode[] = [
      { id: 'n1', x: 0, y: 0 },
      { id: 'mTop', x: 6, y: 0 },
      { id: 'n2', x: 10, y: 0 },
      { id: 'mRight', x: 10, y: 5 },
      { id: 'n3', x: 10, y: 10 },
      { id: 'n4', x: 0, y: 10 },
      { id: 'corner', x: 6, y: 5 },
    ];
    const walls: CadWall[] = [
      { id: 'e1a', startNodeId: 'n1', endNodeId: 'mTop', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e1b', startNodeId: 'mTop', endNodeId: 'n2', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e2a', startNodeId: 'n2', endNodeId: 'mRight', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e2b', startNodeId: 'mRight', endNodeId: 'n3', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e3', startNodeId: 'n3', endNodeId: 'n4', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e4', startNodeId: 'n4', endNodeId: 'n1', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'p_leg1', startNodeId: 'mTop', endNodeId: 'corner', thickness: t2x4, height: 9, wallType: 'interior_2x4' },
      { id: 'p_leg2', startNodeId: 'corner', endNodeId: 'mRight', thickness: t2x4, height: 9, wallType: 'interior_2x4' },
    ];
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const leg1 = walls.find((w) => w.id === 'p_leg1')!;
    const leg2 = walls.find((w) => w.id === 'p_leg2')!;

    const leg1Vis = computePartitionVisualEndpointOffsets(leg1, walls, nodeMap, false);
    const leg2Vis = computePartitionVisualEndpointOffsets(leg2, walls, nodeMap, false);

    assert.ok(Math.abs(leg1Vis.startOffset - -3.25 / 12) < 1e-6);
    assert.ok(Math.abs(leg1Vis.endOffset - 2.25 / 12) < 1e-6);
    assert.ok(Math.abs(leg2Vis.startOffset - 2.25 / 12) < 1e-6);
    assert.ok(Math.abs(leg2Vis.endOffset - -3.25 / 12) < 1e-6);

    // Measurement helper remains strictly unchanged (FLR-05B decoupling check)
    const leg1Meas = computePartitionEndpointSetbacks(leg1, walls, nodeMap, false);
    assert.ok(Math.abs(leg1Meas.startSetback - 3.25 / 12) < 1e-6);
    assert.ok(Math.abs(leg1Meas.endSetback - 2.25 / 12) < 1e-6);
  }

  // 3b. Mixed-thickness Interior-to-Interior L-corner (2x4 meeting 2x6 plumbing wall):
  //     each leg extends by +other.thickness / 2 to terminate flush at both outer faces
  {
    const nodes: CadNode[] = [
      { id: 'a', x: 0, y: 0 },
      { id: 'c', x: 6, y: 0 },
      { id: 'b', x: 6, y: 6 },
    ];
    const walls: CadWall[] = [
      { id: 'w_2x4', startNodeId: 'a', endNodeId: 'c', thickness: t2x4, height: 9, wallType: 'interior_2x4' },
      { id: 'w_plumb', startNodeId: 'c', endNodeId: 'b', thickness: t2x6Int, height: 9, wallType: 'plumbing_2x6' },
    ];
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const w2x4Off = computePartitionVisualEndpointOffsets(walls[0], walls, nodeMap, false);
    const wPlumbOff = computePartitionVisualEndpointOffsets(walls[1], walls, nodeMap, false);

    assert.equal(w2x4Off.startOffset, 0);
    assert.ok(Math.abs(w2x4Off.endOffset - 3.25 / 12) < 1e-6);
    assert.ok(Math.abs(wPlumbOff.startOffset - 2.25 / 12) < 1e-6);
    assert.equal(wPlumbOff.endOffset, 0);
  }

  // 4. Free endpoint (degree 1): stub interior partition starting on exterior wall
  {
    const nodes: CadNode[] = [
      { id: 'n1', x: 0, y: 0 },
      { id: 'm1', x: 5, y: 0 },
      { id: 'n2', x: 10, y: 0 },
      { id: 'freeEnd', x: 5, y: 4 },
    ];
    const walls: CadWall[] = [
      { id: 'e1a', startNodeId: 'n1', endNodeId: 'm1', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'e1b', startNodeId: 'm1', endNodeId: 'n2', thickness: tExt, height: 9, wallType: 'exterior_2x6' },
      { id: 'stub', startNodeId: 'm1', endNodeId: 'freeEnd', thickness: t2x4, height: 9, wallType: 'interior_2x4' },
    ];
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const stubOff = computePartitionVisualEndpointOffsets(walls[2], walls, nodeMap, false);

    assert.ok(Math.abs(stubOff.startOffset - -3.25 / 12) < 1e-6);
    assert.equal(stubOff.endOffset, 0);
  }
});

test('Dimensional Joist Stock Cap & OBC Auto Bearing Lines: 32\'-4" Floor 2x10_spf splits into 3 bays, manual override triggers advisory + 16\'/20\' cap, i_joist/floor_truss exempt, and opt-in beam LF zero double-counting', () => {
  const makeShell = (widthFt: number, depthFt: number): FloorplanState => {
    const base = createBlankProject();
    const t = 6.5 / 12;
    const ext = [
      { x: 0, y: 0 },
      { x: widthFt, y: 0 },
      { x: widthFt, y: depthFt },
      { x: 0, y: depthFt },
    ];
    const cl = convertPolygonToCenterlineNodes(ext, t, 'exterior_face');
    const nodes = cl.map((p, i) => ({ id: `span_n${i + 1}`, x: p.x, y: p.y }));
    const walls: CadWall[] = [
      { id: 'sw1', startNodeId: 'span_n1', endNodeId: 'span_n2', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
      { id: 'sw2', startNodeId: 'span_n2', endNodeId: 'span_n3', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
      { id: 'sw3', startNodeId: 'span_n3', endNodeId: 'span_n4', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
      { id: 'sw4', startNodeId: 'span_n4', endNodeId: 'span_n1', thickness: t, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    ];
    return { ...base, nodes, walls, rooms: detectRoomFaces(nodes, walls, [], 9) };
  };

  // 1. 40' x 32'-4" (32.3333') Floor 2x10_spf @ 16" O.C. (OBC max 14.0') -> 2 auto bearing lines, 3 bays (10.78' bay + 1.0' drop lap = 11.78' -> 12' Stock)
  const span32_4 = 32 + 4 / 12;
  const state32 = makeShell(40, span32_4);
  state32.floorPlatform = { system: '2x10_spf', subfloor: 'osb_34_tg', joistSpacingInches: 16, rimBoard: true };
  const res32 = measureFloor('flr-32-4', state32);
  validateContributionSet(res32.rows);

  const calc32 = computeFloorPlatformFraming(res32.shell, state32.floorPlatform);
  assert.equal(calc32.requiredInteriorBeams, 2);
  assert.equal(calc32.effectiveInteriorBeams, 2);
  assert.equal(calc32.bays, 3);
  assert.equal(calc32.stockLengthFt, 12);
  assert.equal(calc32.obcAdvisory, null);

  const joists32 = res32.measuredGroups.find((g) => g.code === 'floor.platform.joists.count')!;
  const joistsLf32 = res32.measuredGroups.find((g) => g.code === 'floor.platform.joists.lf')!;
  // joistRuns = ceil(40 / (16/12)) + 1 = 31; 31 * 3 bays = 93 EA; raw geometric LF = 31 * 32.3333'
  assert.equal(joists32.quantity, 93);
  assert.equal(joists32.specification, '2x10 SPF · 12\' Stock @ 16" O.C.');
  assert.ok(Math.abs(joistsLf32.quantity - 31 * span32_4) < 1e-6);
  // Default bearingBeamSpec === 'none' emits zero platform beam rows
  assert.equal(res32.rows.some((r) => r.code.startsWith('floor.structural.beam.')), false);

  // 34' span with 2x10_spf @ 16" O.C.: 3 bays (11.333' + 1.0' drop lap = 12.333' -> 14' Stock; flush -> 12' Stock)
  const state34 = makeShell(40, 34);
  state34.floorPlatform = { system: '2x10_spf', subfloor: 'osb_34_tg', joistSpacingInches: 16, rimBoard: true, bearingBeamPlacement: 'drop' };
  const res34Drop = measureFloor('flr-34-drop', state34);
  assert.equal(
    res34Drop.measuredGroups.find((g) => g.code === 'floor.platform.joists.count')?.specification,
    '2x10 SPF · 14\' Stock @ 16" O.C.'
  );
  state34.floorPlatform.bearingBeamPlacement = 'flush';
  const res34Flush = measureFloor('flr-34-flush', state34);
  assert.equal(
    res34Flush.measuredGroups.find((g) => g.code === 'floor.platform.joists.count')?.specification,
    '2x10 SPF · 12\' Stock @ 16" O.C.'
  );

  // 2. Manual override below OBC limit (0 interior bearing lines on 32'-4" span):
  //    emits non-blocking OBC advisory while still enforcing 16' commercial stock cap (and 20' when preset is 20)
  state32.floorPlatform = {
    system: '2x10_spf',
    subfloor: 'osb_34_tg',
    joistSpacingInches: 16,
    rimBoard: true,
    bearingLinesAuto: false,
    intermediateBearingLines: 0,
    bearingBeamPlacement: 'drop',
  };
  const override16 = computeFloorPlatformFraming(res32.shell, state32.floorPlatform, {
    maxDimensionalJoistStockFt: 16,
  });
  assert.ok(override16.obcAdvisory && /exceeds OBC max 14\.0'/.test(override16.obcAdvisory));
  assert.equal(override16.effectiveInteriorBeams, 0);
  assert.equal(override16.piecesPerRun, 3); // ceil(32.333 / 16) = 3 safety-net pieces
  assert.ok(override16.stockLengthFt <= 16);
  assert.equal(override16.stockLengthFt, 12);

  const override20 = computeFloorPlatformFraming(res32.shell, state32.floorPlatform, {
    maxDimensionalJoistStockFt: 20,
  });
  assert.ok(override20.obcAdvisory !== null);
  assert.equal(override20.piecesPerRun, 2); // ceil(32.333 / 20) = 2 safety-net pieces (16.167 + 1.0 = 17.167 -> 18' stock)
  assert.equal(override20.stockLengthFt, 18);
  assert.ok(override20.stockLengthFt <= 20);

  // 3. Engineered systems (`i_joist` and `floor_truss`) remain exempt from 16' dimensional cap and OBC splitting,
  //    emit primary LF with zero fabricated stock text, and route run counts + optional layout inputs as informational EA.
  state32.floorPlatform = {
    system: 'i_joist',
    subfloor: 'osb_34_tg',
    joistSpacingInches: 16,
    rimBoard: true,
    framingDepthInches: 14,
  };
  const calcIJoist = computeFloorPlatformFraming(res32.shell, state32.floorPlatform);
  assert.equal(calcIJoist.stockLengthFt, null);
  assert.equal(calcIJoist.effectiveInteriorBeams, 0);
  const resIJoist = measureFloor('flr-ijoist-32', state32);
  const iJoistRow = resIJoist.measuredGroups.find((g) => g.code === 'floor.platform.joists.i_joist.lf')!;
  const iJoistRunInfo = resIJoist.informationalGroups.find(
    (g) => g.code === 'floor.platform.joists.engineered.count'
  )!;
  assert.ok(Math.abs(iJoistRow.quantity - 31 * span32_4) < 1e-6);
  assert.equal(iJoistRow.specification, '14" Engineered I-Joist @ 16" O.C.');
  assert.equal(iJoistRow.specification.includes('Stock'), false);
  assert.equal(iJoistRunInfo.quantity, 31);
  assert.equal(iJoistRunInfo.informational, true);

  // Opt-in engineered member length (20') -> spacing-derived equivalent piece count ceil(1002.3333 / 20) = 51 EA;
  // changing spacing to 24" O.C. recalculates total LF (21 * 32.3333 = 679.0 LF) -> ceil(679 / 20) = 34 EA without inventing bearing walls.
  state32.floorPlatform = {
    ...state32.floorPlatform,
    engineeredMemberLengthFt: 20,
  };
  const resIJoistLayout16 = measureFloor('flr-ijoist-layout-16', state32);
  const layoutInfo16 = resIJoistLayout16.informationalGroups.find(
    (g) => g.code === 'floor.platform.joists.engineered.layout.count'
  )!;
  assert.equal(layoutInfo16.quantity, 51);
  assert.equal(layoutInfo16.informational, true);

  state32.floorPlatform = {
    ...state32.floorPlatform,
    joistSpacingInches: 24,
  };
  const calcIJoist24 = computeFloorPlatformFraming(res32.shell, state32.floorPlatform);
  assert.equal(calcIJoist24.effectiveInteriorBeams, 0);
  assert.equal(calcIJoist24.engineeredEquivalentPieceCount, 34);
  const resIJoistLayout24 = measureFloor('flr-ijoist-layout-24', state32);
  assert.equal(
    resIJoistLayout24.informationalGroups.find((g) => g.code === 'floor.platform.joists.engineered.layout.count')
      ?.quantity,
    34
  );

  // Opt-in confirmed supplier shop-drawing piece count alongside member length -> informational confirmed schedule, zero double-counting in measuredGroups
  state32.floorPlatform = {
    system: 'floor_truss',
    subfloor: 'osb_34_tg',
    joistSpacingInches: 16,
    rimBoard: true,
    framingDepthInches: 16,
    engineeredMemberLengthFt: 32.5,
    engineeredConfirmedPieceCount: 33,
  };
  const resTruss = measureFloor('flr-truss-32', state32);
  const trussRow = resTruss.measuredGroups.find((g) => g.code === 'floor.platform.joists.floor_truss.lf')!;
  const trussRunInfo = resTruss.informationalGroups.find(
    (g) => g.code === 'floor.platform.joists.engineered.count'
  )!;
  const trussConfirmedInfo = resTruss.informationalGroups.find(
    (g) => g.code === 'floor.platform.joists.engineered.confirmed.count'
  )!;
  assert.ok(Math.abs(trussRow.quantity - 31 * span32_4) < 1e-6);
  assert.equal(trussRow.specification, '16" Floor Truss @ 16" O.C.');
  assert.equal(trussRow.specification.includes('Stock'), false);
  assert.equal(trussRunInfo.quantity, 31);
  assert.equal(trussConfirmedInfo.quantity, 33);
  assert.equal(trussConfirmedInfo.informational, true);
  assert.equal(
    resTruss.measuredGroups.filter((g) => g.code.startsWith('floor.platform.joists.')).length,
    1
  );

  // 4. Opt-in Floor platform support beam LF emits cleanly and remains independent of standalone Beam Segment stamps
  state32.floorPlatform = {
    system: '2x10_spf',
    subfloor: 'osb_34_tg',
    joistSpacingInches: 16,
    rimBoard: true,
    bearingBeamSpec: '3ply_2x10_spf',
    bearingBeamPlacement: 'drop',
  };
  state32.stamps = [
    {
      id: 'st_beam_1',
      type: 'beam_segment',
      x: 10,
      y: 10,
      parentType: 'canvas',
      length: 12,
      beamSpec: '2ply_lvl',
    },
  ];
  const resWithBeam = measureFloor('flr-beam-optin', state32);
  validateContributionSet(resWithBeam.rows);
  const platBeam = resWithBeam.measuredGroups.find((g) => g.code === 'floor.structural.beam.2x10.lf');
  const stampBeam = resWithBeam.measuredGroups.find((g) => g.code === 'floor.structural.beam.lvl.lf');
  assert.ok(platBeam && stampBeam);
  // 2 interior bearing lines x 40' run x 3 plies = 240 LF; standalone stamp 12' x 2 plies = 24 LF
  assert.ok(Math.abs(platBeam.quantity - 240) < 1e-6);
  assert.ok(Math.abs(stampBeam.quantity - 24) < 1e-6);

  // 5. Polygon line-clipping helper handles L-shaped footprints accurately
  const lPoly = [
    { x: 0, y: 0 },
    { x: 30, y: 0 },
    { x: 30, y: 10 },
    { x: 15, y: 10 },
    { x: 15, y: 20 },
    { x: 0, y: 20 },
  ];
  const segLow = clipAxisLineToPolygon(lPoly, { x: 0, y: 1 }, { x: 1, y: 0 }, 5);
  const segHigh = clipAxisLineToPolygon(lPoly, { x: 0, y: 1 }, { x: 1, y: 0 }, 15);
  assert.equal(segLow.length, 1);
  assert.ok(Math.abs(segLow[0].end.x - segLow[0].start.x - 30) < 1e-6);
  assert.equal(segHigh.length, 1);
  assert.ok(Math.abs(segHigh[0].end.x - segHigh[0].start.x - 15) < 1e-6);
});
