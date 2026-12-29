import {resizeRectangle} from '../precisionDrafting';
import type {Point,RoofEntity} from './measurementTypes';
import {validateCommittedRoofTopology,validateRoofTopology,boundaryIntervals,roofBoundaryOwners,verticalChange} from './roofMeasurements';
import {reconstructRoofSurfaces} from './roofDerivation';
export const roofPoints=(e:RoofEntity):Point[]=>'polygon' in e?e.polygon:[e.start,e.end];
export const segmentDistance=(p:Point,a:Point,b:Point)=>{
 const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;
 const t=l?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l)):0;
 const q={x:a.x+t*dx,y:a.y+t*dy};return {point:q,distance:Math.hypot(p.x-q.x,p.y-q.y)};
};
const segments=(p:Point[])=>p.map((a,i)=>[a,p[(i+1)%p.length]] as const);
export type RoofSnap={point:Point;type:'node'|'edge'|'grid'|'free'};
export function roofSnap(p:Point,entities:RoofEntity[],tolerance:number,grid:number|null,locked?:RoofSnap|null,breakout=tolerance*2,eligible:(q:Point)=>boolean=()=>true):RoofSnap {
 if(locked&&locked.type==='node'&&eligible(locked.point)&&Math.hypot(p.x-locked.point.x,p.y-locked.point.y)<=breakout)return locked;
 let best:Point|null=null,d=tolerance;
 for(const e of entities)for(const q of roofPoints(e)){const n=Math.hypot(p.x-q.x,p.y-q.y);if(eligible(q)&&n<=d){d=n;best=q}}
 if(best)return {point:{...best},type:'node'};
 for(const e of entities)for(const [a,b] of ('polygon' in e?segments(e.polygon):[[e.start,e.end]])){const q=segmentDistance(p,a,b);if(eligible(q.point)&&q.distance<=d){d=q.distance;best=q.point}}
 if(best)return {point:{...best},type:'edge'};
 return grid&&grid>0?{point:{x:Math.round(p.x/grid)*grid,y:Math.round(p.y/grid)*grid},type:'grid'}:{point:p,type:'free'};
}
export function snapRoofPoint(p:Point,entities:RoofEntity[],tolerance:number,grid:number|null):Point {
 return roofSnap(p,entities,tolerance,grid).point;
}
export function boundaryAt(p:Point,entities:RoofEntity[],tolerance:number){
 let best:{start:Point;end:Point;distance:number}|undefined;
 for(const e of entities)if(e.kind==='roofPlane')for(const [a,b] of segments(e.polygon)){
  const d=segmentDistance(p,a,b).distance;
  if(d<=tolerance&&(!best||d<best.distance))best={start:a,end:b,distance:d};
 }
 if(!best)return null;
 const {start,end}=best;
 const planes=entities.filter((e):e is Extract<RoofEntity,{kind:'roofPlane'}>=>e.kind==='roofPlane');
 const ts=boundaryIntervals(start,end,planes.map(e=>e.polygon));
 const dx=end.x-start.x,dy=end.y-start.y;
 const t=Math.max(0,Math.min(1,((p.x-start.x)*dx+(p.y-start.y)*dy)/(dx*dx+dy*dy)));
 const i=Math.max(0,Math.min(ts.length-2,ts.findIndex((v,j)=>j>0&&v>=t)-1));
 const point=(t:number)=>({x:start.x+dx*t,y:start.y+dy*t});
 const a=point(ts[i]),b=point(ts[i+1]);
 return {start:a,end:b,planeIds:roofBoundaryOwners(a,b,planes)};
}
export function moveRoofVertex(entities:RoofEntity[],id:string,index:number,next:Point):RoofEntity[]{
 const e=entities.find(e=>e.id===id);if(!e||!('polygon' in e)||!e.polygon[index])throw Error('Select a polygon vertex');
 if(e.kind==='roofSurface'&&e.derivation)throw Error('Derived surfaces must be revised through their complete derivation group.');
 const p=e.polygon[index],same=(q:Point)=>Math.hypot(p.x-q.x,p.y-q.y)<1e-6;
 const moved=entities.map(q=>{
  if(q.id===id&&'polygon' in q){const polygon=q.polygon.map((v,i)=>i===index?next:v);if(q.kind==='roofPlane'&&index===0&&q.elevationFt!==null){const dz=verticalChange(p,next,q.pitchRise,q.slopeDegrees);if(dz===null)throw Error('Specify slope before moving the elevation reference vertex.');return {...q,polygon,elevationFt:q.elevationFt+dz};}return {...q,polygon};}
  if(e.kind==='roofPlane'&&q.kind==='roofEdge'&&q.planeIds.includes(id))return {...q,start:same(q.start)?next:q.start,end:same(q.end)?next:q.end};
  return q;
 });
 validateCommittedRoofTopology(moved);return moved;
}

