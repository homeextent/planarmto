import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRoofGeometryProvider,
  isRoofDrawingTool,
  resolveRoofPrimitive,
} from '../src/components/roof/roofCanvasAdapter';
import {
  applyStandalonePlaneOverhang,
  commitPolygonRoofAssembly,
  commitRectangularRoofAssembly,
  commitRoofOpening,
  commitRoofPlane,
  commitRoofSurface,
  DEFAULT_RESIDENTIAL_OVERHANG_FT,
  DEFAULT_ROOF_DRAFT_OPTIONS,
} from '../src/components/roof/roofDirectController';
import {
  DraftingModifierController,
  DraftingSnapEngine,
  getHudOverrideLabel,
} from '../src/components/cad';
import { measureRoof } from '../src/engine/measurements/roofMeasurements';

function makeAllocator(prefix = 'r') {
  let seq = 0;
  return () => `${prefix}-${++seq}`;
}

test('roofCanvasAdapter: tool classification and primitive constraints', () => {
  assert.equal(isRoofDrawingTool('roof_generate'), true);
  assert.equal(isRoofDrawingTool('roof_plane'), true);
  assert.equal(isRoofDrawingTool('roof_opening'), true);
  assert.equal(isRoofDrawingTool('roof_soffit'), true);
  assert.equal(isRoofDrawingTool('roof_insulation'), true);
  assert.equal(isRoofDrawingTool('roof_edge'), false);
  assert.equal(isRoofDrawingTool('roof_vertex'), false);
  assert.equal(isRoofDrawingTool('select'), false);

  const rectAsm = resolveRoofPrimitive('roof_generate', 'rectangle', 'rectangle');
  assert.deepEqual(rectAsm, {
    primitive: 'rectangle',
    chained: false,
    constraint: { requiresOrtho: false, isRectangleDiagonal: true },
  });

  const polyAsm = resolveRoofPrimitive('roof_generate', 'rectangle', 'polygon');
  assert.deepEqual(polyAsm, {
    primitive: 'polygon',
    chained: false,
    constraint: { requiresOrtho: true, isRectangleDiagonal: false },
  });

  // Verify HUD badge stays synced to ortho_locked even when Hold-S pauses snaps
  const mods = new DraftingModifierController();
  const base = mods.resolve({ orthoToggle: false, gridSnap: true, gridSnapSize: 1 }, polyAsm!.constraint);
  assert.equal(base.effectiveOrtho, true);
  assert.equal(base.hudBadge, 'ortho_locked');
  assert.equal(getHudOverrideLabel(base), 'Ortho 90° locked by tool');

  mods.setHoldSActive(true);
  const holdS = mods.resolve({ orthoToggle: false, gridSnap: true, gridSnapSize: 1 }, polyAsm!.constraint);
  assert.equal(holdS.effectiveOrtho, true);
  assert.equal(holdS.snapsEnabled, false);
  assert.equal(holdS.hudBadge, 'ortho_locked');
  assert.equal(getHudOverrideLabel(holdS), 'Snaps paused (Hold S) — tool requires Ortho 90°');

  // Freeform roof plane allows Hold-S to release Ortho
  const polyPlane = resolveRoofPrimitive('roof_plane', 'polygon', 'rectangle');
  assert.equal(polyPlane?.constraint.requiresOrtho, false);
  const planeHoldS = mods.resolve({ orthoToggle: true, gridSnap: true, gridSnapSize: 1 }, polyPlane!.constraint);
  assert.equal(planeHoldS.effectiveOrtho, false);
  assert.equal(planeHoldS.hudBadge, 'freeform_hold_s');
});

