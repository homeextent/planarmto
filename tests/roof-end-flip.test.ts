import test from 'node:test';
import assert from 'node:assert/strict';
import type { RoofEntity } from '../src/engine/measurements/measurementTypes';
import {
  commitPolygonRoofAssembly,
  commitRectangularRoofAssembly,
  commitRoofOpening,
  commitRoofPlane,
  DEFAULT_ROOF_DRAFT_OPTIONS,
} from '../src/components/roof/roofDirectController';
import {
  flipRoofAssemblyEnd,
  inspectRoofEndFlip,
} from '../src/engine/measurements/roofEndFlip';
import {
  measureRoof,
  slopeFactor,
} from '../src/engine/measurements/roofMeasurements';
import {
  replaceDerivedRoofGroup,
  sides,
  thermalDerivationSource,
  type Depths,
  type OrthogonalThermalSpec,
  type RectangularDerivationSpec,
} from '../src/engine/measurements/roofDerivation';
import {
  createProjectDocument,
  deserializeProjectDocument,
  serializeProjectDocument,
  workspaceRenderView,
} from '../src/engine/projectDocument';
import { createBlankProject } from '../src/engine/samplePlans';
import {
  addWorkspace,
  replaceSpecialistEntities,
  restoreWorkspaceSnapshot,
} from '../src/engine/workspaceController';

type Edge = Extract<RoofEntity, { kind: 'roofEdge' }>;
type Plane = Extract<RoofEntity, { kind: 'roofPlane' }>;

const near = (a: number, b: number, tol = 1e-6) =>
  assert.ok(Math.abs(a - b) <= tol, `Expected ${a} ≈ ${b} (tol ${tol})`);

