import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankProject } from '../src/engine/samplePlans';
import { measureFloor } from '../src/engine/measurements/floor/measureFloor';
import { resolveStudLengthSpec } from '../src/engine/measurements/floor/wallMeasurements';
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

test('Fixture F01 — 4-Wall Rectangular Enclosure with Window (20x15, 9ft, 16" O.C.) rolls up into single unified rows', () => {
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
      { id: 'wE', startNodeId: 'c2', endNodeId: 'c3', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
      { id: 'wS', startNodeId: 'c3', endNodeId: 'c4', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
      { id: 'wW', startNodeId: 'c4', endNodeId: 'c1', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16, finishExterior: 'vinyl_siding', insulationType: 'mineral_wool_batt_r22' },
    ],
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

  // Gross = 70 × 9 = 630 SF; Aperture = 12 SF; Net = 618.00 SF
  const byCode = (code: string) => result.measuredGroups.filter((g) => g.code === code);
  for (const code of [
    'floor.wall.exterior.sheathing.sf',
    'floor.wall.exterior.housewrap.sf',
    'floor.wall.cladding.vinyl_siding.sf',
    'floor.wall.insulation.mineral_wool_batt_r22.sf',
    'floor.wall.drywall.12.sf',
  ]) {
    const matches = byCode(code);
    assert.equal(matches.length, 1, `Expected single aggregated row for ${code}`);
    assert.equal(matches[0].quantity, 618);
  }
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
