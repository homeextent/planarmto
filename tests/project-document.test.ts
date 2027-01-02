import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankProject, createModernTwoBedroomRancher, createStudioSuite, createGarageWorkshop } from '../src/engine/samplePlans';
import { calculateMTO, calculateEstimatedCost, DEFAULT_UNIT_COST_RATES } from '../src/engine/estimator';
import { readProjectDocument, createProjectDocument, workspaceFloorplan, replaceWorkspaceGeometry, serializeProjectDocument, deserializeProjectDocument } from '../src/engine/projectDocument';
import type { ProjectDocument } from '../src/engine/projectDocument';
import type { FloorplanState } from '../src/types';

const blueprint = { src: 'data:image/png;base64,fixture', worldX: 12, worldY: -8, feetPerPixel: .0125, opacity: .37, isVisible: true, isLocked: true,
  pdfSource: { filename: 'plan.pdf', page: 2, width: 5000, height: 3200 } };
const cost = (state: FloorplanState) => calculateEstimatedCost(calculateMTO(state),
  state.settings.costRates || DEFAULT_UNIT_COST_RATES, state.settings.categoryInclusions,
  state.settings.itemInclusions, state.settings, state.stamps, state.apertures, state.walls);

for (const [name, factory] of [
  ['blank', createBlankProject], ['rancher', createModernTwoBedroomRancher],
  ['studio', createStudioSuite], ['garage', createGarageWorkshop],
] as const) {
  test('v3 floor adapter preserves established calculation inputs: ' + name, () => {
    const state = factory();
    state.activeProjectId = 'project-123';
    state.activeProjectName = 'Existing project';
    state.underlay = structuredClone(blueprint);
    state.settings = { ...state.settings, costRates: structuredClone(DEFAULT_UNIT_COST_RATES), profitPercentage: 17 };
    const before = structuredClone(state);
    assert.throws(() => readProjectDocument(state), /historical projects are retired/);
    const {activeProjectId,activeProjectName,settings,...geometry}=state;
    const doc=readProjectDocument({...createProjectDocument(createBlankProject(),'floor-a'),activeProjectId,activeProjectName,settings,workspaces:[{id:'floor-a',name:'Level 1',type:'floor',geometry,measurements:[]}]});
    assert.deepEqual(state, before);
    assert.equal(doc.workspaces[0].name, 'Level 1');
    assert.equal(doc.scope.mode,'explicit');
    assert.equal(doc.schemaVersion,3);
    const view = workspaceFloorplan(doc);
    assert.deepEqual(view, before);
    assert.deepEqual(calculateMTO(view), calculateMTO(before));
    assert.deepEqual(cost(view), cost(before));
    assert.deepEqual(deserializeProjectDocument(serializeProjectDocument(doc)), doc);
  });
}

