/** R4-C pure geometry. No persistence or automatic scope assignment. Canonical feet. */
import type {Point,RoofEntity,Applicability,RectangularRoofDerivation,OrthogonalRoofDerivation,OrthogonalThermalDerivation} from './measurementTypes';
import {orthogonalInset,orthogonalOverhang,orthogonalRoofSource} from './roofOrthogonalOverhang';
import {orthogonalPolygonPieces,polygonEnvelope} from './foundationGeometry';
import {boundaryIntervals,projectedArea,roofBoundaryOwners,roofPolygonContained,simplePolygon,validateRoofTopology,slopeFactor} from './roofMeasurements';
type Plane=Extract<RoofEntity,{kind:'roofPlane'}>;
type Edge=Extract<RoofEntity,{kind:'roofEdge'}>;
export const sides=['north','east','south','west'] as const;
export type Side=typeof sides[number];
export type Bounds={xmin:number;ymin:number;xmax:number;ymax:number};
export type Depths=Record<Side,number>;
const EPS=1e-6;
const width=(b:Bounds)=>b.xmax-b.xmin;
const height=(b:Bounds)=>b.ymax-b.ymin;
const area=(b:Bounds)=>width(b)*height(b);
const valid=(b:Bounds)=>Object.values(b).every(Number.isFinite)&&width(b)>EPS&&height(b)>EPS;
export const rectanglePolygon=(b:Bounds):Point[]=>[{x:b.xmin,y:b.ymin},{x:b.xmax,y:b.ymin},{x:b.xmax,y:b.ymax},{x:b.xmin,y:b.ymax}];
const near=(a:number,b:number)=>Math.abs(a-b)<=EPS;
const inside=(a:Bounds,b:Bounds)=>a.xmin>=b.xmin-EPS&&a.ymin>=b.ymin-EPS&&a.xmax<=b.xmax+EPS&&a.ymax<=b.ymax+EPS;
const intersects=(a:Bounds,b:Bounds)=>Math.min(a.xmax,b.xmax)-Math.max(a.xmin,b.xmin)>EPS&&Math.min(a.ymax,b.ymax)-Math.max(a.ymin,b.ymin)>EPS;
function conserve(actual:number,expected:number,message:string){
 if(!Number.isFinite(actual)||Math.abs(actual-expected)>EPS*Math.max(1,expected))throw Error(message);
}
export function rectangularRoof(entities:RoofEntity[],planeIds:string[],requireConsistentSoffit=true){
 validateRoofTopology(entities.filter(e=>e.kind!=='roofSurface'));
 return resolveRectangularRoof(entities,planeIds,requireConsistentSoffit);
}
function resolveRectangularRoof(entities:RoofEntity[],planeIds:string[],requireConsistentSoffit:boolean){
 const selected=new Set(planeIds);
 const planes=entities.filter((e):e is Plane=>e.kind==='roofPlane'&&selected.has(e.id));
 if(!planes.length||planes.length!==planeIds.length||selected.size!==planeIds.length)throw Error('Select distinct existing roof planes.');
 const points=planes.flatMap(p=>p.polygon);
 const outer={xmin:Math.min(...points.map(p=>p.x)),ymin:Math.min(...points.map(p=>p.y)),xmax:Math.max(...points.map(p=>p.x)),ymax:Math.max(...points.map(p=>p.y))};
 if(!valid(outer))throw Error('Invalid roof extent.');
 // All polygons lie in the bounding rectangle; validated nonoverlap plus equal area proves coverage.
 conserve(planes.reduce((n,p)=>n+projectedArea(p.polygon),0),area(outer),'Selected planes do not fill a rectangle. Use manual surface drafting.');
 const edges=entities.filter((e):e is Edge=>e.kind==='roofEdge'&&e.planeIds.length===1&&selected.has(e.planeIds[0]));
 const boundary={} as Record<Side,{edgeIds:string[];soffit:Applicability}>;
 for(const side of sides){
  const horizontal=side==='north'||side==='south';
  const fixed=side==='north'?outer.ymin:side==='south'?outer.ymax:side==='west'?outer.xmin:outer.xmax;
  const coord=(p:Point)=>horizontal?p.y:p.x;
  const along=(p:Point)=>horizontal?p.x:p.y;
  const start=horizontal?outer.xmin:outer.ymin,end=horizontal?outer.xmax:outer.ymax;
  const runs=edges.filter(e=>near(coord(e.start),fixed)&&near(coord(e.end),fixed)).map(e=>({e,a:Math.min(along(e.start),along(e.end)),b:Math.max(along(e.start),along(e.end))})).sort((a,b)=>a.a-b.a);
  let cursor=start;
  for(const run of runs){
   if(run.e.edgeType==='unclassified'||!near(run.a,cursor)||run.b>end+EPS)throw Error('Classify and reconcile the entire '+side+' roof boundary.');
   cursor=run.b;
  }
  if(!runs.length||!near(cursor,end))throw Error('Classify the entire '+side+' roof boundary before deriving surfaces.');
  const statuses=new Set(runs.map(r=>r.e.applicability?.soffit||'unspecified'));
  if(requireConsistentSoffit&&statuses.size!==1)throw Error('Conflicting soffit applicability along '+side+' side. Use manual drafting.');
  boundary[side]={edgeIds:runs.map(r=>r.e.id),soffit:statuses.size===1?[...statuses][0]:'unspecified'};
 }
 return {outer,planes,boundary};
}
export function insetRoof(outer:Bounds,depths:Depths){
 if(!valid(outer)||sides.some(s=>!Number.isFinite(depths[s])||depths[s]<0))throw Error('Specify a nonnegative horizontal depth for every side.');
 const inner={xmin:outer.xmin+depths.west,ymin:outer.ymin+depths.north,xmax:outer.xmax-depths.east,ymax:outer.ymax-depths.south};
 if(!valid(inner))throw Error('Overhang depths must leave a positive interior footprint.');
 // North/south own corners. East/west span only the inner y extent.
 const strips:Record<Side,Bounds>={
  north:{...outer,ymax:inner.ymin},south:{...outer,ymin:inner.ymax},
  west:{xmin:outer.xmin,xmax:inner.xmin,ymin:inner.ymin,ymax:inner.ymax},
  east:{xmin:inner.xmax,xmax:outer.xmax,ymin:inner.ymin,ymax:inner.ymax}
 };
 const pieces=sides.filter(s=>valid(strips[s])).map(side=>({side,bounds:strips[side],polygon:rectanglePolygon(strips[side]),projectedSF:area(strips[side])}));
 conserve(pieces.reduce((n,p)=>n+p.projectedSF,0)+area(inner),area(outer),'Overhang partition does not conserve roof area.');
 return {inner,pieces,interiorSF:area(inner),interiorLF:2*(width(inner)+height(inner)),overhangSF:area(outer)-area(inner)};
}
export function thermalRectangles(inner:Bounds,exclusions:Bounds[]){
 if(!valid(inner)||exclusions.some(e=>!valid(e)||!inside(e,inner)))throw Error('Thermal exclusions must be valid rectangles inside the footprint.');
 for(const [i,e] of exclusions.entries())if(exclusions.slice(i+1).some(q=>intersects(e,q)))throw Error('Thermal exclusions overlap.');
 const xs=[...new Set([inner.xmin,inner.xmax,...exclusions.flatMap(e=>[e.xmin,e.xmax])])].sort((a,b)=>a-b);
 const ys=[...new Set([inner.ymin,inner.ymax,...exclusions.flatMap(e=>[e.ymin,e.ymax])])].sort((a,b)=>a-b);
 if(xs.length*ys.length>10000)throw Error('Too many thermal subdivisions. Use manual surfaces.');
 const pieces:Bounds[]=[];
 for(let i=1;i<xs.length;i++)for(let j=1;j<ys.length;j++){
  const b={xmin:xs[i-1],xmax:xs[i],ymin:ys[j-1],ymax:ys[j]};
  if(valid(b)&&!exclusions.some(e=>inside(b,e)))pieces.push(b);
 }
 if(!pieces.length)throw Error('Thermal exclusions consume the entire footprint.');
 conserve(pieces.reduce((n,b)=>n+area(b),0),area(inner)-exclusions.reduce((n,b)=>n+area(b),0),'Thermal partition does not conserve area.');
 return pieces;
}
const cross=(a:Point,b:Point,c:Point)=>(b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x);
function convex(poly:Point[]){
 const turns=poly.map((a,i)=>cross(a,poly[(i+1)%poly.length],poly[(i+2)%poly.length])).filter(v=>Math.abs(v)>EPS);
 return turns.length>0&&turns.every(v=>Math.sign(v)===Math.sign(turns[0]));
}
function clip(poly:Point[],b:Bounds):Point[]{
 let out=poly;
 for(const [axis,value,sign] of [['x',b.xmin,1],['x',b.xmax,-1],['y',b.ymin,1],['y',b.ymax,-1]] as const){
  const input=out;out=[];
  const signed=(p:Point)=>(p[axis]-value)*sign;
  for(let i=0;i<input.length;i++){
   const a=input[i],q=input[(i+1)%input.length],da=signed(a),dq=signed(q);
   if(da>=0)out.push(a);
   if((da>=0)!==(dq>=0)){
    const t=da/(da-dq);out.push({...{x:a.x+t*(q.x-a.x),y:a.y+t*(q.y-a.y)},[axis]:value});
   }
  }
  out=out.filter((p,i)=>i===0||Math.hypot(p.x-out[i-1].x,p.y-out[i-1].y)>EPS);
  if(out.length>1&&Math.hypot(out[0].x-out[out.length-1].x,out[0].y-out[out.length-1].y)<=EPS)out.pop();
 }
 return out;
}
export type ThermalPiece={polygon:Point[];planeId?:string;pitchRise:number|null;projectedSF:number;actualSF:number|null};
export function thermalPieces(rectangles:Bounds[],planes:Plane[],basis:'horizontal'|'sloped'):ThermalPiece[]{
 if(!rectangles.length||rectangles.some(b=>!valid(b)))throw Error('Specify valid thermal rectangles.');
 for(const [i,b] of rectangles.entries())if(rectangles.slice(i+1).some(q=>intersects(b,q)))throw Error('Thermal rectangles overlap.');
 if(basis==='horizontal')return rectangles.map(b=>({polygon:rectanglePolygon(b),pitchRise:0,projectedSF:area(b),actualSF:area(b)}));
 if(!planes.length||planes.some(p=>!convex(p.polygon)))throw Error('Sloped derivation requires convex roof planes. Use manual surfaces.');
 validateRoofTopology(planes);
 const pieces:ThermalPiece[]=[];
 for(const b of rectangles){
  const start=pieces.length;
  for(const p of planes){
   const polygon=clip(p.polygon,b),projectedSF=projectedArea(polygon);
   if(projectedSF<=EPS)continue;
   pieces.push({polygon,planeId:p.id,pitchRise:p.pitchRise,projectedSF,actualSF:p.pitchRise===null?null:projectedSF*slopeFactor(p.pitchRise)});
  }
  conserve(pieces.slice(start).reduce((n,p)=>n+p.projectedSF,0),area(b),'Roof planes do not cover the thermal boundary.');
 }
 return pieces;
}

