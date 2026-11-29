import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {confirm, reconstruct, realize, type Draft, type Step, type World} from '../src/components/roofPolygonDraft';
import {polygonRoofPreviewIsCurrent, type RoofPolygonContext} from '../src/components/roofPolygonSession';
import {generateConfirmedRoof, isVerifiedPolygonRoof, verifyPolygonRoof, getDimensionalSupports, type VerifiedPolygonRoof} from '../src/engine/measurements/polygonRoof';
import {buildPolygonRoofCandidate} from '../src/engine/measurements/polygonRoof/adapter';
import {snapshotConfirmed} from '../src/engine/measurements/polygonRoof/confirmedSnapshot';
import {independent} from '../src/engine/roofPolygonDraftCore';
import {text} from '../src/engine/roofPolygonDimensions';
import {dimensionalInput} from '../src/engine/measurements/polygonRoof/dimensional';
import {solve} from '../src/engine/measurements/polygonRoof/solver';
import {measureRoof} from '../src/engine/measurements/roofMeasurements';

type Recipe = Omit<Draft, 'steps'> & {steps: (Exclude<Step, {kind:'dimension'}> | Omit<Extract<Step, {kind:'dimension'}>, 'accepted'>)[]};
type Fixture = {
  id: string; pitch: number; expect: string; dimensioned?: Recipe; metric?: Recipe; draft?: Recipe; ring?: World[];
  projected?: number; gross?: number; edges?: Record<string, number>; faceCount?: number;
  anchor?: Draft['anchor'];
  steps?: ({id:string;axis:'x'|'y'} & ({sign:1|-1;text:string} | {along:number;reference:string}))[];
  nodes?: World[]; faces?: {cycle:number[]}[];
  edgeOracle?: {a:number; b:number; kind:string; owners:number[]}[];
};
const fixtures = JSON.parse(readFileSync(new URL('./fixtures/polygon-roof/c2a-production.json', import.meta.url), 'utf8')) as Fixture[];
const reference = (id: string) => fixtures.find(fixture => fixture.id === id)!;
const hydrate = (recipe: Recipe): Draft => ({
  ...recipe, steps: recipe.steps.map(step => step.kind === 'dimension' ? confirm(step) : step),
});
const world = (draft: Draft) => realize(draft, reconstruct(draft)).world;
const generate = (ring: readonly World[], pitch: number, draft?: Draft) => {
  const result = generateConfirmedRoof(ring, pitch, draft);
  if ('diagnostic' in result) assert.fail(result.diagnostic.message);
  assert.ok(isVerifiedPolygonRoof(result.geometry));
  return result;
};
const lFixture = reference('Q02');
const lDraft = hydrate(lFixture.dimensioned!);

