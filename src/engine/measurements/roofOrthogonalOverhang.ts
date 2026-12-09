import {orthogonalPolygonPieces, polygonEnvelope} from './foundationGeometry';
import type {Applicability, Point, RoofEntity} from './measurementTypes';
import {projectedArea, roofPolygonContained, simplePolygon} from './roofMeasurements';

type Edge = Extract<RoofEntity,{kind:'roofEdge'}>;
type Plane = Extract<RoofEntity,{kind:'roofPlane'}>;
type Segment = {edgeId:string; start:Point; end:Point; applicability:Applicability};
type Run = {segments:Segment[]; horizontal:boolean};
const EPS = 1e-6;
const MAX_SEGMENTS = 64;
const pointKey = (p:Point) => JSON.stringify([p.x,p.y]);
const samePoint = (a:Point,b:Point) => a.x===b.x && a.y===b.y;
const horizontal = (s:Segment) => s.start.y===s.end.y;
const signedArea = (points:Point[]) => {
 const origin=points[0];
 return points.reduce((sum,a,i)=>{
  const b=points[(i+1)%points.length];
  return sum+(a.x-origin.x)*(b.y-origin.y)-(a.y-origin.y)*(b.x-origin.x);
 },0)/2;
};

function perimeterRuns(segments:Segment[]):Run[] {
 const isCorner = (i:number) => horizontal(segments[i])!==horizontal(segments[(i+segments.length-1)%segments.length]);
 const start = segments.findIndex((_,i)=>isCorner(i));
 if(start<0)throw Error('Roof perimeter has no orthogonal corners.');
 const runs:Run[]=[];
 for(let i=0;i<segments.length;i++){
  const index=(start+i)%segments.length;
  const segment=segments[index];
  if(isCorner(index))runs.push({segments:[],horizontal:horizontal(segment)});
  const run=runs[runs.length-1];
  const first=run.segments[0]??segment;
  const axis=run.horizontal?'x':'y';
  if(Math.sign(first.end[axis]-first.start[axis])!==Math.sign(segment.end[axis]-segment.start[axis])){
   throw Error('Roof perimeter backtracks along a collinear run.');
  }
  run.segments.push(segment);
 }
 return runs;
}

/** Resolve the saved generated assembly, without invoking a roof generator. */
export function orthogonalRoofSource(entities:RoofEntity[],planeIds:string[]) {
 const selected=new Set(planeIds);
 const planes=entities.filter((e):e is Plane=>e.kind==='roofPlane'&&selected.has(e.id));
 const groupId=planes[0]?.roofGroupId;
 if(!groupId||planes.length!==planeIds.length||planes.some(p=>p.roofGroupId!==groupId)||
    entities.some(e=>e.kind==='roofPlane'&&e.roofGroupId===groupId&&!selected.has(e.id))){
  throw Error('Select all planes of one generated orthogonal roof assembly.');
 }
 const edges=entities.filter((e):e is Edge=>e.kind==='roofEdge'&&e.planeIds.length===1&&selected.has(e.planeIds[0]));
 if(edges.length<4||edges.length>MAX_SEGMENTS||edges.some(e=>e.roofGroupId!==groupId||
    !['eave','rake','abutment','parapet'].includes(e.edgeType)||
    (e.start.x===e.end.x)===(e.start.y===e.end.y))){
  throw Error('The assembly needs a complete classified orthogonal exterior of up to 64 segments.');
 }
 const vertices=new Map<string,{point:Point;edges:Edge[]}>();
 for(const edge of edges)for(const point of [edge.start,edge.end]){
  const key=pointKey(point);
  const vertex=vertices.get(key)??{point,edges:[]};
  vertex.edges.push(edge);
  vertices.set(key,vertex);
 }
 if([...vertices.values()].some(v=>v.edges.length!==2))throw Error('Roof exterior edges must form one unbranched closed loop.');
 const first=[...vertices.values()].map(v=>v.point).sort((a,b)=>a.x-b.x||a.y-b.y)[0];
 let start=first;
 const unused=new Set(edges);
 const segments:Segment[]=[];
 do {
  const edge=vertices.get(pointKey(start))!.edges.find(e=>unused.has(e));
  if(!edge)throw Error('Roof exterior edges do not form a continuous loop.');
  unused.delete(edge);
  const end=samePoint(start,edge.start)?edge.end:edge.start;
  segments.push({edgeId:edge.id,start,end,applicability:edge.applicability?.soffit??'unspecified'});
  start=end;
 } while(!samePoint(start,first));
 if(unused.size)throw Error('Roof exterior must be a single loop.');
 if(signedArea(segments.map(s=>s.start))<0){
  segments.reverse();
  for(const s of segments)[s.start,s.end]=[s.end,s.start];
 }
 const perimeter=perimeterRuns(segments).map(r=>r.segments[0].start);
 if(!simplePolygon(perimeter))throw Error('Roof exterior must be one simple orthogonal polygon.');
 const area=projectedArea(perimeter);
 // Ordinary topology validation establishes nonoverlap. Containment plus equal area proves coverage.
 const covered=planes.reduce((sum,p)=>sum+projectedArea(p.polygon),0);
 if(planes.some(p=>!roofPolygonContained(p.polygon,perimeter))||Math.abs(covered-area)>EPS*Math.max(1,area)){
  throw Error('Source roof planes do not cover the complete exterior footprint.');
 }
 return {segments,perimeter,outer:polygonEnvelope(perimeter),planes};
}