function multi(): ProjectDocument {
  const doc = createProjectDocument(createBlankProject(), 'floor-a');
  const blank = doc.workspaces[0].geometry;
  doc.workspaces.push(
    { id: 'floor-b', name: 'Upper floor', type: 'floor', geometry: structuredClone(blank), measurements: [] },
    { id: 'roof-a', name: 'Roof', type: 'roof', geometry: structuredClone(blank), measurements: [] },
    { id: 'foundation-a', name: 'Foundation', type: 'foundation', geometry: structuredClone(blank), measurements: [] },
    { id: 'site-a', name: 'Site', type: 'site', geometry: structuredClone(blank), measurements: [] },
  );
  return doc;
}
test('new projects have explicit unquantified scope, not legacy estimates', () => {
  const doc = createProjectDocument(createBlankProject(), 'floor-a');
  assert.deepEqual(doc.scope, { mode: 'explicit', assignments: { roof: { status: 'unquantified' }, foundation: { status: 'unquantified' }, site: { status: 'unquantified' } } });
  assert.throws(() => createProjectDocument(createModernTwoBedroomRancher(), 'floor-a'));
});
test('typed workspaces share settings and preserve isolated geometry and calibration', () => {
  const doc = multi();
  const a = workspaceFloorplan(doc, 'floor-a');
  a.nodes.push({ id: 'same-id', x: 1, y: 2 });
  a.underlay = structuredClone(blueprint);
  a.settings.profitPercentage = 99; // geometry adapter must not write project settings
  const first = replaceWorkspaceGeometry(doc, 'floor-a', a);
  const b = workspaceFloorplan(first, 'floor-b');
  b.nodes.push({ id: 'same-id', x: 20, y: 30 });
  b.underlay = { ...blueprint, feetPerPixel: .05 };
  const next = replaceWorkspaceGeometry(first, 'floor-b', b);
  assert.equal(doc.workspaces[0].geometry.nodes.length, 0);
  assert.equal(workspaceFloorplan(next, 'floor-a').nodes[0].x, 1);
  assert.equal(workspaceFloorplan(next, 'floor-b').nodes[0].x, 20);
  assert.equal(workspaceFloorplan(next, 'floor-a').underlay?.feetPerPixel, .0125);
  assert.equal(workspaceFloorplan(next, 'floor-b').underlay?.feetPerPixel, .05);
  assert.equal(next.settings.profitPercentage, doc.settings.profitPercentage);
  assert.equal(next.activeWorkspaceId, 'floor-a');
  assert.deepEqual(deserializeProjectDocument(serializeProjectDocument(next)), next);
});
test('explicit ownership supports multiple roof workspaces and distinguishes excluded from unquantified', () => {
  const doc = multi();
  doc.workspaces.push({ ...structuredClone(doc.workspaces[2]), id: 'roof-b' });
  doc.scope = { mode: 'explicit', assignments: {
    roof: { status: 'assigned', workspaceIds: ['roof-a','roof-b'] },
    foundation: { status: 'unquantified' }, site: { status: 'excluded', reason:'Outside contract' },
  } };
  assert.deepEqual(readProjectDocument(doc), doc);
  const wrong = structuredClone(doc);
  if (wrong.scope.mode === 'explicit') wrong.scope.assignments.roof = { status: 'assigned', workspaceIds: ['floor-a'] };
  assert.throws(() => readProjectDocument(wrong), /invalid scope owner/);
  const duplicate = structuredClone(doc);
  if (duplicate.scope.mode === 'explicit') duplicate.scope.assignments.roof = { status: 'assigned', workspaceIds: ['roof-a','roof-a'] };
  assert.throws(() => readProjectDocument(duplicate), /invalid scope owner/);
});
test('malformed documents and future versions are rejected, not blanked', () => {
  const doc = multi();
  assert.throws(() => readProjectDocument({ ...doc, schemaVersion: 4 }), /unsupported schema/);
  assert.throws(() => readProjectDocument({ ...doc, activeWorkspaceId: 'missing' }), /active workspace/);
  assert.throws(() => readProjectDocument({ ...doc, workspaces: [] }), /at least one/);
  assert.throws(() => readProjectDocument({ ...doc, workspaces: [doc.workspaces[0], doc.workspaces[0]] }), /duplicate workspace/);
  assert.throws(() => readProjectDocument({ ...doc, scope: { mode: 'legacy', workspaceId: 'roof-a' } }), /invalid scope policy/);
  assert.throws(() => readProjectDocument({ nodes: [], walls: [] }), /Invalid project/);
  assert.throws(() => deserializeProjectDocument('not JSON'));
  assert.throws(() => workspaceFloorplan(doc, 'missing'), /workspace not found/);
  const bad = workspaceFloorplan(doc);
  bad.underlay = { ...blueprint, feetPerPixel: 0 };
  assert.throws(() => replaceWorkspaceGeometry(doc, 'floor-a', bad), /invalid blueprint/);
  const foreign = workspaceFloorplan(doc);
  foreign.activeProjectId = 'other-project';
  assert.throws(() => replaceWorkspaceGeometry(doc, 'floor-a', foreign), /different project/);
});

