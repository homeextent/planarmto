import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DraftingModifierController,
  DraftingSnapEngine,
  DraftSessionController,
  cleanDraftPolygonVertices,
  cleanDraftPolylinePoints,
  getHudOverrideLabel,
  resolveDraftDimension,
  resolveDraftModifiers,
  resolveLineDimension,
  resolveRectangleDimension,
  resolveRigidDragDelta,
  type DraftingGeometryProvider,
} from '../src/components/cad';
import type { Point } from '../src/engine/measurements/measurementTypes';
import type { TrackingReference } from '../src/engine/objectSnapTracking';

function makeProvider(
  vertices: TrackingReference[] = [],
  segments: [Point, Point][] = [],
  draftPoints: Point[] = []
): DraftingGeometryProvider {
  return {
    getVertices: () => vertices,
    getSegments: () => segments,
    getDraftPoints: () => draftPoints,
  };
}

// ---------------------------------------------------------------------------
// 1. DraftingModifierController
// ---------------------------------------------------------------------------

test('DraftingModifierController: Ortho 90°, Shift, Hold-S freeform override & HUD sync', () => {
  const ctrl = new DraftingModifierController();
  const baseSettings = {
    orthoToggle: true,
    gridSnap: true,
    gridSnapSize: 1,
    angleSnapIncrement: 15,
  };

  // Normal Ortho active
  const r1 = ctrl.resolve(baseSettings);
  assert.equal(r1.effectiveOrtho, true);
  assert.equal(r1.snapsEnabled, true);
  assert.equal(r1.gridSnapEnabled, true);
  assert.equal(r1.freeformOverride, false);
  assert.equal(r1.hudBadge, 'ortho_active');

  // Hold-S releases both snaps and optional Ortho (never silently contradicts HUD)
  ctrl.setHoldSActive(true);
  const r2 = ctrl.resolve(baseSettings);
  assert.equal(r2.effectiveOrtho, false);
  assert.equal(r2.snapsEnabled, false);
  assert.equal(r2.gridSnapEnabled, false);
  assert.equal(r2.freeformOverride, true);
  assert.equal(r2.hudBadge, 'freeform_hold_s');
  assert.match(getHudOverrideLabel(r2) ?? '', /Freeform override/i);

  // Explicit tool ortho constraint stays locked under Hold-S with matching HUD badge
  const r3 = ctrl.resolve(baseSettings, { requiresOrtho: true });
  assert.equal(r3.effectiveOrtho, true);
  assert.equal(r3.snapsEnabled, false);
  assert.equal(r3.hudBadge, 'ortho_locked');
  assert.match(getHudOverrideLabel(r3) ?? '', /requires Ortho 90°/i);

  // Opposite-corner rectangle diagonal never locks to 90°
  ctrl.resetTransient();
  const r4 = ctrl.resolve(baseSettings, { isRectangleDiagonal: true });
  assert.equal(r4.effectiveOrtho, false);
  assert.equal(r4.snapsEnabled, true);
  assert.equal(r4.hudBadge, 'none');

  // Shift enables Ortho temporarily when orthoToggle is off
  ctrl.setShiftHeld(true);
  const r5 = ctrl.resolve({ ...baseSettings, orthoToggle: false });
  assert.equal(r5.effectiveOrtho, true);
  assert.equal(r5.hudBadge, 'ortho_active');

  // Blur / tool switch resets transient keys
  assert.equal(ctrl.resetTransient(), true);
  assert.equal(ctrl.isShiftHeld, false);
  assert.equal(ctrl.isHoldSActive, false);
  assert.equal(ctrl.resetTransient(), false);
});

// ---------------------------------------------------------------------------
// 2. DraftingSnapEngine
// ---------------------------------------------------------------------------

