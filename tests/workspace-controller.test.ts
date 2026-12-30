import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankProject, createModernTwoBedroomRancher } from '../src/engine/samplePlans';
import { reconcileHistorySelection } from '../src/engine/historySelection';
import { generateRectangularRoof } from '../src/engine/measurements/roofGenerator';
import type { SelectionState } from '../src/types';
import { createProjectDocument, workspaceFloorplan, workspaceRenderView, commitWorkspaceRenderView, deserializeProjectDocument, serializeProjectDocument } from '../src/engine/projectDocument';
import { addWorkspace, selectWorkspace, renameWorkspace, moveWorkspace, removeWorkspace, updateWorkspaceView, normalizeProjectInput, canReportProjectEstimate, validateProjectBudget, validateBlueprintBudget, setScopeAssignment, isUntouchedStarterWorkspace, replaceUntouchedStarterWorkspace, applyProjectDrawingAssignments } from '../src/engine/workspaceController';

const fresh = () => createProjectDocument(createBlankProject(), 'floor');
const blueprint = (size = 100, scale = .01) => ({ src: 'data:image/png;base64,' + 'a'.repeat(size), worldX: 2, worldY: 3, feetPerPixel: scale, opacity: .5, isVisible: true, isLocked: false });

test('history selection validates typed and mixed Floor identities and the underlay slot', () => {
  const { nodes, walls } = createModernTwoBedroomRancher();
  const [blank] = fresh().workspaces;
  const floor = { ...blank, geometry: { ...blank.geometry, nodes, walls } };
  const geometry = { ...floor.geometry, underlay: blueprint() };
  const workspace = { ...floor, geometry };
  const nodeId = geometry.nodes[0].id;
  const wallId = geometry.walls[0].id;
  const none = { type: 'none' };
  const reconcile = (selection: SelectionState) => reconcileHistorySelection(selection, workspace, workspace);
  const wall: SelectionState = { type: 'wall', id: wallId, ids: [wallId] };
  const mixed: SelectionState = { type: 'multiple', ids: [wallId, nodeId, 'underlay_main'] };
  const one: SelectionState = { type: 'multiple', id: nodeId, ids: [nodeId] };
  const underlay: SelectionState = { type: 'underlay', id: 'underlay_main' };
  for (const selection of [wall, mixed, one, underlay]) assert.equal(reconcile(selection), selection);
  for (const selection of [
    { type: 'none' },
    { type: 'wall', id: nodeId },
    { type: 'wall', id: wallId, ids: [nodeId] },
    { type: 'multiple', ids: [wallId, 'missing'] },
    { type: 'multiple', ids: [wallId, wallId] },
    { type: 'multiple', id: nodeId, ids: [wallId, nodeId] },
    { type: 'multiple', id: nodeId },
    { type: 'multiple', ids: [] },
    { type: 'multiple', ids: [' '] },
    { type: 'roof', id: wallId },
    { type: 'underlay', id: geometry.underlay.src },
  ] satisfies SelectionState[]) assert.deepEqual(reconcile(selection), none);
  const ambiguous = { ...workspace, geometry: { ...geometry, nodes: [...geometry.nodes, { ...geometry.nodes[0], id: wallId }] } };
  assert.deepEqual(reconcileHistorySelection(mixed, ambiguous, workspace), none);
  assert.deepEqual(reconcileHistorySelection(underlay, floor, workspace), none);
  assert.deepEqual(reconcileHistorySelection(mixed, floor, workspace), none);
});