import type {FoundationEntity} from '../src/engine/measurements/measurementTypes';
import {measureFoundation} from '../src/engine/measurements/foundationMeasurements';
import {selectWorkspace,replaceSpecialistEntities,restoreWorkspaceSnapshot,canReportProjectEstimate} from '../src/engine/workspaceController';
const foundationWall=(id='w'):FoundationEntity=>({id,physicalId:id,assemblyId:'walls',source:{reference:'fixture'},kind:'foundationWall',start:{x:0,y:0},end:{x:40,y:0},widthFt:8/12,heightFt:8,elevationFt:0,foundation:{version:1,material:'poured concrete',centrelineConfirmed:true,baseElevationConfirmed:true,wallOpenings:[{id:'o-'+id,offsetFt:5,widthFt:4,sillFt:2,heightFt:3}]}});
const foundationDoc=()=>selectWorkspace(multi(),'foundation-a');
test('foundation detail metadata survives save/reopen and recomputed quantities',()=>{
 const doc=foundationDoc(),next=replaceSpecialistEntities(doc,'foundation-a',[foundationWall()]);
 const restored=deserializeProjectDocument(serializeProjectDocument(next));
 assert.deepEqual(restored,next);
 const entities=restored.workspaces.find(w=>w.id==='foundation-a')!.measurements as FoundationEntity[];
 const m=measureFoundation('foundation-a',entities);
 assert.ok(Math.abs(m.detailBreakdown[0].netCY!-7.604938271604938)<1e-8);
 assert.equal(canReportProjectEstimate(restored),false);
});
test('invalid opening edit rejected atomically at workspace replacement and serialization',()=>{
 const doc=replaceSpecialistEntities(foundationDoc(),'foundation-a',[foundationWall()]);
 const bad=foundationWall();bad.foundation!.wallOpenings![0].offsetFt=39;
 assert.throws(()=>replaceSpecialistEntities(doc,'foundation-a',[bad]),/outside parent/);
 assert.deepEqual(doc.workspaces.find(w=>w.id==='foundation-a')!.measurements,[foundationWall()]);
 const corrupt=structuredClone(doc);corrupt.workspaces.find(w=>w.id==='foundation-a')!.measurements=[bad];
 assert.throws(()=>serializeProjectDocument(corrupt),/outside parent/);
 assert.throws(()=>readProjectDocument(corrupt),/outside parent/);
});
test('foundation snapshot restore validates details and leaves original unchanged',()=>{
 const doc=replaceSpecialistEntities(foundationDoc(),'foundation-a',[foundationWall()]);
 const bad=foundationWall();bad.foundation!.wallOpenings![0].offsetFt=0;
 assert.throws(()=>restoreWorkspaceSnapshot(doc,'foundation-a',{view:workspaceFloorplan(doc),measurements:[bad]}),/junction/);
 const cleared=restoreWorkspaceSnapshot(doc,'foundation-a',{view:workspaceFloorplan(doc),measurements:[]});
 assert.equal(cleared.workspaces.find(w=>w.id==='foundation-a')!.measurements.length,0);
 const restored=restoreWorkspaceSnapshot(cleared,'foundation-a',{view:workspaceFloorplan(doc),measurements:[foundationWall()]});
 assert.deepEqual(restored,doc);
});
test('foundation detail IDs cannot collide across parents or with entity IDs',()=>{
 const doc=foundationDoc(),a=foundationWall('a'),b=foundationWall('b');
 b.foundation!.wallOpenings![0].id='o-a';
 assert.throws(()=>replaceSpecialistEntities(doc,'foundation-a',[a,b]),/Duplicate foundation entity or detail ID/);
 b.foundation!.wallOpenings![0].id='a';
 assert.throws(()=>replaceSpecialistEntities(doc,'foundation-a',[a,b]),/Duplicate foundation entity or detail ID/);
});
test('historical foundation metadata is not inferred on roundtrip',()=>{
 const e=foundationWall();delete e.foundation;
 const doc=replaceSpecialistEntities(foundationDoc(),'foundation-a',[e]);
 const restored=deserializeProjectDocument(serializeProjectDocument(doc));
 assert.deepEqual(restored,doc);
 assert.equal(measureFoundation('foundation-a',[e]).rows[0].status,'unquantified');
});
test('confirmed invalid foundation polygon cannot cross persistence boundary',()=>{
 const bad:FoundationEntity={id:'s',physicalId:'s',assemblyId:'slabs',source:{reference:'fixture'},kind:'slab',polygon:[{x:0,y:0},{x:10,y:10},{x:0,y:10},{x:8,y:0}],depthFt:1,purpose:'concrete',elevationFt:0,foundation:{version:1,material:'poured concrete',baseElevationConfirmed:true}};
 assert.throws(()=>replaceSpecialistEntities(foundationDoc(),'foundation-a',[bad]),/Invalid foundation polygon/);
 delete bad.foundation;
 const doc=replaceSpecialistEntities(foundationDoc(),'foundation-a',[bad]);
 assert.deepEqual(deserializeProjectDocument(serializeProjectDocument(doc)),doc);
 assert.equal(measureFoundation('foundation-a',[bad]).rows[0].status,'unquantified');
});


import {
  DEFAULT_FOUNDATION_DRAFT_OPTIONS,
  commitFoundationSlab,
  commitFoundationWalls,
  deleteFoundationSelection,
  polygonToWallSegments,
  toggleWallDrainage,
  toggleWallExteriorLayer,
  toggleWallStripFooting,
} from '../src/engine/measurements/foundation/foundationGraphController';
import { detectClosedWallLoops, type WallEntity } from '../src/engine/measurements/foundation/foundationWallGraph';

