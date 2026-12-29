import './roof-polygon-draft.test';
import './polygon-roof-normalization.test';
import './roof-polygon-session.test';
import './polygon-roof-adapter.test';
import './polygon-roof.test';
import './roof-end-flip.test';
import test from 'node:test';
import assert from 'node:assert/strict';
import type {RoofEntity,Point} from '../src/engine/measurements/measurementTypes';
import {measureRoof,projectedArea,roofPolygonContained,simplePolygon,edgeLength,validateRoofTopology,slopeFactor} from '../src/engine/measurements/roofMeasurements';
import {boundaryAt,moveRoofVertex,snapRoofPoint,isRoofVertexEditable,resolveRoofMovingIds,translateRoofEntities} from '../src/engine/measurements/roofEditing';
const rect=(x:number,y:number,w:number,h:number):Point[]=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
const base=(id:string)=>({id,physicalId:id,assemblyId:id,source:{reference:'fixture'}});
const plane=(id:string,polygon=rect(0,0,40,30),pitchRise:number|null=6,slopeDegrees:number|null=90):Extract<RoofEntity,{kind:'roofPlane'}>=>({...base(id),kind:'roofPlane',polygon,pitchRise,slopeDegrees,elevationFt:null});
const value=(entities:RoofEntity[],code:string)=>{const r=measureRoof('roof',entities).rows.filter(r=>r.code===code);assert.ok(r.length);assert.ok(r.every(x=>x.status==='measured'));return r.reduce((s,x)=>s+(x.status==='measured'?x.quantity:0),0)};
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
test('gross net and flat roof analytical quantities',()=>{const p=plane('p');near(value([p],'roof.gross'),1200*Math.sqrt(1.25));const o:RoofEntity={...base('o'),kind:'roofOpening',polygon:rect(2,2,4,5),planeId:'p',deduction:'included'};near(value([p,o],'roof.covering'),1180*Math.sqrt(1.25));near(value([p,o],'roof.deduction'),20*Math.sqrt(1.25));near(value([plane('f',undefined,0,null)],'roof.gross'),1200)});
test('mixed pitches independent of orientation and floor area',()=>{near(value([plane('a',rect(0,0,20,30),4),plane('b',rect(20,0,20,30),8)],'roof.gross'),600*Math.sqrt(10/9)+600*Math.sqrt(13/9));});
test('missing pitch and direction are not zero',()=>{assert.equal(measureRoof('roof',[plane('p',undefined,null)]).rows.find(r=>r.code==='roof.covering')?.status,'unquantified');assert.equal(edgeLength({x:0,y:0},{x:0,y:15},6,null),null);near(edgeLength({x:0,y:0},{x:40,y:0},6,90)!,40);near(edgeLength({x:0,y:0},{x:0,y:15},6,90)!,Math.sqrt(281.25))});
test('concave and reversed polygon; crossing rejected',()=>{const p=[{x:0,y:0},{x:4,y:0},{x:4,y:2},{x:2,y:2},{x:2,y:4},{x:0,y:4}];assert.ok(simplePolygon(p));near(projectedArea(p),12);near(projectedArea([...p].reverse()),12);assert.equal(simplePolygon([{x:0,y:0},{x:4,y:4},{x:0,y:4},{x:4,y:0}]),false)});
test('shared ridge once, duplicate edge rejected',()=>{const a=plane('a',rect(0,0,40,15),6,270),b=plane('b',rect(0,15,40,15),6,90);const e:RoofEntity={...base('e'),kind:'roofEdge',start:{x:0,y:15},end:{x:40,y:15},planeIds:['a','b'],edgeType:'ridge',applicability:{fascia:'excluded',gutter:'excluded',soffit:'excluded'}};near(value([a,b,e],'roof.edge.ridge'),40);assert.throws(()=>validateRoofTopology([a,b,e,{...e,...base('duplicate'),end:{x:20,y:15}}]),/overlap/);assert.equal(boundaryAt({x:20,y:15},[a,b],0.1)?.planeIds.length,2)});
test('openings containment overlap and pending treatment',()=>{const p=plane('p');const o:RoofEntity={...base('o'),kind:'roofOpening',polygon:rect(2,2,4,5),planeId:'p'};assert.equal(measureRoof('roof',[p,o]).rows.find(r=>r.code==='roof.covering')?.status,'unquantified');assert.throws(()=>validateRoofTopology([p,{...o,polygon:rect(39,29,4,5)}]));assert.throws(()=>validateRoofTopology([p,o,{...o,...base('q'),polygon:rect(3,3,4,5)}]));});
test('independent insulation and soffit surface quantities',()=>{const i:RoofEntity={...base('i'),kind:'roofSurface',polygon:rect(0,0,40,25),purpose:'insulation',surfaceBasis:'horizontal',pitchRise:0,insulationType:'closed cell foam',depthFt:0.5};near(value([i],'roof.insulation.horizontal'),1000);near(value([i],'roof.insulation.horizontal.volume'),6000);const s:RoofEntity={...base('s'),kind:'roofSurface',polygon:rect(0,0,10,2),purpose:'soffit',surfaceBasis:'sloped',pitchRise:6};near(value([s],'roof.soffit.area'),20*slopeFactor(6))});
test('snapping and immutable vertex movement',()=>{const p=plane('p');assert.deepEqual(snapRoofPoint({x:0.05,y:0.02},[p],0.1,1),{x:0,y:0});const n=moveRoofVertex([p],'p',1,{x:42,y:0});assert.equal(p.polygon[1].x,40);assert.equal((n[0] as typeof p).polygon[1].x,42)});

import {createProjectDocument,workspaceRenderView,serializeProjectDocument,deserializeProjectDocument} from '../src/engine/projectDocument';
import {createBlankProject} from '../src/engine/samplePlans';
import {addWorkspace,replaceSpecialistEntities,restoreWorkspaceSnapshot,selectWorkspace,canReportProjectEstimate} from '../src/engine/workspaceController';
test('partial shared boundaries split at ownership transition',()=>{
 const a=plane('a',rect(0,0,40,15),6,270),b=plane('b',rect(10,15,20,15),6,90);
 const hit=boundaryAt({x:20,y:15},[a,b],.1)!;
 assert.equal(hit.planeIds.length,2);near(Math.abs(hit.end.x-hit.start.x),20);
 const edge:RoofEntity={...base('edge'),kind:'roofEdge',start:{x:0,y:15},end:{x:40,y:15},planeIds:['a'],edgeType:'eave'};
 assert.throws(()=>validateRoofTopology([a,b,edge]),/ownership/);
});
test('unclassified perimeter remains explicitly incomplete',()=>{
 assert.ok(measureRoof('roof',[plane('p')]).warnings.some(w=>w.includes('boundary classification incomplete')));
});
test('Option B warning audit suppresses 3D junction elevation noise and optional insulation noise',()=>{
 const a=plane('a',rect(0,0,40,15),6,270),b=plane('b',rect(0,15,40,15),6,90);
 const ridge:RoofEntity={...base('r'),kind:'roofEdge',start:{x:0,y:15},end:{x:40,y:15},planeIds:['a','b'],edgeType:'ridge',applicability:{fascia:'excluded',gutter:'excluded',soffit:'excluded'}};
 const res=measureRoof('roof',[a,b,ridge]);
 assert.equal(res.warnings.some(w=>w.includes('junction elevation not verified')),false);
 assert.equal(res.warnings.some(w=>w.includes('Insulation area not quantified')),false);
 const excludedHip=generated(40,30).map(e=>e.kind==='roofEdge'?{...e,applicability:{fascia:'included' as const,gutter:'included' as const,soffit:'excluded' as const}}:e);
 const excludedRes=measureRoof('roof',excludedHip);
 assert.equal(excludedRes.warnings.some(w=>w.includes('Soffit area not quantified')),false);
 assert.equal(excludedRes.warnings.some(w=>w.includes('Insulation area not quantified')),false);
});
test('canonical round trip and history retain specialist geometry and shared settings',()=>{
 const blank=createProjectDocument(createBlankProject(),'floor');
 const doc=addWorkspace(blank,'roof','Roof','roof');
 const snap={view:workspaceRenderView(doc),measurements:[]};
 const p=plane('p');
 const edit=replaceSpecialistEntities(doc,'roof',[p]);
 const saved=deserializeProjectDocument(serializeProjectDocument(edit));
 assert.deepEqual(saved.workspaces[1].measurements,[p]);
 assert.deepEqual(saved.workspaces[0],blank.workspaces[0]);
 const redo={view:workspaceRenderView(saved),measurements:[p]};
 const changed={...saved,settings:{...saved.settings,gridSnap:false}};
 const undo=restoreWorkspaceSnapshot(changed,'roof',snap);
 assert.equal(undo.workspaces[1].measurements.length,0);assert.equal(undo.settings.gridSnap,false);
 const restored=restoreWorkspaceSnapshot(undo,'roof',redo);
 assert.deepEqual(restored.workspaces[1].measurements,[p]);
 assert.equal(restored.settings.gridSnap,false);
 assert.throws(()=>restoreWorkspaceSnapshot(selectWorkspace(restored,'floor'),'roof',redo),/Inactive/);
 assert.equal(canReportProjectEstimate(restored),false);
 const invalid={...restored,workspaces:restored.workspaces.map(w=>w.id==='roof'?{...w,measurements:[p,plane('overlap',rect(1,1,5,5))]}:w)};
 assert.throws(()=>serializeProjectDocument(invalid),/Overlapping/);
});

test('duplicate soffit surfaces rejected; independent insulation permitted',()=>{
 const a:RoofEntity={...base('s'),kind:'roofSurface',polygon:rect(0,0,10,2),purpose:'soffit',surfaceBasis:'horizontal',pitchRise:0};
 assert.throws(()=>validateRoofTopology([a,{...a,...base('s2')}]),/Overlapping same-purpose/);
 validateRoofTopology([a,{...a,...base('i'),purpose:'insulation'}]);
});
test('geometric opening area survives unspecified deduction',()=>{
 const p=plane('p');const o:RoofEntity={...base('o'),kind:'roofOpening',polygon:rect(2,2,4,5),planeId:'p'};
 near(value([p,o],'roof.opening.projected'),20);
 assert.equal(measureRoof('roof',[p,o]).rows.find(r=>r.code==='roof.covering')?.status,'unquantified');
});

