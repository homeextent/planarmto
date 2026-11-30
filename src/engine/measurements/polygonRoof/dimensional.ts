import {sub,plus} from '../../roofPolygonArithmetic';
import {snapshotConfirmed,hasDimensionalEvidence} from './confirmedSnapshot';
import {realize,reconstruct,independent,type Draft,type Exact} from '../../roofPolygonDraftCore';
import {pointer,compare,minus,ratio,rounded,abs,sum} from '../../roofPolygonDimensions';
import {normalize,type Point,type ExactNormalization} from './solver';

export function dimensionalInput(draft:Draft,pitch:number,verifier=false){
 draft=snapshotConfirmed(draft);
 if(!draft.closure||!hasDimensionalEvidence(draft)||draft.steps.length>=128)throw Error('Confirmed dimensional closure required.');
 const r=verifier?independent(draft):reconstruct(draft);
 const origin=r.origin as Exact;
 const {world}=realize(draft,{...r,origin});
 // Normalize from the realized local shape and independently require the same
 // numeric world envelope. Exact identities are mapped by original positions.
 const worldEnvelope=normalize(world,pitch);
 const low=[0,1].map(i=>r.ring.reduce((m,p)=>p[i]<m?p[i]:m,r.ring[0][i]));
 const original=r.ring.map(p=>[sum(p[0],-low[0]),sum(p[1],-low[1])] as Exact);
 const local=original.map(p=>p.map(r.grid.decodeNumber) as Point);
 const n=normalize(local,pitch);
 const sourceMapping=(value:ReturnType<typeof normalize>)=>value.sources
  .map(source=>JSON.stringify([source.dim,source.normal,source.original])).sort();
 if(JSON.stringify(sourceMapping(n))!==JSON.stringify(sourceMapping(worldEnvelope)))throw Error('World and exact-source attribution disagree.');
 const exactOrigin=low.map((v,i)=>sum(origin[i],v));
 const worldOrigin=exactOrigin.map(r.grid.decodeNumber) as Point;
 const correspondence=[new Map<number,number>(),new Map<number,number>()];
 const offsets=[new Map<number,bigint>(),new Map<number,bigint>()];
 const errorAt=(value:number,exact:bigint)=>{
   const diff=minus(pointer(value),r.grid.exact(exact));return ratio(abs(diff.n),diff.d);
 };
 const withinRealization=(value:number,exact:bigint,bound:number)=>compare(errorAt(value,exact),pointer(bound))<=0n;
 let maxRealizationError=0;
 original.forEach((p,k)=>p.forEach((value,i)=>{
  const numeric=local[k][i],previous=offsets[i].get(numeric);
  if(previous!==undefined&&previous!==value)throw Error('Dimensional support collision.');
  offsets[i].set(numeric,value);
  correspondence[i].set(numeric,world[k][i]);
  const error=errorAt(numeric,value);
  if(compare(error,pointer(n.error/16))>0n)throw Error('Dimensional support precision.');
  maxRealizationError=Math.max(maxRealizationError,rounded(error));
 }));
 const exactRing=n.ring.map(p=>p.map((v,i)=>offsets[i].get(v)!) as Exact);
 const minimum=ratio(1n,10000n);
 for(const [i,a] of exactRing.entries()){
  const b=exactRing[(i+1)%exactRing.length];
  const dx=abs(sub(b[0],a[0])),dy=abs(sub(b[1],a[1]));
  if((dx===0n)===(dy===0n)||compare(r.grid.exact(plus(dx,dy)),minimum)<0n)throw Error('Exact short or non-orthogonal boundary edge.');
  for(let j=i+2;j<exactRing.length;j++){
   if(i===0&&j===exactRing.length-1)continue;
   const c=exactRing[j],d=exactRing[(j+1)%exactRing.length];
   const max=(x:bigint,y:bigint)=>x>y?x:y;
   const min=(x:bigint,y:bigint)=>x<y?x:y;
   const gap=[0,1].map(k=>max(0n,max(sub(min(c[k],d[k]),max(a[k],b[k])),sub(min(a[k],b[k]),max(c[k],d[k])))));
   if(compare(r.grid.exact(max(gap[0],gap[1])),minimum)<0n)throw Error('Exact boundary clearance below minimum.');
  }
 }
 const span=original.flat().reduce((a,b)=>a>b?a:b,0n);
 if(compare(r.grid.exact(span),ratio(10000n))>0n
  ||exactOrigin.some(v=>compare(r.grid.exact(abs(v)),ratio(10000000n))>0n))throw Error('Exact dimensional geometry exceeds coordinate envelope.');
 const normalization:ExactNormalization={
   ...n,origin:worldOrigin,offsets,maxRealizationError,scale:r.grid.common,
   signature:JSON.stringify([draft,pitch],(_k,v)=>typeof v==='bigint'?v.toString():v),
   grid:{decodeNumber:r.grid.decodeNumber,encode:()=>{throw Error('Cannot encode rounded output as an exact dimensional coordinate.');}},
   errorAt,withinRealization,within:(value,bound)=>compare(r.grid.exact(value),pointer(bound))<=0n,
 };
 const verifyWorld=(numeric:Point,exact:Exact)=>{
  for(const i of [0,1]){
   const realized=correspondence[i].get(numeric[i])??worldOrigin[i]+numeric[i];
   if(!withinRealization(realized,sum(exactOrigin[i],exact[i]),n.error))
    throw Error('Independent dimensional world realization exceeds its bound.');
  }
 };
 return {world,normalization,correspondence,verifyWorld};
}