test('Option B foundation wall-graph, attached layers, stepped footing & interior slab survive v3 roundtrip and atomic snapshot undo/redo', () => {
  let seq = 0;
  const nextId = () => `optb_${++seq}`;
  const opts = {
    ...DEFAULT_FOUNDATION_DRAFT_OPTIONS,
    wallWidthFt: 1,
    wallHeightFt: 8,
    includeStripFooting: true,
    stripFootingWidthFt: 2,
    stripFootingDepthFt: 1,
  };
  const segs = polygonToWallSegments(
    [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 10 }, { x: 0, y: 10 }],
    opts.wallWidthFt,
    'exterior'
  );
  const wRes = commitFoundationWalls([], segs, opts, nextId);
  let entities = toggleWallStripFooting(
    wRes.entities,
    [wRes.selectedIds[0]],
    { enabled: true, widthFt: 2, depthFt: 1, stepDropFt: 2 },
    nextId
  );
  entities = toggleWallExteriorLayer(
    entities,
    wRes.selectedIds,
    'waterproofing',
    { enabled: true, material: 'liquid-applied dampproofing' },
    nextId
  );
  entities = toggleWallDrainage(
    entities,
    wRes.selectedIds,
    { enabled: true, material: 'perforated rigid pvc drainage pipe', diameterFt: 4 / 12, pipeMaterial: 'PVC', perforation: 'perforated' },
    nextId
  );
  const loops = detectClosedWallLoops(entities.filter((e): e is WallEntity => e.kind === 'foundationWall'));
  assert.equal(loops.length, 1);
  const withSlab = commitFoundationSlab(entities, loops[0].interiorPolygon, opts, nextId).entities;

  const baseDoc = foundationDoc();
  const saved = replaceSpecialistEntities(baseDoc, 'foundation-a', withSlab);
  const restored = deserializeProjectDocument(serializeProjectDocument(saved));
  assert.deepEqual(restored, saved);

  // Atomic WorkspaceSnapshot Undo/Redo round-trip
  const beforeSnap = { view: workspaceFloorplan(baseDoc), measurements: baseDoc.workspaces[1].measurements };
  const undone = restoreWorkspaceSnapshot(saved, 'foundation-a', beforeSnap);
  assert.equal(undone.workspaces[1].measurements.length, 0);

  // Cascade delete removes wall and its attached children cleanly
  const afterDel = deleteFoundationSelection(withSlab, [wRes.selectedIds[0]]);
  const savedAfterDel = replaceSpecialistEntities(saved, 'foundation-a', afterDel);
  const fdnAfterDel = savedAfterDel.workspaces[1].measurements as FoundationEntity[];
  assert.ok(!fdnAfterDel.some((e) => e.id === wRes.selectedIds[0] || e.foundation?.attachedToWallId === wRes.selectedIds[0]));
});

test('RIM-ENV-R1 floor platform framingDepthInches, rimEnvelope overrides, and wall exteriorEnvelope survive schema v3 roundtrip',()=>{
 const base=createBlankProject();
 base.floorPlatform={
  system:'i_joist',
  subfloor:'osb_34_tg',
  joistSpacingInches:16,
  rimBoard:true,
  framingDepthInches:11.875,
  rimEnvelope:{bandHeightInches:12.625,cladding:'brick_veneer'},
  engineeredMemberLengthFt:20,
  engineeredConfirmedPieceCount:18,
 };
 base.nodes=[
  {id:'n1',x:0,y:0},
  {id:'n2',x:20,y:0},
 ];
 base.walls=[{
  id:'w-rim-1',
  startNodeId:'n1',
  endNodeId:'n2',
  thickness:6.5/12,
  height:9,
  wallType:'exterior_2x6',
  finishExterior:'fiber_cement',
  exteriorEnvelope:{
   sheathing:'integrated_wrb_insulated_sheathing',
   sheathingProduct:'ZIP System R-Sheathing',
   wrb:'integrated',
   cladding:'fiber_cement',
   claddingProduct:'HardiePlank',
  },
 }];
 const blankDoc=createProjectDocument(createBlankProject(),'floor-rim');
 const doc=replaceWorkspaceGeometry(blankDoc,'floor-rim',base);
 const restored=deserializeProjectDocument(serializeProjectDocument(doc));
 assert.deepEqual(restored,doc);
 const restoredFloor=workspaceFloorplan(restored,'floor-rim');
 assert.equal(restoredFloor.floorPlatform?.framingDepthInches,11.875);
 assert.equal(restoredFloor.floorPlatform?.rimEnvelope?.bandHeightInches,12.625);
 assert.equal(restoredFloor.floorPlatform?.engineeredMemberLengthFt,20);
 assert.equal(restoredFloor.floorPlatform?.engineeredConfirmedPieceCount,18);
 assert.equal(restoredFloor.walls[0].exteriorEnvelope?.sheathing,'integrated_wrb_insulated_sheathing');
 assert.equal(restoredFloor.walls[0].exteriorEnvelope?.sheathingProduct,'ZIP System R-Sheathing');

 // Reject invalid engineered layout additive fields
 const badLen = JSON.parse(serializeProjectDocument(doc));
 badLen.workspaces[0].geometry.floorPlatform.engineeredMemberLengthFt = 0;
 assert.throws(() => deserializeProjectDocument(JSON.stringify(badLen)), /engineeredMemberLengthFt/);

 const badLenTooBig = JSON.parse(serializeProjectDocument(doc));
 badLenTooBig.workspaces[0].geometry.floorPlatform.engineeredMemberLengthFt = 125;
 assert.throws(() => deserializeProjectDocument(JSON.stringify(badLenTooBig)), /engineeredMemberLengthFt/);

 const badCount = JSON.parse(serializeProjectDocument(doc));
 badCount.workspaces[0].geometry.floorPlatform.engineeredConfirmedPieceCount = 12.5;
 assert.throws(() => deserializeProjectDocument(JSON.stringify(badCount)), /engineeredConfirmedPieceCount/);
});

