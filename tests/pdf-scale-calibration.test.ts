import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHITECTURAL_SCALE_PRESETS,
  BALANCED_UNDERLAY_CHARACTER_BUDGET,
  BATCH_BUDGET_HEADROOM_CHARS,
  MIN_USABLE_UNDERLAY_CHARS,
  PRESET_VERIFICATION_TOLERANCE_RATIO,
  RESIDENTIAL_WORKSPACE_PRESETS,
  computeAdaptiveBatchBudgets,
  computeCustomScaleFeetPerPaperInch,
  computePdfScaleCalibration,
  evaluatePresetVerificationDiscrepancy,
  formatPdfSheetDimensions,
  getScalePresetById,
  getUnderlayCalibrationDisplay,
  normalizePdfRotation,
} from '../src/engine/pdfScaleCalibration';
import {
  applyUnderlayCalibration,
  confirmPresetUnderlayCalibration,
} from '../src/engine/tapeMeasure';
import {
  createProjectDocument,
  deserializeProjectDocument,
  serializeProjectDocument,
  workspaceFloorplan,
} from '../src/engine/projectDocument';
import { createBlankProject } from '../src/engine/samplePlans';
import {
  PROJECT_CHARACTER_BUDGET,
  UNDERLAY_CHARACTER_BUDGET,
  applyProjectDrawingAssignments,
  restoreWorkspaceSnapshot,
  workspaceHasCommittedGeometry,
} from '../src/engine/workspaceController';
import type { UnderlayImage } from '../src/types';

function makeUnderlay(overrides: Partial<UnderlayImage> = {}): UnderlayImage {
  return {
    src: 'data:image/png;base64,' + 'A'.repeat(256),
    worldX: 0,
    worldY: 0,
    feetPerPixel: 0.0288,
    opacity: 0.5,
    isVisible: true,
    isLocked: false,
    pdfSource: {
      filename: 'Residence-Set.pdf',
      sourceDocumentId: 'doc-1',
      page: 1,
      width: 5000,
      height: 3333,
      pageWidthPoints: 2592, // 36"
      pageHeightPoints: 1728, // 24"
      rotation: 0,
      userUnit: 1,
      renderScale: 5000 / 2592,
      downsampleRatio: 1,
      pdfTransform: [1.929, 0, 0, -1.929, 0, 3333],
    },
    calibration: {
      status: 'preset_unverified',
      method: 'preset',
      presetId: 'imp_1_4',
      scaleLabel: '1/4" = 1\'-0"',
      worldFeetPerPaperInch: 4,
    },
    ...overrides,
  };
}

test('scale preset catalogue covers imperial, metric, and engineering scales accurately', () => {
  const quarterInch = getScalePresetById('imp_1_4');
  assert.ok(quarterInch);
  assert.equal(quarterInch.worldFeetPerPaperInch, 4);

  const metric1to50 = getScalePresetById('met_1_50');
  assert.ok(metric1to50);
  assert.ok(Math.abs(metric1to50.worldFeetPerPaperInch - 50 / 12) < 1e-12);

  const eng20 = getScalePresetById('eng_20');
  assert.ok(eng20);
  assert.equal(eng20.worldFeetPerPaperInch, 20);

  assert.ok(ARCHITECTURAL_SCALE_PRESETS.length >= 25);
  assert.ok(RESIDENTIAL_WORKSPACE_PRESETS.floor.includes('Main Floor'));
  assert.ok(RESIDENTIAL_WORKSPACE_PRESETS.floor.includes('Basement'));
});

