import test from 'node:test';
import assert from 'node:assert/strict';
import { commitPolygonRoofAssembly } from '../src/components/roof/roofDirectController';

test('Direct-commit polygon roof avoids existing entity and group identity collisions', () => {
  const lShape = [
    { x: 0, y: 0 },
    { x: 40, y: 0 },
    { x: 40, y: 20 },
    { x: 20, y: 20 },
    { x: 20, y: 40 },
    { x: 0, y: 40 },
  ];
  let seq = 0;
  const first = commitPolygonRoofAssembly('roof', [], lShape, 6, () => `id-${++seq}`);
  assert.equal(first.ok, true);
  if (!first.ok) return;

  // Reusing the same sequence counter for a second non-overlapping roof must skip colliding IDs
  const shifted = lShape.map((p) => ({ x: p.x + 100, y: p.y }));
  let seq2 = 0;
  const second = commitPolygonRoofAssembly('roof', first.nextEntities, shifted, 6, () => `id-${++seq2}`);
  assert.equal(second.ok, true);
  if (!second.ok) return;

  const ids = new Set(second.nextEntities.map((e) => e.id));
  assert.equal(ids.size, second.nextEntities.length);
});