test('DraftingSnapEngine: close-vertex lock, sticky OSNAP (15px/30px), edge snap, grid & Hold-S bypass', () => {
  const engine = new DraftingSnapEngine();
  const scale = 10; // 10 px / ft -> 15px = 1.5 ft, 30px = 3.0 ft, 12px = 1.2 ft
  const mods = resolveDraftModifiers({
    orthoToggle: false,
    shiftHeld: false,
    holdSActive: false,
    gridSnap: true,
    gridSnapSize: 1,
  });

  const v1: TrackingReference = { id: 'v1', point: { x: 10, y: 10 } };
  const seg: [Point, Point] = [
    { x: 0, y: 20 },
    { x: 30, y: 20 },
  ];
  const draft: Point[] = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 8 },
  ];
  const provider = makeProvider([v1], [seg], draft);

  // Priority 1: Close-vertex lock within 15px (1.5 ft) of draft[0] = (0,0)
  const closeRes = engine.resolve({ x: 1.0, y: 0.5 }, provider, {
    scalePxPerFt: scale,
    modifiers: mods,
    canClosePolygon: true,
    nowMs: 1000,
  });
  assert.equal(closeRes.kind, 'close_vertex');
  assert.equal(closeRes.isClosingVertex, true);
  assert.deepEqual(closeRes.point, { x: 0, y: 0 });

  // Priority 2: Sticky OSNAP capture (<= 15px) & release hysteresis (<= 30px stays locked, > 30px releases)
  engine.reset();
  const snapCapture = engine.resolve({ x: 11.2, y: 10.0 }, provider, {
    scalePxPerFt: scale,
    modifiers: mods,
    nowMs: 1000,
  });
  assert.equal(snapCapture.kind, 'vertex');
  assert.deepEqual(snapCapture.point, { x: 10, y: 10 });

  // Move to 25px away (2.5 ft): still within 30px release radius -> stays locked
  const snapSticky = engine.resolve({ x: 12.5, y: 10.0 }, provider, {
    scalePxPerFt: scale,
    modifiers: mods,
    nowMs: 1050,
  });
  assert.equal(snapSticky.kind, 'vertex');
  assert.deepEqual(snapSticky.point, { x: 10, y: 10 });

  // Move to 31px away (3.1 ft): breaks lock -> falls through to grid snap
  const snapReleased = engine.resolve({ x: 13.1, y: 10.2 }, provider, {
    scalePxPerFt: scale,
    modifiers: mods,
    nowMs: 1100,
  });
  assert.equal(snapReleased.kind, 'grid');
  assert.deepEqual(snapReleased.point, { x: 13, y: 10 });

  // Priority 3: Edge snap (12px = 1.2 ft from y=20 segment)
  const edgeRes = engine.resolve({ x: 15.3, y: 20.9 }, provider, {
    scalePxPerFt: scale,
    modifiers: mods,
    nowMs: 1150,
  });
  assert.equal(edgeRes.kind, 'edge');
  assert.ok(Math.abs(edgeRes.point.x - 15.3) < 1e-6);
  assert.ok(Math.abs(edgeRes.point.y - 20) < 1e-6);

  // Hold-S bypasses vertex, edge, and grid snaps cleanly
  const freeMods = resolveDraftModifiers({
    orthoToggle: true,
    shiftHeld: false,
    holdSActive: true,
    gridSnap: true,
    gridSnapSize: 1,
  });
  const freeRes = engine.resolve({ x: 10.3, y: 10.4 }, provider, {
    scalePxPerFt: scale,
    modifiers: freeMods,
    nowMs: 1200,
  });
  assert.equal(freeRes.kind, 'free');
  assert.deepEqual(freeRes.point, { x: 10.3, y: 10.4 });
});

test('DraftingSnapEngine: OST 250ms dwell acquisition & dual-ray perpendicular intersection', () => {
  const engine = new DraftingSnapEngine();
  const scale = 10; // 10 px / ft
  const mods = resolveDraftModifiers({
    orthoToggle: false,
    shiftHeld: false,
    holdSActive: false,
    gridSnap: false,
    gridSnapSize: 1,
  });

  const refA: TrackingReference = { id: 'A', point: { x: 0, y: 10 } };
  const refB: TrackingReference = { id: 'B', point: { x: 20, y: 0 } };
  const provider = makeProvider([refA, refB], [], []);

  // Hover refA at t=0 -> pending dwell 250ms
  const r0 = engine.resolve({ x: 0.2, y: 10.1 }, provider, {
    scalePxPerFt: scale,
    modifiers: mods,
    nowMs: 0,
  });
  assert.equal(r0.pendingDwellMs, 250);
  assert.equal(engine.acquiredPrimary, null);

  // Dwell completes at t=260 -> refA acquired
  engine.resolve({ x: 0.2, y: 10.1 }, provider, {
    scalePxPerFt: scale,
    modifiers: mods,
    nowMs: 260,
  });
  assert.equal(engine.acquiredPrimary?.id, 'A');

  // Hover refB at t=500, then dwell completes at t=760 -> refB primary, refA shifts to secondary
  engine.resolve({ x: 20.1, y: 0.2 }, provider, {
    scalePxPerFt: scale,
    modifiers: mods,
    nowMs: 500,
  });
  engine.resolve({ x: 20.1, y: 0.2 }, provider, {
    scalePxPerFt: scale,
    modifiers: mods,
    nowMs: 760,
  });
  assert.equal(engine.acquiredPrimary?.id, 'B');
  assert.equal(engine.acquiredSecondary?.id, 'A');

  // Move near perpendicular intersection (20, 10) -> snaps to dual-ray intersection
  const dualRes = engine.resolve({ x: 20.5, y: 10.4 }, provider, {
    scalePxPerFt: scale,
    modifiers: mods,
    nowMs: 900,
  });
  assert.equal(dualRes.kind, 'ost_dual_intersection');
  assert.deepEqual(dualRes.point, { x: 20, y: 10 });
  assert.equal(dualRes.trackingGuides.length, 2);
});