import {parseDimension,exactEndpoint,exactRectangleCorner,rectanglePoints,resizeRectangle} from '../src/engine/precisionDrafting';
import {generateRectangularRoof,type RoofConfig} from '../src/engine/measurements/roofGenerator';
import {roofSnap,resizeRoofRectangle} from '../src/engine/measurements/roofEditing';
import {resizeWallSegment} from '../src/engine/floorPrecision';
const generated=(w:number,h:number,config:Partial<RoofConfig>={})=>{let n=0;return generateRectangularRoof({x:0,y:0},{x:w,y:h},{type:'hip',pitch:6,direction:90,ridge:'horizontal',...config},()=> 'generated-'+ ++n)};
test('precision input parses explicit and active units; invalid lengths rejected',()=>{
 near(parseDimension('40')!,40);near(parseDimension("20' 6 1/2\"")!,20+6.5/12);near(parseDimension('12m')!,12/.3048);near(parseDimension('600mm')!,.6/.3048);near(parseDimension('2',true)!,2/.3048);
 for(const x of ['','0','-1','Infinity','1e99','20 feet extra',"2' 13\"","1' 1/0\""])assert.equal(parseDimension(x),null,x);
});
test('exact line, Ortho and rectangle retain requested geometry',()=>{
 const a={x:2,y:3};assert.deepEqual(exactEndpoint(a,{x:9,y:4},40,true),{x:42,y:3});const b=exactEndpoint(a,{x:5,y:7},40);near(Math.hypot(b.x-a.x,b.y-a.y),40);
 const c=exactRectangleCorner(a,{x:-2,y:10},40,20);assert.deepEqual(c,{x:-38,y:23});near(projectedArea(rectanglePoints(a,c)),800);
 assert.throws(()=>exactEndpoint(a,a,40));assert.throws(()=>exactRectangleCorner(a,{x:2,y:6},20,40));
});
test('rectangle resize retains anchor and winding, rejects irregular polygons',()=>{
 const original=rect(2,3,10,20);const next=resizeRectangle(original,40,20);assert.deepEqual(next[0],original[0]);near(projectedArea(next),800);near(projectedArea(original),200);
 assert.throws(()=>resizeRectangle([{x:0,y:0},{x:4,y:0},{x:3,y:3},{x:0,y:3}],4,4));
});
test('sticky node capture respects breakout and eligibility',()=>{
 const p=plane('p');const lock=roofSnap({x:.1,y:.1},[p],.2,null);assert.equal(lock.type,'node');
 assert.deepEqual(roofSnap({x:.3,y:0},[p],.2,null,lock,.4),lock);
 assert.equal(roofSnap({x:1,y:0},[p],.2,null,lock,.4).type,'edge');
 assert.notEqual(roofSnap({x:.1,y:.1},[p],.2,null,lock,.4,()=>false).type,'node');
});
test('rectangular hip: 40 by 30 analytical coverage and unique actual hips/ridge',()=>{
 const e=generated(40,30);assert.equal(e.filter(q=>q.kind==='roofPlane').length,4);
 near(value(e,'roof.projected'),1200);near(value(e,'roof.gross'),1200*Math.sqrt(1.25));near(value(e,'roof.edge.eave'),140);near(value(e,'roof.edge.ridge'),10);near(value(e,'roof.edge.hip'),90);
 assert.equal(e.filter(q=>q.kind==='roofEdge'&&q.planeIds.length===2).length,5);
 assert.ok(e.filter(q=>q.kind==='roofEdge').every(q=>q.applicability?.gutter==='unspecified'));
});
test('vertical rectangular hip and square apex conserve area',()=>{
 const e=generated(30,40);near(value(e,'roof.edge.ridge'),10);near(value(e,'roof.edge.hip'),90);
 const s=generated(30,30);near(value(s,'roof.projected'),900);near(value(s,'roof.edge.hip'),90);assert.equal(s.filter(q=>q.kind==='roofEdge'&&q.edgeType==='ridge').length,0);
});
test('gable orientations preserve projected and sloped area; rake lengths analytical',()=>{
 for(const ridge of ['horizontal','vertical'] as const){const e=generated(40,30,{type:'gable',ridge});near(value(e,'roof.projected'),1200);near(value(e,'roof.gross'),1200*Math.sqrt(1.25));near(value(e,'roof.edge.ridge'),ridge==='horizontal'?40:30);near(value(e,'roof.edge.rake'),(ridge==='horizontal'?60:80)*Math.sqrt(1.25));}
});
test('shed directions and flat roof never infer assembly applicability',()=>{
 for(const direction of [0,90,180,270] as const){const e=generated(40,30,{type:'shed',direction});near(value(e,'roof.gross'),1200*Math.sqrt(1.25));near(value(e,'roof.edge.eave'),direction===0||direction===180?30:40);}
 const f=generated(40,30,{type:'flat',pitch:0});near(value(f,'roof.gross'),1200);assert.ok(f.filter(e=>e.kind==='roofEdge').every(e=>e.edgeType==='unclassified'));
});
test('generator invalid geometry and duplicate application rejected',()=>{
 assert.throws(()=>generated(0,30));assert.throws(()=>generated(40,30,{pitch:0}));assert.throws(()=>generated(40,30,{pitch:49}));const e=generated(40,30);assert.throws(()=>validateRoofTopology([...e,plane('existing')]),/Overlapping/);
});
test('generated roof survives canonical persistence and one specialist undo',()=>{
 const blank=createProjectDocument(createBlankProject(),'floor');const doc=addWorkspace(blank,'roof','Roof','roof');const snap={view:workspaceRenderView(doc),measurements:[]};const e=generated(40,30);
 const edit=replaceSpecialistEntities(doc,'roof',e);const saved=deserializeProjectDocument(serializeProjectDocument(edit));assert.deepEqual(saved.workspaces[1].measurements,e);
 assert.deepEqual(restoreWorkspaceSnapshot(saved,'roof',snap).workspaces[1].measurements,[]);assert.deepEqual(saved.workspaces[0],blank.workspaces[0]);assert.equal(canReportProjectEstimate(saved),false);
});
test('roof rectangle resize rejects dependent plane and preserves opening containment',()=>{
 const p=plane('p');const o:RoofEntity={...base('o'),kind:'roofOpening',polygon:rect(2,2,4,5),planeId:'p',deduction:'included'};
 assert.throws(()=>resizeRoofRectangle([p,o],'p',30,20),/dependent/);
 const next=resizeRoofRectangle([p,o],'o',6,8);near(value(next,'roof.opening.projected'),48);assert.throws(()=>resizeRoofRectangle([p,o],'o',50,8),/outside|consume/);
});
test('free wall length edit preserves anchor and rejects connected endpoint or opening conflict',()=>{
 const blank=createBlankProject();const w={id:'w',startNodeId:'a',endNodeId:'b',height:9,thickness:.375,wallType:'partition_2x4' as const};
 const state={...blank,nodes:[{id:'a',x:0,y:0},{id:'b',x:10,y:0}],walls:[w]};
 const next=resizeWallSegment(state,'w',40);assert.equal(next.nodes[1].x,40);assert.equal(state.nodes[1].x,10);
 assert.throws(()=>resizeWallSegment({...state,nodes:[...state.nodes,{id:'c',x:10,y:10}],walls:[w,{...w,id:'w2',startNodeId:'b',endNodeId:'c'}]},'w',40),/Connected/);
 assert.throws(()=>resizeWallSegment({...state,apertures:[{id:'o',wallId:'w',offset:5,width:3,height:7,type:'door_passage'}]},'w',6),/opening/);
});

import {rectangularRoof,insetRoof,thermalRectangles,thermalPieces,type Bounds,type Depths} from '../src/engine/measurements/roofDerivation';
const outer:Bounds={xmin:0,ymin:0,xmax:40,ymax:30};
const uniform=(d:number):Depths=>({north:d,east:d,south:d,west:d});
const ids=(es:RoofEntity[])=>es.filter(e=>e.kind==='roofPlane').map(e=>e.id);
test('R4 uniform inset conserves area and reconciles four corners',()=>{
 const result=insetRoof(outer,uniform(2));
 assert.deepEqual(result.inner,{xmin:2,ymin:2,xmax:38,ymax:28});
 near(result.interiorSF,936);near(result.interiorLF,124);near(result.overhangSF,264);
 assert.deepEqual(Object.fromEntries(result.pieces.map(p=>[p.side,p.projectedSF])),{north:80,east:52,south:80,west:52});
 const surfaces:RoofEntity[]=result.pieces.map(p=>({...base(p.side),kind:'roofSurface',purpose:'soffit',polygon:p.polygon,surfaceBasis:'horizontal',pitchRise:0}));
 near(value(surfaces,'roof.soffit.area'),264);
});
test('R4 nonuniform depths and explicit zero overhang',()=>{
 const result=insetRoof(outer,{west:1,east:2,north:3,south:0});
 assert.deepEqual(result.inner,{xmin:1,ymin:3,xmax:38,ymax:30});
 near(result.interiorSF,999);near(result.overhangSF,201);
 assert.deepEqual(Object.fromEntries(result.pieces.map(p=>[p.side,p.projectedSF])),{north:120,east:54,west:27});
 const zero=insetRoof(outer,uniform(0));near(zero.interiorSF,1200);assert.deepEqual(zero.pieces,[]);
});
test('R4 invalid and missing overhang depths refuse rather than default to zero',()=>{
 for(const d of [-1,NaN,Infinity,15,20])assert.throws(()=>insetRoof(outer,uniform(d)));
 assert.throws(()=>insetRoof(outer,{north:2,east:2,south:2} as Depths),/every side/);
});
test('R4 complete hip and gable outlines require reconciled classified exterior sides',()=>{
 for(const config of [{type:'hip'},{type:'gable',ridge:'horizontal'},{type:'gable',ridge:'vertical'}] as Partial<RoofConfig>[]){
  const es=generated(40,30,config);const r=rectangularRoof(es,ids(es));
  assert.deepEqual(r.outer,outer);
  assert.ok(Object.values(r.boundary).every(b=>b.edgeIds.length>0&&b.soffit==='unspecified'));
 }
 // Shed generation deliberately leaves the high boundary unclassified.
 // Verify refusal first, then explicitly classify the synthetic high boundary.
 for(const direction of [0,90,180,270] as const){
  const shed=generated(40,30,{type:'shed',direction});
  const unresolved=shed.filter(e=>e.kind==='roofEdge'&&e.edgeType==='unclassified');
  assert.equal(unresolved.length,1);
  assert.throws(()=>rectangularRoof(shed,ids(shed)),/Classify/);
  const resolved=shed.map(e=>e.kind==='roofEdge'&&e.edgeType==='unclassified'?{...e,edgeType:'abutment' as const}:e);
  const r=rectangularRoof(resolved,ids(resolved));
  assert.deepEqual(r.outer,outer);
  assert.ok(Object.values(r.boundary).every(b=>b.edgeIds.length>0&&b.soffit==='unspecified'));
 }
 const flat=generated(40,30,{type:'flat',pitch:0});
 assert.throws(()=>rectangularRoof(flat,ids(flat)),/Classify/);
 const classified=flat.map(e=>e.kind==='roofEdge'?{...e,edgeType:'parapet' as const}:e);
 assert.deepEqual(rectangularRoof(classified,ids(classified)).outer,outer);
});
test('R4 irregular, gapped, overlapping and unresolved roof selection refused',()=>{
 const l=plane('l',[{x:0,y:0},{x:40,y:0},{x:40,y:15},{x:20,y:15},{x:20,y:30},{x:0,y:30}]);
 assert.throws(()=>rectangularRoof([l],['l']),/fill a rectangle/);
 const a=plane('a',rect(0,0,10,30)),b=plane('b',rect(20,0,20,30));
 assert.throws(()=>rectangularRoof([a,b],['a','b']),/fill a rectangle/);
 assert.throws(()=>rectangularRoof([a,plane('c',rect(5,0,20,30))],['a','c']),/Overlapping/);
 assert.throws(()=>rectangularRoof([plane('p')],['p']),/Classify/);
 assert.throws(()=>rectangularRoof([plane('p')],['p','p']),/distinct/);
});
test('R4 mixed soffit applicability is explicit; split side conflict refused',()=>{
 const es=generated(40,30,{type:'gable',ridge:'horizontal'});
 const exterior=es.filter((e):e is Extract<RoofEntity,{kind:'roofEdge'}>=>e.kind==='roofEdge'&&e.planeIds.length===1);
 const east=exterior.filter(e=>e.start.x===40&&e.end.x===40);
 assert.equal(east.length,2);
 const modified=es.map(e=>e.id===east[0].id&&e.kind==='roofEdge'?{...e,applicability:{...e.applicability,soffit:'included' as const}}:e);
 assert.throws(()=>rectangularRoof(modified,ids(modified)),/Conflicting soffit applicability/);
 assert.deepEqual(rectangularRoof(modified,ids(modified),false).outer,outer);
 const thermal=derivedFixture(modified,'insulation');
 near(value([...modified,...thermal.surfaces],'roof.insulation.horizontal'),936);
 const assigned=generated(40,30).map(e=>e.kind==='roofEdge'&&e.edgeType==='eave'?{...e,applicability:{...e.applicability,soffit:e.start.y===0&&e.end.y===0?'included' as const:'excluded' as const}}:e);
 const r=rectangularRoof(assigned,ids(assigned));assert.equal(r.boundary.north.soffit,'included');assert.equal(r.boundary.east.soffit,'excluded');
 near(insetRoof(r.outer,uniform(2)).pieces.filter(p=>r.boundary[p.side].soffit==='included').reduce((n,p)=>n+p.projectedSF,0),80);
});
test('R4 horizontal and hip deck insulation analytical quantities',()=>{
 const es=generated(40,30);
 const r=rectangularRoof(es,ids(es)),inset=insetRoof(r.outer,uniform(2));
 const rs=thermalRectangles(inset.inner,[]);
 const horizontal=thermalPieces(rs,r.planes,'horizontal');
 near(horizontal.reduce((n,p)=>n+p.actualSF!,0),936);near(horizontal.reduce((n,p)=>n+p.actualSF!*6,0),5616);
 near(horizontal.reduce((n,p)=>n+p.actualSF!*.5,0),468);
 const sloped=thermalPieces(rs,r.planes,'sloped');
 assert.equal(sloped.length,4);near(sloped.reduce((n,p)=>n+p.projectedSF,0),936);
 near(sloped.reduce((n,p)=>n+p.actualSF!,0),936*Math.sqrt(1.25));
 const surfaces:RoofEntity[]=sloped.map((p,i)=>({...base('thermal-'+i),kind:'roofSurface',purpose:'insulation',polygon:p.polygon,surfaceBasis:'sloped',pitchRise:p.pitchRise,insulationType:'closed cell foam',depthFt:.5}));
 near(value(surfaces,'roof.insulation.sloped.volume'),936*Math.sqrt(1.25)*6);
});
test('R4 exclusions partition footprint without overlap and reject invalid exclusions',()=>{
 const inner=insetRoof(outer,uniform(2)).inner;
 const exclusion={xmin:18,ymin:8,xmax:38,ymax:18};
 const rs=thermalRectangles(inner,[exclusion]);
 const pieces=thermalPieces(rs,[],'horizontal');
 near(pieces.reduce((n,p)=>n+p.projectedSF,0),736);
 const surfaces:RoofEntity[]=pieces.map((p,i)=>({...base('thermal-'+i),kind:'roofSurface',purpose:'insulation',polygon:p.polygon,surfaceBasis:'horizontal',pitchRise:0,insulationType:'blown cellulose'}));
 near(value(surfaces,'roof.insulation.horizontal'),736);
 assert.throws(()=>thermalRectangles(inner,[exclusion,exclusion]),/overlap/);
 assert.throws(()=>thermalRectangles(inner,[outer]),/inside/);
 assert.throws(()=>thermalRectangles(inner,[inner]),/entire/);
});
test('R4 mixed roof pitches and missing pitch preserve individual clipped contributions',()=>{
 const rs=thermalRectangles(insetRoof(outer,uniform(2)).inner,[]);
 const a=plane('a',rect(0,0,20,30),4),b=plane('b',rect(20,0,20,30),8);
 const ps=thermalPieces(rs,[a,b],'sloped');
 assert.equal(ps.length,2);near(ps[0].projectedSF,468);near(ps[1].projectedSF,468);
 near(ps.reduce((n,p)=>n+p.actualSF!,0),468*Math.sqrt(10/9)+468*Math.sqrt(13/9));
 const pending=thermalPieces(rs,[a,{...b,pitchRise:null}],'sloped');
 assert.equal(pending[1].actualSF,null);near(pending[1].projectedSF,468);
 assert.throws(()=>thermalPieces(rs,[a],'sloped'),/cover/);
});
test('R4 sloped clipping rejects concave planes and overlapping thermal rectangles',()=>{
 const l=plane('l',[{x:0,y:0},{x:40,y:0},{x:40,y:15},{x:20,y:15},{x:20,y:30},{x:0,y:30}]);
 assert.throws(()=>thermalPieces([outer],[l],'sloped'),/convex/);
 assert.throws(()=>thermalPieces([outer,outer],[plane('p')],'horizontal'),/overlap/);
});