test('roofDirectController: rectangular assemblies (hip, gable, shed, flat) commit directly and reconcile', () => {
  const hip = commitRectangularRoofAssembly(
    [],
    { x: 0, y: 0 },
    { x: 40, y: 30 },
    { ...DEFAULT_ROOF_DRAFT_OPTIONS, assemblyType: 'hip', assemblyPitch: 6 },
    makeAllocator('hip')
  );
  assert.equal(hip.ok, true);
  if (!hip.ok) return;
  assert.equal(hip.created.filter((e) => e.kind === 'roofPlane').length, 4);
  assert.equal(hip.created.filter((e) => e.kind === 'roofEdge').length, 9);
  const hipEaves = hip.created.filter(
    (e): e is Extract<typeof e, { kind: 'roofEdge' }> =>
      e.kind === 'roofEdge' && e.edgeType === 'eave'
  );
  const hipInteriors = hip.created.filter(
    (e): e is Extract<typeof e, { kind: 'roofEdge' }> =>
      e.kind === 'roofEdge' && (e.edgeType === 'hip' || e.edgeType === 'ridge')
  );
  assert.equal(hipEaves.length, 4);
  for (const eave of hipEaves) {
    assert.equal(eave.applicability?.fascia, 'included');
    assert.equal(eave.applicability?.gutter, 'included');
    assert.equal(eave.applicability?.soffit, 'included');
    assert.ok(Math.abs((eave.physicalOverhang?.depthFt ?? 0) - 16 / 12) < 1e-6);
  }
  for (const interior of hipInteriors) {
    assert.equal(interior.applicability?.fascia, 'excluded');
    assert.equal(interior.applicability?.gutter, 'excluded');
    assert.equal(interior.applicability?.soffit, 'excluded');
  }
  const hipSoffits = hip.created.filter(
    (e) => e.kind === 'roofSurface' && e.purpose === 'soffit' && Boolean(e.derivation)
  );
  const hipInsulations = hip.created.filter(
    (e) => e.kind === 'roofSurface' && e.purpose === 'insulation'
  );
  assert.equal(hipSoffits.length, 4);
  assert.equal(hipInsulations.length, 0);

  const hipLedger = measureRoof('roof-1', hip.nextEntities);
  const projected = hipLedger.rows
    .filter((r) => r.code === 'roof.projected')
    .reduce((s, r) => (r.status === 'measured' ? s + r.quantity : s), 0);
  assert.ok(Math.abs(projected - 1200) < 1e-6);

  const gable = commitRectangularRoofAssembly(
    [],
    { x: 0, y: 0 },
    { x: 40, y: 30 },
    { ...DEFAULT_ROOF_DRAFT_OPTIONS, assemblyType: 'gable', assemblyPitch: 8, ridge: 'vertical' },
    makeAllocator('gable')
  );
  assert.equal(gable.ok, true);
  if (gable.ok) assert.equal(gable.created.filter((e) => e.kind === 'roofPlane').length, 2);

  const shed = commitRectangularRoofAssembly(
    [],
    { x: 0, y: 0 },
    { x: 40, y: 30 },
    { ...DEFAULT_ROOF_DRAFT_OPTIONS, assemblyType: 'shed', assemblyPitch: 4, direction: 90 },
    makeAllocator('shed')
  );
  assert.equal(shed.ok, true);
  if (shed.ok) assert.equal(shed.created.filter((e) => e.kind === 'roofPlane').length, 1);

  const flat = commitRectangularRoofAssembly(
    [],
    { x: 0, y: 0 },
    { x: 40, y: 30 },
    { ...DEFAULT_ROOF_DRAFT_OPTIONS, assemblyType: 'flat', assemblyPitch: 6 },
    makeAllocator('flat')
  );
  assert.equal(flat.ok, true);
  if (flat.ok) {
    const plane = flat.created.find((e) => e.kind === 'roofPlane');
    assert.equal(plane?.kind === 'roofPlane' ? plane.pitchRise : null, 0);
  }
});

test('roofDirectController: orthogonal L-shape polygon hip assembly commits directly', () => {
  const lShape = [
    { x: 0, y: 0 },
    { x: 40, y: 0 },
    { x: 40, y: 20 },
    { x: 20, y: 20 },
    { x: 20, y: 40 },
    { x: 0, y: 40 },
  ];
  const res = commitPolygonRoofAssembly('roof-1', [], lShape, 6, makeAllocator('poly'));
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.created.filter((e) => e.kind === 'roofPlane').length, 6);
  const valleys = res.created.filter((e) => e.kind === 'roofEdge' && e.edgeType === 'valley');
  assert.equal(valleys.length, 1);
  assert.equal(
    res.created.filter(
      (e) => e.kind === 'roofSurface' && e.purpose === 'soffit' && Boolean(e.derivation)
    ).length,
    6
  );
  assert.equal(
    res.created.filter((e) => e.kind === 'roofSurface' && e.purpose === 'insulation').length,
    0
  );
  const ledger = measureRoof('roof-1', res.nextEntities);
  const projected = ledger.rows
    .filter((r) => r.code === 'roof.projected')
    .reduce((s, r) => (r.status === 'measured' ? s + r.quantity : s), 0);
  assert.ok(Math.abs(projected - 1200) < 1e-6);
});