// ---------------------------------------------------------------------------
// 3. DraftSessionController
// ---------------------------------------------------------------------------

test('DraftSessionController: line (chained), rectangle, polygon cleanup & double-click micro-vertex guard', () => {
  const session = new DraftSessionController();

  // Chained line mode
  session.start('line', { chained: true });
  assert.equal(session.addPoint({ x: 0, y: 0 }, { screenX: 0, screenY: 0, timeMs: 0 }).type, 'point_added');
  // Micro-vertex click (< 6px within 300ms) is ignored
  assert.equal(
    session.addPoint({ x: 0.2, y: 0.1 }, { screenX: 2, screenY: 1, timeMs: 100 }).type,
    'ignored_micro_vertex'
  );
  const seg1 = session.addPoint({ x: 10, y: 0 }, { screenX: 100, screenY: 0, timeMs: 500 });
  assert.equal(seg1.type, 'commit_line');
  assert.deepEqual(session.anchor, { x: 10, y: 0 });

  // Rectangle mode
  session.start('rectangle');
  session.addPoint({ x: 0, y: 0 });
  const badRect = session.addPoint({ x: 10, y: 0 });
  assert.equal(badRect.type, 'error');
  const goodRect = session.addPoint({ x: 10, y: 8 });
  assert.equal(goodRect.type, 'commit_rectangle');
  if (goodRect.type === 'commit_rectangle') {
    assert.equal(goodRect.corners.length, 4);
  }

  // Polygon mode with collinear intermediate vertex + double-click closure
  session.start('polygon');
  session.addPoint({ x: 0, y: 0 }, { screenX: 0, screenY: 0, timeMs: 0 });
  session.addPoint({ x: 5, y: 0 }, { screenX: 50, screenY: 0, timeMs: 400 }); // collinear midpoint
  session.addPoint({ x: 10, y: 0 }, { screenX: 100, screenY: 0, timeMs: 800 });
  session.addPoint({ x: 10, y: 10 }, { screenX: 100, screenY: 100, timeMs: 1200 });
  session.addPoint({ x: 0, y: 10 }, { screenX: 0, screenY: 100, timeMs: 1600 });
  // Double-click at last vertex closes polygon cleanly without micro-vertex
  const closed = session.addPoint({ x: 0.1, y: 10.1 }, { screenX: 1, screenY: 101, timeMs: 1750 });
  assert.equal(closed.type, 'commit_polygon');
  if (closed.type === 'commit_polygon') {
    assert.deepEqual(closed.vertices, [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ]);
  }

  // Standalone vertex cleaner strips duplicates & collinear points
  const cleaned = cleanDraftPolygonVertices([
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 5, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 6 },
    { x: 0, y: 6 },
    { x: 0, y: 0 },
  ]);
  assert.equal(cleaned.length, 4);
});

