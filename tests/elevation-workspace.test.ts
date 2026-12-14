import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankProject } from '../src/engine/samplePlans';
import {
  createProjectDocument,
  readProjectDocument,
  serializeProjectDocument,
  workspaceFloorplan,
} from '../src/engine/projectDocument';
import {
  addWorkspace,
  applyProjectDrawingAssignments,
  canReportProjectEstimate,
  moveWorkspace,
  removeWorkspace,
  renameWorkspace,
  replaceElevationAssemblies,
  restoreWorkspaceSnapshot,
  selectWorkspace,
  workspaceHasCommittedGeometry,
  type WorkspaceSnapshot,
} from '../src/engine/workspaceController';
import {
  RESIDENTIAL_WORKSPACE_PRESETS,
  computePdfScaleCalibration,
  getScalePresetById,
} from '../src/engine/pdfScaleCalibration';
import type { UnderlayImage } from '../src/types';

function makeSyntheticPdfUnderlay(
  page: number,
  presetId: string,
  srcTag: string
): UnderlayImage {
  const preset = getScalePresetById(presetId)!;
  const pageWidthPoints = 36 * 72;
  const pageHeightPoints = 24 * 72;
  const renderScale = 2;
  const cal = computePdfScaleCalibration({
    worldFeetPerPaperInch: preset.worldFeetPerPaperInch,
    rasterWidth: Math.round(pageWidthPoints * renderScale),
    rasterHeight: Math.round(pageHeightPoints * renderScale),
    pageWidthPoints,
    pageHeightPoints,
  });
  assert.equal(cal.ok, true);
  if (!cal.ok) throw new Error('Scale calibration failed');
  return {
    src: `data:image/png;base64,${srcTag}`,
    worldX: 0,
    worldY: 0,
    feetPerPixel: cal.feetPerPixel,
    opacity: 0.5,
    isVisible: true,
    isLocked: false,
    pdfSource: {
      filename: 'Elevations-Set.pdf',
      sourceDocumentId: 'doc-elev-1',
      page,
      width: Math.round(pageWidthPoints * renderScale),
      height: Math.round(pageHeightPoints * renderScale),
      pageWidthPoints,
      pageHeightPoints,
      rotation: 0,
      userUnit: 1,
      renderScale,
      downsampleRatio: 1,
    },
    calibration: {
      status: 'preset_unverified',
      method: 'preset',
      presetId: preset.id,
      scaleLabel: preset.label,
      worldFeetPerPaperInch: preset.worldFeetPerPaperInch,
    },
  };
}

test('EA-V01 / EA-C02: typed elevation workspace creation, naming, standalone elevation-only project & unchanged ScopeKind', () => {
  const base = createProjectDocument(createBlankProject(), 'ws-floor-1');
  const withElev = addWorkspace(base, 'ws-elev-1', 'Elevation Page 1', 'elevation');

  assert.equal(withElev.activeWorkspaceId, 'ws-elev-1');
  assert.equal(withElev.workspaces.length, 2);
  assert.equal(withElev.workspaces[1].type, 'elevation');
  assert.equal(withElev.workspaces[1].name, 'Elevation Page 1');
  assert.deepEqual(Object.keys(withElev.scope.assignments).sort(), ['foundation', 'roof', 'site']);
  assert.equal(canReportProjectEstimate(withElev), false);

  // Standalone Elevation-only project: remove initial Floor workspace and verify Schema v3 round-trip
  const standalone = removeWorkspace(withElev, 'ws-floor-1');
  assert.equal(standalone.workspaces.length, 1);
  assert.equal(standalone.workspaces[0].type, 'elevation');
  assert.equal(standalone.activeWorkspaceId, 'ws-elev-1');

  const serialized = serializeProjectDocument(standalone);
  const reopened = readProjectDocument(JSON.parse(serialized));
  assert.equal(reopened.schemaVersion, 3);
  assert.equal(reopened.workspaces.length, 1);
  assert.equal(reopened.workspaces[0].id, 'ws-elev-1');
  assert.equal(reopened.workspaces[0].type, 'elevation');
  assert.equal(reopened.workspaces[0].name, 'Elevation Page 1');

  // Verify generic-only residential preset (no direction-specific elevation presets)
  assert.deepEqual(RESIDENTIAL_WORKSPACE_PRESETS.elevation, [
    'Exterior Elevations',
    'Front Elevation',
    'Rear Elevation',
    'Left Elevation',
    'Right Elevation',
  ]);
});