function makeAllocator(prefix = 'flip') {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

function measuredSum(entities: RoofEntity[], code: string): number {
  const rows = measureRoof('roof-1', entities).rows.filter((r) => r.code === code);
  return rows.reduce((sum, r) => (r.status === 'measured' ? sum + r.quantity : sum), 0);
}

test('roofEndFlip: 40x30 rectangular Hip -> Half-Hip -> Full Gable -> Hip preserves area, overrides, overhangs & soffits', () => {
  const alloc = makeAllocator('rect');
  const hipRes = commitRectangularRoofAssembly(
    [],
    { x: 0, y: 0 },
    { x: 40, y: 30 },
    { ...DEFAULT_ROOF_DRAFT_OPTIONS, assemblyType: 'hip', assemblyPitch: 6 },
    alloc,
  );
  assert.equal(hipRes.ok, true);
  if (!hipRes.ok) return;

  // Apply custom user override on North eave (exclude gutter) to verify unaffected edges stay untouched
  const withOverride = hipRes.nextEntities.map((e) =>
    e.kind === 'roofEdge' && e.edgeType === 'eave' && e.start.y === 0 && e.end.y === 0
      ? { ...e, applicability: { ...e.applicability, gutter: 'excluded' as const } }
      : e,
  );

  // Add derived sloped thermal insulation to verify atomic reconciliation across flips
  const planeIds = withOverride.filter((e): e is Plane => e.kind === 'roofPlane').map((p) => p.id);
  const thermalSrc = thermalDerivationSource(withOverride, planeIds);
  assert.equal(thermalSrc.version, 1);
  const insSpec: RectangularDerivationSpec = {
    version: 1,
    groupId: 'roof-ins:1',
    purpose: 'insulation',
    basis: 'sloped',
    planeIds,
    edgeIds: sides.flatMap((s) => thermalSrc.boundary[s].edgeIds),
    depths: { north: 16 / 12, east: 16 / 12, south: 16 / 12, west: 16 / 12 } as Depths,
    exclusions: [],
    cornersConfirmed: false,
    boundaryConfirmed: true,
    material: 'blown cellulose',
  };
  const hipWithIns = replaceDerivedRoofGroup(withOverride, insSpec, alloc);

  // 1. Flip East eave (x = 40) -> Half-Hip (3 planes)
  const eastEave = hipWithIns.find(
    (e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'eave' && e.start.x === 40 && e.end.x === 40,
  )!;
  const inspectEast = inspectRoofEndFlip(hipWithIns, eastEave.id);
  assert.equal(inspectEast.eligible, true);
  if (inspectEast.eligible) assert.equal(inspectEast.direction, 'hip_to_gable');

  const halfHip = flipRoofAssemblyEnd(hipWithIns, eastEave.id, alloc);
  assert.equal(halfHip.filter((e) => e.kind === 'roofPlane').length, 3);
  near(measuredSum(halfHip, 'roof.projected'), 1200);
  near(measuredSum(halfHip, 'roof.gross'), 1200 * slopeFactor(6));
  near(measuredSum(halfHip, 'roof.edge.ridge'), 25); // 10 + 15
  near(measuredSum(halfHip, 'roof.edge.rake'), 30 * slopeFactor(6));

  // Verify flipped rake residential defaults + inherited 16" physicalOverhang
  const eastRakes = halfHip.filter(
    (e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'rake',
  );
  assert.equal(eastRakes.length, 2);
  for (const rake of eastRakes) {
    assert.equal(rake.applicability?.fascia, 'included');
    assert.equal(rake.applicability?.gutter, 'excluded');
    assert.equal(rake.applicability?.soffit, 'included');
    near(rake.physicalOverhang?.depthFt ?? 0, 16 / 12);
  }

  // Verify North eave user override was preserved verbatim
  const northEave = halfHip.find(
    (e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'eave' && e.start.y === 0 && e.end.y === 0,
  )!;
  assert.equal(northEave.applicability?.gutter, 'excluded');

  // Verify derived soffit and sloped insulation survived and conserve area
  const soffitCount = halfHip.filter((e) => e.kind === 'roofSurface' && e.purpose === 'soffit').length;
  assert.equal(soffitCount, 4);
  const expectedInnerArea = (40 - 32 / 12) * (30 - 32 / 12);
  near(measuredSum(halfHip, 'roof.insulation.sloped'), expectedInnerArea * slopeFactor(6));

  // 2. Flip West eave (x = 0) -> Full Gable (2 planes, 40 LF ridge, 0 hips)
  const westEave = halfHip.find(
    (e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'eave' && e.start.x === 0 && e.end.x === 0,
  )!;
  const fullGable = flipRoofAssemblyEnd(halfHip, westEave.id, alloc);
  assert.equal(fullGable.filter((e) => e.kind === 'roofPlane').length, 2);
  assert.equal(fullGable.filter((e) => e.kind === 'roofEdge' && e.edgeType === 'hip').length, 0);
  near(measuredSum(fullGable, 'roof.projected'), 1200);
  near(measuredSum(fullGable, 'roof.edge.ridge'), 40);
  near(measuredSum(fullGable, 'roof.edge.rake'), 60 * slopeFactor(6));
  near(measuredSum(fullGable, 'roof.insulation.sloped'), expectedInnerArea * slopeFactor(6));

  // 3. Flip East gable back to Hip -> 3 planes, 25 LF ridge
  const eastRake = fullGable.find(
    (e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'rake' && e.start.x === 40 && e.end.x === 40,
  )!;
  const backToHalfHip = flipRoofAssemblyEnd(fullGable, eastRake.id, alloc);
  assert.equal(backToHalfHip.filter((e) => e.kind === 'roofPlane').length, 3);
  near(measuredSum(backToHalfHip, 'roof.edge.ridge'), 25);

  // 4. Flip West gable back to Hip -> 4 planes, 10 LF ridge
  const westRake = backToHalfHip.find(
    (e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'rake' && e.start.x === 0 && e.end.x === 0,
  )!;
  const backToHip = flipRoofAssemblyEnd(backToHalfHip, westRake.id, alloc);
  assert.equal(backToHip.filter((e) => e.kind === 'roofPlane').length, 4);
  near(measuredSum(backToHip, 'roof.projected'), 1200);
  near(measuredSum(backToHip, 'roof.edge.ridge'), 10);
  near(measuredSum(backToHip, 'roof.edge.hip'), 90);
  near(measuredSum(backToHip, 'roof.insulation.sloped'), expectedInnerArea * slopeFactor(6));

  // Verify v3 round-trip and single-snapshot undo
  const blank = createProjectDocument(createBlankProject(), 'floor');
  const doc = addWorkspace(blank, 'roof', 'Roof', 'roof');
  const beforeDoc = replaceSpecialistEntities(doc, 'roof', hipWithIns);
  const beforeSnap = { view: workspaceRenderView(beforeDoc), measurements: hipWithIns };
  const afterDoc = replaceSpecialistEntities(beforeDoc, 'roof', halfHip);
  const persisted = deserializeProjectDocument(serializeProjectDocument(afterDoc));
  assert.equal(persisted.workspaces[1].measurements.filter((e) => e.kind === 'roofPlane').length, 3);
  const undone = restoreWorkspaceSnapshot(persisted, 'roof', beforeSnap);
  assert.equal(undone.workspaces[1].measurements.filter((e) => e.kind === 'roofPlane').length, 4);
});

test('roofEndFlip: 30x30 square Hip (0 ridges) -> Half-Hip (15 LF ridge) -> Full Gable (30 LF) -> Square Hip', () => {
  const alloc = makeAllocator('sq');
  const sqRes = commitRectangularRoofAssembly(
    [],
    { x: 0, y: 0 },
    { x: 30, y: 30 },
    { ...DEFAULT_ROOF_DRAFT_OPTIONS, assemblyType: 'hip', assemblyPitch: 6 },
    alloc,
  );
  assert.equal(sqRes.ok, true);
  if (!sqRes.ok) return;
  assert.equal(sqRes.nextEntities.filter((e) => e.kind === 'roofEdge' && e.edgeType === 'ridge').length, 0);

  const eastEave = sqRes.nextEntities.find(
    (e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'eave' && e.start.x === 30 && e.end.x === 30,
  )!;
  const half = flipRoofAssemblyEnd(sqRes.nextEntities, eastEave.id, alloc);
  assert.equal(half.filter((e) => e.kind === 'roofPlane').length, 3);
  near(measuredSum(half, 'roof.projected'), 900);
  near(measuredSum(half, 'roof.edge.ridge'), 15);

  const westEave = half.find(
    (e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'eave' && e.start.x === 0 && e.end.x === 0,
  )!;
  const full = flipRoofAssemblyEnd(half, westEave.id, alloc);
  assert.equal(full.filter((e) => e.kind === 'roofPlane').length, 2);
  near(measuredSum(full, 'roof.edge.ridge'), 30);

  // Flip both gables back -> square hip with 0 ridges again
  const eastRake = full.find(
    (e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'rake' && e.start.x === 30 && e.end.x === 30,
  )!;
  const backHalf = flipRoofAssemblyEnd(full, eastRake.id, alloc);
  near(measuredSum(backHalf, 'roof.edge.ridge'), 15);

  const westRake = backHalf.find(
    (e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'rake' && e.start.x === 0 && e.end.x === 0,
  )!;
  const backSq = flipRoofAssemblyEnd(backHalf, westRake.id, alloc);
  assert.equal(backSq.filter((e) => e.kind === 'roofPlane').length, 4);
  assert.equal(backSq.filter((e) => e.kind === 'roofEdge' && e.edgeType === 'ridge').length, 0);
  near(measuredSum(backSq, 'roof.projected'), 900);
});

test('roofEndFlip: orthogonal L-shape polygon wing flips Hip <-> Gable with v2 derived soffit & thermal insulation', () => {
  const alloc = makeAllocator('lpoly');
  const lShape = [
    { x: 0, y: 0 },
    { x: 40, y: 0 },
    { x: 40, y: 20 },
    { x: 20, y: 20 },
    { x: 20, y: 40 },
    { x: 0, y: 40 },
  ];
  const polyRes = commitPolygonRoofAssembly('roof-1', [], lShape, 6, alloc);
  assert.equal(polyRes.ok, true);
  if (!polyRes.ok) return;

  // Attach v2 orthogonal sloped thermal insulation
  const planeIds = polyRes.nextEntities.filter((e): e is Plane => e.kind === 'roofPlane').map((p) => p.id);
  const src = thermalDerivationSource(polyRes.nextEntities, planeIds);
  assert.equal(src.version, 2);
  const insSpec: OrthogonalThermalSpec = {
    version: 2,
    groupId: 'roof-ins-v2:1',
    purpose: 'insulation',
    basis: 'sloped',
    planeIds,
    edgeIds: src.segments.map((s) => s.edgeId),
    edgeInsets: src.segments.map((s) => ({ edgeId: s.edgeId, depthFt: 16 / 12 })),
    exclusions: [],
    boundaryConfirmed: true,
    material: 'mineral wool batt',
  };
  const lWithIns = replaceDerivedRoofGroup(polyRes.nextEntities, insSpec, alloc);
  const initialInsArea = measuredSum(lWithIns, 'roof.insulation.sloped');
  const initialSoffitArea = measuredSum(lWithIns, 'roof.soffit.area');

  // Flip East wing end (x = 40, y in [0, 20]) to Gable
  const eastWingEave = lWithIns.find(
    (e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'eave' && e.start.x === 40 && e.end.x === 40,
  )!;
  const flippedL = flipRoofAssemblyEnd(lWithIns, eastWingEave.id, alloc);
  assert.equal(flippedL.filter((e) => e.kind === 'roofPlane').length, 5);
  near(measuredSum(flippedL, 'roof.projected'), 1200);
  near(measuredSum(flippedL, 'roof.gross'), 1200 * slopeFactor(6));
  near(measuredSum(flippedL, 'roof.soffit.area'), initialSoffitArea);
  near(measuredSum(flippedL, 'roof.insulation.sloped'), initialInsArea);

  // Flip South wing end (y = 40, x in [0, 20]) to Gable as well
  const southWingEave = flippedL.find(
    (e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'eave' && e.start.y === 40 && e.end.y === 40,
  )!;
  const doubleGableL = flipRoofAssemblyEnd(flippedL, southWingEave.id, alloc);
  assert.equal(doubleGableL.filter((e) => e.kind === 'roofPlane').length, 4);
  near(measuredSum(doubleGableL, 'roof.projected'), 1200);
  near(measuredSum(doubleGableL, 'roof.soffit.area'), initialSoffitArea);
  near(measuredSum(doubleGableL, 'roof.insulation.sloped'), initialInsArea);

  // Flip East wing gable back to Hip
  const eastWingRake = doubleGableL.find(
    (e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'rake' && e.start.x === 40 && e.end.x === 40,
  )!;
  const restoredEast = flipRoofAssemblyEnd(doubleGableL, eastWingRake.id, alloc);
  assert.equal(restoredEast.filter((e) => e.kind === 'roofPlane').length, 5);
  near(measuredSum(restoredEast, 'roof.projected'), 1200);
  near(measuredSum(restoredEast, 'roof.soffit.area'), initialSoffitArea);
  near(measuredSum(restoredEast, 'roof.insulation.sloped'), initialInsArea);
});

test('roofEndFlip: guardrails reject openings on flipped end, shed/flat/standalone roofs, and short-ridge gables', () => {
  const alloc = makeAllocator('guard');

  // 1. Opening on hip end plane blocks Hip -> Gable
  const hipRes = commitRectangularRoofAssembly(
    [],
    { x: 0, y: 0 },
    { x: 40, y: 30 },
    { ...DEFAULT_ROOF_DRAFT_OPTIONS, assemblyType: 'hip', assemblyPitch: 6 },
    alloc,
  );
  assert.equal(hipRes.ok, true);
  if (!hipRes.ok) return;
  const eastEave = hipRes.nextEntities.find(
    (e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'eave' && e.start.x === 40 && e.end.x === 40,
  )!;
  const withOpening = commitRoofOpening(
    hipRes.nextEntities,
    eastEave.planeIds[0],
    [
      { x: 35, y: 13 },
      { x: 38, y: 13 },
      { x: 38, y: 17 },
      { x: 35, y: 17 },
    ],
    alloc,
  );
  assert.equal(withOpening.ok, true);
  if (!withOpening.ok) return;
  const openingInspect = inspectRoofEndFlip(withOpening.nextEntities, eastEave.id);
  assert.equal(openingInspect.eligible, false);
  assert.throws(() => flipRoofAssemblyEnd(withOpening.nextEntities, eastEave.id, alloc), /opening/i);

  // 2. Non-triangular side eave (North eave on 40x30 hip) is rejected
  const northEave = hipRes.nextEntities.find(
    (e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'eave' && e.start.y === 0 && e.end.y === 0,
  )!;
  assert.equal(inspectRoofEndFlip(hipRes.nextEntities, northEave.id).eligible, false);

  // 3. Short-ridge gable (15ft along ridge x 40ft wide) rejects Gable -> Hip
  const shortGable = commitRectangularRoofAssembly(
    [],
    { x: 0, y: 0 },
    { x: 15, y: 40 },
    { ...DEFAULT_ROOF_DRAFT_OPTIONS, assemblyType: 'gable', assemblyPitch: 6, ridge: 'horizontal' },
    alloc,
  );
  assert.equal(shortGable.ok, true);
  if (!shortGable.ok) return;
  const shortRake = shortGable.nextEntities.find(
    (e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'rake',
  )!;
  const shortInspect = inspectRoofEndFlip(shortGable.nextEntities, shortRake.id);
  assert.equal(shortInspect.eligible, false);
  if (!shortInspect.eligible) assert.match(shortInspect.reason, /ridge is too short/i);

  // 4. Shed & standalone planes rejected
  const shed = commitRectangularRoofAssembly(
    [],
    { x: 0, y: 0 },
    { x: 30, y: 20 },
    { ...DEFAULT_ROOF_DRAFT_OPTIONS, assemblyType: 'shed', assemblyPitch: 4, direction: 90 },
    alloc,
  );
  assert.equal(shed.ok, true);
  if (shed.ok) {
    const shedEave = shed.nextEntities.find((e): e is Edge => e.kind === 'roofEdge' && e.edgeType === 'eave')!;
    assert.equal(inspectRoofEndFlip(shed.nextEntities, shedEave.id).eligible, false);
  }

  const standalone = commitRoofPlane(
    [],
    [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 20 },
      { x: 0, y: 20 },
    ],
    6,
    alloc,
  );
  assert.equal(standalone.ok, true);
  if (standalone.ok) {
    assert.equal(inspectRoofEndFlip(standalone.nextEntities, standalone.created[0].id).eligible, false);
  }
});