export function resizeRoofRectangle(entities:RoofEntity[],id:string,width:number,depth:number):RoofEntity[]{
 const e=entities.find(q=>q.id===id);
 if(!e||!('polygon' in e))throw Error('Select a rectangular roof area.');
 if(e.kind==='roofSurface'&&e.derivation)throw Error('Derived surfaces must be revised through their complete derivation group.');
 if(e.kind==='roofPlane'&&entities.some(q=>(q.kind==='roofEdge'&&q.planeIds.includes(id))||(q.kind==='roofOpening'&&q.planeId===id)))throw Error('Remove dependent edges/openings before resizing a roof plane.');
 const polygon=resizeRectangle(e.polygon,width,depth);
 const next=entities.map(q=>q.id===id?{...e,polygon}:q);
 validateRoofTopology(next);return next;
}

/**
 * Returns true if a Roof entity supports single-vertex editing via `Edit vertex` (`roof_vertex`).
 * Scoped explicitly to standalone manual polygons (manual `roofPlane` without `roofGroupId`,
 * manual `roofSurface` without `derivation`, and `roofOpening`).
 */
export function isRoofVertexEditable(entity: RoofEntity): boolean {
 if (entity.kind === 'roofPlane') return !entity.roofGroupId;
 if (entity.kind === 'roofSurface') return !entity.derivation;
 if (entity.kind === 'roofOpening') return true;
 return false;
}

export interface RoofMoveResolution {
 /** Complete atomic set of Roof entity IDs that must translate together. */
 movedIds: Set<string>;
 /** Normalized post-drag selection IDs (preserves single manual entity ID, or expands to assembly). */
 selectionIds: string[];
}

/**
 * Resolve the atomic set of Roof entities to translate together for a rigid
 * `Select & Move` drag (`CAD-EDIT-R1`):
 * - Clicking/dragging a `roofOpening` alone performs a contained slide inside its parent plane.
 * - Dragging any member of a generated `roofGroupId` assembly expands atomically to all planes,
 *   edges, child openings, and derived soffit/insulation surfaces of that assembly.
 * - Dragging a standalone manual `roofPlane` carries its child edges, openings, connected manual
 *   planes across shared edges, and any derived surfaces referencing it.
 * - Dragging a standalone manual `roofSurface` (`!derivation`) moves it individually.
 */
