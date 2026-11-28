import {lattice,length,pointer,rounded,minus,compare,ratio,sum,type Rational} from '../engine/roofPolygonDimensions';
import {normalize} from '../engine/measurements/polygonRoof/solver';

export type Axis='x'|'y';
export type World=readonly [number,number];
export type Exact=[bigint,bigint];
export type Step=Readonly<{id:string;axis:Axis}&(
  |{kind:'pointer';point:World}
  |{kind:'alignment';along:number;reference:string}
  |{kind:'dimension';sign:1|-1;text:string;mode:'imperial'|'metric';accepted:Rational}
)>;
export type Closing=Readonly<{axis:Axis;dimension?:Dimension}>;
export type Dimension=Extract<Step,{kind:'dimension'}>;
export type Draft=Readonly<{
  anchor:{id:string;point:World};
  steps:readonly Step[];revision:number;closingDimension?:Dimension;closure?:Closing;
}>;
export class Rejection extends Error {}
const reject=(code:string):never=>{throw new Rejection(code)};
export const coordinate=(axis:Axis)=>axis==='x'?0:1;
export function confirm(step:Omit<Dimension,'accepted'>):Dimension{
  return Object.freeze({...step,accepted:Object.freeze(length(step.text,step.mode==='metric'))});
}
export function removeLast(d:Draft):Draft|null {
  if(d.closingDimension)return {...d,revision:d.revision+1,closure:undefined,closingDimension:undefined};
  return d.steps.length?{...d,steps:d.steps.slice(0,-1),revision:d.revision+1,closure:undefined}:null;
}
const dimensionSteps=(d:Draft)=>d.closingDimension?[...d.steps,d.closingDimension]:d.steps;
function encoding(d:Draft){
  return lattice([...d.anchor.point.map(pointer),...dimensionSteps(d).flatMap(s=>s.kind==='dimension'
    ?[s.accepted]:s.kind==='pointer'?s.point.map(pointer):[pointer(s.along)])]);
}

export function reconstruct(d:Draft){
  if(d.steps.length>=128)reject('draft-limit');
  const grid=encoding(d);
  const origin=d.anchor.point.map(v=>grid.encode(pointer(v))) as Exact;
  const ring:Exact[]=[[0n,0n]];
  const vertices=new Map([[d.anchor.id,ring[0]]]);
  for(const s of d.steps){
    if(vertices.has(s.id))reject('duplicate-reference');
    const i=coordinate(s.axis),j=1-i;
    const previous=ring.at(-1)!;
    const next=[...previous] as Exact;
    if(s.kind==='dimension'){
      next[i]=sum(next[i],BigInt(s.sign)*grid.encode(s.accepted));
    }else if(s.kind==='pointer'){
      next[i]=sum(grid.encode(pointer(s.point[i])),-origin[i]);
      if(sum(grid.encode(pointer(s.point[j])),-origin[j])!==previous[j])reject('pointer-axis-conflict');
    }else{
      const reference=vertices.get(s.reference)??reject('unknown-reference');
      if(reference[j]!==previous[j])reject('alignment-conflict');
      next[i]=sum(grid.encode(pointer(s.along)),-origin[i]);
    }
    if(next[i]===previous[i])reject('zero-segment');
    vertices.set(s.id,next);
    ring.push(next);
  }
  if(d.closure!==undefined){
    if(ring.length<4)reject('closure-vertices');
    const i=coordinate(d.closure.axis),j=1-i,last=ring.at(-1)!;
    if(last[j]!==0n||last[i]===0n)reject('The closing segment must be horizontal or vertical. Add or correct a corner.');
    if(d.closingDimension&&sum(last[i],BigInt(d.closingDimension.sign)*grid.encode(d.closingDimension.accepted))!==0n)reject('The closing dimension does not reach the first corner. Review the length.');
  }
  return {grid,origin,ring};
}