test('EA-V02 / EA-V03: same PDF page assigned to multiple Elevation workspaces with independent architectural scales', () => {
  const base = createProjectDocument(createBlankProject(), 'ws-floor-1');
  const underlayQuarter = makeSyntheticPdfUnderlay(4, 'imp_1_4', 'AAAA_QUARTER');
  const underlayEighth = makeSyntheticPdfUnderlay(4, 'imp_1_8', 'AAAA_EIGHTH');

  const batch = applyProjectDrawingAssignments(base, [
    {
      mode: 'create',
      workspaceId: 'ws-elev-a',
      name: 'Elevation Page 1 (1/4")',
      type: 'elevation',
      underlay: underlayQuarter,
    },
    {
      mode: 'create',
      workspaceId: 'ws-elev-b',
      name: 'Elevation Page 1 (1/8")',
      type: 'elevation',
      underlay: underlayEighth,
    },
  ]);

  assert.equal(batch.createdWorkspaceIds.length, 2);
  const wsA = batch.document.workspaces.find((w) => w.id === 'ws-elev-a')!;
  const wsB = batch.document.workspaces.find((w) => w.id === 'ws-elev-b')!;
  assert.equal(wsA.geometry.underlay?.pdfSource?.page, 4);
  assert.equal(wsB.geometry.underlay?.pdfSource?.page, 4);
  assert.equal(wsA.geometry.underlay?.calibration?.presetId, 'imp_1_4');
  assert.equal(wsB.geometry.underlay?.calibration?.presetId, 'imp_1_8');
  assert.ok(
    Math.abs((wsB.geometry.underlay!.feetPerPixel / wsA.geometry.underlay!.feetPerPixel) - 2) < 1e-9,
    '1/8" scale must yield exactly 2x feetPerPixel relative to 1/4" scale'
  );
});

test('EA-V04 / EA-C02: stable elevation assembly contract & strict rejection of incompatible Floor/Foundation/specialist records', () => {
  let doc = createProjectDocument(createBlankProject(), 'ws-floor-1');
  doc = addWorkspace(doc, 'ws-elev-1', 'North & West Elevations', 'elevation');

  // Valid elevation assemblies with stable IDs
  const withAssemblies = replaceElevationAssemblies(doc, 'ws-elev-1', [
    { id: 'asm-1', name: 'North Elevation', note: 'Main street facade' },
    { id: 'asm-2', name: 'West Elevation' },
  ]);
  const elevWs = withAssemblies.workspaces.find((w) => w.id === 'ws-elev-1')!;
  assert.equal(elevWs.elevationAssemblies?.length, 2);
  assert.equal(workspaceHasCommittedGeometry(elevWs), true);

  // Reject duplicate assembly IDs and blank names
  assert.throws(
    () =>
      replaceElevationAssemblies(doc, 'ws-elev-1', [
        { id: 'dup', name: 'North' },
        { id: 'dup', name: 'South' },
      ]),
    /duplicate assembly ID/i
  );
  assert.throws(
    () => replaceElevationAssemblies(doc, 'ws-elev-1', [{ id: 'a1', name: '   ' }]),
    /assembly name missing/i
  );

  // Reject elevationAssemblies on non-elevation workspace
  const badFloorAsm = structuredClone(doc);
  badFloorAsm.workspaces[0].elevationAssemblies = [{ id: 'a1', name: 'Invalid' }];
  assert.throws(() => readProjectDocument(badFloorAsm), /only elevation workspaces/i);

  // Reject Floor nodes/walls inside an elevation workspace
  const badNodes = structuredClone(doc);
  badNodes.workspaces[1].geometry.nodes.push({ id: 'n1', x: 0, y: 0 });
  assert.throws(() => readProjectDocument(badNodes), /elevation workspace cannot contain floor/i);

  // Reject Floor platform or gables inside an elevation workspace
  const badPlatform = structuredClone(doc);
  badPlatform.workspaces[1].geometry.floorPlatform = {
    system: '2x10_spf',
    framingDepthInches: 9.25,
    subfloor: 'osb_34_tg',
    joistSpacingInches: 16,
  };
  assert.throws(() => readProjectDocument(badPlatform), /elevation workspace cannot contain floor/i);

  const badGables = structuredClone(doc);
  badGables.workspaces[1].geometry.floorGables = [];
  assert.throws(() => readProjectDocument(badGables), /elevation workspace cannot contain floor/i);

  // Reject Foundation assemblies inside an elevation workspace
  const badFoundationAsm = structuredClone(doc);
  badFoundationAsm.workspaces[1].foundationAssemblies = [];
  assert.throws(() => readProjectDocument(badFoundationAsm), /only foundation workspaces/i);

  // Reject non-empty specialist measurements inside an elevation workspace
  const badSpecialist = structuredClone(doc);
  (badSpecialist.workspaces[1].measurements as unknown[]).push({
    id: 'm1',
    physicalId: 'p1',
    assemblyId: 'a1',
    source: { reference: 'test' },
    kind: 'roofPlane',
    polygon: [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ],
    pitchRise: 4,
    slopeDegrees: null,
    elevationFt: null,
  });
  assert.throws(
    () => readProjectDocument(badSpecialist),
    /elevation cannot own non-elevation specialist entities/i
  );
});

