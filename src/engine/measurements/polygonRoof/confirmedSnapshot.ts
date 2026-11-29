import type {Draft,Dimension,Step,World} from '../../roofPolygonDraftCore';
import {bits} from '../../roofPolygonDimensions';
const invalid=():never=>{throw Error('Invalid confirmed draft structure.');};
function plainObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

function dataProperty(value: object, key: string) {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  if (descriptor && (!('value' in descriptor) || !descriptor.enumerable)) return invalid();
  return descriptor;
}

function record(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!plainObject(value)) return invalid();
  const fields: Record<string, unknown> = {};
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || !keys.includes(key)) return invalid();
    fields[key] = dataProperty(value, key)?.value;
  }
  return fields;
}

function arrayValues(value: unknown, maximum: number): unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype || value.length > maximum) return invalid();
  if (Reflect.ownKeys(value).length !== value.length + 1) return invalid();
  return Array.from({length: value.length}, (_, index) => {
    const descriptor = dataProperty(value, String(index));
    if (!descriptor) return invalid();
    return descriptor.value as unknown;
  });
}

function position(value: unknown): World {
  const [x, y] = arrayValues(value, 2);
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return invalid();
  return Object.freeze([x, y] as const);
}
const axis=(value:unknown)=>value==='x'||value==='y'?value:invalid();
const id=(value:unknown)=>typeof value==='string'&&value.length>0?value:invalid();
function step(value:unknown):Step {
 if (!plainObject(value)) return invalid();
 const kind=dataProperty(value,'kind')?.value;
 if(kind==='pointer'){
  const p=record(value,['kind','id','axis','point']);
  return Object.freeze({kind,id:id(p.id),axis:axis(p.axis),point:position(p.point)});
 }
 if(kind==='alignment'){
  const a=record(value,['kind','id','axis','along','reference']);
  if(typeof a.along!=='number'||!Number.isFinite(a.along))return invalid();
  return Object.freeze({kind,id:id(a.id),axis:axis(a.axis),along:a.along,reference:id(a.reference)});
 }
 if(kind==='tracking'){
  const t=record(value,['kind','id','axis','reference']);
  return Object.freeze({kind,id:id(t.id),axis:axis(t.axis),reference:id(t.reference)});
 }
 if(kind!=='dimension')return invalid();
 const d=record(value,['kind','id','axis','sign','text','mode','accepted']);
 const a=record(d.accepted,['n','d']);
 if((d.sign!==1&&d.sign!==-1)||(d.mode!=='imperial'&&d.mode!=='metric')
  ||typeof d.text!=='string'||d.text.length>256||typeof a.n!=='bigint'||typeof a.d!=='bigint'
  ||a.n<=0n||a.d<=0n||bits(a.n)>16384||bits(a.d)>16384)return invalid();
 return Object.freeze({kind,id:id(d.id),axis:axis(d.axis),sign:d.sign,text:d.text,mode:d.mode,accepted:Object.freeze({n:a.n,d:a.d})});
}
const closing=(value:unknown):Dimension|undefined=>{
 if(value===undefined)return;
 const result=step(value);
 if(result.kind!=='dimension')return invalid();
 return result;
};
export const hasDimensionalEvidence=(draft:Draft)=>!!draft.closingDimension||draft.steps.some(s=>s.kind==='dimension');
export function snapshotConfirmed(value:unknown):Draft{
 const d=record(value,['anchor','steps','revision','closingDimension','closure']);
 const anchor=record(d.anchor,['id','point']);
 const endpoint=Object.freeze({id:id(anchor.id),point:position(anchor.point)});
 const revision=d.revision;
 if(typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<0)return invalid();
 const ids=new Set([endpoint.id]);
 const steps:Step[]=[];
 for (const value of arrayValues(d.steps, 127)) {
  const item=step(value);
  if(ids.has(item.id)||'reference' in item&&!ids.has(item.reference))return invalid();
  ids.add(item.id);
  steps.push(item);
 }
 const close=record(d.closure,['axis','dimension']);
 const closeAxis=axis(close.axis);
 const a=closing(d.closingDimension),b=closing(close.dimension);
 if(!!a!==!!b||a&&b&&(a.axis!==closeAxis||ids.has(a.id)||a.id!==b.id||a.axis!==b.axis||a.sign!==b.sign||a.text!==b.text
  ||a.mode!==b.mode||a.accepted.n!==b.accepted.n||a.accepted.d!==b.accepted.d))return invalid();
 return Object.freeze({anchor:endpoint,steps:Object.freeze(steps),revision,closingDimension:a,closure:Object.freeze({axis:closeAxis,dimension:a})});
}

/** Compare admitted evidence in canonical field order, retaining exact rational values. */
export function confirmedEvidenceKey(draft: Draft): string {
  return JSON.stringify(draft, (_key, value) => typeof value === 'bigint' ? value.toString() : value);
}