test('OST tracking preserves exact draft references, independent replay and authoritative quantities', () => {
  const tracking = {kind:'tracking', id:'f', axis:'x', reference:'b'} as const;
  const draft: Draft = {
    anchor:{id:'a', point:[0,0]}, revision:7, closure:{axis:'y'},
    steps:[
      confirm({kind:'dimension', id:'b', axis:'x', sign:1, text:'1 m', mode:'metric'}),
      {kind:'alignment', id:'c', axis:'y', along:4, reference:'b'},
      {kind:'alignment', id:'d', axis:'x', along:8, reference:'c'},
      {kind:'alignment', id:'e', axis:'y', along:8, reference:'d'},
      tracking,
      {kind:'alignment', id:'g', axis:'y', along:12, reference:'f'},
      {kind:'tracking', id:'h', axis:'x', reference:'a'},
    ],
  };
  const snapshot = snapshotConfirmed(draft);
  assert.deepEqual(snapshot.steps[4], tracking);
  assert.notEqual(snapshot.steps[4], tracking);
  assert.ok(Object.isFrozen(snapshot.steps[4]));
  for (const axis of ['x','y'] as const) {
    const candidate: Draft = axis === 'x' ? snapshot : {
      ...snapshot, closure:{axis:'x'},
      steps:snapshot.steps.map(step => ({...step, axis:step.axis === 'x' ? 'y' : 'x'})),
    };
    const {grid,ring} = reconstruct(candidate);
    const along = axis === 'x' ? 0 : 1;
    assert.equal(text(grid.exact(ring[5][along])), '1250/381');
    assert.equal(ring[5][along], ring[1][along]);
    assert.equal(ring[5][1-along], ring[4][1-along]);
    assert.deepEqual(independent(candidate).ring, ring);
  }
  for (const reference of ['missing','f','g']) {
    const invalid = {...draft, steps:draft.steps.map(step => step === tracking ? {...tracking, reference} : step)};
    assert.throws(() => snapshotConfirmed(invalid), /Invalid confirmed draft/);
    assert.throws(() => reconstruct(invalid), /unknown-reference/);
    assert.throws(() => independent(invalid), /invalid-tracking-evidence/);
  }
  const duplicate = {...draft, steps:draft.steps.map(step => step === tracking ? {...tracking, id:'b'} : step)};
  assert.throws(() => snapshotConfirmed(duplicate), /Invalid confirmed draft/);
  assert.throws(() => reconstruct(duplicate), /duplicate-reference/);
  const extraField = {...draft, steps:draft.steps.map(step => step === tracking ? {...tracking, along:2} : step)};
  assert.throws(() => snapshotConfirmed(extraField), /Invalid confirmed draft/);
  const stationary = {...draft, steps:draft.steps.map(step => step === tracking ? {...tracking, reference:'e'} : step)};
  assert.throws(() => reconstruct(stationary), /zero-segment/);
  assert.throws(() => independent(stationary), /invalid-evidence/);
  const exact = generate(world(snapshot), 6, snapshot);
  assert.ok(getDimensionalSupports(exact.geometry));
  const context: RoofPolygonContext = {
    projectId:'p', projectGeneration:0, workspaceId:'roof', entities:[], identities:new Set(), calibration:null,
  };
  const input = {ring:world(snapshot), pitch:6, revision:draft.revision, evidence:draft};
  const preview = {geometry:exact.geometry, evidence:exact.evidence, context, entities:[], revision:draft.revision};
  const differentReference = {...draft, steps:draft.steps.map(step => step === tracking ? {...tracking, reference:'c'} : step)};
  assert.deepEqual(world(differentReference),input.ring);
  assert.ok(polygonRoofPreviewIsCurrent(preview,context,input));
  assert.equal(polygonRoofPreviewIsCurrent(preview,context,{...input,evidence:differentReference}),false);
  const projected = 32 + 8 * (1250 / 381);
  checkLedger(exact.geometry, {id:'OST tracking', pitch:6, expect:'ok', projected, gross:projected * Math.hypot(1, 0.5)});
  const pointer: Draft = {...snapshot, steps:[
    {kind:'pointer', id:'b', axis:'x', point:[1250/381,0]}, ...snapshot.steps.slice(1),
  ]};
  const ring = world(pointer);
  const worldOnly = generate(ring, 6, pointer);
  assert.equal(getDimensionalSupports(worldOnly.geometry), undefined);
  assert.deepEqual(worldOnly.geometry, generate(ring, 6).geometry);
});

function checkLedger(geometry: VerifiedPolygonRoof, fixture: Fixture) {
  let id = 0;
  const {entities, ledger} = buildPolygonRoofCandidate(geometry, {
    workspaceId:'roof', existingEntities:[], allocateId:() => String(++id),
  });
  assert.deepEqual(ledger, measureRoof('roof', [...entities]));
  const value = (code: string) => ledger.rows.reduce((sum, row) =>
    sum + (row.status === 'measured' && row.code === code ? row.quantity : 0), 0);
  const expected = {'roof.projected': fixture.projected!, 'roof.gross': fixture.gross!,
    ...Object.fromEntries(Object.entries(fixture.edges ?? {}).map(([kind, amount]) => ['roof.edge.' + kind, amount]))};
  const actual = Object.fromEntries(Object.keys(expected).map(code => [code, value(code)]));
  for (const [code, quantity] of Object.entries(expected)) assert.ok(Math.abs(actual[code] - quantity) < 1e-7, code);
  if (fixture.faces && fixture.nodes && fixture.edgeOracle) {
    assert.equal(geometry.faces.length, fixture.faceCount);
    const index = ([x,y]: World) => fixture.nodes!.findIndex(([u,v]) => Math.abs(x-u) <= 1e-9 && Math.abs(y-v) <= 1e-9);
    const edgeKey = (a: number, b: number, kind: string, owners: readonly number[]) =>
      [Math.min(a,b), Math.max(a,b), kind, ...owners].join('|');
    assert.deepEqual(new Set(geometry.edges.map(edge => edgeKey(index(edge.a), index(edge.b), edge.kind, edge.owners))),
      new Set(fixture.edgeOracle.map(edge => edgeKey(edge.a, edge.b, edge.kind, edge.owners))));
    for (const face of geometry.faces) {
      const cycle = face.cycle.map(index);
      const expected: number[] = fixture.faces[face.source].cycle;
      const first = cycle.indexOf(expected[0]);
      assert.deepEqual([...cycle.slice(first), ...cycle.slice(0,first)], expected);
    }
  }
  console.log(JSON.stringify({fixture: fixture.id, actual, entities: entities.length, faces:geometry.faces.length}));
  return entities;
}