test('custom scale parser computes exact worldFeetPerPaperInch for ratio, imperial, and metric modes', () => {
  const ratio = computeCustomScaleFeetPerPaperInch({ mode: 'ratio', denominator: 48 });
  assert.equal(ratio.ok, true);
  if (ratio.ok) assert.equal(ratio.worldFeetPerPaperInch, 4);

  const imp = computeCustomScaleFeetPerPaperInch({ mode: 'imperial', paperInches: 0.25, worldFeet: 1 });
  assert.equal(imp.ok, true);
  if (imp.ok) assert.equal(imp.worldFeetPerPaperInch, 4);

  // 10 mm = 1 m is 1:100 => 100/12 ft per paper inch
  const met = computeCustomScaleFeetPerPaperInch({ mode: 'metric', paperMm: 10, worldMeters: 1 });
  assert.equal(met.ok, true);
  if (met.ok) assert.ok(Math.abs(met.worldFeetPerPaperInch - 100 / 12) < 1e-12);

  const bad = computeCustomScaleFeetPerPaperInch({ mode: 'ratio', denominator: 0 });
  assert.equal(bad.ok, false);
});

test('PDF-D01: dual-axis PDF scale math meets 0.05% target across full-res, downsampled, rotated, and UserUnit pages', () => {
  // ARCH D landscape: 36" x 24" (2592 x 1728 pt) at 1/4" = 1'-0" (4 ft/in => 144 ft x 96 ft)
  const full = computePdfScaleCalibration({
    pageWidthPoints: 2592,
    pageHeightPoints: 1728,
    rasterWidth: 5000,
    rasterHeight: Math.floor(1728 * (5000 / 2592)), // 3333
    worldFeetPerPaperInch: 4,
  });
  assert.equal(full.ok, true);
  if (full.ok) {
    const worldW = full.feetPerPixel * 5000;
    const worldH = full.feetPerPixel * 3333;
    assert.ok(Math.abs(worldW - 144) / 144 < 0.0005, `width error ${worldW}`);
    assert.ok(Math.abs(worldH - 96) / 96 < 0.0005, `height error ${worldH}`);
    assert.ok(full.axisDiscrepancyRatio < 0.0005);
  }

  // Downsampled 0.7x (3500 x 2333)
  const downsampled = computePdfScaleCalibration({
    pageWidthPoints: 2592,
    pageHeightPoints: 1728,
    rasterWidth: 3500,
    rasterHeight: Math.floor(3333 * 0.7), // 2333
    worldFeetPerPaperInch: 4,
    downsampleRatio: 0.7,
  });
  assert.equal(downsampled.ok, true);
  if (downsampled.ok) {
    const worldW = downsampled.feetPerPixel * 3500;
    const worldH = downsampled.feetPerPixel * 2333;
    assert.ok(Math.abs(worldW - 144) / 144 < 0.0005);
    assert.ok(Math.abs(worldH - 96) / 96 < 0.0005);
  }

  // Rotated 90 deg portrait: 24" x 36" (1728 x 2592 pt) at 1:50
  const rotated = computePdfScaleCalibration({
    pageWidthPoints: 1728,
    pageHeightPoints: 2592,
    rasterWidth: Math.floor(1728 * (5000 / 2592)),
    rasterHeight: 5000,
    worldFeetPerPaperInch: 50 / 12,
  });
  assert.equal(rotated.ok, true);
  if (rotated.ok) {
    assert.ok(Math.abs(rotated.feetPerPixel * 5000 - 36 * (50 / 12)) / (36 * (50 / 12)) < 0.0005);
    assert.ok(rotated.axisDiscrepancyRatio < 0.0005);
  }

  // UserUnit = 2 (already multiplied into PDF.js base viewport: 36" becomes 72" = 5184 pt)
  const userUnitScaled = computePdfScaleCalibration({
    pageWidthPoints: 5184,
    pageHeightPoints: 3456,
    rasterWidth: 5000,
    rasterHeight: 3333,
    worldFeetPerPaperInch: 4,
  });
  assert.equal(userUnitScaled.ok, true);
  if (userUnitScaled.ok) {
    assert.ok(Math.abs(userUnitScaled.feetPerPixel * 5000 - 288) / 288 < 0.0005);
  }

  assert.equal(normalizePdfRotation(90), 90);
  assert.equal(normalizePdfRotation(-90), 270);
  assert.equal(normalizePdfRotation(450), 90);
  assert.equal(formatPdfSheetDimensions(2592, 1728, 'imperial'), '36" × 24"');
});