type Surface=Extract<RoofEntity,{kind:'roofSurface'}>;
export type RectangularDerivationSpec=Omit<RectangularRoofDerivation,'pieceKey'|'pendingApplicability'>;
export type OrthogonalDerivationSpec=Omit<OrthogonalRoofDerivation,'pieceKey'|'pendingApplicability'>;
export type OrthogonalThermalSpec=Omit<OrthogonalThermalDerivation,'pieceKey'|'pendingApplicability'>;
export type DerivationSpec=RectangularDerivationSpec|OrthogonalDerivationSpec|OrthogonalThermalSpec;
type DerivedPiece=Pick<Surface,'polygon'|'pitchRise'> & {pieceKey:string;pendingApplicability?:true};
const sameIds=(a:string[],b:string[])=>a.length===b.length&&new Set(a).size===a.length&&a.every(id=>b.includes(id));

function rectangularDerivationSource(entities:RoofEntity[],spec:RectangularDerivationSpec){
 const r=rectangularRoof(entities,spec.planeIds,spec.purpose==='soffit');
 const edgeIds=sides.flatMap(side=>r.boundary[side].edgeIds);
 if(!sameIds(spec.edgeIds,edgeIds))throw Error('Derived roof boundary references changed. Remove or rederive surfaces.');
 return {r,inset:insetRoof(r.outer,spec.depths)};
}

