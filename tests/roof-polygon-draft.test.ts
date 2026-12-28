import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {parseDimension} from '../src/engine/precisionDrafting';
import {length,compare,text,pointer,ratio,rounded,lattice} from '../src/engine/roofPolygonDimensions';
import {coordinate,realize,reconstruct,reject,verifyReplay,type Draft,type Dimension} from '../src/engine/roofPolygonDraftCore';

function confirm(step:Omit<Dimension,'accepted'>):Dimension{
  return Object.freeze({...step,accepted:Object.freeze(length(step.text,step.mode==='metric'))});
}
function removeLast(d:Draft):Draft|null {
  if(d.closingDimension)return {...d,revision:d.revision+1,closure:undefined,closingDimension:undefined};
  return d.steps.length?{...d,steps:d.steps.slice(0,-1),revision:d.revision+1,closure:undefined}:null;
}
function appendDimension(d:Draft,step:Dimension,intendsClosure=false):Draft {
  const candidate={...d,steps:[...d.steps,step],revision:d.revision+1};
  const {grid,ring}=reconstruct(d);
  const i=coordinate(step.axis),last=ring.at(-1)!;
  const returns=last[1-i]===0n&&compare(grid.exact(last[i]),ratio(-BigInt(step.sign)*step.accepted.n,step.accepted.d))===0n;
  if(!returns){
    if(intendsClosure)reject('The closing dimension does not reach the first corner. Review the length.');
    return candidate;
  }
  if(d.steps.length<3)reject('Add at least four perimeter corners.');
  return {...d,closingDimension:step,revision:d.revision+1};
}
function closeDraft(d:Draft):Draft {
  const r=reconstruct(d),last=r.ring.at(-1)!;
  if(r.ring.length<4)reject('Add at least four perimeter corners.');
  if((last[0]===0n)===(last[1]===0n))reject('The closing segment must be horizontal or vertical. Add or correct a corner.');
  const axis=last[0]===0n?'y':'x';
  if(d.closingDimension&&d.closingDimension.axis!==axis)reject('Review the closing dimension.');
  return {...d,closure:{axis,dimension:d.closingDimension},revision:d.revision+1};
}
const units=JSON.parse(readFileSync(new URL('./fixtures/polygon-roof/c1b-units.json',import.meta.url),'utf8'));
const anchor={id:'a',point:[2.0833333333333335,4.166666666666667] as const};
const blank:Draft={anchor,steps:[],revision:0};
const dimension=(id:string,axis:'x'|'y',sign:1|-1,text:string,mode:Dimension['mode']='imperial')=>
 confirm({id,kind:'dimension',axis,sign,text,mode});