test('P04/P17 production L retains qualified imperial and metric geometry, topology and authoritative quantities', () => {
  const metric = hydrate(lFixture.metric!);
  const a = generate(world(lDraft), 6, lDraft);
  const b = generate(world(metric), 6, metric);
  assert.deepEqual(a.geometry, b.geometry);
  assert.ok(getDimensionalSupports(a.geometry));
  assert.equal(checkLedger(a.geometry, lFixture).length, 20);
});

test('P05/P06 pointer-only and exact unequal same-world L preserve near-distinct rejection', () => {
  const pointer = hydrate(reference('Q03').draft!);
  const unequal = hydrate(reference('Q04').draft!);
  assert.deepEqual(world(unequal), world(lDraft));
  for (const [fixture, draft] of [[reference('Q03'), pointer], [reference('Q04'), unequal]] as const) {
    assert.deepEqual(generateConfirmedRoof(world(draft), fixture.pitch, draft),
      {ok:false, diagnostic:{phase:'generation', message:fixture.expect}});
  }
});

test('P07/P08 closing-only evidence selects dimensional generation', () => {
  // C2A-Q.2 sealed C02/C03 share these exact pointer records and anchor.
  const a: World = [2.125, 4.375];
  const steps: Step[] = [
    {kind:'pointer', id:'b', axis:'x', point:[12.125,4.375]},
    {kind:'pointer', id:'c', axis:'y', point:[12.125,11.875]},
    {kind:'pointer', id:'d', axis:'x', point:[2.125,11.875]},
  ];
  const pointer: Draft = {anchor:{id:'a',point:a},steps,revision:1,closure:{axis:'y'}};
  const close = confirm({kind:'dimension',id:'e',axis:'y',sign:-1,text:'90 in',mode:'imperial'});
  const closing: Draft = {...pointer,closingDimension:close,closure:{axis:'y',dimension:close}};
  const worldOnly = generate(world(pointer), 6, pointer);
  assert.equal(getDimensionalSupports(worldOnly.geometry), undefined);
  assert.deepEqual(worldOnly.geometry, generate(world(pointer), 6).geometry);
  const dimensional = generate(world(closing), 6, closing);
  assert.ok(getDimensionalSupports(dimensional.geometry));
  const oracle = {...reference('Q05'),edges:{eave:35,hip:22.5,valley:0,ridge:2.5}};
  assert.deepEqual(checkLedger(dimensional.geometry, oracle), checkLedger(worldOnly.geometry, oracle));
});

test('P09 mixed exact input keeps original expressions, alignment attribution and ledger', () => {
  const fixture = reference('Q08-mixed');
  const steps: Step[] = fixture.steps!.map(step => 'text' in step
    ? confirm({...step,kind:'dimension',mode:'imperial'})
    : {...step,kind:'alignment'});
  const closing = confirm({kind:'dimension',id:'c',axis:'y',sign:-1,text:'0.5 in',mode:'imperial'});
  const draft: Draft = {anchor:fixture.anchor!,steps,revision:2,closingDimension:closing,closure:{axis:'y',dimension:closing}};
  const result = generate(world(draft),fixture.pitch,draft);
  assert.deepEqual(result.evidence,draft);
  assert.deepEqual(result.geometry.sources.flatMap(source => source.originalSegments).sort((a,b) => a-b),[0,1,2,3]);
  checkLedger(result.geometry,fixture);
});

test('P11/P12 exact evidence, pitch, revision and workspace participate in existing Preview freshness', () => {
  const ring = world(lDraft);
  const {geometry,evidence} = generate(ring, 6, lDraft);
  const context: RoofPolygonContext = {
    projectId:'p', projectGeneration:0, workspaceId:'roof', entities:[], identities:new Set(), calibration:null,
  };
  const preview = {geometry,evidence,context,entities:[],revision:1};
  const input = {ring,pitch:6,revision:1,evidence:lDraft};
  assert.ok(polygonRoofPreviewIsCurrent(preview,context,input));
  assert.equal(polygonRoofPreviewIsCurrent(preview,context,{...input,evidence:hydrate(reference('Q04').draft!)}), false);
  assert.equal(polygonRoofPreviewIsCurrent(preview,context,{...input,evidence:hydrate(lFixture.metric!)}), false);
  assert.equal(polygonRoofPreviewIsCurrent(preview,context,{...input,pitch:7}), false);
  assert.equal(polygonRoofPreviewIsCurrent(preview,context,{...input,revision:2}), false);
  assert.equal(polygonRoofPreviewIsCurrent(preview,{...context,workspaceId:'other'},input), false);
  assert.equal(polygonRoofPreviewIsCurrent(preview,{...context,projectGeneration:1},input), false);
  assert.equal(polygonRoofPreviewIsCurrent(preview,{...context,calibration:['pdf',0,0,1]},input), false);
});