export function soffitDerivationSource(entities:RoofEntity[],planeIds:string[]){
 validateRoofTopology(entities.filter(e=>e.kind!=='roofSurface'));
 return resolveSoffitDerivationSource(entities,planeIds);
}

/** Resolve the classified perimeter of an already validated committed Roof workspace. */
export const thermalDerivationSource=resolveSoffitDerivationSource;

function resolveSoffitDerivationSource(entities:RoofEntity[],planeIds:string[]){
 // Preserve the existing four-side contract, including its applicability consistency rule.
 try{return {version:1 as const,...resolveRectangularRoof(entities,planeIds,false)}}
 catch(rectangularError){
  const selected=entities.find(e=>e.kind==='roofPlane'&&planeIds.includes(e.id));
  if(selected?.kind!=='roofPlane'||!selected.roofGroupId)throw rectangularError;
  return {version:2 as const,...orthogonalRoofSource(entities,planeIds)};
 }
}

type SoffitStrip={pieceKey:string;edgeIds:string[];polygon:Point[];projectedSF:number;applicability:Applicability};
export const rectangularCornerTreatment='Confirm corner treatment: the north and south soffit runs include the corners. East and west runs stop at the inner boundary.';
export const orthogonalCornerTreatment='Confirm corner treatment: horizontal runs in the plan own the shared corner areas. Vertical runs end at the assigned corner boundaries.';

export function previewSoffitGeometry(entities:RoofEntity[],spec:DerivationSpec){
 if(spec.purpose!=='soffit'||spec.basis!=='horizontal')throw Error('Derived soffit must be horizontal.');
 if(spec.version===1){
  const {r,inset}=rectangularDerivationSource(entities,spec);
  const pieces:SoffitStrip[]=inset.pieces.map(piece=>({
   ...piece,pieceKey:piece.side,edgeIds:r.boundary[piece.side].edgeIds,applicability:r.boundary[piece.side].soffit,
  }));
  return {...inset,outer:r.outer,perimeter:rectanglePolygon(r.outer),interior:rectanglePolygon(inset.inner),pieces,
   requiresCornerConfirmation:new Set(pieces.map(strip=>strip.applicability)).size>1,
   edgeDepths:new Map(sides.flatMap(side=>r.boundary[side].edgeIds.map(id=>[id,spec.depths[side]] as const))),
  };
 }
 const source=orthogonalRoofSource(entities,spec.planeIds);
 const edgeIds=source.segments.map(s=>s.edgeId);
 const edgeDepths=new Map(spec.edgeDepths.map(({edgeId,depthFt})=>[edgeId,depthFt]));
 if(!sameIds(spec.edgeIds,edgeIds)||!sameIds(spec.edgeDepths.map(e=>e.edgeId),edgeIds)){
  throw Error('Derived roof boundary references changed. Remove or rederive surfaces.');
 }
 const geometry=orthogonalOverhang(source,edgeDepths);
 const pieces:SoffitStrip[]=geometry.pieces.map(piece=>({
  ...piece,pieceKey:piece.edgeId,edgeIds:[piece.edgeId],polygon:rectanglePolygon(piece.bounds),
 }));
 return {...geometry,outer:source.outer,perimeter:source.perimeter,interior:geometry.inner,pieces,edgeDepths};
}