export function resolveRoofMovingIds(
 entities: readonly RoofEntity[],
 selectedIds: readonly string[]
): RoofMoveResolution {
 const byId = new Map(entities.map((e) => [e.id, e]));
 const uniqueSelected: string[] = [];
 const seen = new Set<string>();
 for (const id of selectedIds) {
  if (byId.has(id) && !seen.has(id)) {
   seen.add(id);
   uniqueSelected.push(id);
  }
 }

 if (uniqueSelected.length === 0) {
  return { movedIds: new Set(), selectionIds: [] };
 }

 // Solo roofOpening drag -> contained slide within parent roofPlane (mirrors ELEV-R1-C opening drag)
 if (uniqueSelected.every((id) => byId.get(id)?.kind === 'roofOpening')) {
  return { movedIds: new Set(uniqueSelected), selectionIds: uniqueSelected };
 }

 const movedIds = new Set<string>(uniqueSelected);
 let touchedAssembly = false;

 let changed = true;
 while (changed) {
  changed = false;
  const activeGroups = new Set<string>();
  const activeDerivationGroups = new Set<string>();

  for (const id of movedIds) {
   const e = byId.get(id);
   if (!e) continue;
   if ((e.kind === 'roofPlane' || e.kind === 'roofEdge') && e.roofGroupId) {
    activeGroups.add(e.roofGroupId);
    touchedAssembly = true;
   }
   if (e.kind === 'roofEdge') {
    for (const pid of e.planeIds) {
     if (byId.has(pid) && !movedIds.has(pid)) {
      movedIds.add(pid);
      changed = true;
     }
    }
   }
   if (e.kind === 'roofSurface' && e.derivation) {
    activeDerivationGroups.add(e.derivation.groupId);
    for (const pid of e.derivation.planeIds) {
     if (byId.has(pid) && !movedIds.has(pid)) {
      movedIds.add(pid);
      changed = true;
     }
    }
    for (const eid of e.derivation.edgeIds) {
     if (byId.has(eid) && !movedIds.has(eid)) {
      movedIds.add(eid);
      changed = true;
     }
    }
   }
  }

  for (const e of entities) {
   if (movedIds.has(e.id)) continue;
   if ((e.kind === 'roofPlane' || e.kind === 'roofEdge') && e.roofGroupId && activeGroups.has(e.roofGroupId)) {
    movedIds.add(e.id);
    changed = true;
    continue;
   }
   if (e.kind === 'roofEdge' && e.planeIds.some((pid) => movedIds.has(pid))) {
    movedIds.add(e.id);
    changed = true;
    continue;
   }
   if (e.kind === 'roofOpening' && movedIds.has(e.planeId)) {
    movedIds.add(e.id);
    changed = true;
    continue;
   }
   if (
    e.kind === 'roofSurface' &&
    e.derivation &&
    (activeDerivationGroups.has(e.derivation.groupId) ||
     e.derivation.planeIds.some((pid) => movedIds.has(pid)) ||
     e.derivation.edgeIds.some((eid) => movedIds.has(eid)))
   ) {
    movedIds.add(e.id);
    changed = true;
   }
  }
 }

 // Post-drag selection normalization:
 // - If a single standalone manual plane or manual surface was dragged, preserve its single ID
 //   so Inspector cards and Edit vertex resolve directly.
 // - If a generated assembly was dragged (or multi-selection was dragged), select all moved IDs.
 const isSingleStandaloneTarget =
  uniqueSelected.length === 1 &&
  !touchedAssembly &&
  (() => {
   const target = byId.get(uniqueSelected[0]);
   return (
    (target?.kind === 'roofPlane' && !target.roofGroupId) ||
    (target?.kind === 'roofSurface' && !target.derivation)
   );
  })();

 const selectionIds = isSingleStandaloneTarget
  ? uniqueSelected
  : touchedAssembly
    ? entities
        .filter(
          (e) =>
            movedIds.has(e.id) &&
            (e.kind === 'roofPlane' || e.kind === 'roofEdge' || seen.has(e.id))
        )
        .map((e) => e.id)
    : entities.filter((e) => movedIds.has(e.id)).map((e) => e.id);

 return { movedIds, selectionIds };
}

export type RoofTranslateResult =
 | {
    ok: true;
    entities: RoofEntity[];
    movedIds: Set<string>;
    selectionIds: string[];
   }
 | {
    ok: false;
    reason: string;
    previewEntities: RoofEntity[];
    movedIds: Set<string>;
    selectionIds: string[];
   };

/**
 * Atomically translate selected Roof entities (and their assembly/derived dependents,
 * including world-space `derivation.exclusions` bounds) by `(dx, dy)` in canonical feet.
 * Validates the candidate via `validateCommittedRoofTopology` before succeeding.
 */