test('history selection retains only original Roof IDs and preserves frozen workspace clearing', () => {
  const doc = addWorkspace(fresh(), 'roof', 'Roof', 'roof');
  const roof = doc.workspaces[1];
  let counter = 0;
  const assembly = generateRectangularRoof({ x: 0, y: 0 }, { x: 40, y: 30 },
    { type: 'hip', pitch: 6, direction: 90, ridge: 'horizontal' }, () => 'hist-' + ++counter);
  const [plane] = assembly;
  assert.equal(plane.kind, 'roofPlane');
  const associated = { ...plane, id: 'opening', physicalId: 'opening', kind: 'roofOpening' as const,
    planeId: plane.id, polygon: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }] };
  const before = { ...roof, measurements: assembly };
  const after = { ...roof, measurements: [...assembly, associated] };
  const structural: SelectionState = { type: 'roof', ids: assembly.map(entity => entity.id) };
  const complete: SelectionState = { type: 'roof', ids: [...structural.ids!, associated.id] };
  const single: SelectionState = { type: 'roof', id: plane.id };
  const none = { type: 'none' };
  assert.equal(reconcileHistorySelection(structural, after, before), structural);
  assert.equal(reconcileHistorySelection(complete, after, after), complete);
  assert.equal(reconcileHistorySelection(single, before, after), single);
  assert.deepEqual(reconcileHistorySelection(complete, before, after), none);
  const regrouped = { ...before, measurements: assembly.map(entity =>
    entity.id !== plane.id ? entity : { ...plane, roofGroupId: 'different' }) };
  assert.deepEqual(reconcileHistorySelection(structural, regrouped, before), none);
  assert.deepEqual(reconcileHistorySelection({ type: 'multiple', ids: [plane.id] }, after, before), none);
  const underlay: SelectionState = { type: 'underlay', id: 'underlay_main' };
  const withUnderlay = { ...after, geometry: { ...after.geometry, underlay: blueprint() } };
  assert.equal(reconcileHistorySelection(underlay, withUnderlay, withUnderlay), underlay);
  // FND-BLK-PIER-R1 (UX-HIST-01): Foundation Option B retains valid underlay, annotation, and foundation selections across Undo/Redo
  const foundationPier = {
    id: 'fdn-pier-1',
    physicalId: 'fdn-pier-1',
    assemblyId: 'fdn-pier-1',
    source: { reference: 'Foundation helical pier' },
    kind: 'foundationPier' as const,
    purpose: 'helicalPier' as const,
    point: { x: 4, y: 6 },
    count: 2,
    foundation: { version: 1 as const, wallGraphVersion: 2 as const, material: 'helical pier standard' },
  };
  const foundationWorkspace = {
    ...withUnderlay,
    type: 'foundation' as const,
    measurements: [foundationPier],
  };
  assert.equal(reconcileHistorySelection(underlay, foundationWorkspace, foundationWorkspace), underlay);
  const fdnSel: SelectionState = { type: 'foundation', id: foundationPier.id };
  assert.equal(reconcileHistorySelection(fdnSel, foundationWorkspace, foundationWorkspace), fdnSel);
  const missingFdnSel: SelectionState = { type: 'foundation', id: 'fdn-missing' };
  assert.deepEqual(reconcileHistorySelection(missingFdnSel, foundationWorkspace, foundationWorkspace), none);
  assert.deepEqual(reconcileHistorySelection(single, foundationWorkspace, foundationWorkspace), none);

  // SITE-C1D-A (UX-HIST-01): Site workspaces retain valid underlay, annotation, and site selections across Undo/Redo
  const siteEntity = {
    id: 'site-exc-1',
    physicalId: 'site-exc-1',
    assemblyId: 'site-exc-1',
    source: { reference: 'site-canvas' },
    kind: 'siteRegion' as const,
    name: 'Excavation 1',
    purpose: 'excavation' as const,
    polygon: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }],
    depthFt: 4,
    elevationFt: 0,
    site: { version: 1 as const, preset: 'bulk_basement' as const },
  };
  const siteWorkspace = {
    ...withUnderlay,
    type: 'site' as const,
    measurements: [siteEntity],
  };
  assert.equal(reconcileHistorySelection(underlay, siteWorkspace, siteWorkspace), underlay);
  const siteSel: SelectionState = { type: 'site', id: siteEntity.id };
  assert.equal(reconcileHistorySelection(siteSel, siteWorkspace, siteWorkspace), siteSel);
  const missingSiteSel: SelectionState = { type: 'site', id: 'site-missing' };
  assert.deepEqual(reconcileHistorySelection(missingSiteSel, siteWorkspace, siteWorkspace), none);
});
test('workspace lifecycle maintains stable identity and order', () => {
  let doc = addWorkspace(fresh(), 'roof', 'Roof', 'roof');
  doc = addWorkspace(doc, 'site', 'Site', 'site');
  doc = renameWorkspace(doc, 'roof', 'Upper Roof');
  doc = moveWorkspace(doc, 'roof', -1);
  assert.deepEqual(doc.workspaces.map(w => w.id), ['roof','floor','site']);
  assert.equal(doc.workspaces[0].name, 'Upper Roof');
  doc = selectWorkspace(doc, 'roof');
  doc = removeWorkspace(doc, 'roof');
  assert.equal(doc.activeWorkspaceId, 'floor');
  assert.throws(() => removeWorkspace(fresh(), 'floor'), /At least one/);
  assert.throws(() => addWorkspace(doc,'floor','Duplicate','floor'), /Duplicate/);
});
test('independent underlays and geometry survive selection and serialization', () => {
  let doc = addWorkspace(fresh(), 'upper', 'Upper', 'floor');
  let view = workspaceFloorplan(doc,'floor');
  view.nodes.push({id:'n',x:1,y:2}); view.underlay = blueprint(100,.0125);
  doc = updateWorkspaceView(doc,'floor',view);
  view = workspaceFloorplan(doc,'upper');
  view.nodes.push({id:'n',x:5,y:6}); view.underlay = blueprint(100,.05);
  view.settings.profitPercentage = 18;
  doc = updateWorkspaceView(doc,'upper',view);
  const restored = deserializeProjectDocument(validateProjectBudget(doc));
  assert.equal(workspaceFloorplan(restored,'floor').nodes[0].x,1);
  assert.equal(workspaceFloorplan(restored,'upper').nodes[0].x,5);
  assert.equal(workspaceFloorplan(restored,'floor').underlay?.feetPerPixel,.0125);
  assert.equal(workspaceFloorplan(restored,'upper').underlay?.feetPerPixel,.05);
  assert.equal(workspaceFloorplan(restored,'floor').settings.profitPercentage,18);
});
test('historical inputs rejected and explicit assignment protects owner without enabling reporting', () => {
  assert.throws(()=>normalizeProjectInput(createBlankProject()),/historical projects are retired/);
  const doc=addWorkspace(fresh(),'roof','Roof','roof');
  const assigned=setScopeAssignment(doc,'roof',{status:'assigned',workspaceIds:['roof']});
  assert.equal(canReportProjectEstimate(assigned),false);
  assert.throws(()=>removeWorkspace(assigned,'roof'),/Remove assigned scope/);
  assert.throws(()=>setScopeAssignment(doc,'roof',{status:'assigned',workspaceIds:['floor']}),/invalid scope owner/);
  assert.throws(()=>setScopeAssignment(doc,'site',{status:'excluded',reason:''}),/invalid scope status/);
  assert.equal(canReportProjectEstimate(fresh()),false);
});
test('complete-project budget accepts three 800KB rasters and rejects overflow', () => {
  let doc = fresh();
  for (let i=0;i<5;i++) {
    const id = i===0?'floor':'level-'+i;
    if (i>0) doc=addWorkspace(doc,id,id,'floor');
    const view=workspaceFloorplan(doc,id);
    view.underlay=blueprint(800000);
    if(i<4) { validateBlueprintBudget(doc,id,view); doc=updateWorkspaceView(doc,id,view); }
    else assert.throws(()=>validateBlueprintBudget(doc,id,view),/Complete project exceeds/);
  }
  const large=workspaceFloorplan(doc); large.underlay=blueprint(850001);
  assert.throws(()=>validateBlueprintBudget(doc,doc.activeWorkspaceId,large),/Blueprint exceeds/);
});