test('PDF-D01: explicitly rejects material non-uniform horizontal/vertical distortion', () => {
  // 2% stretched width vs height
  const distorted = computePdfScaleCalibration({
    pageWidthPoints: 2592,
    pageHeightPoints: 1728,
    rasterWidth: 5000,
    rasterHeight: 3400, // expected ~3333 (~2% off)
    worldFeetPerPaperInch: 4,
  });
  assert.equal(distorted.ok, false);
  if (!distorted.ok) {
    assert.equal(distorted.unsupportedNonUniformDistortion, true);
    assert.match(distorted.error, /Non-uniform/i);
  }
});

test('PDF-D02 & PDF-D06: calibration status classification, preset confirmation vs measured correction', () => {
  const legacy = makeUnderlay({ calibration: undefined });
  const legacyInfo = getUnderlayCalibrationDisplay(legacy);
  assert.equal(legacyInfo?.kind, 'legacy_unknown');
  assert.equal(legacyInfo?.needsVerification, true);

  const uncal = makeUnderlay({ calibration: { status: 'uncalibrated', method: 'none' } });
  assert.equal(getUnderlayCalibrationDisplay(uncal)?.kind, 'uncalibrated');

  const proposed = makeUnderlay();
  assert.equal(getUnderlayCalibrationDisplay(proposed)?.kind, 'preset_unverified');
  assert.equal(getUnderlayCalibrationDisplay(proposed)?.needsVerification, true);

  // Within 0.5% tolerance check
  const within = evaluatePresetVerificationDiscrepancy(20.08, 20);
  assert.ok(within);
  assert.equal(within.withinTolerance, true);
  assert.ok(within.discrepancyRatio <= PRESET_VERIFICATION_TOLERANCE_RATIO);

  const outside = evaluatePresetVerificationDiscrepancy(20.2, 20);
  assert.ok(outside);
  assert.equal(outside.withinTolerance, false);

  // Deliberate preset retention preserves feetPerPixel and marks method='preset_confirmed'
  const confirmed = confirmPresetUnderlayCalibration(proposed, {
    verifiedAt: 1700000000000,
    referenceDistanceFeet: 20,
    measuredDistanceFeet: 20.05,
    discrepancyRatio: 0.0025,
  });
  assert.equal(confirmed.feetPerPixel, proposed.feetPerPixel);
  assert.equal(confirmed.calibration?.status, 'verified');
  assert.equal(confirmed.calibration?.method, 'preset_confirmed');
  assert.equal(confirmed.calibration?.presetId, 'imp_1_4');
  assert.equal(getUnderlayCalibrationDisplay(confirmed)?.kind, 'verified_preset_confirmed');

  // Measured correction updates feetPerPixel, preserves presetId provenance, and marks method='two_point'
  const corrected = applyUnderlayCalibration(proposed, 0.0291, {
    method: 'two_point',
    verifiedAt: 1700000001000,
    referenceDistanceFeet: 20,
    measuredDistanceFeet: 19.79,
    discrepancyRatio: 0.0105,
  });
  assert.equal(corrected.feetPerPixel, 0.0291);
  assert.equal(corrected.calibration?.status, 'verified');
  assert.equal(corrected.calibration?.method, 'two_point');
  assert.equal(corrected.calibration?.presetId, 'imp_1_4');
  assert.equal(getUnderlayCalibrationDisplay(corrected)?.kind, 'verified_two_point');
});