import {reconstructRoofSurfaces,applySoffitDerivation,previewSoffitGeometry,soffitDerivationSource,type RectangularDerivationSpec,type OrthogonalDerivationSpec} from '../src/engine/measurements/roofDerivation';
type DerivedSurface=Extract<RoofEntity,{kind:'roofSurface'}>;
const sourceRoof=(w=40,pitch=6):RoofEntity[]=>generated(w,30,{pitch}).map(e=>e.kind==='roofPlane'?{...e,roofGroupId:'roof-group'}:e.kind==='roofEdge'?{...e,roofGroupId:'roof-group',applicability:{...e.applicability,soffit:e.edgeType==='eave'?'included':'excluded'}}:e);
function derivedFixture(source:RoofEntity[],purpose:'soffit'|'insulation',basis:'horizontal'|'sloped'='horizontal'){
 const spec:RectangularDerivationSpec={version:1,groupId:'derived-'+purpose,planeIds:ids(source),edgeIds:source.filter(e=>e.kind==='roofEdge'&&e.planeIds.length===1).map(e=>e.id),depths:uniform(2),purpose,basis,exclusions:[],boundaryConfirmed:true,cornersConfirmed:true,...(purpose==='insulation'?{material:'closed cell foam',thicknessFt:.5}:{})};
 const surfaces:DerivedSurface[]=reconstructRoofSurfaces(source,spec).map((p,i)=>({...base(spec.groupId+'-'+i),kind:'roofSurface',purpose,polygon:p.polygon,pitchRise:p.pitchRise,surfaceBasis:basis,insulationType:spec.material,depthFt:spec.thicknessFt,derivation:{...spec,pieceKey:p.pieceKey,...(p.pendingApplicability?{pendingApplicability:true as const}:{})}}));
 return {spec,surfaces};
}
test('R4 canonical derived hip surfaces preserve analytical quantities and separate identities',()=>{
 const source=sourceRoof(),s=derivedFixture(source,'soffit'),i=derivedFixture(source,'insulation','sloped');
 const all=[...source,...s.surfaces,...i.surfaces];
 assert.equal(s.surfaces.length,4);assert.equal(i.surfaces.length,4);
 validateRoofTopology(all);
 near(value(all,'roof.soffit.area'),264);
 near(value(all,'roof.insulation.sloped.volume'),936*Math.sqrt(1.25)*6);
 assert.equal(new Set(all.map(e=>e.physicalId)).size,all.length);
});
test('R4 derived group rejects changed source extent and slope independently',()=>{
 const source=sourceRoof(),i=derivedFixture(source,'insulation','sloped');
 assert.throws(()=>validateRoofTopology([...sourceRoof(42),...i.surfaces]),/Stale|stale/);
 assert.throws(()=>validateRoofTopology([...sourceRoof(40,8),...i.surfaces]),/Stale|stale/);
});
test('R4 derived group rejects missing piece, modified polygon and missing source reference',()=>{
 const source=sourceRoof(),s=derivedFixture(source,'soffit');
 assert.throws(()=>validateRoofTopology([...source,...s.surfaces.slice(1)]),/Incomplete/);
 const first=s.surfaces[0];
 const changed={...first,polygon:first.polygon.map(p=>({x:p.x+100,y:p.y}))};
 assert.throws(()=>validateRoofTopology([...source,changed,...s.surfaces.slice(1)]),/Stale/);
 assert.throws(()=>validateRoofTopology([...source.filter(e=>e.id!==s.spec.edgeIds[0]),...s.surfaces]),/missing derivation source reference/);
});
test('R4 soffit applicability change requires reconciliation; mixed corners require confirmation',()=>{
 const source=sourceRoof(),s=derivedFixture(source,'soffit');
 const changed=source.map(e=>e.kind==='roofEdge'&&e.id===s.spec.edgeIds[0]?{...e,applicability:{...e.applicability,soffit:'excluded' as const}}:e);
 assert.throws(()=>validateRoofTopology([...changed,...s.surfaces]),/Incomplete/);
 assert.throws(()=>reconstructRoofSurfaces(changed,{...s.spec,cornersConfirmed:false}),/Confirm mixed/);
 const unresolved=source.map(e=>e.kind==='roofEdge'&&e.id===s.spec.edgeIds[0]?{...e,applicability:{...e.applicability,soffit:'unspecified' as const}}:e);
 const pending=reconstructRoofSurfaces(unresolved,s.spec);
 assert.equal(pending.filter(p=>p.pendingApplicability).length,1);
 assert.throws(()=>validateRoofTopology([...unresolved,...s.surfaces]),/Stale/);
 let n=0;const next=replaceDerivedRoofGroup(unresolved,s.spec,()=> 'pending-'+ ++n);
 const rows=measureRoof('roof',next).rows.filter(r=>r.code==='roof.soffit.area');
 assert.equal(rows.filter(r=>r.status==='unquantified').length,1);
 assert.equal(rows.find(r=>r.status==='unquantified')?.reason,'Soffit applicability unspecified');
 near(rows.reduce((n,r)=>n+(r.status==='measured'?r.quantity:0),0),184);
 const doc=addWorkspace(createProjectDocument(createBlankProject(),'floor'),'roof','Roof','roof');
 const saved=deserializeProjectDocument(serializeProjectDocument(replaceSpecialistEntities(doc,'roof',next)));
 const restored=saved.workspaces[1].measurements as RoofEntity[];
 assert.deepEqual(restored,JSON.parse(JSON.stringify(next)));
 assert.equal(measureRoof('roof',restored).rows.filter(r=>r.code==='roof.soffit.area'&&r.status==='unquantified').length,1);
 const tampered=next.map(e=>e.kind==='roofSurface'&&e.derivation?.pendingApplicability?{...e,derivation:{...e.derivation,pendingApplicability:undefined}}:e);
 assert.throws(()=>validateRoofTopology(tampered),/Stale/);
});
test('R4 derived identity and consistent group parameters validated',()=>{
 const source=sourceRoof(),s=derivedFixture(source,'soffit'),first=s.surfaces[0],second=s.surfaces[1];
 assert.throws(()=>validateRoofTopology([...source,first,{...second,derivation:{...second.derivation!,pieceKey:first.derivation!.pieceKey}},...s.surfaces.slice(2)]),/duplicate derivation piece/);
 assert.throws(()=>validateRoofTopology([...source,{...first,derivation:{...(first.derivation as Extract<NonNullable<DerivedSurface['derivation']>,{version:1}>),depths:uniform(3)}},...s.surfaces.slice(1)]),/inconsistent derivation group parameters/);
 assert.throws(()=>validateRoofTopology(source.map(e=>e.kind==='roofEdge'?{...e,roofGroupId:'missing-group'}:e)),/roof group has no plane/);
});
test('R4 derived metadata survives project JSON and history restoration; stale import and edit refused',()=>{
 const blank=createProjectDocument(createBlankProject(),'floor'),doc=addWorkspace(blank,'roof','Roof','roof');
 const source=sourceRoof(),i=derivedFixture(source,'insulation','sloped'),all=[...source,...i.surfaces];
 const before=replaceSpecialistEntities(doc,'roof',source),after=replaceSpecialistEntities(before,'roof',all);
 const saved=deserializeProjectDocument(serializeProjectDocument(after));
 assert.deepEqual(saved.workspaces[1].measurements,JSON.parse(JSON.stringify(all)));
 const undo=restoreWorkspaceSnapshot(saved,'roof',{view:workspaceRenderView(before),measurements:source});
 assert.deepEqual(undo.workspaces[1].measurements,source);
 const redo=restoreWorkspaceSnapshot(undo,'roof',{view:workspaceRenderView(after),measurements:all});
 assert.deepEqual(redo.workspaces[1].measurements,all);
 assert.deepEqual(redo.workspaces[0],blank.workspaces[0]);
 const stale=[...sourceRoof(40,8),...i.surfaces];
 assert.throws(()=>replaceSpecialistEntities(after,'roof',stale),/Stale/);
 const corrupt={...after,workspaces:after.workspaces.map(w=>w.id==='roof'?{...w,measurements:stale}:w)};
 assert.throws(()=>deserializeProjectDocument(JSON.stringify(corrupt)),/Stale/);
 assert.equal(canReportProjectEstimate(redo),false);
});

import {replaceDerivedRoofGroup,removeDerivedRoofGroup,reconcileDerivedSoffit} from '../src/engine/measurements/roofDerivation';
const groupSurfaces=(es:RoofEntity[],groupId:string)=>es.filter((e):e is DerivedSurface=>e.kind==='roofSurface'&&e.derivation?.groupId===groupId);
test('F01 reconciles all affected groups and preserves other Roof construction',()=>{
 const first=sourceRoof();
 let sequence=0;
 const allocate=()=> 'f01-'+ ++sequence;
 const second=generateRectangularRoof({x:60,y:0},{x:100,y:30},{type:'hip',pitch:6,direction:90,ridge:'horizontal'},allocate);
 const firstSpec=derivedFixture(first,'soffit').spec;
 const secondSpec={...derivedFixture(second,'soffit').spec,groupId:'f01-second-soffit'};
 const insulation=derivedFixture(first,'insulation').surfaces[0];
 const manual:DerivedSurface={...base('f01-manual'),kind:'roofSurface',purpose:'soffit',polygon:rect(110,0,10,2),surfaceBasis:'horizontal',pitchRise:0};
 const initial=replaceDerivedRoofGroup([...first,...second,insulation,manual],firstSpec,allocate);
 const committed=replaceDerivedRoofGroup(initial,secondSpec,allocate);
 const snapshot=structuredClone(committed);
 const propose=(entities:RoofEntity[],ids:string[],changes:Partial<NonNullable<Extract<RoofEntity,{kind:'roofEdge'}>['applicability']>>)=>
  entities.map(entity=>entity.kind==='roofEdge'&&ids.includes(entity.id)?{...entity,applicability:{...entity.applicability,...changes}}:entity);
 const perimeter=propose(committed,firstSpec.edgeIds,{fascia:'included',gutter:'included'});
 assert.strictEqual(reconcileDerivedSoffit(committed,perimeter,false,allocate).next,perimeter);
 const firstPending=reconcileDerivedSoffit(committed,propose(committed,firstSpec.edgeIds,{soffit:'unspecified'}),false,allocate);
 assert.deepEqual(firstPending.groupIds,[firstSpec.groupId]);
 for(const surface of groupSurfaces(committed,secondSpec.groupId))assert.strictEqual(firstPending.next?.find(entity=>entity.id===surface.id),surface);
 const both=reconcileDerivedSoffit(firstPending.next!,propose(firstPending.next!,[...firstSpec.edgeIds,...secondSpec.edgeIds],{soffit:'included'}),false,allocate);
 assert.deepEqual(new Set(both.groupIds),new Set([firstSpec.groupId,secondSpec.groupId]));
 const next=both.next!;
 for(const surface of [insulation,manual])assert.strictEqual(next.find(entity=>entity.id===surface.id),surface);
 for(const spec of [firstSpec,secondSpec]){
  const before=groupSurfaces(committed,spec.groupId),after=groupSurfaces(next,spec.groupId);
  assert.deepEqual(after.map(e=>[e.id,e.physicalId,e.assemblyId,e.polygon]),before.map(e=>[e.id,e.physicalId,e.assemblyId,e.polygon]));
  assert.deepEqual(after.map(e=>e.derivation?.version===1?e.derivation.depths:undefined),before.map(e=>e.derivation?.version===1?e.derivation.depths:undefined));
 }
 near(value(next,'roof.soffit.area'),548);
 near(value(next,'roof.insulation.horizontal'),936);
 assert.deepEqual(committed,snapshot);
});