test('EA-V05 / EA-V06 / EA-C03: lifecycle, underlay replacement preserves annotations & assemblies, and Undo/Redo snapshot restores elevation state', () => {
  let doc = createProjectDocument(createBlankProject(), 'ws-floor-1');
  doc = addWorkspace(doc, 'ws-elev-1', 'Elevation Sheet A4', 'elevation');
  doc = renameWorkspace(doc, 'ws-elev-1', 'Front & Rear Elevations');
  doc = moveWorkspace(doc, 'ws-elev-1', -1);
  assert.equal(doc.workspaces[0].id, 'ws-elev-1');
  assert.equal(doc.workspaces[0].name, 'Front & Rear Elevations');

  // Attach initial underlay, drawing note, and elevation assembly
  const firstUnderlay = makeSyntheticPdfUnderlay(4, 'imp_1_4', 'FIRST_SHEET');
  doc = applyProjectDrawingAssignments(doc, [
    {
      mode: 'existing',
      workspaceId: 'ws-elev-1',
      expectedExistingUnderlaySrc: undefined,
      expectedExistingFeetPerPixel: undefined,
      replacementApproved: false,
      underlay: firstUnderlay,
    },
  ]).document;

  doc = replaceElevationAssemblies(doc, 'ws-elev-1', [
    { id: 'asm-front', name: 'Front Elevation' },
  ]);
  const withNote = structuredClone(doc);
  withNote.workspaces[0].geometry.annotations = [
    { id: 'note-1', x: 5, y: 5, text: 'Verify ridge height', fontSize: 12 },
  ];
  doc = readProjectDocument(withNote);

  // Capture history snapshot before underlay replacement
  const beforeSnap: WorkspaceSnapshot = {
    view: workspaceFloorplan(doc, 'ws-elev-1'),
    measurements: doc.workspaces[0].measurements,
    elevationAssemblies: doc.workspaces[0].elevationAssemblies,
  };

  // Unconfirmed underlay replacement must be rejected (EA-C03)
  const secondUnderlay = makeSyntheticPdfUnderlay(5, 'imp_1_8', 'SECOND_SHEET');
  assert.throws(
    () =>
      applyProjectDrawingAssignments(doc, [
        {
          mode: 'existing',
          workspaceId: 'ws-elev-1',
          expectedExistingUnderlaySrc: firstUnderlay.src,
          expectedExistingFeetPerPixel: firstUnderlay.feetPerPixel,
          replacementApproved: false,
          underlay: secondUnderlay,
        },
      ]),
    /requires explicit confirmation/i
  );

  // Confirmed replacement preserves annotations and elevationAssemblies (EA-C03)
  const replaced = applyProjectDrawingAssignments(doc, [
    {
      mode: 'existing',
      workspaceId: 'ws-elev-1',
      expectedExistingUnderlaySrc: firstUnderlay.src,
      expectedExistingFeetPerPixel: firstUnderlay.feetPerPixel,
      replacementApproved: true,
      underlay: secondUnderlay,
    },
  ]);
  assert.deepEqual(replaced.replacedWorkspaceIds, ['ws-elev-1']);
  const replacedWs = replaced.document.workspaces[0];
  assert.equal(replacedWs.geometry.underlay?.src, secondUnderlay.src);
  assert.equal(replacedWs.geometry.annotations?.length, 1);
  assert.equal(replacedWs.geometry.annotations?.[0].text, 'Verify ridge height');
  assert.equal(replacedWs.elevationAssemblies?.length, 1);
  assert.equal(replacedWs.elevationAssemblies?.[0].id, 'asm-front');

  // Undo snapshot restores prior underlay & elevationAssemblies coherently (EA-V06)
  const afterModifyAsm = replaceElevationAssemblies(replaced.document, 'ws-elev-1', [
    { id: 'asm-front', name: 'Front Elevation' },
    { id: 'asm-rear', name: 'Rear Elevation' },
  ]);
  const undone = restoreWorkspaceSnapshot(afterModifyAsm, 'ws-elev-1', beforeSnap);
  assert.equal(undone.workspaces[0].geometry.underlay?.src, firstUnderlay.src);
  assert.equal(undone.workspaces[0].elevationAssemblies?.length, 1);
  assert.equal(undone.workspaces[0].elevationAssemblies?.[0].id, 'asm-front');

  // Switching back to Floor preserves Elevation state independently
  const backToFloor = selectWorkspace(undone, 'ws-floor-1');
  assert.equal(backToFloor.activeWorkspaceId, 'ws-floor-1');
  assert.equal(
    backToFloor.workspaces.find((w) => w.id === 'ws-elev-1')?.elevationAssemblies?.length,
    1
  );
});