test('PDF-D04: adaptive storage budgeting accounts for replacements, duplicate page assignments, and usability floor', () => {
  const doc = createProjectDocument(createBlankProject(), 'ws-1');

  // 1 sheet => full 850k budget
  const single = computeAdaptiveBatchBudgets(doc, new Set(), 1);
  assert.equal(single.ok, true);
  assert.equal(single.perUnderlayBudget, UNDERLAY_CHARACTER_BUDGET);
  assert.equal(single.isReducedBudget, false);

  // 5 persisted sheets (even if sharing source pages in memory) adapt within 4M - headroom
  const five = computeAdaptiveBatchBudgets(doc, new Set(), 5);
  assert.equal(five.ok, true);
  assert.equal(five.isReducedBudget, true);
  assert.ok(five.perUnderlayBudget < UNDERLAY_CHARACTER_BUDGET);
  assert.ok(five.perUnderlayBudget >= MIN_USABLE_UNDERLAY_CHARS);
  assert.ok(five.projectedMaxProjectChars <= PROJECT_CHARACTER_BUDGET - BATCH_BUDGET_HEADROOM_CHARS + 5);

  // 25 sheets drops below MIN_USABLE_UNDERLAY_CHARS and is rejected upfront
  const tooMany = computeAdaptiveBatchBudgets(doc, new Set(), 25);
  assert.equal(tooMany.ok, false);
  assert.match(tooMany.error || '', /minimum usable/i);
});