test('F01 retains mixed-corner confirmation, preserves overhangs on exclusion and rejects conflicting side proposals',()=>{
 const source=sourceRoof(),{spec,surfaces}=derivedFixture(source,'soffit');
 const committed=[...source,...surfaces];
 const reference=rectangularRoof(source,spec.planeIds);
 const north=reference.boundary.north.edgeIds[0],south=reference.boundary.south.edgeIds[0];
 const change=(entities:RoofEntity[],matches:(id:string)=>boolean,soffit:'included'|'excluded'|'unspecified')=>
  entities.map(entity=>entity.kind==='roofEdge'&&matches(entity.id)?{...entity,applicability:{...entity.applicability,soffit}}:entity);
 let sequence=0;
 const allocate=()=> 'f01-piece-'+ ++sequence;
 const proposal=change(change(committed,id=>id===north,'excluded'),id=>id===south,'unspecified');
 const review=reconcileDerivedSoffit(committed,proposal,false,allocate);
 assert.equal(review.requiresCornerConfirmation,true);
 assert.equal(review.next,null);
 assert.equal(sequence,0);
 const mixed=reconcileDerivedSoffit(committed,proposal,true,allocate).next!;
 const mixedPieces=groupSurfaces(mixed,spec.groupId);
 assert.equal(mixedPieces.length,3);
 assert.equal(mixedPieces.find(e=>e.derivation?.pieceKey==='south')?.derivation?.pendingApplicability,true);
 assert.ok(mixedPieces.every(e=>e.derivation?.purpose==='soffit'&&e.derivation.cornersConfirmed));
 assert.equal(measureRoof('roof',mixed).rows.filter(row=>row.code==='roof.soffit.area'&&row.status==='unquantified').length,1);
 assert.equal(reconcileDerivedSoffit(mixed,change(mixed,id=>id===north,'included'),false,allocate).next,null);
 const restored=reconcileDerivedSoffit(mixed,change(mixed,id=>id===north||id===south,'included'),false,allocate).next!;
 const restoredPieces=groupSurfaces(restored,spec.groupId);
 assert.equal(restoredPieces.find(e=>e.derivation?.pieceKey==='north')?.id,'f01-piece-1');
 for(const piece of mixedPieces)assert.equal(restoredPieces.find(e=>e.derivation?.pieceKey===piece.derivation?.pieceKey)?.id,piece.id);
 near(value(restored,'roof.soffit.area'),264);
 const excluded=reconcileDerivedSoffit(committed,change(committed,id=>spec.edgeIds.includes(id),'excluded'),false,allocate).next!;
 assert.equal(groupSurfaces(excluded,spec.groupId).length,0);
 const exterior=excluded.filter(entity=>entity.kind==='roofEdge'&&spec.edgeIds.includes(entity.id));
 assert.equal(exterior.length,4);
 assert.ok(exterior.every(entity=>entity.kind==='roofEdge'&&entity.physicalOverhang?.depthFt===2));
 assert.ok(source.every(entity=>entity.kind!=='roofEdge'||entity.physicalOverhang===undefined));
 const proposed=change(excluded,id=>spec.edgeIds.includes(id),'included');
 assert.strictEqual(reconcileDerivedSoffit(excluded,proposed,false,allocate).next,proposed);
 assert.equal(measureRoof('roof',proposed).rows.filter(row=>row.code==='roof.soffit.area').length,0);
 near(value(applySoffitDerivation(proposed,spec,allocate),'roof.soffit.area'),264);

 const thermalSpec={...derivedFixture(source,'insulation').spec,depths:uniform(0)};
 const independentlyConfirmed=replaceDerivedRoofGroup(committed,thermalSpec,allocate);
 const thermal=groupSurfaces(independentlyConfirmed,thermalSpec.groupId)[0];
 near(value(independentlyConfirmed,'roof.insulation.horizontal'),1200);
 const thermalOnly=reconcileDerivedSoffit(independentlyConfirmed,change(independentlyConfirmed,id=>spec.edgeIds.includes(id),'excluded'),false,allocate).next!;
 const widened=applySoffitDerivation(thermalOnly,{...spec,depths:uniform(3)},allocate);
 const both=applySoffitDerivation(change(widened,id=>spec.edgeIds.includes(id),'included'),{...spec,depths:uniform(3)},allocate);
 near(value(both,'roof.soffit.area'),384);
 for(const candidate of [thermalOnly,widened,both,removeDerivedRoofGroup(both,spec.groupId)]){
  assert.strictEqual(groupSurfaces(candidate,thermalSpec.groupId)[0],thermal);
  near(value(candidate,'roof.insulation.horizontal'),1200);
 }

 const gable=generated(40,30,{type:'gable',ridge:'horizontal'});
 const gableSoffit=derivedFixture(gable,'soffit');
 const splitSide=rectangularRoof(gable,ids(gable)).boundary.east.edgeIds;
 assert.equal(splitSide.length,2);
 const assembly=[...gable,...gableSoffit.surfaces];
 assert.throws(()=>reconcileDerivedSoffit(assembly,change(assembly,id=>id===splitSide[0],'included'),true,allocate),/Conflicting soffit applicability along east side/);
 validateRoofTopology(committed);
 validateRoofTopology(assembly);
});
test('R4 atomic creation and repeated derivation retain piece identities and replace quantities',()=>{
 const source=sourceRoof(),{spec}=derivedFixture(source,'soffit');
 const original=JSON.stringify(source);let n=0;const allocate=()=> 'atomic-'+ ++n;
 const first=replaceDerivedRoofGroup(source,spec,allocate);
 assert.equal(JSON.stringify(source),original);assert.equal(n,4);
 near(value(first,'roof.soffit.area'),264);
 const before=JSON.stringify(first);
 const revised=replaceDerivedRoofGroup(first,{...spec,depths:uniform(3)},allocate);
 assert.equal(JSON.stringify(first),before);assert.equal(n,4);
 assert.equal(revised.length,first.length);
 near(value(revised,'roof.soffit.area'),384);
 assert.deepEqual(groupSurfaces(revised,spec.groupId).map(e=>[e.id,e.physicalId,e.assemblyId,e.derivation!.pieceKey]),groupSurfaces(first,spec.groupId).map(e=>[e.id,e.physicalId,e.assemblyId,e.derivation!.pieceKey]));
 assert.deepEqual(revised.filter(e=>e.kind!=='roofSurface'),source);
 const repeated=replaceDerivedRoofGroup(revised,{...spec,depths:uniform(3)},allocate);
 assert.deepEqual(repeated,revised);assert.equal(n,4);
});
test('R4 atomic derivation rejects overlapping manual or duplicate groups and invalid replacement without mutation',()=>{
 const source=sourceRoof(),{spec}=derivedFixture(source,'soffit');
 let n=0;const allocate=()=> 'atomic-'+ ++n;
 const first=replaceDerivedRoofGroup(source,spec,allocate),before=JSON.stringify(first);
 assert.throws(()=>replaceDerivedRoofGroup(first,{...spec,groupId:'duplicate-soffit'},allocate),/Overlapping same-purpose/);
 assert.throws(()=>replaceDerivedRoofGroup(first,{...spec,depths:uniform(20)},allocate),/positive interior/);
 assert.throws(()=>replaceDerivedRoofGroup(first,{...spec,purpose:'insulation',material:'closed cell foam'},allocate),/Cannot change/);
 assert.throws(()=>replaceDerivedRoofGroup(first,{...spec,depths:uniform(0)},allocate),/No included/);
 assert.equal(JSON.stringify(first),before);
 const manual:DerivedSurface={...base('manual'),kind:'roofSurface',purpose:'soffit',polygon:rect(0,0,10,2),surfaceBasis:'horizontal',pitchRise:0};
 assert.throws(()=>replaceDerivedRoofGroup([...source,manual],spec,allocate),/Overlapping same-purpose/);
});
test('R4 complete derived removal preserves source and independent measurements; history restores exact identities',()=>{
 const source=sourceRoof(),s=derivedFixture(source,'soffit'),i=derivedFixture(source,'insulation');
 const manual:DerivedSurface={...base('independent'),kind:'roofSurface',purpose:'soffit',polygon:rect(50,0,10,2),surfaceBasis:'horizontal',pitchRise:0};
 let n=0;const allocate=()=> 'atomic-'+ ++n;
 const first=replaceDerivedRoofGroup([...source,manual],s.spec,allocate);
 const both=replaceDerivedRoofGroup(first,i.spec,allocate);
 const before=JSON.stringify(both);
 const next=removeDerivedRoofGroup(both,s.spec.groupId);
 assert.equal(JSON.stringify(both),before);
 assert.deepEqual(next,[...source,manual,...groupSurfaces(both,i.spec.groupId)]);
 near(value(next,'roof.soffit.area'),20);near(value(next,'roof.insulation.horizontal.volume'),5616);
 assert.throws(()=>removeDerivedRoofGroup(next,s.spec.groupId),/not found/);
 const doc=addWorkspace(createProjectDocument(createBlankProject(),'floor'),'roof','Roof','roof');
 const applied=replaceSpecialistEntities(doc,'roof',both),removed=replaceSpecialistEntities(applied,'roof',next);
 const undo=restoreWorkspaceSnapshot(removed,'roof',{view:workspaceRenderView(applied),measurements:both});
 assert.deepEqual(undo.workspaces[1].measurements,both);
 const redo=restoreWorkspaceSnapshot(undo,'roof',{view:workspaceRenderView(removed),measurements:next});
 assert.deepEqual(redo.workspaces[1].measurements,next);
});

import {roofAssemblyMembers,planRoofDeletion,roofWindowSelection} from '../src/engine/measurements/roofSelection';
test('R4 assembly identity selects exact generated hip membership, not legacy labels or other roofs',()=>{
 let n=0;const allocate=()=> 'assembly-fixture-'+ ++n;
 const config:RoofConfig={type:'hip',pitch:6,direction:90,ridge:'horizontal'};
 const first=generateRectangularRoof({x:0,y:0},{x:40,y:30},config,allocate);
 const other=generateRectangularRoof({x:60,y:0},{x:100,y:30},config,allocate);
 assert.equal(first.length,13);assert.equal(other.length,13);
 const all=[...first,...other];validateRoofTopology(all);
 assert.deepEqual(roofAssemblyMembers(all,first[0].id),first.map(e=>e.id));
 assert.deepEqual(roofAssemblyMembers(all,first[12].id),first.map(e=>e.id));
 assert.deepEqual(roofAssemblyMembers(all,other[0].id),other.map(e=>e.id));
 assert.equal(new Set(first.map(e=>e.physicalId)).size,13);
 const legacy=first.map(e=>{if(e.kind==='roofPlane'||e.kind==='roofEdge'){const {roofGroupId,...rest}=e;return rest;}return e;});
 assert.throws(()=>roofAssemblyMembers(legacy,legacy[0].id),/No recorded roof assembly/);
 assert.equal(roofWindowSelection(legacy,{x:-1,y:-1},{x:41,y:31}).length,13);
});
test('R4 assembly deletion closure includes openings and derived surfaces, preserves independent geometry and exact history',()=>{
 const source=sourceRoof(),s=derivedFixture(source,'soffit'),i=derivedFixture(source,'insulation','sloped');
 const parent=source.find(e=>e.kind==='roofPlane')!;
 const opening:RoofEntity={...base('opening'),kind:'roofOpening',planeId:parent.id,polygon:rect(18,3,4,2),deduction:'included'};
 const independent:DerivedSurface={...base('independent'),kind:'roofSurface',purpose:'soffit',polygon:rect(60,0,10,2),surfaceBasis:'horizontal',pitchRise:0};
 const other=plane('other',rect(60,10,20,20));
 const all=[...source,opening,...s.surfaces,...i.surfaces,independent,other];
 const original=JSON.stringify(all);
 const selected=roofAssemblyMembers(all,parent.id);
 const plan=planRoofDeletion(all,selected);
 assert.equal(selected.length,13);assert.equal(plan.dependentIds.length,9);assert.equal(plan.removed.length,22);
 assert.deepEqual(plan.remaining,[independent,other]);assert.equal(JSON.stringify(all),original);
 const blank=createProjectDocument(createBlankProject(),'floor'),doc=addWorkspace(blank,'roof','Roof','roof');
 const before=replaceSpecialistEntities(doc,'roof',all);
 const after=replaceSpecialistEntities(before,'roof',plan.remaining);
 const undo=restoreWorkspaceSnapshot(after,'roof',{view:workspaceRenderView(before),measurements:all});
 assert.deepEqual(undo.workspaces[1].measurements,all);
 const redo=restoreWorkspaceSnapshot(undo,'roof',{view:workspaceRenderView(after),measurements:plan.remaining});
 assert.deepEqual(redo.workspaces[1].measurements,plan.remaining);
 assert.deepEqual(redo.workspaces[0],blank.workspaces[0]);
 assert.deepEqual(deserializeProjectDocument(serializeProjectDocument(undo)).workspaces[1].measurements,JSON.parse(original));
});
test('R4 deleting one parent removes shared edge but never implicitly deletes the other plane',()=>{
 const a=plane('a',rect(0,0,40,15),6,270),b=plane('b',rect(0,15,40,15),6,90);
 const edge:RoofEntity={...base('shared'),kind:'roofEdge',start:{x:0,y:15},end:{x:40,y:15},planeIds:['a','b'],edgeType:'ridge'};
 const all=[a,b,edge];const plan=planRoofDeletion(all,['a']);
 assert.deepEqual(plan.dependentIds,['shared']);assert.deepEqual(plan.remaining,[b]);
 assert.deepEqual(plan.removed,[a,edge]);assert.deepEqual(all,[a,b,edge]);
 assert.throws(()=>planRoofDeletion(all,['missing']),/distinct existing/);
 assert.throws(()=>planRoofDeletion(all,['a','a']),/distinct existing/);
 assert.throws(()=>planRoofDeletion(all,[]),/distinct existing/);
});
test('R4 selecting a derived piece or its source edge closes only the dependent group',()=>{
 const source=sourceRoof(),s=derivedFixture(source,'soffit'),i=derivedFixture(source,'insulation');
 const all=[...source,...s.surfaces,...i.surfaces];
 const piece=planRoofDeletion(all,[s.surfaces[0].id]);
 assert.equal(piece.removed.length,4);assert.deepEqual(piece.remaining,[...source,...i.surfaces]);
 const edge=planRoofDeletion(all,[s.spec.edgeIds[0]]);
 assert.equal(edge.removed.length,6);
 assert.deepEqual(edge.remaining,source.filter(e=>e.id!==s.spec.edgeIds[0]));
});
test('R4 directional window and crossing distinguish containment, intersection and concave void',()=>{
 const a=plane('a',rect(0,0,10,10)),b=plane('b',rect(15,5,10,10));
 const edge:RoofEntity={...base('line'),kind:'roofEdge',start:{x:-5,y:5},end:{x:30,y:5},planeIds:['a'],edgeType:'unclassified'};
 const all=[a,b,edge];
 assert.deepEqual(roofWindowSelection(all,{x:-1,y:-1},{x:20,y:11}),['a']);
 assert.deepEqual(roofWindowSelection(all,{x:20,y:11},{x:-1,y:-1}),['a','b','line']);
 assert.deepEqual(roofWindowSelection([a],{x:6,y:6},{x:4,y:4}),['a']);
 assert.deepEqual(roofWindowSelection([a],{x:4,y:4},{x:6,y:6}),[]);
 const l=plane('l',[{x:0,y:0},{x:10,y:0},{x:10,y:4},{x:4,y:4},{x:4,y:10},{x:0,y:10}]);
 assert.deepEqual(roofWindowSelection([l],{x:9,y:9},{x:6,y:6}),[]);
 assert.deepEqual(roofWindowSelection([l],{x:6,y:6},{x:3,y:3}),['l']);
 const diagonal:RoofEntity={...edge,start:{x:0,y:0},end:{x:10,y:10}};
 assert.deepEqual(roofWindowSelection([diagonal],{x:9,y:3},{x:7,y:1}),[]);
 assert.deepEqual(roofWindowSelection([diagonal],{x:6,y:6},{x:4,y:4}),['line']);
});