const place=(draft:Draft,...steps:Dimension[])=>steps.reduce((d,s)=>appendDimension(d,s),draft);
for(const [a,b,identity] of units.equal)test('C1B cross-unit cancellation '+a+' = '+b,()=>{
 assert.equal(text(length(a)),identity);
 assert.deepEqual(length(a),length(b));
 const d=place(blank,dimension('b','x',1,a),dimension('c','y',1,'7.5'),dimension('d','x',-1,b));
 const closed=closeDraft(d);
 assert.equal(realize(closed,reconstruct(closed)).local[3][0],0);
});
test('C1B D09 exact compound boundary and existing numeric semantics',()=>{
 const captured=`0' 0.0 108086391056891940/9007199254740995"`;
 assert.equal(parseDimension(captured),0.9999999999999999);
 for(const bad of [captured,`0' 12"`,`0' 11.5 1/2"`])assert.throws(()=>length(bad),/must be less than 12/);
 assert.equal(parseDimension(`0' 12"`),null);
 assert.equal(text(length(`0' 11.5 1/4"`)),'47/48');
 assert.equal(parseDimension(`0' 11.9999999999999999"`),null);
 assert.equal(text(length(`0' 11.9999999999999999"`)),'119999999999999999/120000000000000000');
 assert.equal(text(length('12 in')),'1/1');
 assert.deepEqual(length('12 in'),length('1 ft'));
 assert.equal(parseDimension('3.048 m'),9.999999999999998);
 for(const input of units.malformed)assert.throws(()=>length(input));
});
test('C1B retains final closing evidence without duplicating the first vertex',()=>{
 const d=place(blank,dimension('b','x',1,'10'),dimension('c','y',1,'7.5'),dimension('d','x',-1,'3.048 m'));
 assert.throws(()=>appendDimension(d,dimension('e','y',-1,'7.4'),true),/does not reach/);
 const candidate=appendDimension(d,dimension('e','y',-1,'90 in'),true);
 const closed=closeDraft(candidate);
 assert.equal(closed.closure?.dimension?.text,'90 in');
 assert.equal(realize(closed,reconstruct(closed)).world.length,4);
 assert.equal(removeLast(candidate)?.closingDimension,undefined);
 assert.equal(removeLast(candidate)?.steps.length,3);
});
test('C1B distinct same-world dimensions retain separate exact evidence and revisions',()=>{
 const base={...blank,anchor:{id:'a',point:[1000,0] as const}};
 const make=(x:string,revision:number)=>closeDraft(place({...base,revision},dimension('b','x',1,x),dimension('c','y',1,'7.5'),dimension('d','x',-1,x)));
 const a=make('10',0),b=make('10.000000000000002',1);
 assert.deepEqual(realize(a,reconstruct(a)).world,realize(b,reconstruct(b)).world);
 assert.notEqual(a.revision,b.revision);
 assert.notDeepEqual(a.steps,b.steps);
 assert.throws(()=>closeDraft(place(base,dimension('b','x',1,'10'),dimension('c','y',1,'7.5'),dimension('d','x',-1,'3.049 m'))),/closing segment/);
});
test('C1B independently verifies exact evidence and unavailable pointer alignment',()=>{
 const d=place(blank,dimension('b','x',1,'10'),dimension('c','y',1,'0.5 in'));
 const last=realize(d,reconstruct(d)).world[2];
 const conflict:Draft={...d,steps:[...d.steps,{kind:'pointer',id:'d',axis:'x',point:[anchor.point[0],last[1]]}]};
 assert.throws(()=>reconstruct(conflict),/pointer-axis-conflict/);
 const aligned=closeDraft({...d,steps:[...d.steps,{kind:'alignment',id:'d',axis:'x',along:anchor.point[0],reference:'c'}]});
 assert.deepEqual(realize(aligned,reconstruct(aligned)).world[0],anchor.point);
 const r=reconstruct(aligned);
 const altered={...aligned,steps:[{...d.steps[0],text:'9'} as Dimension,...aligned.steps.slice(1)]};
 assert.throws(()=>verifyReplay(altered,r),/evidence/);
});
test('C1B guards raw and token admission, scale and round-to-even',()=>{
 assert.equal(text(length('1'.padEnd(256))), '1/1');
 assert.throws(()=>length('1'.padEnd(257)),/too long or precise/);
 assert.equal(text(length('0'.repeat(31)+'1')), '1/1');
 assert.throws(()=>length('0'.repeat(32)+'1'),/too long or precise/);
 assert.equal(rounded(pointer(Number.MIN_VALUE)),Number.MIN_VALUE);
 assert.equal(rounded(ratio(2n**53n+1n,2n**53n)),1);
 assert.equal(rounded(ratio(2n**53n+3n,2n**53n)),1+2**-51);
 assert.throws(()=>lattice([ratio(1n,(1n<<16383n)+1n)]),/too long or precise/);
});

test('C1B preserves vertex and world precision rejection and the realized envelope',()=>{
 const make=(x:number,w:string)=>closeDraft(place({...blank,anchor:{id:'a',point:[x,0]}},
  dimension('b','x',1,w),dimension('c','y',1,'7.5'),dimension('d','x',-1,w)));
 for(const [origin,width,message] of [[1e7,'0.0000000001',/world-collision/],[1e7,'10.1',/world-precision/],[10,'0.0001',/short boundary edge/]] as const){
  const d=make(origin,width);
  assert.throws(()=>realize(d,reconstruct(d)),message);
 }
 const tooMany:Draft={...blank,steps:Array.from({length:128},(_,i)=>dimension(String(i),'x',1,'1'))};
 assert.throws(()=>reconstruct(tooMany),/draft-limit/);
});
