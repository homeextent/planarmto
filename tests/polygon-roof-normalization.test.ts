import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateVerifiedPolygonRoof as corrected} from '../src/engine/measurements/polygonRoof';
import {normalize,solve,type Point} from '../src/engine/measurements/polygonRoof/solver';
import {realizePolygonRoofVertices} from '../src/engine/measurements/polygonRoof/world';
import {buildPolygonRoofCandidate} from '../src/engine/measurements/polygonRoof/adapter';
import {measureRoof,validateRoofTopology} from '../src/engine/measurements/roofMeasurements';
const fixtures: {positives:{name:string;ring:Point[];pitch:number;faces:number;expected:Record<string,number>}[];capturedL:Point[]}=JSON.parse(readFileSync(new URL('./fixtures/polygon-roof/obs20.json',import.meta.url),'utf8'));
test('C1A preserves the exact OBS-20 local discrepancy',()=>{
 const f=fixtures.positives[0];
 const n=normalize(f.ring,6);
 assert.equal(n.offsets[0].get(10)!-n.grid.encode(10),n.grid.encode(2**-51));
 assert.equal(n.maxRealizationError,2**-51);
});
for(const f of fixtures.positives)test('OBS-20 correction '+f.name,()=>{
 const result=corrected(f.ring,f.pitch);
 if(!result.ok)assert.fail(JSON.stringify(result));
 const g=result.geometry;
 const n=solve(f.ring,f.pitch);
 assert.equal(n.maxRealizationError>0,f.name!=='well-separated off-grid L');
 assert.deepEqual(g.confirmedPerimeter,f.ring);
 assert.equal(g.relativeEaveElevationFt,0);
 assert.equal(g.faces.length,f.faces);
 const canonical=new Set(g.vertices.map(v=>v.point));
 assert.ok(g.faces.every(face=>face.cycle.every(point=>canonical.has(point))));
 assert.ok(g.edges.every(edge=>canonical.has(edge.a)&&canonical.has(edge.b)));
 let sequence=0;
 const {entities,ledger}=buildPolygonRoofCandidate(g,{workspaceId:'obs',existingEntities:[],allocateId:()=>String(++sequence)});
 validateRoofTopology([...entities]);
 assert.deepEqual(ledger,measureRoof('obs',[...entities]));
 const eaves=entities.filter(e=>e.kind==='roofEdge'&&e.edgeType==='eave');
 const physicalBoundary=new Set(eaves.flatMap(e=>e.kind==='roofEdge'?[JSON.stringify([e.start.x,e.start.y]),JSON.stringify([e.end.x,e.end.y])]:[]));
 assert.deepEqual(physicalBoundary,new Set(f.ring.map((p:number[])=>JSON.stringify(p))));
 const actual: Record<string,number>={};
 for(const [semantic,expected] of Object.entries(f.expected)){
  const value=ledger.rows.reduce((a,row)=>a+(row.status==='measured'&&row.code===semantic?row.quantity:0),0);
  assert.ok(Math.abs(value-Number(expected))<1e-7,semantic+' '+value+' vs '+expected);
  actual[semantic]=value;
 }
 assert.deepEqual(corrected(f.ring,f.pitch),result);
 console.log('OBS-EVIDENCE '+JSON.stringify({name:f.name,origin:n.origin,
  ring:f.ring,exactLocal:f.ring.map((p:number[])=>p.map((value,i)=>{const v=n.grid.encode(value)-n.grid.encode(n.origin[i]);return {integer:String(v),realized:n.grid.decodeNumber(v)}})),
  latticeUnitFt:n.grid.decodeNumber(1n),maximumInputRealizationErrorFt:n.maxRealizationError,maximumOutputRealizationErrorFt:n.maxVertexRealizationError,
  verified:true,worldBoundary:[...physicalBoundary],authoritativeTopology:true,expected:f.expected,actual}));
});
test('OBS-20C captured L still rejects distinct close events after exact normalization',()=>{
 assert.deepEqual(corrected(fixtures.capturedL,6),{ok:false,diagnostic:{phase:'generation',message:'unresolved near-distinct event times'}});
});

test('OBS-20 distinct exact world supports cannot share one rounded local coordinate',()=>{
 const r:[number,number][]=[[-10,0],[.25,0],[.25+2**-54,0],[2,0],[2,8],[-10,8]];
 assert.deepEqual(corrected(r,6),{ok:false,diagnostic:{phase:'generation',message:'distinct exact supports collide in local coordinates'}});
});
test('OBS-20 inverse support correspondence preserves an original boundary ordinate',()=>{
 const r=fixtures.capturedL;
 const origin:[number,number]=r[0];
 const world:[number,number]=r[2];
 const local:[number,number]=[world[0]-origin[0],world[1]-origin[1]];
 assert.notEqual(origin[1]+local[1],world[1]);
 const point=realizePolygonRoofVertices([local],origin,1e-10,r).get(local);
 assert.deepEqual(point,{x:world[0],y:world[1]});
});

test('C1A preserves explicit local span and origin limits',()=>{
 const rectangle=(x:number,width:number):Point[]=>[[x,0],[x+width,0],[x+width,30],[x,30]];
 assert.equal(normalize(rectangle(1e7,10000),6).maxRealizationError,0);
 for(const ring of [rectangle(1e7+1,40),rectangle(0,10001)]){
  assert.deepEqual(corrected(ring,6),{
   ok:false,diagnostic:{phase:'generation',message:'unsupported coordinate scale'},
  });
 }
});