test('R4 grouping metadata must not reuse an entity or measurement identity',()=>{
 const source=sourceRoof(),s=derivedFixture(source,'soffit');
 const collision=source.map(e=>e.kind==='roofPlane'||e.kind==='roofEdge'?{...e,roofGroupId:source[0].physicalId}:e);
 assert.throws(()=>validateRoofTopology(collision),/roof group identity collides/);
 assert.throws(()=>validateRoofTopology([...source,...s.surfaces.map(e=>({...e,derivation:{...e.derivation!,groupId:source[0].assemblyId}}))]),/derivation group identity collides/);
});

import {formatRoofQuantity,groupRoofQuantities,resolveRoofQuantityScope,roofScopeForSelection} from '../src/components/roofQuantityPresentation';

test('roof presentation groups raw compatible rows and separates material, thickness, basis and status',()=>{
 const insulation=(id:string,x:number,overrides:Partial<Extract<RoofEntity,{kind:'roofSurface'}>>={}):RoofEntity=>({
  ...base(id),kind:'roofSurface',purpose:'insulation',polygon:rect(x,0,1.004,1),surfaceBasis:'horizontal',
  pitchRise:0,insulationType:'closed cell foam',depthFt:0.5,...overrides,
 });
 const p=plane('roof');
 const entities=[
  p,plane('pending-plane',rect(150,0,10,10),null),insulation('a',100,{surfaceBasis:'sloped'}),insulation('b',102,{surfaceBasis:'sloped'}),
  insulation('c',104,{insulationType:'open cell foam'}),
  insulation('d',106,{depthFt:0.25}),
  insulation('e',108),
  insulation('f',110,{insulationType:undefined,depthFt:undefined}),
  insulation('pending',112,{surfaceBasis:'sloped',pitchRise:null}),
 ];
 const {rows}=measureRoof('roof',entities);
 const groups=groupRoofQuantities(rows,entities);
 assert.equal(groups.reduce((count,group)=>count+group.rows.length,0),rows.length);
 for(const row of rows)assert.equal(groups.filter(group=>group.rows.includes(row)).length,1);
 const areas=groups.filter(group=>group.code.startsWith('roof.insulation.')&&group.unit==='SF');
 assert.equal(areas.length,5);
 const compatible=areas.find(group=>group.rows.length===3)!;
 near(compatible.quantity!,2.008);
 assert.equal(formatRoofQuantity(compatible.quantity!,'SF',false),'2.01 SF');
 assert.equal(compatible.rows.filter(row=>row.status==='unquantified').length,1);
 assert.equal(areas.find(group=>group.rows[0].elementId==='f')?.quantity,null);
 assert.match(areas.find(group=>group.quantity===null)!.specification,/Insulation type unspecified.*Thickness unspecified/);
 assert.equal(groups.find(group=>group.code==='roof.deduction')?.quantity,0);
 assert.ok(groups.find(group=>group.code==='roof.deduction')?.rows.some(row=>row.status==='unquantified'));
 assert.equal(groups.find(group=>group.code==='roof.deduction')?.section,'Geometry and measurement references');
 assert.equal(groups.find(group=>group.code==='roof.covering')?.specification,'Covering product unspecified');
 assert.ok(groups.filter(group=>group.unit==='BF').every(group=>group.section==='Informational equivalents'));
 assert.equal(formatRoofQuantity(1200,'SF',true),'111.48 m²');
 assert.equal(formatRoofQuantity(40,'LF',true),'12.19 m');
});

test('Roof quantity scope keeps the authoritative rows and records shared construction as whole items',()=>{
 const source=sourceRoof();
 const first=source.find(entity=>entity.kind==='roofPlane')!;
 const ridge=source.find((entity):entity is Extract<RoofEntity,{kind:'roofEdge'}>=>entity.kind==='roofEdge'&&entity.edgeType==='ridge')!;
 const soffit=derivedFixture(source,'soffit');
 const insulation=derivedFixture(source,'insulation','sloped');
 const independent:RoofEntity={...base('manual'),kind:'roofSurface',purpose:'soffit',
  polygon:rect(60,0,10,2),surfaceBasis:'horizontal',pitchRise:0};
 const entities=[...source,...soffit.surfaces,...insulation.surfaces,independent];
 const {rows}=measureRoof('roof',entities);
 const baseline=structuredClone({entities,rows});
 const resolve=(ids:string[])=>resolveRoofQuantityScope(entities,rows,roofScopeForSelection(entities,ids));
 assert.strictEqual(resolve([]).rows,rows);
 assert.strictEqual(resolve(['removed']).rows,rows);
 const plane=resolve(['removed',first.id]);
 assert.ok(plane.rows.some(row=>row.elementId===first.id&&row.code==='roof.deduction'&&row.status==='measured'&&row.quantity===0));
 for(const edge of source){
  if(edge.kind!=='roofEdge'||!edge.planeIds.includes(first.id))continue;
  assert.equal(plane.rows.some(row=>row.elementId===edge.id),edge.planeIds.length===1);
  assert.equal(plane.shared.has('edge:'+edge.id),edge.planeIds.length>1);
 }
 for(const derivation of [soffit,insulation]){
  assert.deepEqual(plane.shared.get('surface:'+derivation.spec.groupId),derivation.surfaces);
  assert.ok(!plane.rows.some(row=>derivation.surfaces.some(surface=>surface.id===row.elementId)));
 }
 const assembly=resolve(source.map(entity=>entity.id));
 assert.equal(roofScopeForSelection(entities,source.map(entity=>entity.id)).kind,'assembly');
 assert.equal(assembly.shared.size,0);
 assert.deepEqual(assembly.rows,rows.filter(row=>row.elementId!==independent.id));
 assert.deepEqual(resolve(ridge.planeIds).rows.filter(row=>row.elementId===ridge.id),rows.filter(row=>row.elementId===ridge.id));
 assert.deepEqual(resolve([ridge.id]).rows,rows.filter(row=>row.elementId===ridge.id));
 assert.deepEqual(resolve([independent.id]).rows,rows.filter(row=>row.elementId===independent.id));
 const multi=resolve([...source.map(entity=>entity.id),first.id,soffit.surfaces[0].id]);
 assert.deepEqual(multi.rows,assembly.rows);
 for(const row of multi.rows)assert.strictEqual(row,rows.find(original=>original===row));
 const legacy=source.map(entity=>({...entity,roofGroupId:undefined,assemblyId:'legacy-label'}));
 assert.equal(roofScopeForSelection(legacy,legacy.map(entity=>entity.id)).kind,'selection');
 assert.equal(roofScopeForSelection([first],[first.id]).kind,'entity');
 assert.equal(roofScopeForSelection([first],[first.id],true).kind,'assembly');
 assert.deepEqual({entities,rows},baseline);
});

test('Roof quantity scope retains parent-plane opening rows and leaves individual opening deductions unattributed',()=>{
 const a=plane('a',rect(0,0,20,10));
 const b=plane('b',rect(25,0,19+7/12,10));
 const opening:RoofEntity={...base('open'),kind:'roofOpening',polygon:rect(2,2,2,2),planeId:a.id,deduction:'included'};
 const entities=[a,b,opening];
 const {rows}=measureRoof('roof',entities);
 const resolve=(id:string)=>resolveRoofQuantityScope(entities,rows,{kind:'entity',id});
 const left=resolve(a.id);
 assert.ok(left.attributedIds.has(opening.id));
 assert.deepEqual(left.rows,rows.filter(row=>row.elementId===a.id));
 const amounts=(id:string)=>new Map(groupRoofQuantities(resolve(id).rows,entities).map(group=>[group.code,group.quantity]));
 near(amounts(a.id).get('roof.projected')!,200);
 near(amounts(a.id).get('roof.gross')!,200*slopeFactor(6));
 near(amounts(a.id).get('roof.deduction')!,4*slopeFactor(6));
 near(amounts(a.id).get('roof.covering')!,196*slopeFactor(6));
 near(amounts(b.id).get('roof.covering')!,195.83333333333333*slopeFactor(6));
 assert.deepEqual(resolve(opening.id).rows,[]);
});

import {generateConfirmedRoof} from '../src/engine/measurements/polygonRoof';
import {buildPolygonRoofCandidate} from '../src/engine/measurements/polygonRoof/adapter';

const derB_L:[number,number][]=[[0,0],[40,0],[40,20],[20,20],[20,30],[0,30]];
const derB_U:[number,number][]=[[0,0],[50,0],[50,40],[35,40],[35,15],[15,15],[15,40],[0,40]];
function generatedDerB(ring:[number,number][],soffit:'included'|'excluded'|'unspecified'='included'){
 const generated=generateConfirmedRoof(ring,6);
 if(!generated.ok)throw Error('diagnostic' in generated?generated.diagnostic.message:'Roof fixture generation failed');
 let count=0;
 return buildPolygonRoofCandidate(generated.geometry,{
  workspaceId:'roof',existingEntities:[],allocateId:()=> 'der-b-source-'+ ++count,
 }).entities.map(e=>e.kind==='roofEdge'&&e.planeIds.length===1?{...e,applicability:{...e.applicability,soffit}}:e);
}
function derBSpec(entities:RoofEntity[],depth:number|((start:Point,end:Point)=>number)):OrthogonalDerivationSpec{
 const planeIds=ids(entities),source=soffitDerivationSource(entities,planeIds);
 assert.equal(source.version,2);
 if(source.version!==2)throw Error('Expected an irregular fixture');
 const edgeDepths=source.segments.map(s=>({edgeId:s.edgeId,depthFt:typeof depth==='number'?depth:depth(s.start,s.end)}));
 return {version:2,groupId:'derived-der-b',planeIds,edgeIds:edgeDepths.map(e=>e.edgeId),edgeDepths,purpose:'soffit',basis:'horizontal',cornersConfirmed:false};
}

test('DER-B02–05 verifies analytical L and U footprints, spatial partition, unequal and collapsed depths',()=>{
 const entities=generatedDerB(derB_L);
 near(value(entities,'roof.projected'),1000);
 near(value(entities,'roof.edge.eave'),140);
 for(const [depth,overhang,interior] of [[0,0,1000],[1,136,864],[4/3,1616/9,7384/9],[2,264,736],[3,384,616]]){
  const geometry=previewSoffitGeometry(entities,derBSpec(entities,depth));
  near(geometry.overhangSF,overhang);
  near(geometry.interiorSF,interior);
 }
 const depth=2;
 const l=previewSoffitGeometry(entities,derBSpec(entities,depth));
 assert.deepEqual(l.interior,[{x:2,y:2},{x:38,y:2},{x:38,y:18},{x:18,y:18},{x:18,y:28},{x:2,y:28}]);
 // Independent oracle samples every half-foot cell against explicit source and inset rectangles.
 for(let x=-.75;x<41;x+=.5)for(let y=-.75;y<31;y+=.5){
  const source=x>0&&x<40&&y>0&&y<30&&(x<20||y<20);
  const inner=x>2&&x<38&&y>2&&y<28&&(x<18||y<18);
  const coverage=l.pieces.filter(({polygon})=>x>polygon[0].x&&x<polygon[2].x&&y>polygon[0].y&&y<polygon[2].y);
  assert.equal(coverage.length,Number(source&&!inner),`at ${x},${y}`);
 }
 const varied=previewSoffitGeometry(entities,derBSpec(entities,(a,b)=>a.y===b.y?({0:1,20:2,30:0})[a.y]:({0:2,20:4,40:3})[a.x]));
 near(varied.interiorSF,763);
 near(varied.overhangSF,237);
 assert.deepEqual(varied.pieces.map(p=>p.projectedSF).sort((a,b)=>a-b),[40,40,48,51,58]);
 const u=generatedDerB(derB_U);
 const multiple=previewSoffitGeometry(u,derBSpec(u,2));
 near(multiple.interiorSF,1056);
 near(multiple.overhangSF,444);
 assert.deepEqual(multiple.interior,[{x:2,y:2},{x:48,y:2},{x:48,y:38},{x:37,y:38},{x:37,y:13},{x:13,y:13},{x:13,y:38},{x:2,y:38}]);
 assert.throws(()=>previewSoffitGeometry(entities,derBSpec(entities,10)),/reverse|collaps|perimeter/i);
 assert.throws(()=>previewSoffitGeometry(u,derBSpec(u,(a,b)=>a.y===15&&b.y===15?14:2)),/collapse|intersect/i);
 const partial=entities.filter(e=>e.kind!=='roofEdge'||e.id!==derBSpec(entities,2).edgeIds[0]);
 assert.throws(()=>soffitDerivationSource(partial,ids(partial)),/closed loop/);
 assert.throws(()=>soffitDerivationSource(entities,ids(entities).slice(1)),/all planes/);

 const north=entities.find((e):e is Extract<RoofEntity,{kind:'roofEdge'}>=>
  e.kind==='roofEdge'&&e.edgeType==='eave'&&e.start.y===0&&e.end.y===0)!;
 const seam={x:20,y:0};
 const split=entities.flatMap(e=>e===north?[{...north,end:seam},{...north,...base('split-eave'),start:seam}]:[e]);
 const splitSpec=derBSpec(split,2);
 const splitGeometry=previewSoffitGeometry(split,splitSpec);
 near(splitGeometry.overhangSF,264);
 assert.equal(splitGeometry.pieces.find(p=>p.pieceKey==='split-eave')?.projectedSF,40);
 const unequal={...splitSpec,edgeDepths:splitSpec.edgeDepths.map(d=>d.edgeId==='split-eave'?{...d,depthFt:1}:d)};
 assert.throws(()=>previewSoffitGeometry(split,unequal),/collinear/);
});