export function translateRoofEntities(
 entities: readonly RoofEntity[],
 selectedIds: readonly string[],
 dx: number,
 dy: number
): RoofTranslateResult {
 if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
  return {
   ok: false,
   reason: 'Invalid translation offset.',
   previewEntities: [...entities],
   movedIds: new Set(),
   selectionIds: [],
  };
 }

 const { movedIds, selectionIds } = resolveRoofMovingIds(entities, selectedIds);
 if (movedIds.size === 0) {
  return {
   ok: false,
   reason: 'Select roof geometry to move.',
   previewEntities: [...entities],
   movedIds,
   selectionIds,
  };
 }

 const shiftPoint = (p: Point): Point => ({ x: p.x + dx, y: p.y + dy });

 const next: RoofEntity[] = entities.map((e) => {
  if (!movedIds.has(e.id)) return e;
  if (e.kind === 'roofEdge') {
   return {
    ...e,
    start: shiftPoint(e.start),
    end: shiftPoint(e.end),
   };
  }
  if (e.kind === 'roofSurface' && e.derivation) {
   const d = e.derivation;
   const nextDerivation =
    'exclusions' in d
     ? {
        ...d,
        exclusions: d.exclusions.map((b) => ({
         xmin: b.xmin + dx,
         ymin: b.ymin + dy,
         xmax: b.xmax + dx,
         ymax: b.ymax + dy,
        })),
       }
     : d;
   return {
    ...e,
    polygon: e.polygon.map(shiftPoint),
    derivation: nextDerivation,
   };
  }
  return {
   ...e,
   polygon: e.polygon.map(shiftPoint),
  };
 });

 // Reconcile world-coordinate `pieceKey` values on moved v2 orthogonal thermal derivations
 // (`JSON.stringify([planeId, polygon])`) against `reconstructRoofSurfaces` while preserving
 // exact entity/physical/assembly identities and source metadata.
 const movedV2ThermalGroups = new Map<string, Extract<RoofEntity, { kind: 'roofSurface' }>[]>();
 for (const e of next) {
  if (
   movedIds.has(e.id) &&
   e.kind === 'roofSurface' &&
   e.derivation?.version === 2 &&
   e.derivation.purpose === 'insulation'
  ) {
   const grp = movedV2ThermalGroups.get(e.derivation.groupId) ?? [];
   grp.push(e);
   movedV2ThermalGroups.set(e.derivation.groupId, grp);
  }
 }
 if (movedV2ThermalGroups.size > 0) {
  const polyMatch = (a: Point[], b: Point[]) => {
   if (a.length !== b.length) return false;
   // Check cyclic equivalence within 1e-5 ft (handles any floating-point shift)
   for (let off = 0; off < a.length; off++) {
    let ok = true;
    for (let i = 0; i < a.length; i++) {
     const p = a[(i + off) % a.length];
     const q = b[i];
     if (Math.hypot(p.x - q.x, p.y - q.y) > 1e-5) {
      ok = false;
      break;
     }
    }
    if (ok) return true;
   }
   return false;
  };
  try {
   const reconciledById = new Map<string, RoofEntity>();
   for (const group of movedV2ThermalGroups.values()) {
    const { pieceKey: _pk, pendingApplicability: _pa, ...spec } = group[0].derivation!;
    const expected = reconstructRoofSurfaces(next, spec);
    if (expected.length !== group.length) continue;
    const used = new Set<number>();
    for (const surface of group) {
     const matchIdx = expected.findIndex(
      (exp, idx) =>
       !used.has(idx) &&
       exp.pitchRise === surface.pitchRise &&
       polyMatch(surface.polygon, exp.polygon)
     );
     if (matchIdx < 0) continue;
     used.add(matchIdx);
     const exp = expected[matchIdx];
     reconciledById.set(surface.id, {
      ...surface,
      polygon: exp.polygon.map((pt) => ({ ...pt })),
      derivation: {
       ...surface.derivation!,
       pieceKey: exp.pieceKey,
      },
     });
    }
   }
   for (let i = 0; i < next.length; i++) {
    const replacement = reconciledById.get(next[i].id);
    if (replacement) next[i] = replacement;
   }
  } catch {
   // Defer error reporting to `validateCommittedRoofTopology` below
  }
 }

 try {
  validateCommittedRoofTopology(next);
 } catch (err) {
  return {
   ok: false,
   reason: err instanceof Error ? err.message : String(err),
   previewEntities: next,
   movedIds,
   selectionIds,
  };
 }

 return {
  ok: true,
  entities: next,
  movedIds,
  selectionIds,
 };
}