/** Called at committed boundaries after ordinary topology and derived groups have been validated. */
export function validatePhysicalRoofOverhangs(entities:RoofEntity[]):void{
 const exterior=entities.filter((e):e is Edge&{physicalOverhang:NonNullable<Edge['physicalOverhang']>}=>
  e.kind==='roofEdge'&&e.physicalOverhang!==undefined);
 if(!exterior.length)return;
 const reconstructed=new Set(entities.flatMap(e=>e.kind==='roofSurface'&&e.purpose==='soffit'?e.derivation?.edgeIds??[]:[]));
 const roots=new Set(exterior.filter(e=>!reconstructed.has(e.id)).map(e=>e.planeIds[0]));
 if(!roots.size)return;

 const planes=entities.filter((e):e is Plane=>e.kind==='roofPlane');
 const polygons=planes.map(p=>p.polygon);
 const byId=new Map(planes.map(p=>[p.id,p]));
 const unspecifiedPlanes=new Set(entities.flatMap(e=>
  e.kind==='roofEdge'&&e.planeIds.length===1&&!e.physicalOverhang?e.planeIds:[]));
 const visited=new Set<string>();
 for(const root of roots){
  if(visited.has(root))continue;
  const component=new Set([root]);
  let complete=true;
  // Follow shared runs even on manually joined planes without a classified seam.
  // A corner-only contact does not join two physical specifications.
  for(const id of component){
   const polygon=byId.get(id)!.polygon;
   let exteriorFt=0,exteriorSpans=0;
   for(const [index,a] of polygon.entries()){
    const b=polygon[(index+1)%polygon.length];
    const cuts=boundaryIntervals(a,b,polygons);
    const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
    for(let i=1;i<cuts.length;i++){
     const from=cuts[i-1],span=cuts[i]-from;
     const sample=(fraction:number)=>({x:a.x+dx*(from+span*fraction),y:a.y+dy*(from+span*fraction)});
     const owners=roofBoundaryOwners(sample(1/3),sample(2/3),planes);
     if(owners.length===1){
      exteriorFt+=length*span;
      exteriorSpans++;
     }else for(const owner of owners)component.add(owner);
    }
   }
   const dimensioned=exterior.filter(e=>e.planeIds[0]===id);
   const specifiedFt=dimensioned.reduce((sum,e)=>sum+Math.hypot(e.end.x-e.start.x,e.end.y-e.start.y),0);
   // Validated single-owner, nonoverlapping edge records cover a subset of the actual exterior.
   if(unspecifiedPlanes.has(id)||exteriorFt-specifiedFt>EPS*(exteriorSpans+dimensioned.length))complete=false;
   visited.add(id);
  }
  if(!complete)continue;
  try{
   const source=resolveSoffitDerivationSource(entities,[...component]);
   const depths=new Map(exterior.filter(e=>component.has(e.planeIds[0])).map(e=>[e.id,e.physicalOverhang.depthFt]));
   if(source.version===1){
    const sideDepths={} as Depths;
    for(const side of sides){
     const edgeIds=source.boundary[side].edgeIds;
     const depth=depths.get(edgeIds[0]);
     if(depth===undefined||edgeIds.some(id=>depths.get(id)!==depth))throw Error('Each rectangular side needs one physical overhang depth.');
     sideDepths[side]=depth;
    }
    const {pieces}=insetRoof(source.outer,sideDepths);
    validatePhysicalStrips(pieces,sides.some(side=>sideDepths[side]>0&&!pieces.some(p=>p.side===side)));
   }else{
    const {pieces}=orthogonalOverhang(source,depths);
    validatePhysicalStrips(pieces.map(p=>({polygon:rectanglePolygon(p.bounds)})));
   }
  }catch(error){
   throw Error('Invalid committed physical roof overhang. '+(error instanceof Error?error.message:String(error)));
  }
 }
}

function validatePhysicalStrips(pieces:readonly {polygon:Point[]}[],missingPositiveStrip=false){
 if(missingPositiveStrip||pieces.some(piece=>!simplePolygon(piece.polygon))){
  throw Error('An overhang strip is below the supported roof geometry tolerance.');
 }
}

function verifyCommittedOverhangs(entities:RoofEntity[],spec:DerivationSpec,depths:ReadonlyMap<string,number>){
 const edges=entities.filter((e):e is Edge=>e.kind==='roofEdge'&&depths.has(e.id));
 if(spec.version===1&&!edges.some(e=>e.physicalOverhang!==undefined))return;
 if(edges.length!==depths.size||edges.some(e=>e.physicalOverhang?.depthFt!==depths.get(e.id))){
  throw Error('Derived soffit depths disagree with the committed physical overhangs.');
 }
}

function soffitPieces(geometry:ReturnType<typeof previewSoffitGeometry>,confirmed:boolean):DerivedPiece[]{
 if(geometry.requiresCornerConfirmation&&!confirmed)throw Error('Confirm mixed soffit corner allocation.');
 return geometry.pieces.filter(strip=>strip.applicability!=='excluded').map(strip=>({
  pieceKey:strip.pieceKey,polygon:strip.polygon,pitchRise:0,
  ...(strip.applicability==='unspecified'?{pendingApplicability:true as const}:{})
 }));
}