test('GABLE-ENV-R1: persists floorGables round-trip, enforces XOR openings, and stays save-safe when a supporting wall is deleted',()=>{
 const base=createBlankProject();
 base.nodes=[
  {id:'n1',x:0,y:0},
  {id:'n2',x:24,y:0},
 ];
 base.walls=[{
  id:'w-g-1',
  startNodeId:'n1',
  endNodeId:'n2',
  thickness:6.5/12,
  height:9,
  wallType:'exterior_2x6',
  finishExterior:'vinyl_siding',
 }];
 base.floorGables=[{
  id:'gable-1',
  label:'Front Gable',
  wallIds:['w-g-1'],
  pitchRise:6,
  spanOverrideFt:16,
  startOffsetFt:4,
  anchorStart:{x:0,y:0},
  anchorDirection:{x:1,y:0},
  openings:[
   {id:'op-rect',label:'Louver',widthFt:2,heightFt:3},
   {id:'op-custom',label:'Vent',customAreaSf:3.5},
  ],
  envelopeOverride:{cladding:'fiber_cement',claddingProduct:'HardieShingle'},
 }];
 const blankDoc=createProjectDocument(createBlankProject(),'floor-gable');
 const doc=replaceWorkspaceGeometry(blankDoc,'floor-gable',base);
 const restored=deserializeProjectDocument(serializeProjectDocument(doc));
 assert.deepEqual(restored,doc);

 // Save-safe after wall deletion: gable referencing deleted wall ID remains serializable so user can fix/remove it
 const afterDelete={...base,walls:[],floorGables:base.floorGables};
 const delDoc=replaceWorkspaceGeometry(blankDoc,'floor-gable',afterDelete);
 const restoredDel=deserializeProjectDocument(serializeProjectDocument(delDoc));
 assert.equal(workspaceFloorplan(restoredDel,'floor-gable').floorGables?.[0].id,'gable-1');

 // Reject ambiguous opening specifying both rectangular dims and customAreaSf (GABLE-C01)
 const ambiguous=structuredClone(base) as any;
 ambiguous.floorGables[0].openings=[{id:'op-bad',widthFt:2,heightFt:3,customAreaSf:6}];
 assert.throws(()=>replaceWorkspaceGeometry(blankDoc,'floor-gable',ambiguous),/rectangular dimensions or custom area/);

 // Reject non-positive pitch
 const badPitch=structuredClone(base);
 badPitch.floorGables![0].pitchRise=0;
 assert.throws(()=>replaceWorkspaceGeometry(blankDoc,'floor-gable',badPitch),/invalid floor gable pitch/);
});

test('FLR-TRIM-R1: persists optional windowInteriorTrim under schema v3 and rejects invalid enum values',()=>{
 const base=createBlankProject();
 base.nodes=[
  {id:'n1',x:0,y:0},
  {id:'n2',x:24,y:0},
 ];
 base.walls=[{
  id:'w-t-1',
  startNodeId:'n1',
  endNodeId:'n2',
  thickness:6.5/12,
  height:9,
  wallType:'exterior_2x6',
  finishExterior:'vinyl_siding',
 }];
 base.apertures=[
  {id:'w-omitted',wallId:'w-t-1',offset:2,width:3,height:4,sillHeight:3,type:'window_standard'},
  {id:'w-pf',wallId:'w-t-1',offset:7,width:3,height:4,sillHeight:3,type:'window_standard',windowInteriorTrim:'picture_frame'},
  {id:'w-sa',wallId:'w-t-1',offset:12,width:3,height:4,sillHeight:3,type:'window_standard',windowInteriorTrim:'stool_apron'},
  {id:'w-none',wallId:'w-t-1',offset:17,width:3,height:4,sillHeight:3,type:'window_standard',windowInteriorTrim:'none'},
 ];
 const blankDoc=createProjectDocument(createBlankProject(),'floor-trim');
 const doc=replaceWorkspaceGeometry(blankDoc,'floor-trim',base);
 assert.equal(doc.schemaVersion,3);
 const restored=deserializeProjectDocument(serializeProjectDocument(doc));
 assert.deepEqual(restored,doc);
 const restoredAps=workspaceFloorplan(restored,'floor-trim').apertures;
 assert.equal(restoredAps[0].windowInteriorTrim,undefined);
 assert.equal(restoredAps[1].windowInteriorTrim,'picture_frame');
 assert.equal(restoredAps[2].windowInteriorTrim,'stool_apron');
 assert.equal(restoredAps[3].windowInteriorTrim,'none');

 // Reject invalid windowInteriorTrim enum at geometry replacement, serialization, and read boundaries
 for (const invalid of ['drywall_return','',123,null]) {
  const bad=structuredClone(base) as any;
  bad.apertures[1].windowInteriorTrim=invalid;
  assert.throws(()=>replaceWorkspaceGeometry(blankDoc,'floor-trim',bad),/invalid window interior trim/);
  const corrupt=structuredClone(doc) as any;
  corrupt.workspaces[0].geometry.apertures[1].windowInteriorTrim=invalid;
  assert.throws(()=>serializeProjectDocument(corrupt),/invalid window interior trim/);
  assert.throws(()=>readProjectDocument(corrupt),/invalid window interior trim/);
 }
});

