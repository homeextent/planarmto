import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyUnderlayCalibration,
  buildCalibrationProposal,
  clickTapeMeasure,
  COMMITTED_GEOMETRY_CALIBRATION_WARNING,
  computeTapeMeasureMetrics,
  createIdleTapeMeasure,
  createUnderlayCalibrationContext,
  escapeTapeMeasure,
  evaluateCalibrationProposal,
  formatImperialSixteenth,
  formatMetricMillimetre,
  formatTapeDistance,
  isCalibrationProposalCurrent,
  moveTapeMeasure,
} from '../src/engine/tapeMeasure';
import type { UnderlayImage } from '../src/types';

test('tape measure 3-state lifecycle supports live preview, completion, repeated measurement, and 2-stage Escape', () => {
  const idle = createIdleTapeMeasure();
  assert.equal(idle.phase, 'idle');

  // Click 1 -> measuring
  const measuring = clickTapeMeasure(idle, { point: { x: 1, y: 2 }, snapKind: 'node' }, false);
  assert.equal(measuring.phase, 'measuring');
  assert.deepEqual(measuring.start.point, { x: 1, y: 2 });
  assert.deepEqual(measuring.previewEnd.point, { x: 1, y: 2 });

  // Mouse move updates live preview endpoint
  const moved = moveTapeMeasure(measuring, { point: { x: 11, y: 2 }, snapKind: 'grid' });
  assert.equal(moved.phase, 'measuring');
  assert.deepEqual(moved.previewEnd.point, { x: 11, y: 2 });

  // Click 2 -> measured
  const measured = clickTapeMeasure(moved, { point: { x: 11, y: 2 }, snapKind: 'node' }, false);
  assert.equal(measured.phase, 'measured');
  assert.deepEqual(measured.start.point, { x: 1, y: 2 });
  assert.deepEqual(measured.end.point, { x: 11, y: 2 });

  // Mouse move after completion does not alter completed measurement
  assert.equal(moveTapeMeasure(measured, { point: { x: 20, y: 20 }, snapKind: 'free' }), measured);

  // Click 3 -> cleanly starts a NEW measurement at new start point
  const second = clickTapeMeasure(measured, { point: { x: 5, y: 5 }, snapKind: 'free' }, true);
  assert.equal(second.phase, 'measuring');
  assert.deepEqual(second.start.point, { x: 5, y: 5 });
  assert.equal(second.underlayReferenceMode, true);

  // 1st Escape during measuring clears measurement and stays in Tape Measure
  const esc1 = escapeTapeMeasure(second);
  assert.equal(esc1.exitTool, false);
  assert.equal(esc1.next.phase, 'idle');

  // 1st Escape during measured also clears measurement and stays in Tape Measure
  const escMeasured = escapeTapeMeasure(measured);
  assert.equal(escMeasured.exitTool, false);
  assert.equal(escMeasured.next.phase, 'idle');

  // 2nd Escape from idle exits tool
  const esc2 = escapeTapeMeasure(esc1.next);
  assert.equal(esc2.exitTool, true);
  assert.equal(esc2.next.phase, 'idle');
});

test('tape measure metrics preserve full canonical precision for horizontal, vertical, and diagonal segments', () => {
  const horiz = computeTapeMeasureMetrics({ x: 0, y: 0 }, { x: 10.25, y: 0 });
  assert.equal(horiz.distanceFt, 10.25);
  assert.equal(horiz.isDiagonal, false);

  const vert = computeTapeMeasureMetrics({ x: 3, y: 1 }, { x: 3, y: 9.5 });
  assert.equal(vert.distanceFt, 8.5);
  assert.equal(vert.isDiagonal, false);

  const diag = computeTapeMeasureMetrics({ x: 0, y: 0 }, { x: 3, y: 4 });
  assert.equal(diag.distanceFt, 5);
  assert.equal(diag.absDxFt, 3);
  assert.equal(diag.absDyFt, 4);
  assert.equal(diag.isDiagonal, true);
});

test('imperial formatting rounds to nearest 1/16 inch with fraction reduction and carry', () => {
  assert.equal(formatImperialSixteenth(0), `0'-0"`);
  assert.equal(formatImperialSixteenth(10), `10'-0"`);
  assert.equal(formatImperialSixteenth(12 + 6.5 / 12), `12'-6 1/2"`);
  assert.equal(formatImperialSixteenth(1 + 3.25 / 12), `1'-3 1/4"`);
  assert.equal(formatImperialSixteenth(2 + 7.125 / 12), `2'-7 1/8"`);
  assert.equal(formatImperialSixteenth(0 + 11.9375 / 12), `0'-11 15/16"`);
  // Carry from 11 31/32" -> 1'-0"
  assert.equal(formatImperialSixteenth(11.98 / 12), `1'-0"`);
  // Carry from 11.99" + 12 ft -> 13'-0"
  assert.equal(formatImperialSixteenth(12 + 11.99 / 12), `13'-0"`);
  // 0.0625" = 1/16"
  assert.equal(formatImperialSixteenth(1 / (12 * 16)), `0'-0 1/16"`);
});

test('metric formatting displays consistent 0.001 m millimetre precision', () => {
  assert.equal(formatMetricMillimetre(0), '0.000 m');
  assert.equal(formatMetricMillimetre(10), '3.048 m');
  assert.equal(formatMetricMillimetre(1 / 0.3048), '1.000 m');
  assert.equal(formatTapeDistance(10, 'metric'), '3.048 m');
  assert.equal(formatTapeDistance(10, 'imperial'), `10'-0"`);
});