test('interactive edits retain inactive workspace and unchanged collection references', () => {
  const doc = addWorkspace(fresh(), 'upper', 'Upper', 'floor');
  const view = workspaceRenderView(doc);
  const next = commitWorkspaceRenderView(doc,'upper',{...view,nodes:[{id:'n',x:2,y:3}]},false);
  assert.equal(next.workspaces[0],doc.workspaces[0]);
  assert.equal(next.workspaces[1].geometry.walls,view.walls);
  assert.equal(next.settings,doc.settings);
  assert.equal(doc.workspaces[1].geometry.nodes.length,0);
  assert.equal(next.workspaces[1].geometry.nodes.length,1);
  const finished = commitWorkspaceRenderView(next,'upper',workspaceRenderView(next));
  assert.deepEqual(deserializeProjectDocument(serializeProjectDocument(finished)),finished);
  assert.throws(()=>commitWorkspaceRenderView(next,'floor',view),/inactive workspace/);
});
test('transient invalid geometry cannot cross commit or persistence boundary', () => {
  const doc = fresh();
  const view = workspaceRenderView(doc);
  const invalid = {...view,nodes:[{id:'bad',x:NaN,y:0}]};
  const transient = commitWorkspaceRenderView(doc,'floor',invalid,false);
  assert.throws(()=>commitWorkspaceRenderView(transient,'floor',invalid),/invalid node coordinates/);
  assert.throws(()=>serializeProjectDocument(transient),/invalid node coordinates/);
  assert.throws(()=>commitWorkspaceRenderView(doc,'floor',{...view,settings:{...view.settings,profitPercentage:NaN}}),/invalid setting/);
  assert.throws(()=>commitWorkspaceRenderView(doc,'floor',{...view,activeProjectId:'other'}),/different project/);
});
test('shared settings and rates follow workspace selection while detached views remain isolated', () => {
  const doc = addWorkspace(fresh(),'roof','Roof','roof');
  const view = workspaceRenderView(doc);
  const rates = {...view.settings.costRates, syntheticRate: 42} as NonNullable<typeof view.settings.costRates>;
  const next = commitWorkspaceRenderView(doc,'roof',{...view,settings:{...view.settings,profitPercentage:19,costRates:rates}});
  const floor = workspaceRenderView(selectWorkspace(next,'floor'));
  assert.equal(floor.settings.profitPercentage,19);
  assert.equal(floor.settings.costRates,rates);
  assert.notEqual(workspaceFloorplan(next,'floor').settings,next.settings);
  assert.notEqual(doc.settings,next.settings);
  assert.equal(canReportProjectEstimate(next),false);
});