test('WETROOM-R1: persists optional RoomPolygon wet-room and CadStamp custom shower fields under schema v3 and rejects invalid values',()=>{
 const base=createBlankProject();
 base.nodes=[
  {id:'n1',x:0,y:0},{id:'n2',x:10,y:0},{id:'n3',x:10,y:8},{id:'n4',x:0,y:8},
 ];
 base.walls=[
  {id:'w1',startNodeId:'n1',endNodeId:'n2',thickness:0.5,height:9,wallType:'exterior_2x6'},
  {id:'w2',startNodeId:'n2',endNodeId:'n3',thickness:0.5,height:9,wallType:'exterior_2x6'},
  {id:'w3',startNodeId:'n3',endNodeId:'n4',thickness:0.5,height:9,wallType:'exterior_2x6'},
  {id:'w4',startNodeId:'n4',endNodeId:'n1',thickness:0.5,height:9,wallType:'exterior_2x6'},
 ];
 base.rooms=[{
  id:'rm_bath',
  name:'Primary Ensuite',
  nodeIds:['n1','n2','n3','n4'],
  wallIds:['w1','w2','w3','w4'],
  points:[{x:0,y:0},{x:10,y:0},{x:10,y:8},{x:0,y:8}],
  area:80,
  perimeter:36,
  centroid:{x:5,y:4},
  floorFinish:'porcelain_tile',
  tileUnderlaymentMode:'ditra_heat',
  heatedFloorCoveragePct:75,
  heatedFloorDedicated240v:true,
  ceilingHeight:9,
 }];
 base.stamps=[{
  id:'st_sh1',
  type:'plumbing_shower',
  x:3,
  y:3,
  parentType:'room',
  parentId:'rm_bath',
  showerMode:'custom_tiled',
  showerWidth:5.0,
  showerDepth:3.0,
  showerWallCount:3,
  showerTileHeight:8.0,
  showerTileCeiling:true,
  showerPanType:'custom_tiled',
  showerDrainType:'kerdi_line',
  showerCurbType:'barrier_free',
  showerWaterproofing:'kerdi_sheet',
  showerIncludeTileEdge:true,
  showerGlassType:'door_inline',
  showerGlassHeight:6.5,
  showerNicheCount:2,
  showerCornerShelfCount:1,
  showerBenchType:'built_in_kerdi',
 }];

 const blankDoc=createProjectDocument(createBlankProject(),'floor-wetroom');
 const doc=replaceWorkspaceGeometry(blankDoc,'floor-wetroom',base);
 assert.equal(doc.schemaVersion,3);
 const restored=deserializeProjectDocument(serializeProjectDocument(doc));
 assert.deepEqual(restored,doc);

 const badCoverage=structuredClone(base) as any;
 badCoverage.rooms[0].heatedFloorCoveragePct=150;
 assert.throws(()=>replaceWorkspaceGeometry(blankDoc,'floor-wetroom',badCoverage),/invalid heated floor coverage percentage/);

 const badUnderlay=structuredClone(base) as any;
 badUnderlay.rooms[0].tileUnderlaymentMode='unknown_mat';
 assert.throws(()=>replaceWorkspaceGeometry(blankDoc,'floor-wetroom',badUnderlay),/invalid room tile underlayment mode/);

 const badWalls=structuredClone(base) as any;
 badWalls.stamps[0].showerWallCount=4;
 assert.throws(()=>replaceWorkspaceGeometry(blankDoc,'floor-wetroom',badWalls),/invalid shower wall count/);

 const badDrain=structuredClone(base) as any;
 badDrain.stamps[0].showerDrainType='pvc_pipe';
 assert.throws(()=>replaceWorkspaceGeometry(blankDoc,'floor-wetroom',badDrain),/invalid shower drain type/);

 const badCurb=structuredClone(base) as any;
 badCurb.stamps[0].showerCurbType='zero_entry';
 assert.throws(()=>replaceWorkspaceGeometry(blankDoc,'floor-wetroom',badCurb),/invalid shower curb type/);

 const badBench=structuredClone(base) as any;
 badBench.stamps[0].showerBenchType='cedar_stool';
 assert.throws(()=>replaceWorkspaceGeometry(blankDoc,'floor-wetroom',badBench),/invalid shower bench type/);

 const badNiche=structuredClone(base) as any;
 badNiche.stamps[0].showerNicheCount=1.5;
 assert.throws(()=>replaceWorkspaceGeometry(blankDoc,'floor-wetroom',badNiche),/invalid shower niche count/);
});