test('calibration proposal builds from native pixel basis, rejects invalid/degenerate cases, and tracks staleness', () => {
  const underlay: UnderlayImage = {
    src: 'data:image/png;base64,abc',
    pdfSource: { filename: 'plan.pdf', page: 2, width: 1200, height: 900 },
    worldX: 5,
    worldY: 10,
    feetPerPixel: 0.05,
    opacity: 0.6,
    isVisible: true,
    isLocked: false,
  };

  // Missing underlay rejected
  const noCtx = createUnderlayCalibrationContext('ws-1', undefined, 600, 480, false);
  assert.equal(noCtx, null);
  const missingResult = buildCalibrationProposal(noCtx, { x: 5, y: 10 }, { x: 15, y: 10 }, true);
  assert.equal(missingResult.ok, false);

  const ctx = createUnderlayCalibrationContext('ws-1', underlay, 600, 480, true);
  assert.ok(ctx);

  // Degenerate zero-length segment rejected
  const deg = buildCalibrationProposal(ctx, { x: 10, y: 10 }, { x: 10, y: 10 }, true);
  assert.equal(deg.ok, false);

  // Valid 200-pixel segment (10 ft at 0.05 ft/px)
  const built = buildCalibrationProposal(ctx, { x: 5, y: 10 }, { x: 15, y: 10 }, true);
  assert.equal(built.ok, true);
  assert.equal(built.proposal.nativePixelDistance, 200);
  assert.equal(built.proposal.measuredWorldFt, 10);
  assert.equal(built.proposal.unsnappedReference, true);
  assert.equal(isCalibrationProposalCurrent(built.proposal, ctx), true);

  // Staleness checks: workspace change, underlay change, scale change, or pan change invalidates proposal
  assert.equal(isCalibrationProposalCurrent(built.proposal, { ...ctx, workspaceId: 'ws-2' }), false);
  assert.equal(isCalibrationProposalCurrent(built.proposal, { ...ctx, underlaySrc: 'data:image/png;base64,other' }), false);
  assert.equal(isCalibrationProposalCurrent(built.proposal, { ...ctx, feetPerPixel: 0.04 }), false);
  assert.equal(isCalibrationProposalCurrent(built.proposal, { ...ctx, worldX: 6 }), false);
  assert.equal(isCalibrationProposalCurrent(built.proposal, null), false);

  // Explicit imperial grammar
  const evalImp = evaluateCalibrationProposal(built.proposal, `12'-6 1/2"`, 'imperial');
  assert.equal(evalImp.ok, true);
  assert.ok(Math.abs(evalImp.knownFeet - (12 + 6.5 / 12)) < 1e-12);
  assert.ok(Math.abs(evalImp.newFeetPerPixel - (12 + 6.5 / 12) / 200) < 1e-12);

  // Explicit metric grammar while in imperial mode still honors 'm'
  const evalMetricExplicit = evaluateCalibrationProposal(built.proposal, '3 m', 'imperial');
  assert.equal(evalMetricExplicit.ok, true);
  assert.ok(Math.abs(evalMetricExplicit.knownFeet - 3 / 0.3048) < 1e-12);

  // Active-unit bare decimal in metric mode parses as meters
  const evalMetricBare = evaluateCalibrationProposal(built.proposal, '4.5', 'metric');
  assert.equal(evalMetricBare.ok, true);
  assert.ok(Math.abs(evalMetricBare.knownFeet - 4.5 / 0.3048) < 1e-12);

  // Active-unit bare decimal in imperial mode parses as feet
  const evalImpBare = evaluateCalibrationProposal(built.proposal, '20', 'imperial');
  assert.equal(evalImpBare.ok, true);
  assert.equal(evalImpBare.knownFeet, 20);
  assert.equal(evalImpBare.newFeetPerPixel, 0.1);

  // Invalid inputs rejected
  assert.equal(evaluateCalibrationProposal(built.proposal, '', 'imperial').ok, false);
  assert.equal(evaluateCalibrationProposal(built.proposal, '0', 'imperial').ok, false);
  assert.equal(evaluateCalibrationProposal(built.proposal, '-5', 'imperial').ok, false);
  assert.equal(evaluateCalibrationProposal(built.proposal, 'abc', 'imperial').ok, false);

  // Applying scale preserves provenance and metadata
  const updated = applyUnderlayCalibration(underlay, evalImpBare.newFeetPerPixel);
  assert.equal(updated.feetPerPixel, 0.1);
  assert.deepEqual(updated.pdfSource, underlay.pdfSource);
  assert.equal(updated.worldX, underlay.worldX);
  assert.equal(updated.worldY, underlay.worldY);
  assert.equal(updated.opacity, underlay.opacity);
  assert.equal(updated.isVisible, underlay.isVisible);
  assert.equal(updated.isLocked, underlay.isLocked);
  assert.throws(() => applyUnderlayCalibration(underlay, Infinity));
  assert.throws(() => applyUnderlayCalibration(underlay, 0));

  // Committed geometry warning text matches UTM-D04 verbatim
  assert.equal(
    COMMITTED_GEOMETRY_CALIBRATION_WARNING,
    "Updating the underlay scale changes the drawing's alignment. Existing committed construction geometry and material quantities remain unchanged and may no longer align with the drawing."
  );
});