test('DER-B06–11 V2 source agreement, mixed scope, zero/excluded persistence, history and insulation isolation',()=>{
 const source=generatedDerB(derB_L,'excluded');
 const spec=derBSpec(source,2);
 let serial=0;
 const allocate=()=> 'der-b-piece-'+ ++serial;
 const insulation:DerivedSurface={...base('retained-thermal'),kind:'roofSurface',polygon:rect(2,2,10,10),purpose:'insulation',
  pitchRise:0,surfaceBasis:'horizontal',insulationType:'blown fiberglass'};
 const original=[...source,insulation];
 const excluded=applySoffitDerivation(original,spec,allocate);
 const zero=applySoffitDerivation(original,derBSpec(source,0),allocate);
 assert.equal(serial,0);
 assert.equal(excluded.length,original.length);
 assert.equal(zero.filter(e=>e.kind==='roofEdge'&&e.physicalOverhang?.depthFt===0).length,6);
 assert.equal(excluded.filter(e=>e.kind==='roofEdge'&&e.physicalOverhang?.depthFt===2).length,6);
 assert.ok(original.every(e=>e.kind!=='roofEdge'||e.physicalOverhang===undefined));

 const doc=addWorkspace(createProjectDocument(createBlankProject(),'floor'),'roof','Roof','roof');
 const before=replaceSpecialistEntities(doc,'roof',original);
 const applied=replaceSpecialistEntities(before,'roof',excluded);
 const reopened=deserializeProjectDocument(serializeProjectDocument(applied));
 assert.equal(reopened.schemaVersion,3);
 assert.deepEqual(reopened.workspaces[1].measurements,JSON.parse(JSON.stringify(excluded)));
 assert.deepEqual(reopened.workspaces[0],before.workspaces[0]);
 const undo=restoreWorkspaceSnapshot(applied,'roof',{view:workspaceRenderView(before),measurements:original});
 assert.deepEqual(undo.workspaces[1].measurements,original);
 const redo=restoreWorkspaceSnapshot(undo,'roof',{view:workspaceRenderView(applied),measurements:excluded});
 assert.deepEqual(redo.workspaces[1].measurements,excluded);

 const setScope=(entities:RoofEntity[],get:(id:string)=>'included'|'excluded'|'unspecified')=>entities.map(e=>
  e.kind==='roofEdge'&&spec.edgeIds.includes(e.id)?{...e,applicability:{...e.applicability,soffit:get(e.id)}}:e);
 const included=setScope(excluded,()=> 'included');
 assert.strictEqual(reconcileDerivedSoffit(excluded,included,false,allocate).next,included);
 assert.equal(measureRoof('roof',included).rows.filter(row=>row.code==='roof.soffit.area').length,0);
 const committed=applySoffitDerivation(included,spec,allocate);
 near(value(committed,'roof.soffit.area'),264);
 const [firstId,secondId]=spec.edgeIds;
 const proposal=setScope(committed,id=>id===firstId?'excluded':id===secondId?'unspecified':'included');
 const review=reconcileDerivedSoffit(committed,proposal,false,allocate);
 assert.equal(review.next,null);
 assert.equal(review.requiresCornerConfirmation,true);
 const mixed=reconcileDerivedSoffit(committed,proposal,true,allocate).next!;
 const mixedPieces=groupSurfaces(mixed,spec.groupId);
 assert.equal(mixedPieces.length,5);
 assert.ok(mixedPieces.every(p=>p.derivation?.version===2&&p.derivation.purpose==='soffit'&&p.derivation.cornersConfirmed));
 assert.equal(mixedPieces.find(p=>p.derivation?.pieceKey===secondId)?.derivation?.pendingApplicability,true);
 for(const p of mixedPieces)assert.equal(p.physicalId,groupSurfaces(committed,spec.groupId).find(s=>s.derivation?.pieceKey===p.derivation?.pieceKey)?.physicalId);
 assert.equal(measureRoof('roof',mixed).rows.filter(row=>row.code==='roof.soffit.area'&&row.status==='unquantified').length,1);
 const mixedDoc=replaceSpecialistEntities(reopened,'roof',mixed);
 assert.deepEqual(deserializeProjectDocument(serializeProjectDocument(mixedDoc)).workspaces[1].measurements,JSON.parse(JSON.stringify(mixed)));
 const allExcluded=reconcileDerivedSoffit(mixed,setScope(mixed,()=> 'excluded'),false,allocate).next!;
 assert.deepEqual(allExcluded,excluded);
 assert.strictEqual(allExcluded.find(e=>e.id===insulation.id),insulation);
 const removed=removeDerivedRoofGroup(committed,spec.groupId);
 assert.strictEqual(removed.find(e=>e.id===insulation.id),insulation);
 assert.equal(removed.filter(e=>e.kind==='roofEdge'&&e.physicalOverhang?.depthFt===2).length,6);

 const expectInvalid=(entities:RoofEntity[],pattern:RegExp)=>assert.throws(()=>replaceSpecialistEntities(doc,'roof',entities),pattern);
 expectInvalid(committed.filter(e=>e.id!==firstId),/missing derivation source reference/);
 expectInvalid(committed.map(e=>e.kind==='roofEdge'&&e.id===firstId?{...e,physicalOverhang:{version:1,depthFt:3}}:e),/disagree/);
 expectInvalid(committed.map(e=>e.kind==='roofEdge'&&e.id===firstId?{...e,physicalOverhang:undefined}:e),/disagree/);
 expectInvalid(committed.map(e=>e.kind==='roofEdge'&&e.edgeType==='hip'?{...e,physicalOverhang:{version:1,depthFt:2}}:e),/physical roof overhang/);
 expectInvalid(committed.map(e=>e.kind==='roofEdge'&&e.id===firstId?{...e,physicalOverhang:{version:1,depthFt:Infinity}}:e),/physical roof overhang/);
 expectInvalid(committed.map(e=>e.kind==='roofSurface'&&e.derivation?.version===2&&e.derivation.purpose==='soffit'&&e.derivation.pieceKey===firstId?
  {...e,derivation:{...e.derivation,edgeDepths:e.derivation.edgeDepths.map(entry=>entry.edgeId===firstId?{...entry,depthFt:1}:entry)}}:e),/inconsistent derivation group/);
});

test('DER-B-F01 validates complete physical-only L depths at transaction and JSON boundaries',()=>{
 const source=generatedDerB(derB_L,'excluded');
 const doc=addWorkspace(createProjectDocument(createBlankProject(),'floor'),'roof','Roof','roof');
 const apply=(depth:number)=>applySoffitDerivation(source,derBSpec(source,depth),()=>assert.fail('No finished surface expected'));
 const valid=apply(2);
 const withRoof=(measurements:RoofEntity[])=>({...doc,workspaces:doc.workspaces.map(w=>w.id==='roof'?{...w,measurements}:w)});
 const saved=serializeProjectDocument(replaceSpecialistEntities(doc,'roof',valid));
 assert.deepEqual(deserializeProjectDocument(saved).workspaces[1].measurements,JSON.parse(JSON.stringify(valid)));

 const collapsed=valid.map(e=>e.kind==='roofEdge'&&e.physicalOverhang?
  {...e,physicalOverhang:{...e.physicalOverhang,depthFt:10}}:e);
 const error=/Invalid committed physical roof overhang.*collapse/;
 assert.throws(()=>replaceSpecialistEntities(doc,'roof',collapsed),error);
 assert.throws(()=>serializeProjectDocument(withRoof(collapsed)),error);
 assert.throws(()=>deserializeProjectDocument(JSON.stringify(withRoof(collapsed))),error);

 const zero=apply(0);
 const zeroRoundTrip=deserializeProjectDocument(serializeProjectDocument(withRoof(zero)));
 assert.equal(zeroRoundTrip.workspaces[1].measurements.filter(e=>e.kind==='roofEdge'&&e.physicalOverhang?.depthFt===0).length,6);
 assert.ok(zeroRoundTrip.workspaces[1].measurements.every(e=>e.kind!=='roofSurface'));
 const edgeId=valid.find(e=>e.kind==='roofEdge'&&e.physicalOverhang)!.id;
 const missing=collapsed.map(e=>e.kind==='roofEdge'&&e.id===edgeId?{...e,physicalOverhang:undefined}:e);
 const incomplete=deserializeProjectDocument(serializeProjectDocument(withRoof(missing)));
 assert.equal(incomplete.workspaces[1].measurements.filter(e=>e.kind==='roofEdge'&&e.physicalOverhang).length,5);
 const incompleteEdge=incomplete.workspaces[1].measurements.find(e=>e.id===edgeId);
 assert.ok(incompleteEdge?.kind==='roofEdge');
 assert.equal(incompleteEdge.physicalOverhang,undefined);
 const deletion=planRoofDeletion(valid,[edgeId]);
 assert.deepEqual(deletion.removed.map(e=>e.id),[edgeId]);
 assert.equal(deletion.remaining.filter(e=>e.kind==='roofEdge'&&e.physicalOverhang).length,5);
 assert.doesNotThrow(()=>serializeProjectDocument(withRoof(deletion.remaining)));
 assert.throws(()=>soffitDerivationSource(deletion.remaining,ids(deletion.remaining)),/closed loop/);
});

test('DER-B-F01 guards physical-only rectangular source edits with independent thermal geometry',()=>{
 const footprint=plane('manual-physical',rect(0,0,10,10),0,null);
 const source:RoofEntity[]=[footprint,...footprint.polygon.map((start,i):RoofEntity=>({
  ...base('physical-edge-'+i),kind:'roofEdge',edgeType:'eave',planeIds:[footprint.id],
  start,end:footprint.polygon[(i+1)%4],applicability:{soffit:'excluded'},physicalOverhang:{version:1,depthFt:2},
 }))];
 const thermalSpec:RectangularDerivationSpec={
  version:1,groupId:'thermal',planeIds:[footprint.id],edgeIds:source.slice(1).map(e=>e.id),depths:uniform(0),purpose:'insulation',
  basis:'horizontal',exclusions:[],boundaryConfirmed:true,cornersConfirmed:false,material:'blown fiberglass',
 };
 const withThermal=replaceDerivedRoofGroup(source,thermalSpec,()=> 'thermal-piece');
 const doc=addWorkspace(createProjectDocument(createBlankProject(),'floor'),'roof','Roof','roof');
 const saved=deserializeProjectDocument(serializeProjectDocument(replaceSpecialistEntities(doc,'roof',withThermal)));
 const entities=saved.workspaces[1].measurements as RoofEntity[];
 near(value(entities,'roof.insulation.horizontal'),100);
 assert.ok(entities.every(e=>e.kind!=='roofSurface'||e.purpose==='insulation'));
 assert.throws(()=>moveRoofVertex(source,footprint.id,1,{x:9,y:1}),/Invalid committed physical roof overhang/);
 assert.doesNotThrow(()=>moveRoofVertex(source,footprint.id,1,footprint.polygon[1]));

 // A coherent orthogonal source contraction preserves references but collapses the same saved depths.
 const narrow=(p:Point)=>({...p,x:p.x*.4});
 const narrowed=source.map(e=>e.kind==='roofPlane'?{...e,polygon:e.polygon.map(narrow)}:
  e.kind==='roofEdge'?{...e,start:narrow(e.start),end:narrow(e.end)}:e);
 assert.throws(()=>replaceSpecialistEntities(doc,'roof',narrowed),/Invalid committed physical roof overhang.*positive interior/);
 near(value(entities,'roof.insulation.horizontal'),100);

 // The manual V1 workflow can span multiple adjacent planes with no seam classification.
 const left=plane('left-manual',rect(0,0,5,10),0,null),right=plane('right-manual',rect(5,0,5,10),0,null);
 const perimeter=[[0,0],[5,0],[10,0],[10,10],[5,10],[0,10]].map(([x,y])=>({x,y}));
 const joined:RoofEntity[]=[left,right,...perimeter.map((start,i):RoofEntity=>({
  ...base('joined-edge-'+i),kind:'roofEdge',edgeType:'eave',planeIds:[[0,4,5].includes(i)?left.id:right.id],
  start,end:perimeter[(i+1)%6],applicability:{soffit:'excluded'},physicalOverhang:{version:1,depthFt:2},
 }))];
 assert.doesNotThrow(()=>serializeProjectDocument(replaceSpecialistEntities(doc,'roof',joined)));
 const inconsistent=joined.map((e):RoofEntity=>e.kind==='roofEdge'&&e.id==='joined-edge-0'?
  {...e,physicalOverhang:{version:1,depthFt:3}}:e);
 const cornerContact=plane('corner-contact',rect(10,10,5,5),0,null);
 assert.throws(()=>replaceSpecialistEntities(doc,'roof',[...inconsistent,cornerContact]),/rectangular side needs one physical overhang depth/);
});

import {thermalDerivationFootprint,type OrthogonalThermalSpec} from '../src/engine/measurements/roofDerivation';

function derCThermalSpec(entities:RoofEntity[],depth:number|((start:Point,end:Point)=>number),basis:'horizontal'|'sloped'='horizontal'):OrthogonalThermalSpec{
 const {planeIds,edgeIds,edgeDepths}=derBSpec(entities,depth);
 return {version:2,purpose:'insulation',basis,groupId:'derived-der-c',planeIds,edgeIds,edgeInsets:edgeDepths,
  boundaryConfirmed:true,exclusions:[],material:'closed cell foam',thicknessFt:.5};
}