test('Priority 1 Deck Framing: persists optional SiteDeckFramingSpec under schema v3 and rejects invalid values', () => {
 const baseDoc = selectWorkspace(multi(), 'site-a');
 const deckEntity = {
  id: 'deck_1',
  physicalId: 'deck_1',
  assemblyId: 'deck_1',
  source: { reference: 'Rear Deck' },
  kind: 'siteRegion' as const,
  purpose: 'deck' as const,
  polygon: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 12 }, { x: 0, y: 12 }],
  depthFt: null,
  elevationFt: null,
  scopeApplicability: { status: 'included' as const },
  site: {
   version: 1 as const,
   preset: 'pressure_treated_wood' as const,
   deckFraming: {
    includeFraming: true,
    joistSize: '2x10_pt' as const,
    joistSpacingInches: 16 as const,
    joistOrientation: 'auto' as const,
    beamSpec: '2ply_2x10_pt' as const,
    beamPlacement: 'drop' as const,
    beamLineCount: 1,
    postSize: '6x6_pt' as const,
    postHeightFt: 4,
    postCountMode: 'spacing' as const,
    postSpacingFt: 8,
    postCountOverride: null,
    footingMode: 'concrete_sonotube' as const,
    pierDiameterIn: 10,
    pierDepthFt: 4,
   },
  },
 };

 const saved = replaceSpecialistEntities(baseDoc, 'site-a', [deckEntity]);
 assert.equal(saved.schemaVersion, 3);
 const restored = deserializeProjectDocument(serializeProjectDocument(saved));
 assert.deepEqual(restored, saved);

 // Reject invalid joist size enum
 const badJoist = structuredClone(deckEntity) as any;
 badJoist.site.deckFraming.joistSize = '2x6_pt';
 assert.throws(() => replaceSpecialistEntities(baseDoc, 'site-a', [badJoist]), /invalid site deck framing spec/);

 // Reject non-integer or zero beamLineCount
 const badBeamLines = structuredClone(deckEntity) as any;
 badBeamLines.site.deckFraming.beamLineCount = 0;
 assert.throws(() => replaceSpecialistEntities(baseDoc, 'site-a', [badBeamLines]), /invalid site deck framing spec/);

 // Reject negative postHeightFt
 const badPostHeight = structuredClone(deckEntity) as any;
 badPostHeight.site.deckFraming.postHeightFt = -2;
 assert.throws(() => replaceSpecialistEntities(baseDoc, 'site-a', [badPostHeight]), /invalid site deck framing spec/);

 // Reject fractional postCountOverride
 const badPostCount = structuredClone(deckEntity) as any;
 badPostCount.site.deckFraming.postCountOverride = 3.5;
 assert.throws(() => replaceSpecialistEntities(baseDoc, 'site-a', [badPostCount]), /invalid site deck framing spec/);

 // Reject deckFraming attached to non-deck siteRegion
 const badNonDeck: any = {
  ...structuredClone(deckEntity),
  purpose: 'hardscape',
  site: { version: 1, preset: 'asphalt_driveway', deckFraming: structuredClone(deckEntity.site.deckFraming) },
 };
 assert.throws(() => replaceSpecialistEntities(baseDoc, 'site-a', [badNonDeck]), /invalid site deck framing spec/);

 // Round-trip additive Deck Height Above Ground, postHeightAuto & guardrailAutoApplied fields (plus null cleared height)
 const withHeight = structuredClone(deckEntity) as any;
 withHeight.site.deckFraming.heightAboveGroundFt = 16 / 12;
 withHeight.site.deckFraming.postHeightFt = 16 / 12;
 withHeight.site.deckFraming.postHeightAuto = true;
 withHeight.site.deckFraming.guardrailAutoApplied = false;
 const savedHeight = replaceSpecialistEntities(baseDoc, 'site-a', [withHeight]);
 assert.deepEqual(deserializeProjectDocument(serializeProjectDocument(savedHeight)), savedHeight);

 const clearedHeight = structuredClone(withHeight) as any;
 clearedHeight.site.deckFraming.heightAboveGroundFt = null;
 clearedHeight.site.deckFraming.postHeightFt = null;
 clearedHeight.site.deckFraming.guardrailAutoApplied = true;
 const savedCleared = replaceSpecialistEntities(baseDoc, 'site-a', [clearedHeight]);
 assert.deepEqual(deserializeProjectDocument(serializeProjectDocument(savedCleared)), savedCleared);

 // Reject invalid heightAboveGroundFt (0, negative, NaN)
 const zeroHeight = structuredClone(withHeight) as any;
 zeroHeight.site.deckFraming.heightAboveGroundFt = 0;
 assert.throws(() => replaceSpecialistEntities(baseDoc, 'site-a', [zeroHeight]), /invalid site deck framing spec/);

 const negHeight = structuredClone(withHeight) as any;
 negHeight.site.deckFraming.heightAboveGroundFt = -1.5;
 assert.throws(() => replaceSpecialistEntities(baseDoc, 'site-a', [negHeight]), /invalid site deck framing spec/);

 // Reject non-boolean postHeightAuto and guardrailAutoApplied
 const badAuto = structuredClone(withHeight) as any;
 badAuto.site.deckFraming.postHeightAuto = 'auto';
 assert.throws(() => replaceSpecialistEntities(baseDoc, 'site-a', [badAuto]), /invalid site deck framing spec/);

 const badLatch = structuredClone(withHeight) as any;
 badLatch.site.deckFraming.guardrailAutoApplied = 1;
 assert.throws(() => replaceSpecialistEntities(baseDoc, 'site-a', [badLatch]), /invalid site deck framing spec/);
});

