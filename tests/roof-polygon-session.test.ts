import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankProject } from '../src/engine/samplePlans';
import { createProjectDocument } from '../src/engine/projectDocument';
import { addWorkspace } from '../src/engine/workspaceController';
import { generateVerifiedPolygonRoof, type PolygonRoofPoint } from '../src/engine/measurements/polygonRoof';
import { roofPolygonAllocator, polygonRoofPreviewIsCurrent, roofPolygonContext } from '../src/components/roofPolygonSession';

test('I3 session freshness rejects changed calibration, project, entities, identity scope and inputs', () => {
  const base = addWorkspace(createProjectDocument(createBlankProject(), 'floor'), 'roof', 'Synthetic roof', 'roof');
  const document = { ...base, activeWorkspaceId: 'roof' };
  const current = roofPolygonContext(document, 1)!;
  const ring: PolygonRoofPoint[] = [[0,0],[40,0],[40,30],[0,30]];
  const result = generateVerifiedPolygonRoof(ring, 6);
  if ('diagnostic' in result) assert.fail(result.diagnostic.message);
  const preview = { context:current, geometry:result.geometry, entities:[], revision:2 };
  const input = {ring,pitch:6,revision:2};
  assert.ok(polygonRoofPreviewIsCurrent(preview,current,input));
  const metric = roofPolygonContext({...document,settings:{...document.settings,unitSystem:'metric'}},1);
  assert.ok(polygonRoofPreviewIsCurrent(preview,metric,input));
  const stale = [
    null, {...current,projectId:'another'}, {...current,projectGeneration:2}, {...current,workspaceId:'another'},
    {...current,entities:[...current.entities]}, {...current,calibration:['underlay',0,0,1] as const},
    {...current,identities:new Set([...current.identities,'roof-group:other'])},
  ];
  for(const context of stale) assert.equal(polygonRoofPreviewIsCurrent(preview,context,input),false);
  for(const changed of [{...input,pitch:5},{...input,revision:3},{...input,ring:input.ring.slice(1)}]) {
    assert.equal(polygonRoofPreviewIsCurrent(preview,current,changed),false);
  }
});

test('I3 provisional allocation stays local and avoids entity and group collisions', ()=>{
  const doc = addWorkspace(createProjectDocument(createBlankProject(), 'floor'), 'roof', 'Synthetic roof', 'roof');
  const context = roofPolygonContext({...doc,activeWorkspaceId:'roof'},1)!;
  context.identities.add('polygon-preview:1');
  context.identities.add('roof-group:polygon-preview:2');
  let sequence=0;
  const allocate=roofPolygonAllocator(context,()=> 'polygon-preview:'+ ++sequence);
  assert.equal(allocate(),'polygon-preview:3');
  assert.equal(allocate(),'polygon-preview:4');
  assert.deepEqual([...context.identities],['polygon-preview:1','roof-group:polygon-preview:2']);
  assert.throws(()=>roofPolygonAllocator(context,()=> 'polygon-preview:1')(),/collision/);
});