test('PDF-D05, PDF-D06 & PDF-D07: atomic batch assignment, same-named PDFs, isolation, freshness, and Schema v3 round-trip', () => {
  const baseDoc = createProjectDocument(createBlankProject(), 'ws-level-1');
  // Add drafted geometry to Level 1 to ensure replacement preserves geometry
  const withWall = {
    ...baseDoc,
    workspaces: baseDoc.workspaces.map((w) => ({
      ...w,
      geometry: {
        ...w.geometry,
        nodes: [
          { id: 'n1', x: 0, y: 0 },
          { id: 'n2', x: 20, y: 0 },
        ],
        walls: [
          {
            id: 'w1',
            startNodeId: 'n1',
            endNodeId: 'n2',
            thickness: 0.5,
            height: 8,
            wallType: 'exterior_2x6' as const,
          },
        ],
      },
    })),
  };

  const docAUnderlay = makeUnderlay({
    pdfSource: {
      filename: 'Plans.pdf',
      sourceDocumentId: 'session-doc-A',
      page: 2,
      width: 4000,
      height: 2666,
      pageWidthPoints: 2592,
      pageHeightPoints: 1728,
      rotation: 0,
      userUnit: 1,
      renderScale: 1.5432,
      downsampleRatio: 0.8,
      pdfTransform: [1.5432, 0, 0, -1.5432, 0, 2666],
    },
  });
  const docBUnderlay = makeUnderlay({
    feetPerPixel: 0.0576,
    pdfSource: {
      filename: 'Plans.pdf', // Same filename, distinct sourceDocumentId!
      sourceDocumentId: 'session-doc-B',
      page: 1,
      width: 4000,
      height: 2666,
      pageWidthPoints: 2592,
      pageHeightPoints: 1728,
      rotation: 90,
      userUnit: 1,
    },
    calibration: {
      status: 'preset_unverified',
      method: 'preset',
      presetId: 'imp_1_8',
      scaleLabel: '1/8" = 1\'-0"',
      worldFeetPerPaperInch: 8,
    },
  });

  const batch = applyProjectDrawingAssignments(withWall, [
    {
      mode: 'existing',
      workspaceId: 'ws-level-1',
      expectedExistingUnderlaySrc: undefined,
      expectedExistingFeetPerPixel: undefined,
      replacementApproved: false,
      underlay: docAUnderlay,
    },
    {
      mode: 'create',
      workspaceId: 'ws-roof',
      name: 'Roof',
      type: 'roof',
      underlay: docAUnderlay, // Same page assigned to 2 workspaces
    },
    {
      mode: 'create',
      workspaceId: 'ws-foundation',
      name: 'Foundation',
      type: 'foundation',
      underlay: docBUnderlay,
    },
    {
      mode: 'create',
      workspaceId: 'ws-site',
      name: 'Site Plan',
      type: 'site',
      underlay: docBUnderlay,
    },
  ]);

  assert.equal(batch.document.workspaces.length, 4);
  assert.equal(batch.document.activeWorkspaceId, 'ws-level-1'); // Stayed on active since it was assigned
  assert.equal(batch.document.scope.assignments.roof.status, 'unquantified'); // Scope untouched
  assert.equal(batch.document.scope.assignments.foundation.status, 'unquantified');
  assert.equal(batch.document.scope.assignments.site.status, 'unquantified');

  // Existing geometry preserved
  const level1 = batch.document.workspaces.find((w) => w.id === 'ws-level-1')!;
  assert.equal(level1.geometry.walls.length, 1);
  assert.equal(level1.geometry.underlay?.pdfSource?.sourceDocumentId, 'session-doc-A');

  // Independent ownership between workspaces sharing same page
  const roof = batch.document.workspaces.find((w) => w.id === 'ws-roof')!;
  assert.notEqual(level1.geometry.underlay, roof.geometry.underlay);
  assert.equal(roof.geometry.underlay?.pdfSource?.sourceDocumentId, 'session-doc-A');

  // Same-named PDF distinguished by sourceDocumentId
  const foundation = batch.document.workspaces.find((w) => w.id === 'ws-foundation')!;
  assert.equal(foundation.geometry.underlay?.pdfSource?.filename, 'Plans.pdf');
  assert.equal(foundation.geometry.underlay?.pdfSource?.sourceDocumentId, 'session-doc-B');
  assert.equal(foundation.geometry.underlay?.pdfSource?.rotation, 90);

  // Schema v3 round-trip preserves all additive metadata
  const roundTripped = deserializeProjectDocument(serializeProjectDocument(batch.document));
  assert.equal(roundTripped.schemaVersion, 3);
  assert.deepEqual(roundTripped.workspaces[0].geometry.underlay?.calibration, docAUnderlay.calibration);
  assert.deepEqual(roundTripped.workspaces[0].geometry.underlay?.pdfSource, docAUnderlay.pdfSource);

  // Replacing existing underlay without approval is rejected
  assert.throws(
    () =>
      applyProjectDrawingAssignments(batch.document, [
        {
          mode: 'existing',
          workspaceId: 'ws-level-1',
          expectedExistingUnderlaySrc: level1.geometry.underlay?.src,
          expectedExistingFeetPerPixel: level1.geometry.underlay?.feetPerPixel,
          replacementApproved: false,
          underlay: docBUnderlay,
        },
      ]),
    /explicit confirmation/i
  );

  // Stale replacement (mismatched expected feetPerPixel) is rejected
  assert.throws(
    () =>
      applyProjectDrawingAssignments(batch.document, [
        {
          mode: 'existing',
          workspaceId: 'ws-level-1',
          expectedExistingUnderlaySrc: level1.geometry.underlay?.src,
          expectedExistingFeetPerPixel: 0.9999,
          replacementApproved: true,
          underlay: docBUnderlay,
        },
      ]),
    /stale/i
  );

  // Duplicate type+name creation is rejected
  assert.throws(
    () =>
      applyProjectDrawingAssignments(batch.document, [
        {
          mode: 'create',
          workspaceId: 'ws-roof-dup',
          name: 'roof',
          type: 'roof',
          underlay: docBUnderlay,
        },
      ]),
    /already exists/i
  );

  // Approved replacement succeeds and can be undone via restoreWorkspaceSnapshot
  const prevSnapshot = {
    view: workspaceFloorplan(batch.document, 'ws-level-1'),
    measurements: level1.measurements,
    foundationAssemblies: level1.foundationAssemblies,
  };
  const replaced = applyProjectDrawingAssignments(batch.document, [
    {
      mode: 'existing',
      workspaceId: 'ws-level-1',
      expectedExistingUnderlaySrc: level1.geometry.underlay?.src,
      expectedExistingFeetPerPixel: level1.geometry.underlay?.feetPerPixel,
      replacementApproved: true,
      underlay: docBUnderlay,
    },
  ]);
  assert.equal(replaced.replacedWorkspaceIds.length, 1);
  assert.equal(replaced.document.workspaces[0].geometry.underlay?.pdfSource?.sourceDocumentId, 'session-doc-B');
  assert.equal(replaced.document.workspaces[0].geometry.walls.length, 1);

  const undone = restoreWorkspaceSnapshot(replaced.document, 'ws-level-1', prevSnapshot);
  assert.equal(undone.workspaces[0].geometry.underlay?.pdfSource?.sourceDocumentId, 'session-doc-A');
  assert.equal(undone.workspaces[0].geometry.walls.length, 1);
  assert.equal(workspaceHasCommittedGeometry(undone.workspaces[0]), true);
});