test('isUntouchedStarterWorkspace detects only pristine blank Floor: Level 1', () => {
  const doc = fresh();
  assert.equal(isUntouchedStarterWorkspace(doc), true);

  // Adding a second workspace invalidates starter status
  assert.equal(isUntouchedStarterWorkspace(addWorkspace(doc, 'elev-1', 'Front Elevation', 'elevation')), false);

  // Renaming Level 1 invalidates starter status
  assert.equal(isUntouchedStarterWorkspace(renameWorkspace(doc, 'floor', 'Main Floor')), false);

  // Attaching an underlay invalidates starter status
  const withUnderlay = updateWorkspaceView(doc, 'floor', {
    ...workspaceFloorplan(doc, 'floor'),
    underlay: blueprint(),
  });
  assert.equal(isUntouchedStarterWorkspace(withUnderlay), false);

  // Committing wall geometry invalidates starter status
  const sample = createModernTwoBedroomRancher();
  const withGeometry = updateWorkspaceView(doc, 'floor', {
    ...workspaceFloorplan(doc, 'floor'),
    nodes: sample.nodes,
    walls: sample.walls,
  });
  assert.equal(isUntouchedStarterWorkspace(withGeometry), false);

  // Adding an annotation invalidates starter status
  const withAnnotation = updateWorkspaceView(doc, 'floor', {
    ...workspaceFloorplan(doc, 'floor'),
    annotations: [
      {
        id: 'ann-1',
        x: 5,
        y: 5,
        text: 'Note',
        fontSize: 12,
        color: '#ffffff',
        rotation: 0,
      },
    ],
  });
  assert.equal(isUntouchedStarterWorkspace(withAnnotation), false);

  // Defensive scope assignment referencing starter workspace invalidates starter status
  const withScope = {
    ...doc,
    scope: {
      mode: 'explicit' as const,
      assignments: {
        ...doc.scope.assignments,
        roof: { status: 'assigned' as const, workspaceIds: ['floor'] },
      },
    },
  };
  assert.equal(isUntouchedStarterWorkspace(withScope), false);
});