test('DER-C02–07 resolves independent irregular thermal areas, spatial occupancy and sloped plane clipping',()=>{
 const source=generatedDerB(derB_L,'unspecified');
 const apply=(spec:OrthogonalThermalSpec,entities:RoofEntity[]=source)=>{
  let id=0;
  return replaceDerivedRoofGroup(entities,spec,()=> 'der-c-analytical-'+ ++id);
 };
 for(const [inset,area] of [[0,1000],[1,864],[4/3,7384/9],[2,736]]){
  near(value(apply(derCThermalSpec(source,inset)),'roof.insulation.horizontal'),area);
  const sloped=apply(derCThermalSpec(source,inset,'sloped'));
  near(value(sloped,'roof.insulation.sloped'),area*Math.sqrt(1.25));
  near(value(sloped,'roof.insulation.sloped.volume'),6*area*Math.sqrt(1.25));
 }
 const varied=derCThermalSpec(source,(a,b)=>a.y===b.y?({0:1,20:2,30:0})[a.y]:({0:2,20:4,40:3})[a.x]);
 near(value(apply(varied),'roof.insulation.horizontal'),763);
 const includedWithoutOverhangs=source.map(e=>e.kind==='roofEdge'&&e.edgeType==='eave'?
  {...e,applicability:{...e.applicability,soffit:'included' as const}}:e);
 near(value(apply(derCThermalSpec(includedWithoutOverhangs,2),includedWithoutOverhangs),'roof.insulation.horizontal'),736);
 assert.throws(()=>apply(derCThermalSpec(source,10)),/collapse/i);
 const spec=derCThermalSpec(source,2);
 const box={xmin:10,ymin:4,xmax:20,ymax:14};
 const excluded={...spec,exclusions:[box]};
 const net=apply(excluded);
 const pieces=groupSurfaces(net,spec.groupId);
 near(value(net,'roof.insulation.horizontal'),636);
 near(value(apply({...excluded,basis:'sloped'}),'roof.insulation.sloped'),636*Math.sqrt(1.25));
 for(let x=.25;x<40;x+=.5)for(let y=.25;y<30;y+=.5){
  const inner=x>2&&x<38&&y>2&&y<28&&(x<18||y<18);
  const hole=x>10&&x<20&&y>4&&y<14;
  assert.equal(pieces.filter(p=>x>p.polygon[0].x&&x<p.polygon[2].x&&y>p.polygon[0].y&&y<p.polygon[2].y).length,Number(inner&&!hole),`at ${x},${y}`);
 }
 assert.throws(()=>apply({...spec,exclusions:[{xmin:22,ymin:22,xmax:24,ymax:24}]}),/actual thermal footprint/);
 assert.throws(()=>apply({...spec,exclusions:[box,{...box,xmin:9}]}),/overlap/);
 const missingPitch=source.map(e=>e.kind==='roofPlane'?{...e,pitchRise:e.id===spec.planeIds[0]?8:null,elevationFt:null}:e);
 const measured=apply(derCThermalSpec(missingPitch,2,'sloped'),missingPitch);
 const rows=measureRoof('roof',measured).rows.filter(row=>row.code==='roof.insulation.sloped');
 assert.ok(rows.some(row=>row.status==='unquantified'));
 const known=groupSurfaces(measured,spec.groupId).filter(e=>e.pitchRise===8);
 near(rows.reduce((sum,row)=>sum+(row.status==='measured'?row.quantity:0),0),
  known.reduce((sum,e)=>sum+projectedArea(e.polygon)*Math.hypot(1,8/12),0));
 assert.ok(known.length>0);

 // A concave source face must be partitioned before clipping. Each sloped piece
 // remains spatially within that face, including near the recessed corner.
 const concavePlane={...plane('concave-thermal',derB_L.map(([x,y])=>({x,y}))),roofGroupId:'concave-thermal-source'};
 const concaveSource:RoofEntity[]=[concavePlane,...concavePlane.polygon.map((start,i):RoofEntity=>({
  ...base('concave-thermal-edge-'+i),kind:'roofEdge',roofGroupId:concavePlane.roofGroupId,
  edgeType:'eave',start,end:concavePlane.polygon[(i+1)%concavePlane.polygon.length],planeIds:[concavePlane.id],
 }))];
 const concaveSpec=derCThermalSpec(concaveSource,2,'sloped');
 const concave=apply(concaveSpec,concaveSource);
 near(value(concave,'roof.insulation.sloped'),736*Math.sqrt(1.25));
 assert.ok(groupSurfaces(concave,concaveSpec.groupId).every(p=>roofPolygonContained(p.polygon,concavePlane.polygon)));
});

test('DER-C08–09 V2 persistence, stable regions and source dependencies coexist with DER-B overhang edits',()=>{
 const source=generatedDerB(derB_L,'excluded');
 const thermal=derCThermalSpec(source,2);
 const soffit=derBSpec(source,3);
 let seq=0;
 const allocate=()=> 'der-c-identity-'+ ++seq;
 const original=replaceDerivedRoofGroup(source,thermal,allocate);
 const originalPieces=groupSurfaces(original,thermal.groupId);
 const physical=applySoffitDerivation(original,soffit,allocate);
 assert.equal(groupSurfaces(physical,soffit.groupId).length,0);
 const included=physical.map(e=>e.kind==='roofEdge'&&soffit.edgeIds.includes(e.id)?
  {...e,applicability:{...e.applicability,soffit:'included' as const}}:e);
 const finished=applySoffitDerivation(included,soffit,allocate);
 near(value(finished,'roof.soffit.area'),384);
 const excluded=finished.map(e=>e.kind==='roofEdge'&&soffit.edgeIds.includes(e.id)?
  {...e,applicability:{...e.applicability,soffit:'excluded' as const}}:e);
 const adjusted=reconcileDerivedSoffit(finished,excluded,false,allocate).next!;
 for(const entities of [physical,finished,adjusted,removeDerivedRoofGroup(finished,soffit.groupId)]){
  assert.deepEqual(groupSurfaces(entities,thermal.groupId),originalPieces);
  near(value(entities,'roof.insulation.horizontal'),736);
 }
 const modified={...thermal,edgeInsets:thermal.edgeInsets.map(entry=>{
  const edge=source.find(e=>e.id===entry.edgeId);
  return edge?.kind==='roofEdge'&&edge.start.x===0&&edge.end.x===0?{...entry,depthFt:3}:entry;
 })};
 const revised=replaceDerivedRoofGroup(finished,modified,allocate);
 const revisedPieces=groupSurfaces(revised,thermal.groupId);
 assert.ok(revisedPieces.some(e=>originalPieces.some(p=>p.id===e.id)));
 assert.ok(revisedPieces.some(e=>!originalPieces.some(p=>p.id===e.id)));
 assert.deepEqual(groupSurfaces(revised,soffit.groupId),groupSurfaces(finished,soffit.groupId));
 assert.deepEqual(removeDerivedRoofGroup(revised,thermal.groupId).filter(e=>e.kind==='roofEdge'),finished.filter(e=>e.kind==='roofEdge'));

 const doc=addWorkspace(createProjectDocument(createBlankProject(),'floor'),'roof','Roof','roof');
 const saved=serializeProjectDocument(replaceSpecialistEntities(doc,'roof',revised));
 const reopened=deserializeProjectDocument(saved);
 assert.equal(reopened.schemaVersion,3);
 assert.deepEqual(reopened.workspaces[1].measurements,JSON.parse(JSON.stringify(revised)));
 const specOf=revisedPieces[0].derivation;
 assert.equal(specOf?.purpose,'insulation');
 assert.equal(specOf?.version,2);
 const repeated=replaceDerivedRoofGroup([...revised].reverse(),{
  ...modified,planeIds:[...modified.planeIds].reverse(),edgeIds:[...modified.edgeIds].reverse(),edgeInsets:[...modified.edgeInsets].reverse(),
 },()=>assert.fail('Reordering authoritative references must retain physical piece identities'));
 assert.deepEqual(groupSurfaces(repeated,thermal.groupId).map(e=>e.id),revisedPieces.map(e=>e.id));
 const shape=thermalDerivationFootprint(source,thermal);
 assert.equal(projectedArea(shape.inner),736);
 const corrupt=(entities:RoofEntity[])=>replaceSpecialistEntities(doc,'roof',entities);
 assert.throws(()=>corrupt(revised.filter(e=>e.id!==thermal.edgeIds[0])),/missing derivation source reference/);
 assert.throws(()=>corrupt(revised.map(e=>e.id===revisedPieces[0].id&&e.kind==='roofSurface'&&e.derivation?.version===2&&e.derivation.purpose==='insulation'
  ?{...e,derivation:{...e.derivation,boundaryConfirmed:false}}:e)),/invalid orthogonal thermal derivation/);
 assert.throws(()=>corrupt(revised.map(e=>e.id===revisedPieces[0].id&&e.kind==='roofSurface'&&e.derivation?.version===2&&e.derivation.purpose==='insulation'
  ?{...e,derivation:{...e.derivation,edgeInsets:[...e.derivation.edgeInsets.slice(1),e.derivation.edgeInsets[1]]}}:e)),/invalid orthogonal derivation edge dimensions/);
 assert.throws(()=>corrupt(revised.map(e=>e.id===revisedPieces[0].id&&e.kind==='roofSurface'
  ?{...e,polygon:e.polygon.map(p=>({x:p.x+100,y:p.y}))}:e)),/Stale derived roof surface/);
 const deletion=planRoofDeletion(revised,[thermal.edgeIds[0]]);
 assert.ok(revisedPieces.every(p=>deletion.dependentIds.includes(p.id)));
});

for(const purpose of ['soffit','insulation'] as const){
 test('DER-C-F01 validates historical V1 '+purpose+' corner confirmation at project reopen',()=>{
  const source=sourceRoof();
  const doc=addWorkspace(createProjectDocument(createBlankProject(),'floor'),'roof','Roof','roof');
  const {surfaces}=derivedFixture(source,purpose);
  const valid=[...source,...surfaces];
  const saved=JSON.parse(serializeProjectDocument(replaceSpecialistEntities(doc,'roof',valid)));
  const setCorners=(cornersConfirmed:unknown)=>{
   saved.workspaces[1].measurements=[...source,...surfaces.map(surface=>({
    ...surface,derivation:{...surface.derivation,cornersConfirmed},
   }))];
   return JSON.stringify(saved);
  };
  for(const cornersConfirmed of [true,false]){
   const json=setCorners(cornersConfirmed);
   assert.deepEqual(deserializeProjectDocument(json).workspaces[1].measurements,JSON.parse(json).workspaces[1].measurements);
  }
  for(const cornersConfirmed of [undefined,'true',null,1]){
   assert.throws(()=>deserializeProjectDocument(setCorners(cornersConfirmed)),/invalid derivation corner confirmation/,
    purpose+' should reject cornersConfirmed='+String(cornersConfirmed));
  }
 });
}

test('DER-C-F01 keeps V2 soffit corner confirmation separate from V2 thermal metadata',()=>{
 const source=generatedDerB(derB_L);
 const doc=addWorkspace(createProjectDocument(createBlankProject(),'floor'),'roof','Roof','roof');
 let count=0;
 const allocate=()=> 'der-c-f01-'+ ++count;
 const soffit=applySoffitDerivation(source,derBSpec(source,2),allocate);
 const combined=replaceDerivedRoofGroup(soffit,derCThermalSpec(soffit,2),allocate);
 const saved=JSON.parse(serializeProjectDocument(replaceSpecialistEntities(doc,'roof',combined)));
 const reopened=deserializeProjectDocument(JSON.stringify(saved));
 assert.equal(reopened.schemaVersion,3);
 const thermal=reopened.workspaces[1].measurements.filter(e=>e.kind==='roofSurface'&&e.derivation?.purpose==='insulation');
 assert.ok(thermal.length>0);
 assert.ok(thermal.every(e=>e.kind==='roofSurface'&&e.derivation?.version===2&&!('cornersConfirmed' in e.derivation)));
 for(const [purpose,cornersConfirmed,diagnostic] of [
  ['soffit',undefined,/invalid orthogonal soffit derivation/],
  ['soffit','false',/invalid orthogonal soffit derivation/],
  ['insulation',false,/invalid orthogonal thermal derivation/],
 ] as const){
  saved.workspaces[1].measurements=combined.map(e=>e.kind==='roofSurface'&&e.derivation?.purpose===purpose?
   {...e,derivation:{...e.derivation,cornersConfirmed}}:e);
  assert.throws(()=>deserializeProjectDocument(JSON.stringify(saved)),diagnostic);
 }
});

import {roofConstructionScope} from '../src/engine/measurements/roofSelection';
import {canCoordinateRoofSoffit,roofConstructionAssignments,roofResidentialDraft} from '../src/engine/measurements/roofConstructionProposal';

