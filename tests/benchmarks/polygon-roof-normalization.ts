import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {arch,cpus,platform,release} from 'node:os';
import {performance} from 'node:perf_hooks';
import {normalize,solve,type Point} from '../../src/engine/measurements/polygonRoof/solver';
import {verifyPolygonRoof} from '../../src/engine/measurements/polygonRoof';
import {buildPolygonRoofCandidate} from '../../src/engine/measurements/polygonRoof/adapter';

const fixtures: {
  name:string; ring:Point[]; pitch:number; faces:number; expected:Record<string,number>; expectAudit:boolean;
}[]=JSON.parse(readFileSync(new URL('../fixtures/polygon-roof/c1a-benchmark.json',import.meta.url),'utf8'));

const warmups=10;
const measured=30;
function statistics(samples:number[]) {
  const ordered=[...samples].sort((a,b)=>a-b);
  return {
    median:(ordered[measured/2-1]+ordered[measured/2])/2,
    p95:ordered[Math.ceil(measured*.95)-1],
    max:ordered[measured-1],
  };
}
console.log(JSON.stringify({node:process.version,platform:platform(),release:release(),arch:arch(),cpu:cpus()[0]?.model,warmups,measured,unit:'ms'}));

for(const fixture of fixtures) {
  const {ring,pitch,name}=fixture;
  const normalized=normalize(ring,pitch);
  const audited=normalized.maxRealizationError>0;
  assert.equal(audited,fixture.expectAudit);
  const generation:number[]=[];
  const verification:number[]=[];
  const adaptation:number[]=[];
  const pipeline:number[]=[];
  for(let i=0;i<warmups+measured;i++){
    const start=performance.now();
    const raw=solve(ring,pitch);
    const solved=performance.now();
    const geometry=verifyPolygonRoof(ring,pitch,raw);
    const proved=performance.now();
    let nextId=0;
    const {ledger,entities}=buildPolygonRoofCandidate(geometry,{
      workspaceId:'benchmark',existingEntities:[],allocateId:()=>`bench:${++nextId}`,
    });
    const adapted=performance.now();
    if(i===0){
      assert.equal(geometry.faces.length,fixture.faces);
      const edges=entities.filter(e=>e.kind==='roofEdge'&&e.edgeType==='eave');
      assert.deepEqual(new Set(edges.flatMap(e=>e.kind==='roofEdge'
        ?[JSON.stringify([e.start.x,e.start.y]),JSON.stringify([e.end.x,e.end.y])]:[])),
        new Set(ring.map(p=>JSON.stringify(p))));
      for(const [code,expected] of Object.entries(fixture.expected)){
        const actual=ledger.rows.reduce((total,row)=>total+(row.status==='measured'&&row.code===code?row.quantity:0),0);
        assert.ok(Math.abs(actual-expected)<1e-7,`${name} ${code}: ${actual} vs ${expected}`);
      }
    }
    if(i<warmups)continue;
    generation.push(solved-start);
    verification.push(proved-solved);
    adaptation.push(adapted-proved);
    pipeline.push(adapted-start);
  }
  console.log(JSON.stringify({
    name,vertices:normalized.ring.length,audited,maxInputErrorFt:normalized.maxRealizationError,
    generation:statistics(generation),verification:statistics(verification),adaptation:statistics(adaptation),
    pipeline:statistics(pipeline),samples:{generation,verification,adaptation,pipeline},
  }));
}