export function thermalDerivationFootprint(entities:RoofEntity[],spec:RectangularDerivationSpec|OrthogonalThermalSpec){
 if(spec.version===1){
  const {r,inset}=rectangularDerivationSource(entities,spec);
  return {planes:r.planes,outer:r.outer,perimeter:rectanglePolygon(r.outer),inner:rectanglePolygon(inset.inner),bounds:inset.inner};
 }
 const source=orthogonalRoofSource(entities,spec.planeIds);
 const edgeIds=source.segments.map(segment=>segment.edgeId);
 if(!sameIds(spec.edgeIds,edgeIds)||!sameIds(spec.edgeInsets.map(entry=>entry.edgeId),edgeIds)){
  throw Error('Derived roof boundary references changed. Remove or rederive surfaces.');
 }
 const depths=new Map(spec.edgeInsets.map(({edgeId,depthFt})=>[edgeId,depthFt]));
 const {inner}=orthogonalInset(source,depths,true);
 if(!roofPolygonContained(inner,source.perimeter))throw Error('Thermal inset extends outside the roof footprint.');
 return {planes:source.planes,outer:source.outer,perimeter:source.perimeter,inner,bounds:polygonEnvelope(inner)};
}

function boundsIntersection(a:Bounds,b:Bounds):Bounds{
 return {xmin:Math.max(a.xmin,b.xmin),xmax:Math.min(a.xmax,b.xmax),ymin:Math.max(a.ymin,b.ymin),ymax:Math.min(a.ymax,b.ymax)};
}
const positiveBounds=(b:Bounds)=>width(b)>0&&height(b)>0;

function orthogonalThermalRectangles(inner:Point[],exclusions:Bounds[]):Bounds[]{
 const domain=orthogonalPolygonPieces(inner);
 if(exclusions.some(b=>!valid(b)||!roofPolygonContained(rectanglePolygon(b),inner))){
  throw Error('Thermal exclusions must be valid rectangles inside the actual thermal footprint.');
 }
 for(const [i,b] of exclusions.entries()){
  if(exclusions.slice(i+1).some(other=>positiveBounds(boundsIntersection(b,other))))throw Error('Thermal exclusions overlap.');
  const covered=domain.map(cell=>boundsIntersection(cell,b)).filter(positiveBounds);
  conserve(covered.reduce((sum,cell)=>sum+area(cell),0),area(b),'Thermal exclusion extends outside the actual thermal footprint.');
 }
 let cells=0;
 const net=domain.flatMap(b=>{
  const cuts=exclusions.map(e=>boundsIntersection(e,b)).filter(positiveBounds);
  const xs=[...new Set([b.xmin,b.xmax,...cuts.flatMap(e=>[e.xmin,e.xmax])])].sort((a,z)=>a-z);
  const ys=[...new Set([b.ymin,b.ymax,...cuts.flatMap(e=>[e.ymin,e.ymax])])].sort((a,z)=>a-z);
  cells+=(xs.length-1)*(ys.length-1);
  if(cells>10000)throw Error('Too many thermal subdivisions. Use manual surfaces.');
  const kept:Bounds[]=[];
  // Every disjoint cell belongs to one interior strip. Exclusion sides are cuts,
  // so a cell is covered entirely or left entirely in the thermal footprint.
  for(let i=1;i<xs.length;i++)for(let j=1;j<ys.length;j++){
   const cell={xmin:xs[i-1],xmax:xs[i],ymin:ys[j-1],ymax:ys[j]};
   if(cuts.some(e=>cell.xmin>=e.xmin&&cell.xmax<=e.xmax&&cell.ymin>=e.ymin&&cell.ymax<=e.ymax))continue;
   if(!valid(cell))throw Error('A thermal region is below the supported roof geometry tolerance.');
   kept.push(cell);
  }
  return kept;
 });
 if(!net.length)throw Error('Thermal exclusions consume the entire footprint.');
 conserve(net.reduce((sum,b)=>sum+area(b),0),projectedArea(inner)-exclusions.reduce((sum,b)=>sum+area(b),0),'Thermal partition does not conserve area.');
 return net;
}

function orderedPolygon(points:Point[]):Point[]{
 const first=points.reduce((best,p,i)=>p.x<points[best].x||p.x===points[best].x&&p.y<points[best].y?i:best,0);
 const ordered=[...points.slice(first),...points.slice(0,first)];
 const signed=ordered.reduce((sum,p,i)=>{
  const q=ordered[(i+1)%ordered.length],o=ordered[0];
  return sum+(p.x-o.x)*(q.y-o.y)-(p.y-o.y)*(q.x-o.x);
 },0);
 return signed<0?[ordered[0],...ordered.slice(1).reverse()]:ordered;
}

/** Convex clipping stays on the existing path. Split concave generated faces into ears first. */
function convexThermalFaces(polygon:Point[]):Point[][]{
 const points=orderedPolygon(polygon);
 if(convex(points))return [points];
 const result:Point[][]=[];
 while(points.length>3){
  const ear=points.findIndex((b,i)=>{
   const a=points[(i+points.length-1)%points.length],c=points[(i+1)%points.length];
   return cross(a,b,c)>EPS&&!points.some(p=>p!==a&&p!==b&&p!==c&&
    cross(a,b,p)>=-EPS&&cross(b,c,p)>=-EPS&&cross(c,a,p)>=-EPS);
  });
  if(ear<0)throw Error('Cannot partition a source roof plane for sloped insulation. Use manual surfaces.');
  result.push([points[(ear+points.length-1)%points.length],points[ear],points[(ear+1)%points.length]]);
  points.splice(ear,1);
 }
 if(projectedArea(points)>EPS)result.push(points);
 conserve(result.reduce((sum,p)=>sum+projectedArea(p),0),projectedArea(polygon),'Source roof plane partition does not conserve area.');
 return result;
}