function insetPerimeter(points:Point[],runs:Run[],depths:number[],dimensionLabel:string) {
 const n=points.length;
 const normals=runs.map((r,i)=>{
  const a=points[i],b=points[(i+1)%n];
  return r.horizontal?{x:0,y:Math.sign(b.x-a.x)}:{x:-Math.sign(b.y-a.y),y:0};
 });
 const inner=points.map((p,i)=>{
  const previous=(i+n-1)%n;
  return {
   x:p.x+depths[previous]*normals[previous].x+depths[i]*normals[i].x,
   y:p.y+depths[previous]*normals[previous].y+depths[i]*normals[i].y,
  };
 });
 if(!simplePolygon(inner)||signedArea(inner)<=0||runs.some((r,i)=>{
  const j=(i+1)%n,axis=r.horizontal?'x':'y';
  return (inner[j][axis]-inner[i][axis])*Math.sign(points[j][axis]-points[i][axis])<=EPS;
 }))throw Error(dimensionLabel+' collapse, reverse or intersect the interior footprint.');

 // An orthogonal intersection can first occur only at endpoint coordinate equality.
 // Check every crossing event along the simultaneous inset, including transient collisions.
 const events=new Set<number>();
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)for(const axis of ['x','y'] as const){
  const before=points[i][axis]-points[j][axis],after=inner[i][axis]-inner[j][axis];
  if(before*after<0)events.add(before/(before-after));
 }
 for(const fraction of events){
  const intermediate=points.map((p,i)=>({
   x:p.x+(inner[i].x-p.x)*fraction,y:p.y+(inner[i].y-p.y)*fraction,
  }));
  if(!simplePolygon(intermediate))throw Error(dimensionLabel+' change the interior footprint topology.');
 }
 return inner;
}

type Bounds = ReturnType<typeof polygonEnvelope>;
const areaOf = (b:Bounds) => (b.xmax-b.xmin)*(b.ymax-b.ymin);
const onCell = (b:Bounds,x:number,y:number) => x>b.xmin&&x<b.xmax&&y>b.ymin&&y<b.ymax;

function verifyPartition(outer:Point[],inner:Point[],strips:Bounds[]) {
 const exterior=orthogonalPolygonPieces(outer),interior=orthogonalPolygonPieces(inner);
 const bounds=[...exterior,...interior,...strips];
 const xs=[...new Set(bounds.flatMap(b=>[b.xmin,b.xmax]))].sort((a,b)=>a-b);
 const ys=[...new Set(bounds.flatMap(b=>[b.ymin,b.ymax]))].sort((a,b)=>a-b);
 if(xs.length*ys.length*bounds.length>4_000_000)throw Error('Roof overhang exceeds bounded partition complexity.');
 for(let i=1;i<xs.length;i++)for(let j=1;j<ys.length;j++){
  const x=xs[i-1]+(xs[i]-xs[i-1])/2,y=ys[j-1]+(ys[j]-ys[j-1])/2;
  const insideOuter=exterior.some(b=>onCell(b,x,y)),insideInner=interior.some(b=>onCell(b,x,y));
  const count=strips.filter(b=>onCell(b,x,y)).length;
  if(insideInner&&!insideOuter||count!==Number(insideOuter&&!insideInner)){
   throw Error('Overhang strips do not partition the exact exterior and interior footprints.');
  }
 }
}