test('PDF-D06: Schema v3 rejects inconsistent calibration or invalid PDF provenance metadata', () => {
  const base = createProjectDocument(createBlankProject(), 'ws-1');
  const invalidPreset = structuredClone(base);
  invalidPreset.workspaces[0].geometry.underlay = makeUnderlay({
    calibration: {
      status: 'preset_unverified',
      method: 'preset',
      // missing worldFeetPerPaperInch!
    },
  });
  assert.throws(() => serializeProjectDocument(invalidPreset), /proposed calibration requires scale factor/i);

  const invalidUncal = structuredClone(base);
  invalidUncal.workspaces[0].geometry.underlay = makeUnderlay({
    calibration: {
      status: 'uncalibrated',
      method: 'two_point',
    },
  });
  assert.throws(() => serializeProjectDocument(invalidUncal), /uncalibrated status requires none method/i);

  const invalidRotation = structuredClone(base);
  invalidRotation.workspaces[0].geometry.underlay = makeUnderlay();
  (invalidRotation.workspaces[0].geometry.underlay.pdfSource as unknown as Record<string, unknown>).rotation = 45;
  assert.throws(() => serializeProjectDocument(invalidRotation), /invalid PDF page rotation/i);
});

test('QA-B2-03: Balanced storage profile (480k/sheet) supports 6+ sequential single-sheet imports inside 4.0M and reports existingUnderlays breakdown', () => {
  let doc = createProjectDocument(createBlankProject(), 'ws-1');

  // Sequentially simulate 6 single-sheet imports using Balanced profile (480k/sheet)
  for (let i = 1; i <= 6; i++) {
    const plan = computeAdaptiveBatchBudgets(doc, new Set(), 1, 'balanced');
    assert.equal(plan.ok, true, `Sequential sheet #${i} should fit under Balanced profile`);
    assert.equal(plan.storageProfile, 'balanced');
    assert.equal(plan.targetCapPerSheet, BALANCED_UNDERLAY_CHARACTER_BUDGET);
    assert.ok(plan.perUnderlayBudget <= BALANCED_UNDERLAY_CHARACTER_BUDGET);
    assert.ok(plan.perUnderlayBudget >= MIN_USABLE_UNDERLAY_CHARS);
    assert.equal(plan.existingUnderlays.length, i - 1);

    const syntheticSrc = 'data:image/webp;base64,' + 'A'.repeat(460_000);
    if (i === 1) {
      doc = {
        ...doc,
        workspaces: doc.workspaces.map((w) =>
          w.id === 'ws-1'
            ? { ...w, geometry: { ...w.geometry, underlay: makeUnderlay({ src: syntheticSrc }) } }
            : w
        ),
      };
    } else {
      doc = {
        ...doc,
        workspaces: [
          ...doc.workspaces,
          {
            ...doc.workspaces[0],
            id: `ws-${i}`,
            name: `Sheet ${i}`,
            geometry: { ...createBlankProject(), underlay: makeUnderlay({ src: syntheticSrc }) },
          },
        ],
      };
    }
  }

  // Replacing ws-1 excludes ws-1 from existingUnderlays breakdown
  const replacePlan = computeAdaptiveBatchBudgets(doc, new Set(['ws-1']), 1, 'high_detail');
  assert.equal(replacePlan.storageProfile, 'high_detail');
  assert.equal(replacePlan.targetCapPerSheet, UNDERLAY_CHARACTER_BUDGET);
  assert.equal(replacePlan.existingUnderlays.length, 5);
  assert.ok(!replacePlan.existingUnderlays.some((u) => u.workspaceId === 'ws-1'));
});