test('DraftSessionController: open polyline primitive (double-click, finishPolyline, 2-point run, closed loop, Escape/stepBack, keyboard Length)', () => {
  const session = new DraftSessionController();
  session.start('polyline');
  assert.equal(session.canFinishPolyline, false);
  assert.equal(session.finishPolyline().type, 'error');

  // 1st click sets P0; double-click on P0 (< 6px / 300ms) is ignored without committing a 1-point run
  assert.equal(
    session.addPoint({ x: 0, y: 0 }, { screenX: 10, screenY: 10, timeMs: 0 }).type,
    'point_added'
  );
  assert.equal(session.canFinishPolyline, false);
  assert.equal(
    session.addPoint({ x: 0.1, y: 0.1 }, { screenX: 11, screenY: 11, timeMs: 120 }).type,
    'ignored_micro_vertex'
  );

  // Append P1 and P2, then commit via fast double-click on P2 without micro-vertex
  assert.equal(
    session.addPoint({ x: 20, y: 0 }, { screenX: 210, screenY: 10, timeMs: 500 }).type,
    'point_added'
  );
  assert.equal(session.canFinishPolyline, true);
  assert.equal(
    session.addPoint({ x: 20, y: 15 }, { screenX: 210, screenY: 160, timeMs: 900 }).type,
    'point_added'
  );
  const dblCommit = session.addPoint(
    { x: 20.05, y: 15.05 },
    { screenX: 211, screenY: 161, timeMs: 1050 }
  );
  assert.equal(dblCommit.type, 'commit_polyline');
  if (dblCommit.type === 'commit_polyline') {
    assert.deepEqual(dblCommit.points, [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 15 },
    ]);
  }
  assert.equal(session.points.length, 0);

  // Straight 2-point run commits cleanly via finishPolyline() (Enter / HUD Finish run)
  session.addPoint({ x: 5, y: 5 }, { screenX: 50, screenY: 50, timeMs: 2000 });
  session.addPoint({ x: 25, y: 5 }, { screenX: 250, screenY: 50, timeMs: 2400 });
  const twoPt = session.finishPolyline();
  assert.equal(twoPt.type, 'commit_polyline');
  if (twoPt.type === 'commit_polyline') {
    assert.deepEqual(twoPt.points, [
      { x: 5, y: 5 },
      { x: 25, y: 5 },
    ]);
  }

  // Open polyline does NOT force-close on P0, so a 4-sided closed-loop fence returning to P0 commits cleanly
  session.addPoint({ x: 0, y: 0 });
  session.addPoint({ x: 40, y: 0 });
  session.addPoint({ x: 40, y: 30 });
  session.addPoint({ x: 0, y: 30 });
  const backToStart = session.addPoint({ x: 0, y: 0 });
  assert.equal(backToStart.type, 'point_added');
  const loopCommit = session.finishPolyline();
  assert.equal(loopCommit.type, 'commit_polyline');
  if (loopCommit.type === 'commit_polyline') {
    assert.equal(loopCommit.points.length, 5);
    assert.deepEqual(loopCommit.points[0], { x: 0, y: 0 });
    assert.deepEqual(loopCommit.points[4], { x: 0, y: 0 });
  }

  // stepBack() and cancel() preserve active 'polyline' primitive cleanly
  session.addPoint({ x: 0, y: 0 });
  session.addPoint({ x: 10, y: 0 });
  session.addPoint({ x: 10, y: 10 });
  assert.equal(session.stepBack(), true);
  assert.equal(session.points.length, 2);
  session.cancel();
  assert.equal(session.points.length, 0);
  assert.equal(session.getState().primitive, 'polyline');

  // Sequential exact keyboard Length entry per leg via DimensionInputController
  session.addPoint({ x: 0, y: 0 });
  session.setCursor({ x: 5, y: 0.2 });
  const leg1 = resolveDraftDimension(session.getState(), `24' 6"`, {
    metric: false,
    effectiveOrtho: true,
  });
  assert.equal(leg1.ok, true);
  if (leg1.ok && leg1.kind === 'point') {
    session.addPoint(leg1.point);
    session.setCursor({ x: leg1.point.x, y: 10 });
    const leg2 = resolveDraftDimension(session.getState(), '3048mm', {
      metric: true,
      effectiveOrtho: true,
    });
    assert.equal(leg2.ok, true);
    if (leg2.ok && leg2.kind === 'point') {
      session.addPoint(leg2.point);
      const exactCommit = session.finishPolyline();
      assert.equal(exactCommit.type, 'commit_polyline');
      if (exactCommit.type === 'commit_polyline') {
        assert.equal(exactCommit.points.length, 3);
        assert.ok(Math.abs(exactCommit.points[1].x - 24.5) < 1e-6);
        assert.ok(Math.abs(exactCommit.points[2].y - 10) < 1e-6);
      }
    }
  }

  // cleanDraftPolylinePoints strips consecutive duplicates while keeping collinear bends & closed loops
  const cleanedPoly = cleanDraftPolylinePoints([
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 5, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 0 },
  ]);
  assert.equal(cleanedPoly.length, 5);
});

// ---------------------------------------------------------------------------
// 4. DimensionInputController
// ---------------------------------------------------------------------------