test('DER-F scopes complete assemblies, partial planes and shared edges by persistent identity',()=>{
 let n=0;
 const config:RoofConfig={type:'hip',pitch:6,direction:90,ridge:'horizontal'};
 const first=generateRectangularRoof({x:0,y:0},{x:40,y:30},config,()=> 'scope-'+ ++n);
 const other=generateRectangularRoof({x:60,y:0},{x:100,y:30},config,()=> 'scope-'+ ++n);
 const all=[...first,...other];
 const planes=first.filter(e=>e.kind==='roofPlane');
 const shared=first.find(e=>e.kind==='roofEdge'&&e.planeIds.length===2);
 assert.ok(shared?.kind==='roofEdge');
 const complete=roofConstructionScope(all,first.map(e=>e.id));
 assert.equal(complete?.kind,'assembly');
 assert.deepEqual(complete?.edges,first.filter(e=>e.kind==='roofEdge'));
 assert.equal(roofConstructionScope(all,[]) ,null);
 assert.equal(roofConstructionScope(all,[shared.id]),null);
 assert.equal(roofConstructionScope(all,[planes[0].id,other[0].id]),null);
 const partial=roofConstructionScope(all,shared.planeIds.slice(0,1));
 assert.equal(partial?.kind,'planes');
 assert.ok(partial?.edges.length);
 assert.ok(partial.edges.every(edge=>edge.planeIds.length===1));
 assert.ok(roofConstructionScope(all,shared.planeIds)?.edges.includes(shared));
 const unrelated=roofConstructionAssignments(all,complete!,'eave',{fascia:'included',soffit:'included'},true,[]);
 assert.deepEqual(unrelated.proposed.slice(first.length),other);
 assert.equal(canCoordinateRoofSoffit(all,complete!,unrelated.proposed),true);
 assert.equal(canCoordinateRoofSoffit(all,partial!,unrelated.proposed),false);
});

test('DER-F standard exclusions are per-system and confirmed changes require deliberate review',()=>{
 const baseline=generatedDerB(derB_L,'unspecified');
 const exception=baseline.find(edge=>edge.kind==='roofEdge'&&edge.edgeType==='hip')!;
 const all=baseline.map(edge=>edge.kind==='roofEdge'&&edge.id===exception.id?
  {...edge,applicability:{fascia:'included' as const}}:edge);
 const scope=roofConstructionScope(all,all.map(edge=>edge.id));
 assert.ok(scope?.kind==='assembly');
 const preview=roofConstructionAssignments(all,scope,'eave',{fascia:'included',gutter:'included'},true,[]);
 assert.equal(preview.proposed.find(edge=>edge.id===exception.id)?.kind,'roofEdge');
 for(const edge of preview.proposed)if(edge.kind==='roofEdge'){
  if(['hip','ridge','valley'].includes(edge.edgeType)){
   assert.equal(edge.applicability?.gutter,'excluded');
   assert.equal(edge.applicability?.fascia??'unspecified',edge.id===exception.id?'included':'unspecified');
  }
  assert.notEqual(edge.applicability?.soffit,'excluded');
 }
 assert.equal(preview.conflicts.length,0);
 const deliberate=roofConstructionAssignments(all,scope,'eave',{gutter:'included'},true,['fascia']);
 assert.deepEqual(deliberate.conflicts.map(({edge,system,previous})=>[edge.id,system,previous]),
  [[exception.id,'fascia','included']]);
 const partial=roofConstructionScope(all,[scope.planeIds[0]]);
 assert.ok(partial);
 assert.equal(roofConstructionAssignments(all,partial,'eave',{gutter:'included'},true,[]).standardExclusions.length,0);
});

test('DER-F-R2 complete structural selection tolerates only verified associated construction',()=>{
 const structure=sourceRoof();
 const plane=structure.find(e=>e.kind==='roofPlane')!;
 const soffit=derivedFixture(structure,'soffit').surfaces;
 const thermal=derivedFixture(structure,'insulation','sloped').surfaces;
 const opening:RoofEntity={...base('r2-opening'),kind:'roofOpening',planeId:plane.id,polygon:rect(18,3,4,2),deduction:'included'};
 const other=planeAt('r2-unrelated');
 const manual:RoofEntity={...base('r2-manual'),kind:'roofSurface',purpose:'soffit',polygon:rect(60,0,10,2),surfaceBasis:'horizontal',pitchRise:0};
 const external:RoofEntity={...soffit[0],id:'r2-mixed-derivation',derivation:{
  ...soffit[0].derivation!,planeIds:[...soffit[0].derivation!.planeIds,other.id],
 }};
 const externalEdge:RoofEntity={...soffit[0],id:'r2-mixed-edge',derivation:{
  ...soffit[0].derivation!,edgeIds:[...soffit[0].derivation!.edgeIds,'outside-edge'],
 }};
 const associated=[...structure,opening,...soffit,...thermal];
 const all=[...associated,other,manual,external,externalEdge];
 const original=associated.map(e=>e.id);
 const scope=roofConstructionScope(all,original);
 assert.equal(scope?.kind,'assembly');
 assert.deepEqual(scope?.edges,structure.filter(e=>e.kind==='roofEdge'));
 assert.deepEqual(original,associated.map(e=>e.id));
 for(const unrelated of [other,manual,external,externalEdge]){
  assert.equal(roofConstructionScope(all,[...original,unrelated.id]),null);
 }
 assert.equal(roofConstructionScope(all,[plane.id,opening.id,soffit[0].id]),null);
 const deletion=planRoofDeletion(associated,original);
 assert.deepEqual(deletion.selectedIds,original);
 assert.equal(deletion.remaining.length,0);

 function planeAt(id:string){return {...plane,id,roofGroupId:'r2-other-assembly',polygon:rect(60,0,10,20)};}
});

test('DER-F-R2 residential eligibility proposes only independently untouched systems on supported hip boundaries',()=>{
 let n=0;
 const hip=generateRectangularRoof({x:0,y:0},{x:40,y:30},{type:'hip',pitch:6,direction:90,ridge:'horizontal'},()=> 'r2-default-'+ ++n);
 const scope=roofConstructionScope(hip,hip.map(e=>e.id));
 assert.ok(scope);
 assert.deepEqual(roofResidentialDraft(hip,scope),{fascia:'included',gutter:'included',soffit:'included'});
 const committed=hip.map(e=>e.kind==='roofEdge'&&e.edgeType==='eave'?
  {...e,applicability:{...e.applicability,fascia:'excluded' as const},physicalOverhang:{version:1 as const,depthFt:0}}:e);
 const committedScope=roofConstructionScope(committed,committed.map(e=>e.id));
 assert.ok(committedScope);
 assert.deepEqual(roofResidentialDraft(committed,committedScope),{gutter:'included'});
 assert.ok(committedScope.edges.some(edge=>edge.physicalOverhang?.depthFt===0));
 for(const type of ['gable','shed','flat'] as const){
  const unsupported=generateRectangularRoof({x:0,y:0},{x:40,y:30},{type,pitch:6,direction:90,ridge:'horizontal'},()=> 'r2-unsupported-'+ ++n);
  const unsupportedScope=roofConstructionScope(unsupported,unsupported.map(e=>e.id));
  assert.ok(unsupportedScope);
  assert.deepEqual(roofResidentialDraft(unsupported,unsupportedScope),{});
 }
 const unknown=hip.map(e=>e.kind==='roofEdge'&&e.edgeType==='eave'?{...e,edgeType:'unclassified' as const}:e);
 const unknownScope=roofConstructionScope(unknown,unknown.map(e=>e.id));
 assert.ok(unknownScope);
 assert.deepEqual(roofResidentialDraft(unknown,unknownScope),{});
});

test('CAD-EDIT-R1: Roof rigid translation expands assemblies, shifts derived thermal exclusions with fractional offsets, slides solo openings, and scopes Edit vertex',()=>{
 // 1. Orthogonal L-shape Roof Assembly with BOTH derived v2 soffit AND derived v2 thermal insulation (with world-space exclusions)
 const lSource=generatedDerB(derB_L,'included');
 const soffitSpec=derBSpec(lSource,2);
 let alloc=0;
 const withSoffit=applySoffitDerivation(lSource,soffitSpec,()=>'cad-r1-sof-'+ ++alloc);
 const lPlaneIds=ids(withSoffit);
 const lSoffitSrc=soffitDerivationSource(withSoffit,lPlaneIds);
 assert.equal(lSoffitSrc.version,2);
 if(lSoffitSrc.version!==2)throw Error('Expected v2 orthogonal roof source');
 const thermalSpec={
  version:2 as const,
  groupId:'cad-r1-thermal-group',
  planeIds:lPlaneIds,
  edgeIds:lSoffitSrc.segments.map(s=>s.edgeId),
  edgeInsets:lSoffitSrc.segments.map(s=>({edgeId:s.edgeId,depthFt:2})),
  purpose:'insulation' as const,
  basis:'horizontal' as const,
  boundaryConfirmed:true,
  material:'blown fiberglass',
  thicknessFt:1,
  exclusions:[{xmin:4,ymin:4,xmax:10,ymax:10}],
 };
 const fullOrthogonal=replaceDerivedRoofGroup(withSoffit,thermalSpec,()=>'cad-r1-ins-'+ ++alloc);
 const beforeOrthQty=measureRoof('roof',fullOrthogonal).rows;

 // Dragging a single plane of the generated L-assembly expands to all planes, edges, derived soffit & derived thermal surfaces
 const onePlane=fullOrthogonal.find(e=>e.kind==='roofPlane')!;
 const dx=3.375,dy=-2.625; // Non-integer fractional offset to verify floating-point stability in validateDerivedRoofSurfaces
 const movedOrth=translateRoofEntities(fullOrthogonal,[onePlane.id],dx,dy);
 assert.equal(movedOrth.ok,true);
 if(movedOrth.ok){
  assert.equal(movedOrth.movedIds.size,fullOrthogonal.length);
  assert.equal(movedOrth.selectionIds.length,lSource.length);
  const movedThermal=movedOrth.entities.find(e=>e.kind==='roofSurface'&&e.purpose==='insulation'&&e.derivation?.version===2)!;
  assert.ok(movedThermal.kind==='roofSurface'&&movedThermal.derivation&&'exclusions' in movedThermal.derivation);
  near(movedThermal.derivation.exclusions[0].xmin,4+dx);
  near(movedThermal.derivation.exclusions[0].ymin,4+dy);
  near(movedThermal.derivation.exclusions[0].xmax,10+dx);
  near(movedThermal.derivation.exclusions[0].ymax,10+dy);
  const afterOrthQty=measureRoof('roof',movedOrth.entities).rows;
  assert.equal(afterOrthQty.length,beforeOrthQty.length);
  for(let i=0;i<beforeOrthQty.length;i++){
   const bRow=beforeOrthQty[i],aRow=afterOrthQty[i];
   assert.equal(aRow.code,bRow.code);
   assert.equal(aRow.status,bRow.status);
   if(bRow.status==='measured'&&aRow.status==='measured'){
    near(aRow.quantity,bRow.quantity);
   }
  }
 }

 // 2. Standalone manual plane + child opening + standalone manual surface + solo opening contained slide
 const manualPlane=plane('manual-p1',rect(0,0,20,12),6,90);
 const otherPlane=plane('manual-p2',rect(30,0,20,12),6,90);
 const opening:RoofEntity={...base('manual-open'),kind:'roofOpening',planeId:manualPlane.id,polygon:rect(2,2,4,3),deduction:'included'};
 const manualSurface:RoofEntity={...base('manual-surf'),kind:'roofSurface',purpose:'soffit',polygon:rect(0,15,10,2),surfaceBasis:'horizontal',pitchRise:0};
 const scene=[manualPlane,otherPlane,opening,manualSurface];

 // Solo opening drag stays contained inside parent plane; moving out of bounds fails cleanly
 const goodSlide=translateRoofEntities(scene,[opening.id],3,2);
 assert.equal(goodSlide.ok,true);
 if(goodSlide.ok){
  assert.deepEqual([...goodSlide.movedIds],[opening.id]);
  assert.deepEqual(goodSlide.selectionIds,[opening.id]);
 }
 const badSlide=translateRoofEntities(scene,[opening.id],25,0);
 assert.equal(badSlide.ok,false);

 // Dragging standalone manual plane carries its child opening, preserves single-plane selection ID, and blocks overlap with otherPlane
 const planeMove=translateRoofEntities(scene,[manualPlane.id],4,5);
 assert.equal(planeMove.ok,true);
 if(planeMove.ok){
  assert.ok(planeMove.movedIds.has(manualPlane.id));
  assert.ok(planeMove.movedIds.has(opening.id));
  assert.deepEqual(planeMove.selectionIds,[manualPlane.id]);
  const afterCov=measureRoof('roof',planeMove.entities).rows.find(r=>r.elementId===manualPlane.id&&r.code==='roof.covering');
  const beforeCov=measureRoof('roof',scene).rows.find(r=>r.elementId===manualPlane.id&&r.code==='roof.covering');
  assert.ok(afterCov?.status==='measured'&&beforeCov?.status==='measured');
  if(afterCov?.status==='measured'&&beforeCov?.status==='measured'){
   near(afterCov.quantity,beforeCov.quantity);
  }
 }
 const overlapMove=translateRoofEntities(scene,[manualPlane.id],25,0);
 assert.equal(overlapMove.ok,false);

 // 3. Edit vertex scoping (`isRoofVertexEditable`)
 assert.equal(isRoofVertexEditable(manualPlane),true);
 assert.equal(isRoofVertexEditable(manualSurface),true);
 assert.equal(isRoofVertexEditable(opening),true);
 assert.equal(isRoofVertexEditable(onePlane),false);
 const derivedSoffit=fullOrthogonal.find(e=>e.kind==='roofSurface'&&Boolean(e.derivation))!;
 const asmEdge=fullOrthogonal.find(e=>e.kind==='roofEdge')!;
 assert.equal(isRoofVertexEditable(derivedSoffit),false);
 assert.equal(isRoofVertexEditable(asmEdge),false);

 // resolveRoofMovingIds preserves manual surface individually
 const surfRes=resolveRoofMovingIds(scene,[manualSurface.id]);
 assert.deepEqual([...surfRes.movedIds],[manualSurface.id]);
 assert.deepEqual(surfRes.selectionIds,[manualSurface.id]);
});