function orthogonalThermalPieces(rectangles:Bounds[],planes:Plane[],basis:'horizontal'|'sloped'):DerivedPiece[]{
 const piece=(points:Point[],pitchRise:number|null,planeId:string|null)=>{
  const polygon=orderedPolygon(points);
  return {polygon,pitchRise,pieceKey:JSON.stringify([planeId,polygon.map(p=>[p.x,p.y])])};
 };
 if(basis==='horizontal')return rectangles.map(b=>piece(rectanglePolygon(b),0,null));
 if(planes.reduce((sum,p)=>sum+p.polygon.length,0)*rectangles.length>200000){
  throw Error('Too many source subdivisions for automatic sloped insulation. Use manual surfaces.');
 }
 const faces=[...planes].sort((a,b)=>a.id.localeCompare(b.id)).map(plane=>({plane,parts:convexThermalFaces(plane.polygon)}));
 return rectangles.flatMap(b=>{
  const clipped=faces.flatMap(({plane,parts})=>parts.flatMap(part=>{
   const polygon=clip(part,b);
   return projectedArea(polygon)>EPS?[piece(polygon,plane.pitchRise,plane.id)]:[];
  }));
  conserve(clipped.reduce((sum,p)=>sum+projectedArea(p.polygon),0),area(b),'Roof planes do not cover the thermal boundary.');
  return clipped;
 });
}

/** Reconstruct geometry from current source, never from saved quantity totals. */
export function reconstructRoofSurfaces(entities:RoofEntity[],spec:DerivationSpec):DerivedPiece[]{
 if(spec.purpose==='soffit'){
  const geometry=previewSoffitGeometry(entities,spec);
  verifyCommittedOverhangs(entities,spec,geometry.edgeDepths);
  return soffitPieces(geometry,spec.cornersConfirmed);
 }
 if(!spec.boundaryConfirmed||!spec.material)throw Error('Confirm thermal boundary and insulation material.');
 if(spec.version===2){
  const {inner,planes}=thermalDerivationFootprint(entities,spec);
  return orthogonalThermalPieces(orthogonalThermalRectangles(inner,spec.exclusions),planes,spec.basis);
 }
 const {r,inset}=rectangularDerivationSource(entities,spec);
 const rects=thermalRectangles(inset.inner,spec.exclusions);
 return rects.flatMap((b,i)=>thermalPieces([b],[...r.planes].sort((a,b)=>a.id.localeCompare(b.id)),spec.basis).map(p=>({pieceKey:JSON.stringify([i,p.planeId??null]),polygon:p.polygon,pitchRise:p.pitchRise})));
}
function samePolygon(a:Point[],b:Point[]){
 return a.length===b.length&&a.every((p,i)=>near(p.x,b[i].x)&&near(p.y,b[i].y));
}
/** Called after structural and ordinary topology validation. */
export function validateDerivedRoofSurfaces(entities:RoofEntity[]):void{
 const groups=new Map<string,Surface[]>();
 for(const e of entities)if(e.kind==='roofSurface'&&e.derivation){
  const group=groups.get(e.derivation.groupId)||[];group.push(e);groups.set(e.derivation.groupId,group);
 }
 for(const group of groups.values()){
  const spec=group[0].derivation!;
  const expected=reconstructRoofSurfaces(entities,spec);
  if(expected.length!==group.length)throw Error('Incomplete or stale derived roof group. Remove or rederive surfaces.');
  for(const p of expected){
   const actual=group.find(e=>e.derivation!.pieceKey===p.pieceKey);
   if(!actual||actual.pitchRise!==p.pitchRise||actual.derivation!.pendingApplicability!==p.pendingApplicability||!samePolygon(actual.polygon,p.polygon))throw Error('Stale derived roof surface. Remove or rederive surfaces.');
  }
 }
}

function buildDerivedSurfaces(spec:DerivationSpec,expected:DerivedPiece[],previous:Surface[],id:()=>string):Surface[]{
 const retained=new Map(previous.map(e=>[e.derivation!.pieceKey,e]));
 return expected.map(p=>{
  const prior=retained.get(p.pieceKey);
  const key=prior?.id??id();
  const parameters=spec.version===1
   ? {...spec,depths:{...spec.depths},exclusions:spec.exclusions.map(b=>({...b}))}
   : spec.purpose==='insulation'
   ? {...spec,edgeInsets:spec.edgeInsets.map(entry=>({...entry})),exclusions:spec.exclusions.map(b=>({...b}))}
   : {...spec,edgeDepths:spec.edgeDepths.map(entry=>({...entry}))};
  return {
   id:key,physicalId:prior?.physicalId??key,assemblyId:prior?.assemblyId??key,
   source:prior?.source??{reference:'Derived '+spec.purpose,note:spec.version===1?'Confirmed rectangular roof derivation v1':'Confirmed orthogonal roof derivation v2'},
   kind:'roofSurface',purpose:spec.purpose,surfaceBasis:spec.basis,
   polygon:p.polygon.map(q=>({...q})),pitchRise:p.pitchRise,
   ...(spec.purpose==='insulation'&&spec.material!==undefined?{insulationType:spec.material}:{}),
   ...(spec.purpose==='insulation'&&spec.thicknessFt!==undefined?{depthFt:spec.thicknessFt}:{}),
   derivation:{...parameters,planeIds:[...spec.planeIds],edgeIds:[...spec.edgeIds],pieceKey:p.pieceKey,...(p.pendingApplicability?{pendingApplicability:true as const}:{})}
  };
 });
}
function commitOverhangDepths(entities:RoofEntity[],depths:ReadonlyMap<string,number>):RoofEntity[]{
 return entities.map(e=>{
  if(e.kind!=='roofEdge')return e;
  const depthFt=depths.get(e.id);
  return depthFt===undefined||e.physicalOverhang?.depthFt===depthFt?e:{...e,physicalOverhang:{version:1,depthFt}};
 });
}