test('DimensionInputController: imperial/metric line & rectangle rubber-band resolution', () => {
  // Imperial compound feet-inches with Ortho
  const lineImp = resolveLineDimension({ x: 0, y: 0 }, { x: 15, y: 2 }, `24' 6"`, {
    metric: false,
    effectiveOrtho: true,
  });
  assert.equal(lineImp.ok, true);
  if (lineImp.ok && lineImp.kind === 'point') {
    assert.ok(Math.abs(lineImp.point.x - 24.5) < 1e-6);
    assert.ok(Math.abs(lineImp.point.y) < 1e-6);
  }

  // Metric mm along 45° diagonal without Ortho
  const lineMet = resolveLineDimension({ x: 0, y: 0 }, { x: 10, y: 10 }, '3048mm', {
    metric: true,
    effectiveOrtho: false,
  });
  assert.equal(lineMet.ok, true);
  if (lineMet.ok && lineMet.kind === 'point') {
    const dist = Math.hypot(lineMet.point.x, lineMet.point.y);
    assert.ok(Math.abs(dist - 10) < 1e-6);
  }

  // Rectangle width x depth in negative-Y quadrant
  const rectRes = resolveRectangleDimension({ x: 5, y: 5 }, { x: 12, y: -2 }, '40 x 28', {
    metric: false,
    effectiveOrtho: false,
  });
  assert.equal(rectRes.ok, true);
  if (rectRes.ok && rectRes.kind === 'rectangle') {
    assert.deepEqual(rectRes.end, { x: 45, y: -23 });
    assert.equal(rectRes.corners.length, 4);
  }

  // Session integration
  const session = new DraftSessionController();
  session.start('rectangle');
  session.addPoint({ x: 0, y: 0 });
  session.setCursor({ x: 5, y: 5 });
  const viaSession = resolveDraftDimension(session.getState(), '20, 10', {
    metric: false,
    effectiveOrtho: false,
  });
  assert.equal(viaSession.ok, true);
  if (viaSession.ok && viaSession.kind === 'rectangle') {
    assert.deepEqual(viaSession.end, { x: 20, y: 10 });
  }
});

// ---------------------------------------------------------------------------
// 5. RigidDragMath (CAD-EDIT-R1)
// ---------------------------------------------------------------------------

test('resolveRigidDragDelta: vertex > edge > grid > free priority, Ortho axis lock & Hold-S bypass', () => {
  const dragged: Point[] = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
  ];
  const stationaryVerts: Point[] = [{ x: 20, y: 5 }];
  const stationaryEdges: [Point, Point][] = [
    [
      { x: 0, y: 15 },
      { x: 30, y: 15 },
    ],
  ];

  // 1. Vertex snap within 15px (at 20 px/ft -> 0.75 ft tolerance) beats grid snap
  const vSnap = resolveRigidDragDelta(10.3, 5.2, dragged, stationaryVerts, stationaryEdges, 20, {
    ortho: false,
    snapOverridden: false,
    gridSnap: true,
    gridSnapSize: 1,
  });
  assert.equal(vSnap.snapType, 'vertex');
  assert.ok(Math.abs(vSnap.dx - 10) < 1e-9);
  assert.ok(Math.abs(vSnap.dy - 5) < 1e-9);
  assert.deepEqual(vSnap.snapPoint, { x: 20, y: 5 });

  // 2. Edge snap within 12px (at 20 px/ft -> 0.6 ft tolerance)
  const eSnap = resolveRigidDragDelta(3.2, 14.8, dragged, stationaryVerts, stationaryEdges, 20, {
    ortho: false,
    snapOverridden: false,
    gridSnap: true,
    gridSnapSize: 1,
  });
  assert.equal(eSnap.snapType, 'edge');
  assert.ok(Math.abs(eSnap.dy - 15) < 1e-9);

  // 3. Grid snap fallback when clear of stationary geometry
  const gSnap = resolveRigidDragDelta(4.3, 2.7, dragged, stationaryVerts, stationaryEdges, 20, {
    ortho: false,
    snapOverridden: false,
    gridSnap: true,
    gridSnapSize: 0.5,
  });
  assert.equal(gSnap.snapType, 'grid');
  assert.equal(gSnap.dx, 4.5);
  assert.equal(gSnap.dy, 2.5);

  // 4. Ortho axis lock constrains minor axis to 0
  const oSnap = resolveRigidDragDelta(4.3, 1.1, dragged, [], [], 20, {
    ortho: true,
    snapOverridden: false,
    gridSnap: true,
    gridSnapSize: 0.5,
  });
  assert.equal(oSnap.dx, 4.5);
  assert.equal(oSnap.dy, 0);

  // 5. Hold-S (`snapOverridden`) bypasses vertex/edge/grid snaps completely while honoring Ortho
  const holdS = resolveRigidDragDelta(10.3, 5.2, dragged, stationaryVerts, stationaryEdges, 20, {
    ortho: false,
    snapOverridden: true,
    gridSnap: true,
    gridSnapSize: 1,
  });
  assert.equal(holdS.snapType, 'free');
  assert.equal(holdS.dx, 10.3);
  assert.equal(holdS.dy, 5.2);
  assert.equal(holdS.snapPoint, null);
});