test('P13 controlled S10 rejection and own-property policy preserve detached evidence', () => {
  const bad = /^Error: Invalid confirmed draft structure\.$/;
  let getterCalls = 0;
  const accessor = Object.defineProperty({...lDraft}, 'steps', {enumerable:true, get(){getterCalls++;return lDraft.steps;}});
  const hidden = Object.defineProperty({...lDraft}, 'unexpected', {value:true});
  const cyclic = {...lDraft, unexpected: {}};
  cyclic.unexpected = cyclic;
  const malformedArray = Object.assign([...lDraft.steps], {[Symbol('extra')]:true});
  const sparse = [...lDraft.steps];
  delete sparse[0];
  const exotic = Object.setPrototypeOf([...lDraft.steps], null);
  for (const value of [accessor, hidden, cyclic, {...lDraft,[Symbol('extra')]:true},
    {...lDraft, steps:[null]}, {...lDraft,steps:malformedArray}, {...lDraft,steps:sparse}, {...lDraft,steps:exotic}]) {
    assert.throws(() => snapshotConfirmed(value), bad);
  }
  assert.deepEqual(generateConfirmedRoof(world(lDraft),6,{...lDraft,steps:[null]} as unknown as Draft),
    {ok:false, diagnostic:{phase:'generation',message:'Invalid confirmed draft structure.'}});
  assert.equal(getterCalls, 0);
  const copy = structuredClone(lDraft);
  const admitted = snapshotConfirmed(copy);
  const first = admitted.steps[0];
  assert.ok(first.kind === 'dimension');
  assert.ok([admitted, admitted.anchor, admitted.anchor.point, admitted.steps, first, first.accepted, admitted.closure].every(Object.isFrozen));
  Object.assign(copy.steps[0], {text:'1'});
  assert.equal(first.text, '20');
});

test('P14 independent source and pitch tamper rejection, private issuance and no copied-object allocation', () => {
  const input = dimensionalInput(lDraft, 6);
  const candidate = solve(input.world, 6, input.normalization);
  const verified = verifyPolygonRoof(input.world, 6, candidate, lDraft);
  assert.ok(isVerifiedPolygonRoof(verified));
  const sources = candidate.sources.map((source, index) => index === 0 ? {...source, original:[]} : source);
  assert.throws(() => verifyPolygonRoof(input.world,6,{...candidate,sources},lDraft), /source or bound mismatch/);
  assert.throws(() => verifyPolygonRoof(input.world,6,{...candidate,pitch:7},lDraft), /does not match the confirmed perimeter and pitch/);
  let allocations = 0;
  assert.throws(() => buildPolygonRoofCandidate({...verified}, {
    workspaceId:'roof',existingEntities:[],allocateId:() => String(++allocations),
  }), /requires an issued verified geometry/);
  assert.equal(allocations,0);
});

for (const fixture of fixtures.filter(fixture => fixture.id === 'Q06' || fixture.id.startsWith('Q07'))) {
  test('P25 production topology and ledger ' + fixture.id, () => {
    const ring = fixture.ring!;
    const steps = ring.slice(1).map((point,index) => {
      const axis = point[0] === ring[index][0] ? 'y' : 'x';
      const ordinate = axis === 'x' ? 0 : 1;
      const distance = point[ordinate] - ring[index][ordinate];
      return confirm({kind:'dimension',id:String(index),axis,sign:distance > 0 ? 1 : -1,text:String(Math.abs(distance)),mode:'imperial'});
    });
    const draft: Draft = {anchor:{id:'a',point:ring[0]},steps,revision:1,closure:{axis:ring.at(-1)![0] === ring[0][0] ? 'y' : 'x'}};
    const result = generate(ring, fixture.pitch, draft);
    assert.ok(getDimensionalSupports(result.geometry));
    checkLedger(result.geometry, fixture);
    checkLedger(generate(ring,fixture.pitch).geometry, fixture);
  });
}
