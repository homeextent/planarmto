import {length,compare,ratio} from '../engine/roofPolygonDimensions';
import {reconstruct,coordinate,reject,type Dimension,type Draft} from '../engine/roofPolygonDraftCore';
export {Rejection,coordinate,reconstruct,realize,verifyReplay} from '../engine/roofPolygonDraftCore';
export type {Axis,World,Exact,Step,Closing,Dimension,Draft} from '../engine/roofPolygonDraftCore';

export function confirm(step:Omit<Dimension,'accepted'>):Dimension{
  return Object.freeze({...step,accepted:Object.freeze(length(step.text,step.mode==='metric'))});
}
export function removeLast(d:Draft):Draft|null {
  if(d.closingDimension)return {...d,revision:d.revision+1,closure:undefined,closingDimension:undefined};
  return d.steps.length?{...d,steps:d.steps.slice(0,-1),revision:d.revision+1,closure:undefined}:null;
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
