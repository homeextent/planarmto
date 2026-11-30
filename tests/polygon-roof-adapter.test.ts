import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { RoofEntity } from '../src/engine/measurements/measurementTypes';
import { measureRoof, validateRoofTopology } from '../src/engine/measurements/roofMeasurements';
import { rectangularRoof } from '../src/engine/measurements/roofDerivation';
import { generateVerifiedPolygonRoof, type VerifiedPolygonRoof } from '../src/engine/measurements/polygonRoof';
import { buildPolygonRoofCandidate } from '../src/engine/measurements/polygonRoof/adapter';
import { realizePolygonRoofVertices } from '../src/engine/measurements/polygonRoof/world';
import { solve, type Point } from '../src/engine/measurements/polygonRoof/solver';

type Fixture = {
  id: string; ring: Point[]; localRing?: Point[]; pitch: number; expectedRejection?: string;
  nodes: [number, number, number][]; projected: number; gross: number;
  edges: { a: number; b: number; kind: string; owners: number[]; length: number }[];
};
const read = (file: string): Fixture[] => JSON.parse(readFileSync(new URL('./fixtures/polygon-roof/' + file, import.meta.url), 'utf8'));
const p0 = read('p0-oracle.json');
const p1 = read('p1-oracle.json').filter(f => !f.expectedRejection);
const fixtures = [...p0, ...p1];
const ids = (prefix: string) => { let i = 0; return () => prefix + ++i; };
const near = (a: number, b: number, tolerance = 1e-7) => assert.ok(Math.abs(a - b) <= tolerance, `${a} vs ${b}`);
const workspaceId = 'synthetic-roof';
function verified(ring: Point[], pitch = 6) {
  const result = generateVerifiedPolygonRoof(ring, pitch);
  if ('diagnostic' in result) throw Error(result.diagnostic.message);
  return result.geometry;
}
const make = (fixture: Fixture) => buildPolygonRoofCandidate(verified(fixture.ring, fixture.pitch), {
  workspaceId, existingEntities: [], allocateId: ids(fixture.id + ':'),
});
const sum = (ledger: ReturnType<typeof measureRoof>, code: string) =>
  ledger.rows.reduce((total, row) => total + (row.status === 'measured' && row.code === code ? row.quantity : 0), 0);
