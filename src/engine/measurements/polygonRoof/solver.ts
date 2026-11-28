import {plus as addExact,sub,times as mul,div,rem} from '../../roofPolygonArithmetic';
import {lattice} from './exact';
import {product,type Rational} from '../../roofPolygonDimensions';
export type Point = [number,number];
type ExactPoint = [bigint,bigint];
type Line = {offset:number; exact:bigint; velocity:number; position:number; position4:bigint};
type Lattice = {encode:(value:number)=>bigint;decodeNumber:(value:bigint)=>number};
export type ExactNormalization = Omit<ReturnType<typeof normalize>,'grid'> & {grid:Lattice;scale:bigint;signature:string;withinRealization:(rounded:number,integer:bigint,bound:number)=>boolean;within:(integer:bigint,bound:number)=>boolean;errorAt:(rounded:number,integer:bigint)=>Rational;};
type Strip = [ExactPoint,ExactPoint,ExactPoint,ExactPoint];
type Link = [ExactPoint,ExactPoint];
const compare = (a:bigint,b:bigint) => a<b?-1:a>b?1:0;
export type Face = {source:number; cycle:Point[]};
export type PhysicalEdge = {a:Point;b:Point;owners:number[];kind:'eave'|'hip'|'valley'|'ridge';length:number};
const key = ([x,y]:Point|ExactPoint) => x+','+y;
const equal = (a:Point|ExactPoint,b:Point|ExactPoint) => a[0]===b[0]&&a[1]===b[1];
const signedArea = (cycle:Point[]) => cycle.reduce((s,[x,y],i)=>{
 const [a,b]=cycle[(i+1)%cycle.length];return s+x*b-y*a;
},0)/2;
const inside = ([x,y]:Point,ring:Point[]) => ring.reduce((odd,[a,b],i)=>{
 const [c,d]=ring[(i+1)%ring.length];return ((b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b))?!odd:odd;
},false);
const ringLinks = <T,>(ring:T[]) => ring.map((a,i):[T,T]=>[a,ring[(i+1)%ring.length]]);
const axis = (a:Point,b:Point) => a[0]===b[0]?0:1;
const extent = (a:Point,b:Point,i:number) => [Math.min(a[i],b[i]),Math.max(a[i],b[i])];
export function normalize(raw:Point[],pitch:number){
 if(!Number.isFinite(pitch)||pitch<=0||pitch>48)throw Error('pitch outside (0,48]');
 if(!Array.isArray(raw)||raw.length<4||raw.length>4096||raw.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)))throw Error('one finite exterior ring required');
 const input=raw.slice();if(equal(input[0],input.at(-1)!))input.pop();
 if(new Set(input.map(key)).size!==input.length)throw Error('repeated or zero-length boundary vertex');
 const origin:Point=[Math.min(...input.map(p=>p[0])),Math.min(...input.map(p=>p[1]))];
 const working=input.map(([x,y],source)=>({p:[x-origin[0],y-origin[1]] as Point,source}));
 const span=Math.max(...working.flatMap(v=>v.p));
 const error=Math.max(64*Number.EPSILON*span,1e-10);
 if(span>10000||origin.some(v=>Math.abs(v)>1e7))throw Error('unsupported coordinate scale');
 // World coordinates, rather than their rounded differences, establish identity.
 const grid=lattice(input.flat());
 const offsets=[new Map<number,bigint>(),new Map<number,bigint>()];
 let maxRealizationError=0;
 for(const [i,world] of input.entries())for(const dim of [0,1]){
  const exact=grid.encode(world[dim])-grid.encode(origin[dim]);
  const local=working[i].p[dim], rounded=grid.decodeNumber(exact), prior=offsets[dim].get(local);
  if(rounded!==local||prior!==undefined&&prior!==exact)throw Error('distinct exact supports collide in local coordinates');
  const delta=grid.decodeNumber(grid.encode(local)-exact);
  maxRealizationError=Math.max(maxRealizationError,Math.abs(delta));
  offsets[dim].set(local,exact);
 }
 if(maxRealizationError>error/16)throw Error('local coordinate realization loses required precision');
 const initial=working.map(v=>v.p);
 if(ringLinks(initial).some(([a,b])=>a[0]!==b[0]&&a[1]!==b[1]))throw Error('non-orthogonal boundary');
 for(let i=0;i<working.length&&working.length>=4;){
  const a=working[(i+working.length-1)%working.length].p,b=working[i].p,c=working[(i+1)%working.length].p;
  if(axis(a,b)!==axis(b,c)){i++;continue;}
  const q=1-axis(a,b);
  if((b[q]-a[q])*(c[q]-b[q])<=0)throw Error('backtracking perimeter');
  working.splice(i,1);i=0;
 }
 if(working.length<4||working.length>32)throw Error('normalized vertex count outside 4–32');
 if(signedArea(working.map(v=>v.p))<0)working.reverse();
 const first=working.reduce((i,v,j,a)=>v.p[0]<a[i].p[0]||v.p[0]===a[i].p[0]&&v.p[1]<a[i].p[1]?j:i,0);
 const ring=[...working.slice(first),...working.slice(0,first)].map(v=>v.p);
 const segments=ringLinks(ring);
 if(!(signedArea(ring)>0))throw Error('zero-area boundary');
 for(const [i,[a,b]] of segments.entries()){
  if(Math.hypot(b[0]-a[0],b[1]-a[1])<1e-4)throw Error('short boundary edge');
  for(let j=i+2;j<segments.length;j++){
   if(i===0&&j===segments.length-1)continue;
   const [c,d]=segments[j];
   const gap=[0,1].map(k=>{const [lo,hi]=extent(a,b,k),[l,h]=extent(c,d,k);return Math.max(0,l-hi,lo-h);});
   if(Math.max(...gap)<1e-4)throw Error('crossing, touching, or insufficient boundary clearance');
  }
 }
 const sources=segments.map(([a,b])=>{
  const dim=axis(a,b),along=1-dim,normal=dim===0?-Math.sign(b[1]-a[1]):Math.sign(b[0]-a[0]);
  const [lo,hi]=extent(a,b,along);
  const original=ringLinks(initial).flatMap(([u,v],j)=>u[dim]===a[dim]&&v[dim]===a[dim]&&
   u[along]>=lo&&u[along]<=hi&&v[along]>=lo&&v[along]<=hi?[j]:[]);
  return {dim,along,normal,coord:a[dim],lo,hi,original};
 });
 return {ring,origin,error,sources,grid,offsets,maxRealizationError};
}