test('replaceUntouchedStarterWorkspace atomically swaps blank Level 1 while preserving Schema v3', () => {
  const doc = fresh();
  const replaced = replaceUntouchedStarterWorkspace(doc, 'fdn-1', 'Main Foundation', 'foundation');
  assert.equal(replaced.schemaVersion, 3);
  assert.equal(replaced.workspaces.length, 1);
  assert.equal(replaced.activeWorkspaceId, 'fdn-1');
  assert.equal(replaced.workspaces[0].type, 'foundation');
  assert.equal(replaced.workspaces[0].name, 'Main Foundation');
  assert.equal(isUntouchedStarterWorkspace(replaced), false);

  // Rejects blank names and rejects replacing once already modified
  assert.throws(() => replaceUntouchedStarterWorkspace(doc, 'fdn-2', '   ', 'foundation'), /cannot be blank/i);
  assert.throws(() => replaceUntouchedStarterWorkspace(replaced, 'roof-1', 'Main Roof', 'roof'), /modified/i);
});

test('applyProjectDrawingAssignments prunes untouched blank Level 1 only when requested and unassigned', () => {
  const doc = fresh();
  const elevUnderlay = blueprint(64, 0.02);

  // Without pruneUntouchedStarter, Level 1 is retained
  const kept = applyProjectDrawingAssignments(doc, [
    { mode: 'create', workspaceId: 'elev-front', name: 'Front Elevation', type: 'elevation', underlay: elevUnderlay },
  ]);
  assert.equal(kept.document.workspaces.length, 2);
  assert.deepEqual(kept.prunedWorkspaceIds, []);

  // With pruneUntouchedStarter: true, untouched Level 1 is dropped cleanly
  const pruned = applyProjectDrawingAssignments(
    doc,
    [
      { mode: 'create', workspaceId: 'elev-front', name: 'Front Elevation', type: 'elevation', underlay: elevUnderlay },
    ],
    undefined,
    { pruneUntouchedStarter: true }
  );
  assert.equal(pruned.document.workspaces.length, 1);
  assert.equal(pruned.document.workspaces[0].id, 'elev-front');
  assert.equal(pruned.document.activeWorkspaceId, 'elev-front');
  assert.deepEqual(pruned.prunedWorkspaceIds, ['floor']);

  // If Level 1 itself is targeted in the batch, it is preserved
  const targeted = applyProjectDrawingAssignments(
    doc,
    [
      { mode: 'existing', workspaceId: 'floor', replacementApproved: false, underlay: blueprint(64, 0.01) },
      { mode: 'create', workspaceId: 'elev-front', name: 'Front Elevation', type: 'elevation', underlay: elevUnderlay },
    ],
    undefined,
    { pruneUntouchedStarter: true }
  );
  assert.equal(targeted.document.workspaces.length, 2);
  assert.deepEqual(targeted.prunedWorkspaceIds, []);

  // If Level 1 already has geometry, it is preserved even when not targeted
  const sample = createModernTwoBedroomRancher();
  const modifiedDoc = updateWorkspaceView(doc, 'floor', {
    ...workspaceFloorplan(doc, 'floor'),
    nodes: sample.nodes,
    walls: sample.walls,
  });
  const preservedModified = applyProjectDrawingAssignments(
    modifiedDoc,
    [
      { mode: 'create', workspaceId: 'elev-front', name: 'Front Elevation', type: 'elevation', underlay: elevUnderlay },
    ],
    undefined,
    { pruneUntouchedStarter: true }
  );
  assert.equal(preservedModified.document.workspaces.length, 2);
  assert.deepEqual(preservedModified.prunedWorkspaceIds, []);
});
