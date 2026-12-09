import {sub,times as multiply,div,rem} from '../../roofPolygonArithmetic';
import {bits} from '../../roofPolygonDimensions';
import type {ExactNormalization,Point,solve} from './solver';

export function verifyExactEvidence(candidate:ReturnType<typeof solve>,input:ExactNormalization,verifyWorld:(numeric:Point,exact:[bigint,bigint])=>void){
 const evidence=candidate.exactEvidence;
 const fail=(why:string):never=>{throw Error('independent dimensional identity: '+why);};
 if(!evidence||evidence.signature!==input.signature||evidence.scale!==input.scale)throw Error('Confirmed dimensional identity mismatch.');
 const supports=input.sources;
 if(candidate.error!==input.error||candidate.sources.length!==supports.length
  ||candidate.sources.some((s,i)=>JSON.stringify(s)!==JSON.stringify(supports[i])))fail('source or bound mismatch');
 // Enumerate independently from normalized source support pairs.
 const times=new Set<bigint>([0n]);
 for(const [i,a] of supports.entries())for(const b of supports.slice(i+1)){
  if(a.dim!==b.dim)continue;
  const delta=sub(input.offsets[a.dim].get(a.coord)!,input.offsets[b.dim].get(b.coord)!);
  if(rem(delta,2n)!==0n)fail('invalid half distance');
  times.add(div(delta<0n?-delta:delta,2n));
 }
 const ordered=[...times].sort((a,b)=>a<b?-1:a>b?1:0);
 if(ordered.length!==evidence.events.length||ordered.some((v,i)=>v!==evidence.events[i]))fail('event identities disagree');
 const key=(point:Point)=>point.join(',');
 const exact=(point:Point)=>{
  const pair=evidence.vertices.get(key(point));
  if(!pair||pair.length!==2||pair.some((v,i)=>typeof v!=='bigint'||bits(v)>16384||input.grid.decodeNumber(v)!==point[i]||!input.withinRealization(point[i],v,input.error/16)))
    throw Error('independent dimensional identity: vertex realization disagreement');
  for(const dim of [0,1]){
   const support=input.offsets[dim].get(point[dim]);
   if(support!==undefined&&support!==pair[dim])fail('vertex and support identity disagree');
  }
  verifyWorld(point,pair);
  return pair;
 };
 const height=(point:Point,source:number)=>{
  const s=supports[source];
  if(!s)throw Error('independent dimensional identity: invalid source');
  return multiply(BigInt(s.normal),sub(exact(point)[s.dim],input.offsets[s.dim].get(s.coord)!));
 };
 let maxHeight=0n;
 for(const f of candidate.faces)for(const p of f.cycle){
  const h=height(p,f.source);
  if(h<0n||!times.has(h))fail('vertex does not meet an established event');
  if(h>maxHeight)maxHeight=h;
 }
 for(let i=1;i<ordered.length&&ordered[i-1]<=maxHeight;i++){
  if(input.within(sub(ordered[i],ordered[i-1]),32*input.error))fail('unresolved near-distinct event times');
 }
 for(const edge of candidate.edges){
  const [a,b]=edge.owners.map(owner=>[height(edge.a,owner),height(edge.b,owner)]);
  if(!a||edge.owners.length>2)fail('edge must have one or two sources');
  if(!b&&(edge.kind!=='eave'||a[0]!==0n||a[1]!==0n))fail('exterior support height');
  if(b&&(a[0]!==b[0]||a[1]!==b[1]||edge.kind==='eave'||(edge.kind==='ridge')!==(a[0]===a[1])))fail('edge heights or class disagree');
 }
}