test('Schema v3 persists additive site trench sharedServices and strictly validates service keys, material enums, and trench-only ownership', () => {
 const baseDoc = selectWorkspace(multi(), 'site-a');

 const validTrench: any = {
  id: 'trench-shared-1',
  physicalId: 'trench-shared-1',
  assemblyId: 'trench-shared-1',
  source: { reference: 'General Utility Trench' },
  kind: 'siteLine',
  purpose: 'trench',
  start: { x: 0, y: 0 },
  end: { x: 40, y: 0 },
  widthFt: 3,
  depthFt: 4,
  depthMode: 'uniform',
  scopeApplicability: { status: 'included' },
  site: {
   version: 1,
   preset: 'general',
   sharedServices: {
    water: { enabled: true, material: 'copper_type_k_1' },
    sanitary: { enabled: true, material: 'pvc_sdr35_4' },
    storm: { enabled: false, material: 'pvc_sdr35_4' },
    hydro: { enabled: true, material: 'pvc_conduit_2_sch40' },
    gas: { enabled: true, material: null },
   },
  },
 };

 const saved = replaceSpecialistEntities(baseDoc, 'site-a', [validTrench]);
 assert.equal(saved.schemaVersion, 3);
 const restored = deserializeProjectDocument(serializeProjectDocument(saved));
 assert.deepEqual(restored, saved);

 // Legacy single-preset trench with omitted sharedServices loads & saves untouched
 const legacyTrench: any = {
  ...structuredClone(validTrench),
  id: 'trench-legacy-1',
  physicalId: 'trench-legacy-1',
  assemblyId: 'trench-legacy-1',
  site: { version: 1, preset: 'water' },
 };
 const savedLegacy = replaceSpecialistEntities(baseDoc, 'site-a', [legacyTrench]);
 assert.deepEqual(deserializeProjectDocument(serializeProjectDocument(savedLegacy)), savedLegacy);

 // Reject unknown service key
 const badServiceKey = structuredClone(validTrench);
 badServiceKey.site.sharedServices.telecom = { enabled: true, material: 'pvc_conduit_2_sch40' };
 assert.throws(
  () => replaceSpecialistEntities(baseDoc, 'site-a', [badServiceKey]),
  /invalid site trench shared services spec/
 );

 // Reject invalid material enum
 const badMaterial = structuredClone(validTrench);
 badMaterial.site.sharedServices.water = { enabled: true, material: 'pvc_fake' };
 assert.throws(
  () => replaceSpecialistEntities(baseDoc, 'site-a', [badMaterial]),
  /invalid site trench shared services spec/
 );

 // Reject cross-service material mismatch (sanitary ABS material placed on water service)
 const crossServiceMat = structuredClone(validTrench);
 crossServiceMat.site.sharedServices.water = { enabled: true, material: 'abs_dwv_4' };
 assert.throws(
  () => replaceSpecialistEntities(baseDoc, 'site-a', [crossServiceMat]),
  /invalid site trench shared services spec/
 );

 // Reject missing material property (undefined instead of null or enum)
 const missingMaterial = structuredClone(validTrench);
 missingMaterial.site.sharedServices.gas = { enabled: true };
 assert.throws(
  () => replaceSpecialistEntities(baseDoc, 'site-a', [missingMaterial]),
  /invalid site trench shared services spec/
 );

 // Reject non-boolean enabled
 const badEnabled = structuredClone(validTrench);
 badEnabled.site.sharedServices.hydro = { enabled: 'yes', material: 'pvc_conduit_2_sch40' };
 assert.throws(
  () => replaceSpecialistEntities(baseDoc, 'site-a', [badEnabled]),
  /invalid site trench shared services spec/
 );

 // Reject unknown extra property inside service entry
 const extraProp = structuredClone(validTrench);
 extraProp.site.sharedServices.water = { enabled: true, material: 'pex_a_1', fittings: 4 };
 assert.throws(
  () => replaceSpecialistEntities(baseDoc, 'site-a', [extraProp]),
  /invalid site trench shared services spec/
 );

 // Reject sharedServices attached to non-trench siteLine (e.g., fence)
 const nonTrenchLine: any = {
  ...structuredClone(validTrench),
  purpose: 'fence',
  widthFt: undefined,
  depthFt: undefined,
  depthMode: undefined,
  site: {
   version: 1,
   preset: 'wood_privacy',
   sharedServices: { water: { enabled: true, material: 'pex_a_1' } },
  },
 };
 assert.throws(
  () => replaceSpecialistEntities(baseDoc, 'site-a', [nonTrenchLine]),
  /invalid site trench shared services spec/
 );
});