function lines(coords:number[],t:number,offsets:Map<number,bigint>,time4:bigint,audit:boolean):Line[]{
 return [...new Set(coords)].flatMap(offset=>[-1,1].map(velocity=>{
  const exact=offsets.get(offset)!;
  return {offset,exact,velocity,position:offset+velocity*t,
    position4:audit?addExact(mul(4n,exact),mul(BigInt(velocity),time4)):0n};
 }))
  .sort((a,b)=>a.position-b.position);
}
function slab(n:ReturnType<typeof normalize>,lo:bigint,hi:bigint,strips:Strip[][],grid:Lattice){
 const audit=n.maxRealizationError!==0;
 const time4=audit?mul(2n,addExact(lo,hi)):0n;
 const time8=mul(time4,2n);
 const t=grid.decodeNumber(lo)+grid.decodeNumber(sub(hi,lo))/2;
 const grids=[0,1].map(k=>lines(n.ring.map(p=>p[k]),t,n.offsets[k],time4,audit));
 const [xs,ys]=grids,nx=xs.length-1,ny=ys.length-1;
 if(grids.some(axis=>axis.some((line,i)=>i>0&&line.position-axis[i-1].position<=n.error*4)))
  throw Error('ambiguous binary64 occupancy partition');
 if(audit&&grids.some(axis=>axis.some((line,i)=>i>0&&line.position4<=axis[i-1].position4)))
  throw Error('exact and numeric occupancy partitions disagree');
 const supports8=audit?n.sources.map(s=>({
  dim:s.dim,along:s.along,normal:s.normal,
  coord:mul(8n,n.offsets[s.dim].get(s.coord)!),lo:mul(8n,n.offsets[s.along].get(s.lo)!),hi:mul(8n,n.offsets[s.along].get(s.hi)!),
 })):[];
 const live=new Uint8Array(nx*ny);
 const cell=(i:number,j:number)=>i>=0&&i<nx&&j>=0&&j<ny?live[i*ny+j]:0;
 for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
  const p:Point=[(xs[i].position+xs[i+1].position)/2,(ys[j].position+ys[j+1].position)/2];
  const occupied=inside(p,n.ring)&&!n.sources.some(s=>Math.max(Math.abs(p[s.dim]-s.coord),s.lo-p[s.along],p[s.along]-s.hi)<t);
  if(audit){
   const q=[addExact(xs[i].position4,xs[i+1].position4),addExact(ys[j].position4,ys[j+1].position4)];
   const contained=supports8.reduce((odd,s)=>s.dim===0&&s.coord>q[0]&&s.lo<=q[1]&&q[1]<s.hi?!odd:odd,false);
   const exact=contained&&!supports8.some(s=>sub(q[s.dim],s.coord)<time8&&sub(s.coord,q[s.dim])<time8
    &&sub(s.lo,q[s.along])<time8&&sub(q[s.along],s.hi)<time8);
   if(exact!==occupied)throw Error('exact and numeric occupancy classifications disagree');
  }
  if(occupied)live[i*ny+j]=1;
 }
 const seen=new Uint8Array(live.length);
 let components=0;
 for(let i=0;i<live.length;i++){
  if(!live[i]||seen[i])continue;
  components++;seen[i]=1;const queue=[i];
  for(let k=0;k<queue.length;k++){
   const j=queue[k],y=j%ny;
   for(const p of [j-ny,j+ny,y>0?j-1:-1,y<ny-1?j+1:-1]){
    if(live[p]&&!seen[p]){seen[p]=1;queue.push(p);}
   }
  }
 }
 if(!components)return 0;
 for(const dim of [0,1]){
  const along=1-dim,normalLines=grids[dim],alongLines=grids[along];
  for(const [i,line] of normalLines.entries()){
   let run=-1,last=-1;
   for(let j=0;j<alongLines.length;j++){
    let source=-1;
    if(j<alongLines.length-1){
     const minus=dim===0?cell(i-1,j):cell(j,i-1);
     const plus=dim===0?cell(i,j):cell(j,i);
     if(minus!==plus){
      const normal=plus?1:-1;
      const u=(alongLines[j].position+alongLines[j+1].position)/2;
      const matches=n.sources.flatMap((s,k)=>s.dim===dim&&s.normal===normal&&s.coord===line.offset&&
       line.velocity===normal&&u>s.lo-t&&u<s.hi+t?[k]:[]);
      if(matches.length!==1)throw Error('unresolved active support attribution');
      if(audit){
       const alongMid=addExact(alongLines[j].position4,alongLines[j+1].position4);
       const exact=supports8.flatMap((s,k)=>s.dim===dim&&s.normal===normal&&s.coord===mul(8n,line.exact)
        &&line.velocity===normal&&alongMid>sub(s.lo,time8)&&alongMid<addExact(s.hi,time8)?[k]:[]);
       if(exact.length!==1||exact[0]!==matches[0])throw Error('exact and numeric active support attribution disagree');
      }
      source=matches[0];
     }
    }
    if(source===last)continue;
    if(last!==-1){
     const at=(k:number,time:bigint):ExactPoint=>{
      const m=alongLines[k],p:ExactPoint=[0n,0n];p[dim]=addExact(line.exact,mul(BigInt(line.velocity),time));p[along]=addExact(m.exact,mul(BigInt(m.velocity),time));return p;
     };
     const forward=(dim===0?-1:1)*n.sources[last].normal>0;
     const [a,b]=forward?[run,j]:[j,run];
     strips[last].push([at(a,lo),at(b,lo),at(b,hi),at(a,hi)]);
    }
    run=j;last=source;
   }
  }
 }
 return components;
}