/** Commit physical dimensions and any finished surfaces as a single validated candidate. */
export function applySoffitDerivation(entities:RoofEntity[],spec:DerivationSpec,id:()=>string):RoofEntity[]{
 validateRoofTopology(entities);
 const previous=entities.filter((e):e is Surface=>e.kind==='roofSurface'&&e.derivation?.groupId===spec.groupId);
 if(previous.some(e=>e.purpose!=='soffit'||!sameIds(e.derivation!.planeIds,spec.planeIds)||
   !sameIds(e.derivation!.edgeIds,spec.edgeIds)))throw Error('Soffit replacement must match its existing roof source.');
 if(spec.version===2&&spec.purpose!=='soffit')throw Error('Derived soffit must be horizontal.');
 const geometry=previewSoffitGeometry(entities,spec);
 validatePhysicalStrips(geometry.pieces,
  spec.version===1&&sides.some(side=>spec.depths[side]>0&&!geometry.pieces.some(piece=>piece.pieceKey===side)));
 const remaining=entities.filter(e=>!(e.kind==='roofSurface'&&e.derivation?.groupId===spec.groupId));
 const next=[...commitOverhangDepths(remaining,geometry.edgeDepths),...buildDerivedSurfaces(spec,soffitPieces(geometry,spec.cornersConfirmed),previous,id)];
 validateRoofTopology(next);
 return next;
}
/** Pure transaction candidate. Caller commits the returned array as one history entry.
 * Existing groups may be replaced only by an explicitly matching group ID.
 * Retain identities for unchanged piece keys; never mutate the input array.
 */
export function replaceDerivedRoofGroup(entities:RoofEntity[],spec:DerivationSpec,id:()=>string):RoofEntity[]{
 validateRoofTopology(entities);
 const previous=entities.filter((e):e is Surface=>e.kind==='roofSurface'&&e.derivation?.groupId===spec.groupId);
 if(previous.length&&previous[0].purpose!==spec.purpose)throw Error('Cannot change a derived group purpose. Remove it explicitly first.');
 if(spec.version===2&&spec.purpose==='insulation'&&previous.some(e=>e.derivation?.version!==2||
   !sameIds(e.derivation.planeIds,spec.planeIds)||!sameIds(e.derivation.edgeIds,spec.edgeIds))){
  throw Error('Insulation replacement must match its existing roof source.');
 }
 const remaining=entities.filter(e=>!(e.kind==='roofSurface'&&e.derivation?.groupId===spec.groupId));
 const expected=reconstructRoofSurfaces(remaining,spec);
 if(!expected.length)throw Error('No included derived surfaces. Remove the existing group explicitly if required.');
 const next=[...remaining,...buildDerivedSurfaces(spec,expected,previous,id)];
 validateRoofTopology(next);
 return next;
}

/** Reconcile dependent soffit for an edge-applicability proposal. The caller still measures the complete result. */
export function reconcileDerivedSoffit(
 committed:RoofEntity[],proposed:RoofEntity[],confirmCorners:boolean,id:()=>string,
):{next:RoofEntity[]|null;groupIds:string[];requiresCornerConfirmation:boolean;cornerTreatments:string[]}{
 const committedEdges=new Map(committed.filter((e):e is Edge=>e.kind==='roofEdge').map(edge=>[edge.id,edge]));
 const changedEdgeIds=new Set(proposed.flatMap(entity=>{
  if(entity.kind!=='roofEdge')return [];
  const prior=committedEdges.get(entity.id);
  return prior&&(prior.applicability?.soffit??'unspecified')!==(entity.applicability?.soffit??'unspecified')?[entity.id]:[];
 }));
 const groups=new Map<string,Surface[]>();
 for(const entity of committed){
  if(entity.kind!=='roofSurface'||entity.purpose!=='soffit'||!entity.derivation?.edgeIds.some(edgeId=>changedEdgeIds.has(edgeId)))continue;
  const groupId=entity.derivation.groupId;
  const group=groups.get(groupId)??[];
  group.push(entity);
  groups.set(groupId,group);
 }
 if(!groups.size)return {next:proposed,groupIds:[],requiresCornerConfirmation:false,cornerTreatments:[]};
 validateRoofTopology(committed);

 const affected=[...groups.values()].flatMap(previous=>{
  const {pieceKey: _pieceKey,pendingApplicability: _pendingApplicability,...spec}=previous[0].derivation!;
  const geometry=previewSoffitGeometry(proposed,spec);
  if(!geometry.pieces.some(strip=>strip.edgeIds.some(edgeId=>changedEdgeIds.has(edgeId)))&&
     !geometry.requiresCornerConfirmation)return [];
  return [{previous,spec,geometry}];
 });
 const groupIds=affected.map(group=>group.spec.groupId);
 const cornerTreatments=[...new Set(affected.filter(group=>group.geometry.requiresCornerConfirmation).map(
  group=>group.spec.version===1?rectangularCornerTreatment:orthogonalCornerTreatment,
 ))];
 const requiresCornerConfirmation=cornerTreatments.length>0;
 if(requiresCornerConfirmation&&!confirmCorners)return {next:null,groupIds,requiresCornerConfirmation,cornerTreatments};
 if(!affected.length)return {next:proposed,groupIds,requiresCornerConfirmation,cornerTreatments};

 const replaced=new Set(groupIds);
 const depthsToRetain=new Map<string,number>();
 const updated=affected.flatMap(({spec,previous,geometry})=>{
  const confirmedSpec={...spec,cornersConfirmed:geometry.requiresCornerConfirmation&&confirmCorners};
  const pieces=soffitPieces(geometry,confirmedSpec.cornersConfirmed);
  if(!pieces.length)for(const [edgeId,depth] of geometry.edgeDepths){
   if(depthsToRetain.has(edgeId)&&depthsToRetain.get(edgeId)!==depth){
    throw Error('Conflicting legacy soffit depths require deliberate reconciliation before exclusion.');
   }
   depthsToRetain.set(edgeId,depth);
  }
  return buildDerivedSurfaces(confirmedSpec,pieces,previous,id);
 });
 const remaining=proposed.filter(entity=>!(entity.kind==='roofSurface'&&entity.derivation&&replaced.has(entity.derivation.groupId)));
 const next=[...commitOverhangDepths(remaining,depthsToRetain),...updated];
 validateRoofTopology(next);
 return {next,groupIds,requiresCornerConfirmation,cornerTreatments};
}
/** Explicit complete group removal, preserving independent surfaces and source geometry. */
export function removeDerivedRoofGroup(entities:RoofEntity[],groupId:string):RoofEntity[]{
 validateRoofTopology(entities);
 const next=entities.filter(e=>!(e.kind==='roofSurface'&&e.derivation?.groupId===groupId));
 if(next.length===entities.length)throw Error('Derived roof group not found.');
 validateRoofTopology(next);
 return next;
}

