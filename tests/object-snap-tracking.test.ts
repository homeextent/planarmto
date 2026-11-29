import assert from 'node:assert/strict';
import test from 'node:test';
import {ObjectSnapTracking, TRACKING_DWELL_MS} from '../src/engine/objectSnapTracking';

const a = {id:'a', point:{x:10,y:20}};
const b = {id:'b', point:{x:30,y:40}};
const references = [a,b];

function acquire() {
  const tracking = new ObjectSnapTracking();
  tracking.hover(a.point,10,references,0);
  tracking.hover(a.point,10,references,TRACKING_DWELL_MS);
  return tracking;
}

test('dwell acquires only a continuously hovered endpoint within 15 screen pixels', () => {
  const tracking = new ObjectSnapTracking();
  assert.equal(tracking.hover({x:11.6,y:20},10,references,0),null);
  assert.equal(tracking.hover({x:11.5,y:20},10,references,10),250);
  assert.equal(tracking.hover(a.point,10,references,259),1);
  assert.equal(tracking.acquired,null);
  tracking.hover({x:15,y:25},10,references,260);
  assert.equal(tracking.hover(a.point,10,references,261),250);
  tracking.hover(a.point,10,references,511);
  assert.equal(tracking.acquired,a);
});

test('a second endpoint replaces the single acquired reference after its own dwell', () => {
  const tracking = acquire();
  assert.equal(tracking.hover(b.point,10,references,300),250);
  assert.equal(tracking.acquired,a);
  tracking.hover(b.point,10,references,550);
  assert.equal(tracking.acquired,b);
});

test('guides project horizontally and vertically and constrain only the allowed ordinate', () => {
  const tracking = acquire();
  assert.deepEqual(tracking.project({x:11,y:50},10),{axis:'x', reference:a, point:{x:10,y:50}});
  assert.deepEqual(tracking.project({x:50,y:21},10),{axis:'y', reference:a, point:{x:50,y:20}});
  assert.deepEqual(tracking.project({x:11,y:50},10,{axis:'x',start:{x:2,y:49}})?.point,{x:10,y:49});
  assert.equal(tracking.project({x:11,y:50},10,{axis:'y',start:{x:2,y:49}}),null);
  assert.equal(tracking.project({x:11,y:50},10,{axis:'x',start:{x:10,y:49}}),null);
});

test('guide capture and release use independent 12 and 18 screen-pixel thresholds', () => {
  const tracking = acquire();
  const pixels = (offset:number) => tracking.project({x:offset,y:50},2);
  assert.equal(pixels(16.5),null);
  assert.equal(pixels(16)?.axis,'x');
  assert.equal(pixels(19)?.axis,'x');
  assert.equal(pixels(19.5),null);
  assert.equal(pixels(18),null);
  assert.equal(tracking.project({x:13,y:50},4)?.axis,'x');
});

test('override suspends the acquired guide and cancels pending dwell until restored', () => {
  const tracking = acquire();
  tracking.hover(b.point,10,references,300);
  assert.equal(tracking.setOverride(true),true);
  assert.equal(tracking.setOverride(true),false);
  assert.equal(tracking.acquired,null);
  assert.equal(tracking.project({x:11,y:50},10),null);
  assert.equal(tracking.hover(b.point,10,references,600),null);
  tracking.setOverride(false);
  assert.equal(tracking.acquired,a);
  assert.equal(tracking.hover(b.point,10,references,601),250);
});

test('changed or unavailable references and context resets discard transient state', () => {
  const tracking = acquire();
  tracking.retainEligible([{...a},b]);
  assert.equal(tracking.acquired,a);
  tracking.retainEligible([{...a,point:{x:11,y:20}},b]);
  assert.equal(tracking.acquired,null);
  tracking.hover(b.point,10,references,300);
  tracking.retainEligible([a]);
  assert.equal(tracking.hover(b.point,10,references,551),250);
  tracking.setOverride(true);
  tracking.reset();
  assert.equal(tracking.overridden,false);
  assert.equal(tracking.acquired,null);
  assert.equal(tracking.hover(b.point,10,references,552),250);
});