/** Shared mitered inset, independent of finish applicability. */
export function orthogonalInset(source:ReturnType<typeof orthogonalRoofSource>,edgeDepths:ReadonlyMap<string,number>,thermal=false) {
 const runs=perimeterRuns(source.segments),outer=source.perimeter;
 const depths=runs.map(({segments})=>{
  const depth=edgeDepths.get(segments[0].edgeId);
  if(depth===undefined||!Number.isFinite(depth)||depth<0)throw Error(thermal?
   'Enter a nonnegative thermal inset for every exterior segment.':'Enter a nonnegative horizontal depth for every exterior segment.');
  if(segments.some(s=>edgeDepths.get(s.edgeId)!==depth))throw Error(thermal?
   'Adjacent collinear roof segments must have equal thermal insets.':'Adjacent collinear roof segments must have equal overhang depths.');
  return depth;
 });
 const inner=insetPerimeter(outer,runs,depths,thermal?'Thermal insets':'Overhang depths');
 return {runs,depths,inner};
}

/** Horizontal runs own the rectangular corner contribution. */
export function orthogonalOverhang(source:ReturnType<typeof orthogonalRoofSource>,edgeDepths:ReadonlyMap<string,number>) {
 const {runs,depths,inner}=orthogonalInset(source,edgeDepths),outer=source.perimeter;
 const n=runs.length;
 const concave=(i:number)=>{
  const a=outer[(i+n-1)%n],b=outer[i],c=outer[(i+1)%n];
  return (b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x)<0;
 };
 const pieces=runs.flatMap((run,i)=>{
  if(depths[i]===0)return [];
  const next=(i+1)%n,axis=run.horizontal?'x':'y',fixed=run.horizontal?'y':'x';
  const first=(run.horizontal===concave(i)?inner:outer)[i][axis];
  const last=(run.horizontal===concave(next)?inner:outer)[next][axis];
  const low=Math.min(first,last),high=Math.max(first,last);
  const [a,b]=[outer[i][fixed],inner[i][fixed]].sort((x,y)=>x-y);
  if((last-first)*Math.sign(outer[next][axis]-outer[i][axis])<=0){
   throw Error('Overhang depths reverse a perimeter strip.');
  }
  return run.segments.flatMap((segment,j)=>{
   const forward=segment.end[axis]>segment.start[axis];
   const start=j===0?first:segment.start[axis],end=j===run.segments.length-1?last:segment.end[axis];
   const min=Math.max(low,forward?start:end),max=Math.min(high,forward?end:start);
   if(max<=min)return [];
   const bounds=run.horizontal?{xmin:min,xmax:max,ymin:a,ymax:b}:{xmin:a,xmax:b,ymin:min,ymax:max};
   return [{...segment,bounds,projectedSF:areaOf(bounds)}];
  });
 });
 verifyPartition(outer,inner,pieces.map(p=>p.bounds));
 const interiorSF=projectedArea(inner),overhangSF=pieces.reduce((sum,p)=>sum+p.projectedSF,0);
 if(Math.abs(interiorSF+overhangSF-projectedArea(outer))>EPS*Math.max(1,interiorSF+overhangSF)){
  throw Error('Overhang partition does not conserve roof area.');
 }
 const requiresCornerConfirmation=runs.some((run,i)=>{
  const previous=(i+n-1)%n;
  if(depths[i]===0||depths[previous]===0)return false;
  const adjacent=runs[previous];
  // A split near a convex corner can transfer the corner to more than one
  // segment of the shortened vertical run if the ownership rule is reversed.
  if(concave(i))return adjacent.segments[adjacent.segments.length-1].applicability!==run.segments[0].applicability;
  const point=outer[i],inset=inner[i];
  return adjacent.segments.some(a=>run.segments.some(b=>{
   const touches=(s:Segment)=>{
    const axis=horizontal(s)?'x':'y';
    return Math.min(Math.max(s.start[axis],s.end[axis]),Math.max(point[axis],inset[axis]))>
      Math.max(Math.min(s.start[axis],s.end[axis]),Math.min(point[axis],inset[axis]));
   };
   return touches(a)&&touches(b)&&a.applicability!==b.applicability;
  }));
 });
 const interiorLF=inner.reduce((sum,p,i)=>{
  const next=inner[(i+1)%inner.length];
  return sum+Math.hypot(next.x-p.x,next.y-p.y);
 },0);
 return {inner,pieces,interiorSF,interiorLF,overhangSF,requiresCornerConfirmation};
}