function lineKey(a:ExactPoint,b:ExactPoint){
 const dx=sub(b[0],a[0]),dy=sub(b[1],a[1]);
 if(dx===0n)return 'v:'+a[0];
 if(dy===0n)return 'h:'+a[1];
 if(dx===dy)return 'p:'+(sub(a[0],a[1]));
 if(dx===-dy)return 'n:'+(addExact(a[0],a[1]));
 throw Error('unresolved non-wavefront boundary');
}
function atomize(links:Link[],vertexGroups?:Map<string,Map<string,ExactPoint>>){
 const groups = new Map<string,Link[]>();
 for(const link of links){
  const [a,b]=link;if(equal(a,b))continue;const id=lineKey(a,b);
  (groups.get(id)??groups.set(id,[]).get(id)!).push(link);
 }
 const out:Link[]=[];
 for(const [id,runs] of groups){
  const dim=id.startsWith('v:')?1:0;
  const byCoord=new Map<bigint,ExactPoint>();
  for(const p of vertexGroups?.get(id)?.values()??runs.flat())byCoord.set(p[dim],p);
  const coords=[...byCoord.keys()].sort(compare);
  for(let i=0;i+1<coords.length;i++){
   const lo=coords[i],hi=coords[i+1];
   let count=0;
   for(const [a,b] of runs){
    const orientation=compare(b[dim],a[dim]);
    const [l,h]=orientation>0?[a[dim],b[dim]]:[b[dim],a[dim]];
    if(l<=lo&&h>=hi)count+=orientation;
   }
   if(Math.abs(count)>1)throw Error('overlapping same-source strip boundary');
   if(count)out.push((count>0?[lo,hi]:[hi,lo]).map(v=>byCoord.get(v)!) as Link);
  }
 }
 return out;
}
function cycleFrom(links:Link[]){
 const next=new Map(links.map(([a,b])=>[key(a),b]));
 if(next.size!==links.length||!links.length)throw Error('non-simple source boundary');
 const first=links[0][0], cycle=[first];
 let p=links[0][1];
 while(!equal(first,p)&&cycle.length<=links.length){cycle.push(p);const q=next.get(key(p));if(!q)throw Error('open source boundary');p=q;}
 if(!equal(p,first)||cycle.length!==links.length)throw Error('disjoint or invalid source face');
 return cycle;
}
function collinear(a:ExactPoint,b:ExactPoint,c:ExactPoint,bounded:boolean){
 const multiply=bounded?product:(x:bigint,y:bigint)=>x*y;
 return multiply(sub(b[0],a[0]),sub(c[1],b[1]))===multiply(sub(b[1],a[1]),sub(c[0],b[0]));
}
export function solve(raw:Point[],pitch=6,dimensioned?:ExactNormalization){
 const n=dimensioned??normalize(raw,pitch),strips=n.sources.map(()=>[] as Strip[]);
 const {grid}=n;
 // Every exact line/strip coordinate is a support plus or minus at most the
 // largest half-distance. The scaled sample and comparison intermediates
 // require at most six additional bits; collinearity uses two differences.
 if(dimensioned){
  const width=Math.max(1,...n.offsets.flatMap(axis=>[...axis.values()].map(v=>v.toString(2).length)));
  if(width>16384||width+6>32768)throw Error('Dimensional coordinate arithmetic exceeds its bound.');
 }
 const times=new Set([0n]);
 for(const dim of [0,1]){
  const coords=[...new Set(n.ring.map(p=>n.offsets[dim].get(p[dim])!))].sort(compare);
  for(let i=0;i<coords.length;i++)for(let j=i+1;j<coords.length;j++){
   const gap=sub(coords[j],coords[i]);
   if(dimensioned&&rem(gap,2n)!==0n)throw Error('Invalid exact half-distance scale.');
   times.add(div(gap,2n));
  }
 }
 const ordered=[...times].sort(compare);
 const transitions:{time:number;before:number;after:number}[]=[];
 let before=1;
 for(let i=0;i<ordered.length-1;i++){
  const lo=ordered[i],hi=ordered[i+1];
  if(dimensioned?dimensioned.within(sub(hi,lo),32*n.error):grid.decodeNumber(sub(hi,lo))<=32*n.error)throw Error('unresolved near-distinct event times');
  const current=slab(n,lo,hi,strips,grid);
  if(current!==before)transitions.push({time:grid.decodeNumber(lo),before,after:current});
  before=current;
  if(!current)break;
 }
 if(before)transitions.push({time:grid.decodeNumber(ordered.at(-1)!),before,after:0});
 const boundaries=strips.map(pieces=>atomize(pieces.flatMap(ringLinks)));
 const all=new Map<string,Map<string,ExactPoint>>();
 for(const [a,b] of boundaries.flat()){
  const id=lineKey(a,b),v=all.get(id)??new Map<string,ExactPoint>();v.set(key(a),a);v.set(key(b),b);all.set(id,v);
 }
 let exactFaces=boundaries.map((b,source)=>({source,cycle:cycleFrom(atomize(b,all))}));
 const neighbors=new Map<string,Set<string>>();
 for(const [a,b] of exactFaces.flatMap(f=>ringLinks(f.cycle)))for(const [p,q] of [[a,b],[b,a]]){
  const list=neighbors.get(key(p))??new Set<string>();list.add(key(q));neighbors.set(key(p),list);
 }
 exactFaces=exactFaces.map(({source,cycle})=>({source,cycle:cycle.filter((b,i)=>neighbors.get(key(b))!.size!==2||
  !collinear(cycle[(i+cycle.length-1)%cycle.length],b,cycle[(i+1)%cycle.length],!!dimensioned))}));
 const edgeMap=new Map<string,{a:ExactPoint;b:ExactPoint;owners:number[]}>();
 for(const face of exactFaces)for(const [a,b] of ringLinks(face.cycle)){
  const id=[key(a),key(b)].sort().join('|');
  const e=edgeMap.get(id)??{a,b,owners:[]};e.owners.push(face.source);edgeMap.set(id,e);
 }
 const pointCache=new Map<string,Point>(), realized=new Map<string,string>();
 const exactVertices=new Map<string,ExactPoint>();
 let maxVertexRealizationError=0;
 const emit=(p:ExactPoint):Point=>{
  const id=key(p);const previous=pointCache.get(id);if(previous)return previous;
  if(dimensioned&&p.some(v=>(v<0n?-v:v).toString(2).length>16384))throw Error('Dimensional vertex encoding exceeds its bound.');
  const rounded=p.map(grid.decodeNumber) as Point;
  for(const dim of [0,1]){
   const delta=dimensioned?0:grid.decodeNumber(grid.encode(rounded[dim])-p[dim]);
   if(dimensioned&&!dimensioned.withinRealization(rounded[dim],p[dim],n.error/16))throw Error('local vertex realization loses required precision');
   maxVertexRealizationError=Math.max(maxVertexRealizationError,Math.abs(delta));
   if(maxVertexRealizationError>n.error/16)throw Error('local vertex realization loses required precision');
   const support=n.offsets[dim].get(rounded[dim]);
   if(support!==undefined&&support!==p[dim])throw Error('exact vertex collides with a distinct local support');
  }
  const other=realized.get(key(rounded));
  if(other!==undefined&&other!==id)throw Error('distinct exact vertices collide in binary64 output');
  realized.set(key(rounded),id);pointCache.set(id,rounded);if(dimensioned)exactVertices.set(key(rounded),p);return rounded;
 };
 const time=(p:ExactPoint,source:number)=>{
  const a=n.sources[source];return mul(BigInt(a.normal),sub(p[a.dim],n.offsets[a.dim].get(a.coord)!));
 };
 const faces:Face[]=exactFaces.map(({source,cycle})=>({source,cycle:cycle.map(emit)}));
 const edges:PhysicalEdge[]=[...edgeMap.values()].map(e=>{
  const {a,b,owners}=e;
  const dz=sub(time(b,owners[0]),time(a,owners[0]));
  const length=Math.hypot(grid.decodeNumber(sub(b[0],a[0])),grid.decodeNumber(sub(b[1],a[1])),grid.decodeNumber(dz)*pitch/12);
  const edge={a:emit(a),b:emit(b),owners,length};
  if(owners.length===1){
   if(time(a,owners[0])!==0n||time(b,owners[0])!==0n)throw Error('unowned internal edge');
   return {...edge,kind:'eave'};
  }
  if(owners.length!==2)throw Error('nonmanifold edge');
  const f=exactFaces[owners[0]],k=f.cycle.findIndex(p=>equal(p,a));
  const or=equal(f.cycle[(k+1)%f.cycle.length],b)?1n:-1n;
  const inward=[mul(-sub(b[1],a[1]),or),mul(sub(b[0],a[0]),or)];
  const s=n.sources[f.source],q=n.sources[owners[1]];
  const cross=sub(mul(BigInt(s.normal),inward[s.dim]),mul(BigInt(q.normal),inward[q.dim]));
  if(!cross||dz===0n&&cross>0n)throw Error('ambiguous interior seam');
  if(time(a,owners[0])!==time(a,owners[1])||time(b,owners[0])!==time(b,owners[1]))
   throw Error('exact shared elevation discrepancy');
  return {...edge,kind:dz===0n?'ridge':cross<0n?'hip':'valley'};
 });
 const exactTimes=new Map<Point,bigint>();
 const vertices=[...new Map(exactFaces.flatMap(f=>f.cycle).map(p=>[key(p),p])).values()].map(point=>{
  const result=emit(point),incident=edges.flatMap((e,i)=>equal(e.a,result)||equal(e.b,result)?[i]:[]);
  const exactTime=time(point,edges[incident[0]].owners[0]);
  exactTimes.set(result,exactTime);
  const offset=grid.decodeNumber(exactTime);
  return {point:result,time:offset,elevation:offset*pitch/12,incident};
 });
 // Same-time crest contacts connect coincident wavefront events. Spatially
 // independent nodes at the same instant are retained in separate clusters.
 const remaining=new Map(vertices.filter(v=>v.time>0).map(v=>[key(v.point),v]));
 const clusters=[];
 for(const v of remaining.values()){
  remaining.delete(key(v.point));const component=[v];
  for(let i=0;i<component.length;i++)for(const j of component[i].incident){
   const e=edges[j],other=equal(e.a,component[i].point)?e.b:e.a;
   const vertex=remaining.get(key(other));
   if(vertex&&exactTimes.get(vertex.point)===exactTimes.get(v.point)){remaining.delete(key(other));component.push(vertex);}
  }
  clusters.push({time:v.time,nodes:component.map(x=>x.point),ridgeContact:component.length>1,
   reflexIncidence:component.some(x=>x.incident.some(i=>edges[i].kind==='valley'))});
 }
 return {version:1 as const,status:'geometry' as const,pitch,original:raw,...n,exactEvidence:dimensioned?{signature:dimensioned.signature,scale:dimensioned.scale,events:ordered,vertices:exactVertices}:undefined,maxVertexRealizationError,faces,edges,vertices,transitions,clusters};
}