export function realize(d:Draft, r:ReturnType<typeof reconstruct>){
  const {grid,ring,origin}=r;
  const local=ring.map(([x,y]):[number,number]=>[grid.decodeNumber(x),grid.decodeNumber(y)]);
  const world=ring.map(([x,y]):[number,number]=>[grid.decodeNumber(sum(origin[0],x)),grid.decodeNumber(sum(origin[1],y))]);
  if([...local,...world].some(p=>!p.every(Number.isFinite)))reject('The perimeter cannot be represented accurately.');
  const ranges=[0,1].map(i=>Math.max(...local.map(p=>p[i]))-Math.min(...local.map(p=>p[i])));
  const span=Math.max(...ranges);
  const bound=Math.max(64*Number.EPSILON*span,1e-10);
  const checkCollision=(points:World[],prefix:string)=>{
    const joint=new Map<string,string>();
    const support=[new Map<number,bigint>(),new Map<number,bigint>()];
    for(const [k,p] of points.entries()){
      const identity=ring[k].join(','), key=p.join(',');
      const existing=joint.get(key);
      if(existing!==undefined)reject(existing===identity?'This vertex already exists. Choose a different corner.':prefix+'-collision');
      joint.set(key,identity);
      for(const i of [0,1]){
        const prior=support[i].get(p[i]);
        if(prior!==undefined&&prior!==ring[k][i])reject(prefix+'-support-collision');
        support[i].set(p[i],ring[k][i]);
      }
    }
  };
  checkCollision(local,'local');
  checkCollision(world,'world');
  const maxError=(points:World[],shift:Exact)=>points.reduce((max,p,k)=>p.reduce((current,v,i)=>{
    const a=minus(pointer(v),grid.exact(sum(shift[i],ring[k][i])));
    const error=ratio(a.n<0n?-a.n:a.n,a.d);
    return compare(error,current)>0n?error:current;
  },max),ratio(0n));
  const exactLocalError=maxError(local,[0n,0n]), exactWorldError=maxError(world,origin);
  if(compare(exactLocalError,pointer(bound/16))>0n)reject('local-precision');
  if(compare(exactWorldError,pointer(bound))>0n)reject('world-precision');
  if(d.closure!==undefined){
    verifyReplay(d,r);
    const localGeometry=normalize(local,6);
    const worldGeometry=normalize(world,6);
    const attribution=(r:typeof localGeometry)=>r.sources.map(s=>[s.dim,s.normal,s.original])
      .sort((a,b)=>String(a).localeCompare(String(b)));
    if(JSON.stringify(attribution(localGeometry))!==JSON.stringify(attribution(worldGeometry)))reject('realization-source-disagreement');
  }
  return {local,world,localError:rounded(exactLocalError),worldError:rounded(exactWorldError),bound};
}
// Recover each ordinate from the most recent controlling input and its signed
// predecessors. No reconstructed ring, support table or event list is supplied.
function independent(d:Draft){
  const axisIndex={x:0,y:1};
  const records=dimensionSteps(d).map(s=>{
    if(s.kind!=='dimension')return s;
    const value=length(s.text,s.mode==='metric');
    if(compare(value,s.accepted)!==0n)throw Error('Confirmed dimension evidence does not match its original input.');
    return {...s,value};
  });
  const grid=lattice([...d.anchor.point.map(pointer),...records.flatMap(s=>s.kind==='dimension'
    ?[s.value]:s.kind==='pointer'?s.point.map(pointer):[pointer(s.along)])]);
  function world(index:number,axis:Axis):bigint{
    let added=0n;
    for(let i=index;i>=0;i--){
      const s=records[i];
      if(s.kind==='pointer')return sum(grid.encode(pointer(s.point[axisIndex[axis]])),added);
      if(s.axis!==axis)continue;
      if(s.kind==='alignment')return sum(grid.encode(pointer(s.along)),added);
      added=sum(added,BigInt(s.sign)*grid.encode(s.value));
    }
    return sum(grid.encode(pointer(d.anchor.point[axisIndex[axis]])),added);
  }
  const ring:Exact[]=[];
  const references=new Map([[d.anchor.id,-1]]);
  const origin=d.anchor.point.map(v=>grid.encode(pointer(v)));
  const point=(i:number)=>[sum(world(i,'x'),-origin[0]),sum(world(i,'y'),-origin[1])] as Exact;
  ring.push(point(-1));
  for(const [i,s] of records.slice(0,d.steps.length).entries()){
    const p=point(i), previous=ring[i], along=axisIndex[s.axis], across=1-along;
    if(references.has(s.id)||p[across]!==previous[across]||p[along]===previous[along])throw Error('invalid-evidence');
    if(s.kind==='alignment'){
      const ref=references.get(s.reference);
      if(ref===undefined||point(ref)[across]!==p[across])throw Error('invalid-alignment-evidence');
    }
    ring.push(p);
    references.set(s.id,i);
  }
  if(d.closure!==undefined){
    const along=axisIndex[d.closure.axis],last=ring.at(-1)!;
    if(ring.length<4||last[1-along]!==0n||last[along]===0n)throw Error('invalid-closure-evidence');
    if(d.closingDimension&&point(d.steps.length).some(value=>value!==0n))throw Error('Closing dimension does not reach the first corner.');
  }
  return ring;
}

export function verifyReplay(d:Draft,r:ReturnType<typeof reconstruct>){
 const replay=independent(d);
 if(replay.some((p,i)=>p.some((value,j)=>value!==r.ring[i][j])))
  throw Error('Perimeter replay disagrees with the confirmed geometry.');
}
export function appendDimension(d:Draft,step:Dimension,intendsClosure=false):Draft {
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
export function closeDraft(d:Draft):Draft {
 const r=reconstruct(d),last=r.ring.at(-1)!;
 if(r.ring.length<4)reject('Add at least four perimeter corners.');
 if((last[0]===0n)===(last[1]===0n))reject('The closing segment must be horizontal or vertical. Add or correct a corner.');
 const axis=last[0]===0n?'y':'x';
 if(d.closingDimension&&d.closingDimension.axis!==axis)reject('Review the closing dimension.');
 return {...d,closure:{axis,dimension:d.closingDimension},revision:d.revision+1};
}
