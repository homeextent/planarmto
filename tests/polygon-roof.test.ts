import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateVerifiedPolygonRoof, verifyPolygonRoof, type VerifiedPolygonRoof } from '../src/engine/measurements/polygonRoof';
import { solve, type Point } from '../src/engine/measurements/polygonRoof/solver';

type Fixture = {
  id: string; ring: Point[]; pitch: number; nodes: [number, number, number][];
  faces: { cycle: number[] }[]; elevations?: number[]; projected: number; gross: number;
  edges: { a: number; b: number; kind: string; owners: number[]; length: number }[];
  expectedRejection?: string;
};
const readFixture = <T,>(filename: string): T =>
  JSON.parse(readFileSync(new URL('./fixtures/polygon-roof/' + filename, import.meta.url), 'utf8'));
const p0 = readFixture<Fixture[]>('p0-oracle.json');
const p1 = readFixture<Fixture[]>('p1-oracle.json');
const same = (p: readonly number[], q: readonly number[], tol = 1e-9) =>
  Math.abs(p[0] - q[0]) <= tol && Math.abs(p[1] - q[1]) <= tol;
const near = (a: number, b: number, tolerance = 1e-9) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${a} != ${b}`);
function accepted(ring: Point[], pitch = 6) {
  const result = generateVerifiedPolygonRoof(ring, pitch);
  if ('diagnostic' in result) throw Error(result.diagnostic.message);
  return result.geometry;
}
const area = (r: VerifiedPolygonRoof['localRing']) => Math.abs(r.reduce((sum, [x, y], i) => {
  const [u, v] = r[(i + 1) % r.length];
  return sum + x * v - y * u;
}, 0)) / 2;

for (const fixture of [...p0, ...p1].filter(f => !f.expectedRejection)) {
  test(`polygon Roof frozen oracle ${fixture.id}`, () => {
    const r = accepted(fixture.ring, fixture.pitch);
    const node = (point: readonly number[]) => {
      const indices = fixture.nodes.flatMap((p, i) => same(p, point, fixture.id.startsWith('P1-') ? 1e-9 : 0) ? [i] : []);
      assert.equal(indices.length, 1);
      return indices[0];
    };
    const edgeKey = (a: number, b: number, kind: string, owners: readonly number[]) =>
      [Math.min(a, b), Math.max(a, b), kind, ...owners].join('|');
    const expected = new Map(fixture.edges.map(e => [edgeKey(e.a, e.b, e.kind, e.owners), e]));
    assert.equal(r.edges.length, expected.size);
    for (const edge of r.edges) {
      const k = edgeKey(node(edge.a), node(edge.b), edge.kind, edge.owners);
      const oracle = expected.get(k);
      assert.ok(oracle, k);
      near(edge.length, oracle.length);
      expected.delete(k);
    }
    assert.equal(r.faces.length, fixture.faces.length);
    for (const face of r.faces) {
      const actual = face.cycle.map(node);
      const oracle = fixture.faces[face.source].cycle;
      const i = actual.indexOf(oracle[0]);
      assert.deepEqual([...actual.slice(i), ...actual.slice(0, i)], oracle);
      near(face.firstElevationFt, fixture.nodes[actual[0]][2] * fixture.pitch / 12);
    }
    assert.equal(r.vertices.length, fixture.nodes.length);
    for (const vertex of r.vertices) near(vertex.elevationFt, fixture.nodes[node(vertex.point)][2] * fixture.pitch / 12);
    near(r.faces.reduce((total, face) => total + area(face.cycle), 0), fixture.projected, 1e-8);
    near(area(r.localRing) * Math.hypot(1, fixture.pitch / 12), fixture.gross, 1e-8);
    assert.deepEqual(accepted(fixture.ring, fixture.pitch), r);
  });
}

const rejections = readFixture<{ name: string; ring: Point[]; pitch: number | string; diagnostic: string }[]>('rejections.json');
for (const fixture of [
  ...rejections,
  ...p1.filter(f => f.expectedRejection).map(f => ({ ...f, name: f.id, diagnostic: f.expectedRejection! })),
]) {
  test('polygon Roof deterministic rejection ' + fixture.name, () => {
    const ring = Array.isArray(fixture.ring)
      ? fixture.ring.map(point => point.map(value => typeof value === 'string' ? Number(value) : value) as Point)
      : fixture.ring;
    const expected = { ok: false, diagnostic: { phase: 'generation', message: fixture.diagnostic } };
    assert.deepEqual(generateVerifiedPolygonRoof(ring, Number(fixture.pitch)), expected);
    assert.deepEqual(generateVerifiedPolygonRoof(ring, Number(fixture.pitch)), expected);
  });
}

type Transform = (point: Point) => Point;
const unchanged: Transform = p => p;
const translated = (x: number, y: number): [Transform, Transform] =>
  [([u, v]) => [u + x, v + y], ([u, v]) => [u - x, v - y]];
const rotation: [Transform, Transform] = [([x, y]) => [-y, x], ([x, y]) => [y, -x]];
const mirror: Transform = ([x, y]) => [-x, y];
const scaled = (k: number): [Transform, Transform] => [([x, y]) => [x * k, y * k], ([x, y]) => [x / k, y / k]];
const world = (r: VerifiedPolygonRoof, [x, y]: readonly number[]): Point =>
  [x + r.coordinateOrigin[0], y + r.coordinateOrigin[1]];
const link = (a: Point, b: Point, c: Point, d: Point, tolerance = 1e-9) =>
  same(a, c, tolerance) && same(b, d, tolerance) || same(a, d, tolerance) && same(b, c, tolerance);
function equivalent(base: VerifiedPolygonRoof, transformed: VerifiedPolygonRoof, inverse: Transform, tolerance = 1e-9) {
  const support = (r: VerifiedPolygonRoof, i: number): [Point, Point] =>
    [world(r, r.localRing[i]), world(r, r.localRing[(i + 1) % r.localRing.length])];
  assert.equal(transformed.edges.length, base.edges.length);
  for (const edge of transformed.edges) {
    const a = inverse(world(transformed, edge.a)), b = inverse(world(transformed, edge.b));
    const candidate = base.edges.find(e => e.kind === edge.kind && link(a, b, world(base, e.a), world(base, e.b), tolerance));
    assert.ok(candidate);
    assert.equal(edge.owners.length, candidate.owners.length);
    for (const i of edge.owners) {
      const [u, v] = support(transformed, i).map(inverse);
      assert.ok(candidate.owners.some(j => link(u, v, ...support(base, j), tolerance)));
    }
  }
}
for (const f of p0) {
  const cases: [string, () => Point[], Transform, number][] = [
    ['winding', () => [...f.ring].reverse(), unchanged, 6],
    ['cyclic start', () => [...f.ring.slice(1), f.ring[0]], unchanged, 6],
    ['closing duplicate', () => [...f.ring, f.ring[0]], unchanged, 6],
    ['lower pitch', () => f.ring, unchanged, 3],
    ['upper pitch', () => f.ring, unchanged, 48],
  ];
  const transforms: [string, [Transform, Transform]][] = [
    ['translation', translated(200, -300)], ['large translation', translated(1e6, -1e6)],
    ['rotation', rotation], ['mirror', [mirror, mirror]], ['scale', scaled(1.25)],
  ];
  for (const [label, [map, inverse]] of transforms) cases.push([label, () => f.ring.map(map), inverse, 6]);
  for (const [label, ring, inverse, pitch] of cases) {
    test(`polygon Roof invariance ${f.id} ${label}`, () => equivalent(accepted(f.ring), accepted(ring(), pitch), inverse, 0));
  }
}
for (const f of p1.filter(f => !f.expectedRejection && f.id !== 'P1-F05')) {
  const transforms: [string, [Transform, Transform]][] = [
    ['winding', [unchanged, unchanged]], ['rotation', rotation], ['mirror', [mirror, mirror]],
    ['translation', translated(128, -256)], ['scale', scaled(2)],
  ];
  for (const [label, [map, inverse]] of transforms) {
    test(`polygon Roof fractional invariance ${f.id} ${label}`, () => {
      const ring = f.ring.map(map);
      if (label === 'winding') ring.reverse();
      const base = accepted(f.ring), result = accepted(ring);
      equivalent(base, result, inverse);
      for (const edge of result.edges) {
        const a = inverse(world(result, edge.a)), b = inverse(world(result, edge.b));
        const original = base.edges.find(e => e.kind === edge.kind && link(a, b, world(base, e.a), world(base, e.b)))!;
        near(edge.length / (label === 'scale' ? 2 : 1), original.length);
      }
    });
  }
}

test('polygon Roof exact normalization retains original segment attribution', () => {
  const r = accepted([[0, 0], [20, 0], [40, 0], [40, 30], [0, 30]]);
  assert.deepEqual(r.sources[0].originalSegments, [0, 1]);
  equivalent(accepted(p0[0].ring), r, unchanged);
});
test('polygon Roof split fixture retains surviving component timeline', () => {
  const r = solve(p0[8].ring);
  assert.deepEqual(r.transitions, [{ time: 4, before: 1, after: 2 }, { time: 12, before: 2, after: 1 }, { time: 14, before: 1, after: 0 }]);
});
test('polygon Roof qualified P0 32-vertex stress fixture', () => {
  const ring: Point[] = [[0, 0]];
  for (let i = 0; i < 15; i++) ring.push([120 - 6 * i, i * 12], [120 - 6 * i, (i + 1) * 12]);
  ring.push([0, 180]);
  const r = accepted(ring);
  assert.equal(r.localRing.length, 32);
  near(r.faces.reduce((total, face) => total + area(face.cycle), 0), 14040);
});

const ring = p0[1].ring;
type Raw = ReturnType<typeof solve>;
const mutations: [string, (r: Raw) => void][] = [
  ['missing face', r => r.faces.pop()],
  ['duplicate edge', r => r.edges.push(r.edges[0])],
  ['classification flip', r => { r.edges.find(e => e.kind === 'valley')!.kind = 'hip'; }],
  ['face gap', r => { r.faces[0].cycle[1] = [39, 0]; }],
  ['incorrect face-to-source relationship', r => { r.faces[0].source = 1; }],
  ['mismatched confirmed input perimeter', r => { r.original = [[0, 0], [41, 0], [41, 30], [0, 30]]; }],
  ['inconsistent shared vertex on a face boundary', r => { r.faces[0].cycle[2] = [29, 10]; }],
  ['invalid numeric vertex', r => { r.faces[0].cycle[1] = [Infinity, 0]; }],
];
for (const [label, mutate] of mutations) test('polygon Roof rejects ' + label, () => {
  const candidate = solve(ring);
  mutate(candidate);
  assert.throws(() => verifyPolygonRoof(ring, 6, candidate));
});
const untrustedFields: [string, (r: Raw) => void][] = [
  ['reversed source normal', r => { r.sources[0].normal *= -1; }],
  ['incorrect support coordinate', r => { r.sources[0].coord = 9; }],
  ['incorrect defining axis', r => { r.sources[0].dim = 0; }],
  ['incorrect original segment attribution', r => { r.sources[0].original = [3]; }],
  ['incorrect source identity order', r => { r.sources.reverse(); }],
  ['inconsistent elevation basis', r => { r.vertices[0].elevation = 900; r.vertices[0].time = 900; }],
  ['inconsistent standalone shared vertex record', r => { r.vertices[0].point = [100, 100]; }],
];
for (const [label, mutate] of untrustedFields) test('polygon Roof derives metadata despite ' + label, () => {
  const candidate = solve(ring);
  mutate(candidate);
  assert.deepEqual(verifyPolygonRoof(ring, 6, candidate), accepted(ring));
});
test('polygon Roof verified output is detached, immutable and uses canonical shared point objects', () => {
  const candidate = solve(ring);
  const r = verifyPolygonRoof(ring, 6, candidate);
  candidate.faces[0].cycle[0][0] = 99;
  candidate.sources[0].original[0] = 99;
  assert.deepEqual(r, accepted(ring));
  const seam = r.edges.find(e => e.owners.length === 2)!;
  for (const owner of seam.owners) assert.ok(r.faces[owner].cycle.includes(seam.a));
  assert.ok(r.vertices.some(vertex => vertex.point === seam.a));
  for (const value of [r, r.sources, r.sources[0], r.sources[0].originalSegments, r.faces[0].cycle, seam.a, seam.owners]) {
    assert.ok(Object.isFrozen(value));
  }
});