/**
 * Reconcile derived soffit and thermal insulation groups when an assembly's
 * plane/edge topology changes atomically (e.g., Hip <-> Gable end flip).
 */
export function reconcileDerivedSurfacesForTopologyChange(
 previousEntities:readonly RoofEntity[],
 updatedGeometryEntities:readonly RoofEntity[],
 mapping:{
  oldPlaneIds:readonly string[];
  newPlaneIds:readonly string[];
  replacedEdgeIds:readonly string[];
  replacementEdgeIds:readonly string[];
 },
 id:()=>string,
):RoofEntity[]{
 const groups=new Map<string,Surface[]>();
 for(const entity of previousEntities){
  if(entity.kind!=='roofSurface'||!entity.derivation)continue;
  if(!sameIds(entity.derivation.planeIds,[...mapping.oldPlaneIds]))continue;
  const list=groups.get(entity.derivation.groupId)??[];
  list.push(entity);
  groups.set(entity.derivation.groupId,list);
 }
 if(!groups.size)return [...updatedGeometryEntities];

 const replacedSet=new Set(mapping.replacedEdgeIds);
 const matchedGroupIds=new Set(groups.keys());
 const baseEntities=updatedGeometryEntities.filter(
  e=>!(e.kind==='roofSurface'&&e.derivation&&matchedGroupIds.has(e.derivation.groupId)),
 );
 const rebuilt:Surface[]=[];

 for(const previous of groups.values()){
  const {pieceKey:_pk,pendingApplicability:_pa,...baseSpec}=previous[0].derivation!;
  const nextPlaneIds=[...mapping.newPlaneIds];
  const nextEdgeIds=[
   ...baseSpec.edgeIds.filter(edgeId=>!replacedSet.has(edgeId)),
   ...mapping.replacementEdgeIds,
  ];
  let nextSpec:DerivationSpec;
  if(baseSpec.version===1){
   nextSpec={
    ...baseSpec,
    planeIds:nextPlaneIds,
    edgeIds:nextEdgeIds,
    cornersConfirmed:baseSpec.purpose==='soffit'?true:baseSpec.cornersConfirmed,
   };
  }else if(baseSpec.purpose==='soffit'){
   const inheritedDepth=baseSpec.edgeDepths.find(d=>replacedSet.has(d.edgeId))?.depthFt??0;
   const nextEdgeDepths=[
    ...baseSpec.edgeDepths.filter(d=>!replacedSet.has(d.edgeId)),
    ...mapping.replacementEdgeIds.map(edgeId=>({edgeId,depthFt:inheritedDepth})),
   ];
   nextSpec={
    ...baseSpec,
    planeIds:nextPlaneIds,
    edgeIds:nextEdgeIds,
    edgeDepths:nextEdgeDepths,
    cornersConfirmed:true,
   };
  }else{
   const inheritedInset=baseSpec.edgeInsets.find(d=>replacedSet.has(d.edgeId))?.depthFt??0;
   const nextEdgeInsets=[
    ...baseSpec.edgeInsets.filter(d=>!replacedSet.has(d.edgeId)),
    ...mapping.replacementEdgeIds.map(edgeId=>({edgeId,depthFt:inheritedInset})),
   ];
   nextSpec={
    ...baseSpec,
    planeIds:nextPlaneIds,
    edgeIds:nextEdgeIds,
    edgeInsets:nextEdgeInsets,
   };
  }
  const expected=reconstructRoofSurfaces(baseEntities,nextSpec);
  rebuilt.push(...buildDerivedSurfaces(nextSpec,expected,previous,id));
 }
 return [...baseEntities,...rebuilt];
}