const pathA = (entities: RoofEntity[]) => {
  validateRoofTopology(entities);
  return measureRoof(workspaceId, entities);
};
for (const f of fixtures) test('I2 authoritative adapter parity ' + f.id, t => {
  const {entities, ledger} = make(f);
  assert.deepEqual(pathA([...entities]), ledger);
  const planes = entities.filter(entity => entity.kind === 'roofPlane');
  const edges = entities.filter(entity => entity.kind === 'roofEdge');
  assert.equal(planes.length, f.ring.length);
  assert.equal(edges.length, f.edges.length);
  assert.equal(new Set(entities.map(e => e.id)).size, entities.length);
  assert.equal(new Set(entities.map(e => 'roofGroupId' in e ? e.roofGroupId : undefined)).size, 1);
  for (const entity of entities) {
    assert.equal(entity.physicalId, entity.id);
    assert.equal(entity.assemblyId, entity.id);
  }
  const local = f.localRing ?? f.ring;
  const origin = [f.ring[0][0] - local[0][0], f.ring[0][1] - local[0][1]];
  const index = (x: number, y: number) => f.nodes.findIndex(n => Math.abs(n[0] + origin[0] - x) <= 1e-8 && Math.abs(n[1] + origin[1] - y) <= 1e-8);
  for (const [i, plane] of planes.entries()) {
    const a = local[i], b = local[(i + 1) % local.length];
    // The outward normal of the counterclockwise fixture boundary is downslope.
    const dx = b[1] - a[1], dy = a[0] - b[0];
    near(plane.slopeDegrees!, (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360);
    assert.equal(plane.pitchRise, f.pitch);
    const first = plane.polygon[0];
    near(plane.elevationFt!, f.nodes[index(first.x, first.y)][2] * f.pitch / 12);
  }
  const roofRows = ledger.rows.filter(row => row.code.startsWith('roof.edge.'));
  assert.equal(roofRows.length, edges.length);
  assert.equal(new Set(roofRows.map(row => row.physicalId)).size, edges.length);
  for (const edge of edges) {
    const p = index(edge.start.x, edge.start.y), q = index(edge.end.x, edge.end.y);
    const expected = f.edges.find(e => e.a === p && e.b === q || e.a === q && e.b === p)!;
    assert.ok(expected);
    assert.equal(edge.edgeType, expected.kind);
    assert.deepEqual(edge.planeIds, expected.owners.map(i => planes[i].id));
    near(sum({ ...ledger, rows: roofRows.filter(row => row.elementId === edge.id) }, 'roof.edge.' + expected.kind), expected.length);
    for (const id of edge.planeIds) {
      const parent = planes.find(plane => plane.id === id)!;
      const angle = parent.slopeDegrees! * Math.PI / 180;
      assert.ok(parent.polygon.includes(edge.start) && parent.polygon.includes(edge.end));
      for (const [point, node] of [[edge.start, p], [edge.end, q]] as const) {
        const [a] = parent.polygon;
        const z = parent.elevationFt! - f.pitch / 12 * ((point.x-a.x)*Math.cos(angle) + (point.y-a.y)*Math.sin(angle));
        near(z, f.nodes[node][2] * f.pitch / 12);
      }
    }
    assert.deepEqual(edge.applicability, {fascia:'unspecified',gutter:'unspecified',soffit:'unspecified'});
  }
  for (const code of ['roof.fascia','roof.gutter','roof.soffit.run']) {
    const rows = ledger.rows.filter(row => row.code === code);
    assert.equal(rows.length, edges.length);
    assert.ok(rows.every(row => row.status === 'unquantified'));
  }
  near(sum(ledger, 'roof.projected'), f.projected);
  near(sum(ledger, 'roof.gross'), f.gross);
  near(sum(ledger, 'roof.covering'), f.gross);
  near(sum(ledger, 'roof.covering') / 100, f.gross / 100);
  const edgeTotals = (['eave', 'hip', 'valley', 'ridge'] as const).map(kind => ({
    kind, expected: f.edges.filter(e => e.kind === kind).reduce((a,e) => a + e.length, 0),
    actual: sum(ledger, 'roof.edge.' + kind),
  }));
  t.diagnostic(JSON.stringify({ fixture:f.id, projected:{expected:f.projected,actual:sum(ledger,'roof.projected')},
    gross:{expected:f.gross,actual:sum(ledger,'roof.gross')}, net:{expected:f.gross,actual:sum(ledger,'roof.covering')}, edgeTotals }));

});

test('I2 runtime provenance rejects raw, copied and cloned geometry before allocation', () => {
  const genuine = verified(p0[0].ring);
  const raw = solve(p0[0].ring);
  raw.sources[0].normal *= -1;
  const allocateId = () => assert.fail('unissued geometry reached allocation');
  for (const fake of [raw, {...genuine}, structuredClone(genuine), {...genuine, sources: [...genuine.sources].reverse()}]) {
    assert.throws(() => buildPolygonRoofCandidate(fake as VerifiedPolygonRoof, {workspaceId, existingEntities:[], allocateId}), /issued verified/);
  }
});
test('I2 coordinate realization detects collisions and non-colliding precision loss', () => {
  assert.throws(() => realizePolygonRoofVertices([[1,0],[1+1e-10,0]], [1e7,0], 1e-10), /collide/);
  assert.throws(() => realizePolygonRoofVertices([[1+4e-10,0]], [1e7,0], 1e-10), /lose required precision/);
});
test('I2 rejects verified geometry whose interior fails precision at a large origin', () => {
  const geometry = verified([[1e7,0],[1e7+40,0],[1e7+40,30.2],[1e7,30.2]]);
  assert.throws(() => buildPolygonRoofCandidate(geometry,{workspaceId,existingEntities:[],allocateId:ids('bad:')}), /lose required precision/);
});
test('I2 retains normalized collinear segments and closure corner coordinates', () => {
  const perimeter: Point[] = [[0,0],[20,0],[40,0],[40,30],[0,30],[0,0]];
  const {entities} = buildPolygonRoofCandidate(verified(perimeter), {workspaceId,existingEntities:[],allocateId:ids('closed:')});
  const edges = entities.filter(e=>e.kind==='roofEdge').filter(e=>e.edgeType==='eave');
  assert.equal(edges.length,4);
  assert.ok(edges.some(e=>e.start.y===0&&e.end.y===0&&Math.abs(e.start.x-e.end.x)===40));
});
test('I2 allocates independent equivalent assemblies and rejects all reserved identity namespaces', () => {
  const base = make(p0[0]);
  const moved = verified(p0[0].ring.map(([x,y])=>[x+100,y]));
  const combined = buildPolygonRoofCandidate(moved,{workspaceId,existingEntities:base.entities,allocateId:ids('next:')});
  const baseIds = new Set(base.entities.map(e=>e.id));
  assert.ok(combined.entities.every(e=>!baseIds.has(e.id)));
  near(sum(combined.ledger,'roof.projected'),2400);
  assert.throws(()=>buildPolygonRoofCandidate(moved,{workspaceId,existingEntities:[],allocateId:()=> 'same'}),/identity allocation/);
  const first = base.entities[0];
  assert.ok(first.kind==='roofPlane');
  const historical = {...first, physicalId:'physical-only', assemblyId:'assembly-only'};
  for(const id of [first.id,'physical-only','assembly-only',first.roofGroupId!.slice('roof-group:'.length)]){
    assert.throws(()=>buildPolygonRoofCandidate(moved,{workspaceId,existingEntities:[historical],allocateId:()=>id}),/identity allocation/);
  }
});
test('I2 combined overlap failure leaves existing candidate unchanged', () => {
  const {entities} = make(p0[0]);
  const snapshot = structuredClone(entities);
  assert.throws(()=>buildPolygonRoofCandidate(verified(p0[0].ring),{workspaceId,existingEntities:entities,allocateId:ids('overlap:')}),/overlap/i);
  assert.deepEqual(entities,snapshot);
  assert.deepEqual(pathA(JSON.parse(JSON.stringify(entities))),pathA([...entities]));
});
for (const f of [p0[1],p1[0]]) test('I2 opening deduction and pending treatment ' + f.id, () => {
  const {entities, ledger: initial} = make(f);
  const plane = entities.find(e=>e.kind==='roofPlane')!;
  const x = f.id.startsWith('P1') ? 15.125 : 15, y = 2;
  const opening: RoofEntity = {kind:'roofOpening',id:'open',physicalId:'open',assemblyId:'open',source:{reference:'Test opening'},
    planeId:plane.id,polygon:[{x,y},{x:x+4,y},{x:x+4,y:y+5},{x,y:y+5}],deduction:'included'};
  const ledger = measureRoof(workspaceId,[...entities,opening]);
  near(sum(ledger,'roof.opening.projected'),20);
  near(sum(ledger,'roof.deduction'),20*Math.hypot(1,.5));
  near(sum(ledger,'roof.covering'),f.gross-20*Math.hypot(1,.5));
  near(sum(ledger,'roof.gross'),f.gross);
  assert.deepEqual(ledger.rows.filter(r=>r.code.startsWith('roof.edge.')),initial.rows.filter(r=>r.code.startsWith('roof.edge.')));
  const pending = measureRoof(workspaceId,[...entities,{...opening,deduction:'unspecified'}]);
  assert.deepEqual(pending.rows.filter(r=>r.code==='roof.covering'&&r.status==='unquantified').map(r=>r.elementId),[plane.id]);
});
test('I2 dependent edge applicability retains physical ownership and polygon derivation limits', () => {
  const {entities} = make(p0[1]);
  const target = entities.find(e=>e.kind==='roofEdge'&&e.edgeType==='eave')!;
  assert.ok(target.kind==='roofEdge');
  const types = [['fascia','roof.fascia'],['gutter','roof.gutter'],['soffit','roof.soffit.run']] as const;
  for (const [key,code] of types) for(const status of ['included','excluded','unspecified'] as const){
    const report = measureRoof(workspaceId,entities.map(e=>e===target?{...target,applicability:{...target.applicability,[key]:status}}:e));
    const rows=report.rows.filter(r=>r.physicalId===target.physicalId&&r.code===code);
    if(status==='excluded')assert.equal(rows.length,0);
    else {assert.equal(rows.length,1);assert.equal(rows[0].status,status==='included'?'measured':'unquantified');}
    assert.equal(report.rows.filter(r=>r.physicalId===target.physicalId&&r.code==='roof.edge.eave').length,1);
  }
  const planes=entities.filter(e=>e.kind==='roofPlane').map(e=>e.id);
  for(const soffit of [true,false]) assert.throws(()=>rectangularRoof([...entities],planes,soffit),/do not fill a rectangle/);
});
test('I2 Path A and Path B reject the same invalid entities', () => {
  const {entities}=make(p0[0]);
  const edge=entities.find(e=>e.kind==='roofEdge')!;
  assert.ok(edge.kind==='roofEdge');
  const shared = entities.find(e=>e.kind==='roofEdge' && e.planeIds.length===2)!;
  assert.ok(shared.kind==='roofEdge');
  const variants: RoofEntity[][] = [
    [...entities,{...edge,id:'duplicate',physicalId:'duplicate',assemblyId:'duplicate'}],
    entities.map(e=>e===edge?{...edge,planeIds:['missing']}:e),
    [...entities,{...entities[0],id:'overlap',physicalId:'overlap',assemblyId:'overlap'}],
    entities.map(e=>e===edge?{...edge,start:{x:edge.start.x+.1,y:edge.start.y+.1}}:e),
    entities.map(e=>e===shared?{...shared,planeIds:shared.planeIds.slice(0,1)}:e),
    entities.map((e,i)=>i===0&&e.kind==='roofPlane'?{...e,slopeDegrees:(e.slopeDegrees!+180)%360}:e),
    entities.map((e,i)=>i===0&&e.kind==='roofPlane'?{...e,elevationFt:e.elevationFt!+1}:e),
  ];
  for(const variant of variants){
    let message='';
    assert.throws(()=>pathA(variant),(e:Error)=>{message=e.message;return true;});
    assert.throws(()=>measureRoof(workspaceId,variant),{message});
  }
});