test('roofDirectController: standalone plane, opening containment, and manual surfaces preserve unquantified pending inputs', () => {
  const planeRes = commitRoofPlane(
    [],
    [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 20 },
      { x: 0, y: 20 },
    ],
    null,
    makeAllocator('p')
  );
  assert.equal(planeRes.ok, true);
  if (!planeRes.ok) return;
  const planeId = planeRes.created[0].id;
  assert.equal(planeRes.created[0].kind === 'roofPlane' ? planeRes.created[0].pitchRise : -1, null);

  // Opening outside parent fails cleanly
  const badOpening = commitRoofOpening(
    planeRes.nextEntities,
    planeId,
    [
      { x: 30, y: 30 },
      { x: 35, y: 30 },
      { x: 35, y: 35 },
      { x: 30, y: 35 },
    ],
    makeAllocator('o')
  );
  assert.equal(badOpening.ok, false);

  // Opening inside parent commits cleanly
  const goodOpening = commitRoofOpening(
    planeRes.nextEntities,
    planeId,
    [
      { x: 4, y: 4 },
      { x: 8, y: 4 },
      { x: 8, y: 8 },
      { x: 4, y: 8 },
    ],
    makeAllocator('o')
  );
  assert.equal(goodOpening.ok, true);

  // Manual soffit & insulation default to horizontal basis (pitchRise: 0) with no silent insulation material default
  const insRes = commitRoofSurface(
    goodOpening.ok ? goodOpening.nextEntities : planeRes.nextEntities,
    'insulation',
    [
      { x: 25, y: 0 },
      { x: 35, y: 0 },
      { x: 35, y: 10 },
      { x: 25, y: 10 },
    ],
    makeAllocator('s')
  );
  assert.equal(insRes.ok, true);
  if (insRes.ok) {
    const surf = insRes.created[0];
    assert.equal(surf.kind, 'roofSurface');
    if (surf.kind === 'roofSurface') {
      assert.equal(surf.surfaceBasis, 'horizontal');
      assert.equal(surf.pitchRise, 0);
      assert.equal(surf.insulationType, undefined);
    }
  }

  const soffitRes = commitRoofSurface(
    insRes.ok ? insRes.nextEntities : planeRes.nextEntities,
    'soffit',
    [
      { x: 40, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 4 },
      { x: 40, y: 4 },
    ],
    makeAllocator('sf')
  );
  assert.equal(soffitRes.ok, true);
  if (soffitRes.ok) {
    const surf = soffitRes.created[0];
    assert.equal(surf.kind, 'roofSurface');
    if (surf.kind === 'roofSurface') {
      assert.equal(surf.surfaceBasis, 'horizontal');
      assert.equal(surf.pitchRise, 0);
    }
    const soffitLedger = measureRoof('roof-1', soffitRes.nextEntities);
    const soffitRow = soffitLedger.rows.find((r) => r.elementId === surf.id && r.code === 'roof.soffit.area');
    assert.equal(soffitRow?.status, 'measured');
  }

  // Geometry provider feeds DraftingSnapEngine with deduplicated vertices and edges
  const provider = createRoofGeometryProvider(planeRes.nextEntities, []);
  const engine = new DraftingSnapEngine();
  const snap = engine.resolve({ x: 20.1, y: 0.1 }, provider, {
    scalePxPerFt: 24,
    modifiers: new DraftingModifierController().resolve({
      orthoToggle: false,
      gridSnap: false,
      gridSnapSize: 1,
    }),
    nowMs: 1000,
  });
  assert.equal(snap.kind, 'vertex');
  assert.deepEqual(snap.point, { x: 20, y: 0 });
});

test('roofDirectController: applyStandalonePlaneOverhang auto-classifies eaves and derives 16" soffit atomically', () => {
  const alloc = makeAllocator('standalone');
  const planeRes = commitRoofPlane(
    [],
    [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 20 },
      { x: 0, y: 20 },
    ],
    6,
    alloc
  );
  assert.equal(planeRes.ok, true);
  if (!planeRes.ok) return;
  const planeId = planeRes.created[0].id;

  const overhangRes = applyStandalonePlaneOverhang(
    planeRes.nextEntities,
    planeId,
    DEFAULT_RESIDENTIAL_OVERHANG_FT,
    alloc
  );
  assert.equal(overhangRes.ok, true);
  if (!overhangRes.ok) return;

  const edges = overhangRes.nextEntities.filter((e) => e.kind === 'roofEdge');
  const soffits = overhangRes.nextEntities.filter(
    (e) => e.kind === 'roofSurface' && e.purpose === 'soffit' && Boolean(e.derivation)
  );
  assert.equal(edges.length, 4);
  assert.equal(soffits.length, 4);

  const ledger = measureRoof('roof-1', overhangRes.nextEntities);
  const soffitArea = ledger.rows
    .filter((r) => r.code === 'roof.soffit.area' && r.status === 'measured')
    .reduce((sum, r) => sum + (r.status === 'measured' ? r.quantity : 0), 0);
  const expectedSoffit = 30 * 20 - (30 - 32 / 12) * (20 - 32 / 12);
  assert.ok(Math.abs(soffitArea - expectedSoffit) < 1e-6);
  assert.equal(ledger.warnings.some((w) => w.includes('boundary classification incomplete')), false);
  assert.equal(ledger.warnings.some((w) => w.includes('Insulation area not quantified')), false);
});
