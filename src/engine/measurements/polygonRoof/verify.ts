import type {Point,solve} from './solver';
type Result=ReturnType<typeof solve>;
type Segment=[Point,Point];
const identity=(p:Point)=>JSON.stringify(p);
const links=(ring:Point[])=>ring.map((p,i):Segment=>[p,ring[(i+1)%ring.length]]);
const cross=(a:Point,b:Point,c:Point)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const fail=(why:string):never=>{throw Error('independent verification: '+why);};
const crossProper=([a,b]:Segment,[c,d]:Segment)=>cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0;
const between=([x,y]:Point,[a,b]:Segment)=>x>=Math.min(a[0],b[0])&&x<=Math.max(a[0],b[0])&&y>=Math.min(a[1],b[1])&&y<=Math.max(a[1],b[1]);
const touches=(a:Segment,b:Segment)=>a.some(p=>cross(...b,p)===0&&between(p,b))||b.some(p=>cross(...a,p)===0&&between(p,a));
const area=(ring:Point[])=>links(ring).reduce((sum,[a,b])=>sum+a[0]*b[1]-a[1]*b[0],0)/2;
function intervals(ring:Point[],x:number):[number,number][]{
 const heights=links(ring).flatMap(([a,b])=>(a[0]<x&&x<b[0]||b[0]<x&&x<a[0])?
  [a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])]:[]).sort((a,b)=>a-b);
 if(heights.length%2)fail('odd section crossings');
 return heights.flatMap((y,i)=>i%2?[]:[[y,heights[i+1]] as [number,number]]);
}

export function verify(r:Result){
 const epsilon=r.error;
 const close=(a:number,b:number)=>Math.abs(a-b)<=epsilon;
 const faceLinks=r.faces.map(f=>links(f.cycle));
 const z=(p:Point,source:number)=>{
  const [a,b]=links(r.ring)[source],travel=Math.hypot(b[0]-a[0],b[1]-a[1]);
  return cross(a,b,p)/travel*r.pitch/12;
 };
 if(r.faces.length!==r.ring.length||r.faces.some((f,i)=>f.source!==i))fail('expected one attributed face per eave');
 for(const [i,f] of r.faces.entries()){
  const outline=faceLinks[i],source=links(r.ring)[i];
  if(new Set(f.cycle.map(identity)).size!==f.cycle.length||area(f.cycle)<=epsilon**2)fail('non-simple or zero-area face');
  for(const [j,s] of outline.entries())for(let k=j+2;k<outline.length;k++){
   if(j===0&&k===outline.length-1)continue;
   if(crossProper(s,outline[k])||touches(s,outline[k]))fail('face self-intersection');
  }
  if(f.cycle.some(p=>z(p,i)<-epsilon))fail('face on exterior side of defining support');
  if(!outline.some(([a,b])=>[a,b].every(p=>cross(...source,p)===0&&between(p,source))))fail('face lacks defining eave');
 }
 const sides=faceLinks.flat();
 for(const [i,s] of sides.entries())for(let j=i+1;j<sides.length;j++)
  if(crossProper(s,sides[j]))fail('face edges cross');
 for(const s of sides)for(const e of links(r.ring))if(crossProper(s,e))fail('face crosses exterior');
 const xs=[...new Set([...r.ring,...r.faces.flatMap(f=>f.cycle)].map(p=>p[0]))].sort((a,b)=>a-b);
 for(let i=0;i+1<xs.length;i++){
  // With no proper edge crossings, vertical interval ordering is constant
  // throughout each slab delimited by the combined vertex abscissae.
  const x=(xs[i]+xs[i+1])/2;
  const boundary=intervals(r.ring,x),filled=r.faces.flatMap(f=>intervals(f.cycle,x)).sort((a,b)=>a[0]-b[0]);
  let j=0;
  for(const [lo,hi] of boundary){
   let end=lo;
   while(j<filled.length&&filled[j][0]<hi-epsilon){
    const [a,b]=filled[j++];
    if(!close(a,end)||b-a<=0||b>hi+epsilon)fail('gap, overlap or exterior spill in vertical section');
    end=b;
   }
   if(!close(end,hi))fail('incomplete vertical section');
  }
  if(j!==filled.length)fail('filled section beyond perimeter');
 }
 const projected=r.faces.reduce((sum,f)=>sum+area(f.cycle),0);
 const perimeter=links(r.ring).reduce((sum,[a,b])=>sum+Math.hypot(a[0]-b[0],a[1]-b[1]),0);
 if(Math.abs(projected-area(r.ring))>perimeter*epsilon)fail('area conservation');
 const edgeKey=([a,b]:Segment)=>[identity(a),identity(b)].sort().join('|');
 const incidence=new Map<string,number[]>();
 for(const [i,s] of faceLinks.entries())for(const e of s){
  const k=edgeKey(e),owners=incidence.get(k)??[];owners.push(i);incidence.set(k,owners);
 }
 const adjacency=r.faces.map(()=>new Set<number>());
 const used=new Set<string>();
 const eaveRuns=r.faces.map(()=>0);
 for(const e of r.edges){
  const k=edgeKey([e.a,e.b]),owners=incidence.get(k)??[];
  if(used.has(k)||JSON.stringify(owners)!==JSON.stringify(e.owners))fail('physical edge incidence mismatch');
  used.add(k);
  const [f,g]=owners;
  const za=z(e.a,f),zb=z(e.b,f);
  const length=Math.hypot(e.a[0]-e.b[0],e.a[1]-e.b[1],za-zb);
  if(!close(length,e.length))fail('incorrect 3D physical edge length');
  if(owners.length===1){
   const source=links(r.ring)[f];
   if(e.kind!=='eave'||![e.a,e.b].every(p=>between(p,source)&&cross(...source,p)===0))fail('exterior edge off traced eave');
   eaveRuns[f]+=length;
  }else if(owners.length===2){
   if(!close(za,z(e.a,g))||!close(zb,z(e.b,g)))fail('shared elevation discontinuity');
   adjacency[f].add(g);adjacency[g].add(f);
   const side=faceLinks[f].find(s=>edgeKey(s)===k)!;
   const dx=side[1][0]-side[0][0],dy=side[1][1]-side[0][1];
   const sample:Point=[(e.a[0]+e.b[0])/2-dy/length,(e.a[1]+e.b[1])/2+dx/length];
   const delta=z(sample,f)-z(sample,g);
   if(close(delta,0)||close(za,zb)&&delta>0)fail('coplanar or unsupported level concave seam');
   const expected=close(za,zb)?'ridge':delta<0?'hip':'valley';
   if(e.kind!==expected)fail('incorrect gradient-based classification');
  }else fail('nonmanifold owner count');
 }
 if(used.size!==incidence.size)fail('missing physical edge');
 for(const [i,[a,b]] of links(r.ring).entries())if(!close(eaveRuns[i],Math.hypot(b[0]-a[0],b[1]-a[1])))fail('eave coverage mismatch');
 const seen=new Set([0]),queue=[0];for(let i=0;i<queue.length;i++)for(const q of adjacency[queue[i]])if(!seen.has(q)){seen.add(q);queue.push(q);}
 if(seen.size!==r.faces.length)fail('disconnected face mesh');
 return {status:'verified',projected,gross:projected*Math.hypot(1,r.pitch/12),perimeter};
}
