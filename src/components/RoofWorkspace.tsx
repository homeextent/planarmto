import type React from 'react';
import {v4 as uuidv4} from 'uuid';
import {sides,thermalDerivationSource,thermalDerivationFootprint,type OrthogonalThermalSpec,replaceDerivedRoofGroup,removeDerivedRoofGroup,reconcileDerivedSoffit,applySoffitDerivation,previewSoffitGeometry,soffitDerivationSource,rectangularCornerTreatment,orthogonalCornerTreatment,type RectangularDerivationSpec,type Side,type Depths,type Bounds,type DerivationSpec} from '../engine/measurements/roofDerivation';
import {roofAssemblyMembers} from '../engine/measurements/roofSelection';
import {useEffect,useId,useMemo,useState} from 'react';
import type {ActiveTool,SelectionState} from '../types';
import type {RoofEntity,Applicability,Point} from '../engine/measurements/measurementTypes';
import {resizeRoofRectangle} from '../engine/measurements/roofEditing';
import {resizeRectangle} from '../engine/precisionDrafting';
import {displayFoundationDimension,parseFoundationDimension,type FoundationUnit} from '../engine/measurements/foundationUnits';
import {measureRoof,projectedArea,edgeLength} from '../engine/measurements/roofMeasurements';
import {formatRoofQuantity,groupRoofQuantities,resolveRoofQuantityScope,roofScopeForSelection} from './roofQuantityPresentation';

const roofViews = ['Construction', 'Geometry', 'Quantities'] as const;
type RoofView = typeof roofViews[number];

const tools:[ActiveTool,string][]=[['roof_edge','Classify edge'],['roof_opening','Roof opening'],['roof_soffit','Soffit area'],['roof_insulation','Insulation area']];
const referenceTools:[ActiveTool,string][]=[['ruler_measure','Measure'],['calibrate_scale','Calibrate scale'],['text_label','Annotation']];
type PlaneMode = 'rectangle'|'polygon';

export function RoofToolbar({activeTool,planeMode,onSelectTool,onPlaneMode}:{
 activeTool:ActiveTool;planeMode:PlaneMode;onSelectTool:(tool:ActiveTool)=>void;onPlaneMode:(mode:PlaneMode)=>void;
}){
 const toolButton=(tool:ActiveTool,label:string,mode?:PlaneMode)=>{
  const active=activeTool===tool&&(!mode||planeMode===mode);
  return <button key={mode??tool} type="button" aria-pressed={active}
   onClick={()=>mode?onPlaneMode(mode):onSelectTool(tool)}
   className={'block w-full text-left text-xs rounded p-2 mb-1 '+(active?'bg-sky-700 text-white':'bg-slate-800 hover:bg-slate-700')}>{label}</button>;
 };
 return <aside className="w-36 shrink-0 bg-slate-900 border-r border-slate-700 p-2 overflow-y-auto">
  <h2 className="text-xs uppercase text-slate-400 mb-3">Roof tools</h2>
  {toolButton('select','Select')}
  {toolButton('roof_generate','Create roof assembly')}
  {toolButton('roof_plane','Rectangular roof plane','rectangle')}
  {toolButton('roof_plane','Polygon roof plane','polygon')}
  {tools.map(([tool,label])=>toolButton(tool,label))}
  <details className="mb-2 text-xs">
   <summary className="cursor-pointer text-slate-300">Specialist Drawing Tools{activeTool==='roof_vertex'&&' · Edit vertex active'}</summary>
   {toolButton('roof_vertex','Edit vertex')}
  </details>
  {referenceTools.map(([tool,label])=>toolButton(tool,label))}
 </aside>;
}

const roofAccents={perimeter:'#4ade80',soffit:'#2dd4bf',insulation:'#c084fc'};
function RoofDisclosure({label,review,accent,summary,notice,draft,initiallyOpen=false,children}:{
 label:string;review?:boolean;accent?:string;summary?:string;notice?:string;draft?:string;initiallyOpen?:boolean;children?:React.ReactNode;
}){
 const [expanded,setExpanded]=useState(initiallyOpen);
 return <details open={expanded||review||false} style={accent?{borderInlineStartColor:accent}:undefined}
  className={accent?'rounded-lg border border-slate-700 border-l-4 bg-slate-800/50':undefined}>
  <summary className={accent?'cursor-pointer px-3 py-2.5 hover:bg-slate-700/60':'cursor-pointer font-semibold'}
   onClick={event=>{event.preventDefault();if(!review)setExpanded(!expanded)}}>
   <span className="font-semibold">{label}</span>
   {summary&&<span className="mt-1 block text-slate-300">{summary}</span>}
   {notice&&<span className="mt-1 block text-amber-300">{notice}</span>}
   {draft&&<span className="mt-1 block text-amber-300">{draft}</span>}
  </summary>
  <div className={accent?'space-y-2 px-2 pb-2':'space-y-2 pt-2'}>{children}</div>
 </details>;
}
const field='w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-sm text-slate-100';
type DepthDraft=Record<Side,string>;
const depthDraft=(value:(side:Side)=>string):DepthDraft=>({north:value('north'),south:value('south'),east:value('east'),west:value('west')});
const standardOverhangFt=16/12;
const sectionUnit=(metric:boolean):FoundationUnit=>metric?'mm':'in';
const dimensionLabel=(feet:number,unit:FoundationUnit)=>displayFoundationDimension(feet,unit)+' '+unit;
const validDepth=(value:string|undefined)=>!!value?.trim()&&Number.isFinite(Number(value))&&Number(value)>=0;
function readDepths(draft:DepthDraft):Depths {
 if(sides.some(side=>!validDepth(draft[side]))){
  throw Error('Enter a nonnegative horizontal depth for each side, including explicit zero.');
 }
 return {north:Number(draft.north),south:Number(draft.south),east:Number(draft.east),west:Number(draft.west)};
}
function commonDepthValue(values:string[]):string|null {
 const first=values[0]??'';
 if(values.every(depth=>depth===first))return first;
 const value=Number(first);
 return first!==''&&Number.isFinite(value)&&values.every(depth=>depth!==''&&Number(depth)===value)?first:null;
}

/** Draft values are canonical feet. Only an input edit can replace a stored value. */
function RoofDimensionInput({label,value,unit,onChange,positive=false,onEnter}:{
 key?:string;label:string;value:string;unit:FoundationUnit;onChange:(feet:string)=>void;positive?:boolean;onEnter?:()=>void;
}){
 const [edit,setEdit]=useState<{text:string;feet:string;unit:FoundationUnit}>();
 const diagnosticId=useId();
 const invalid=value==='invalid';
 const text=edit?.feet===value&&(invalid||edit.unit===unit)?edit.text:
  validDepth(value)?displayFoundationDimension(Number(value),unit):'';
 const fullLabel=label+' ('+unit+')';
 return <label className="block">{fullLabel}
  <input aria-label={fullLabel} aria-invalid={invalid||undefined} aria-describedby={invalid?diagnosticId:undefined}
   inputMode="decimal" className={field} value={text}
   onChange={event=>{
    const text=event.target.value,n=parseFoundationDimension(text,unit);
    const feet=!text.trim()?'':n===null||n<0||positive&&n===0?'invalid':String(n);
    setEdit({text,feet,unit});onChange(feet);
   }} onKeyDown={event=>{if(event.key==='Enter'&&onEnter){event.preventDefault();onEnter()}}}/>
  {invalid&&<span id={diagnosticId} className="block text-amber-300">{edit?.unit&&edit.unit!==unit?
   'Correct the invalid '+edit.unit+' entry using '+unit+'.':
   positive?'Enter a positive dimension.':'Enter a nonnegative dimension.'}</span>}
 </label>;
}
function RoofDepthFields({depths,onChange,thermal=false,unit,fields}:{depths:Record<string,string>;onChange:(draft:Record<string,string>)=>void;thermal?:boolean;unit:FoundationUnit;fields:{key:string;name:string}[]}){
 const common=commonDepthValue(fields.map(({key})=>depths[key]??''));
 const term=thermal?'thermal inset':'overhang';
 return <>
  <RoofDimensionInput label={'Uniform '+term} unit={unit} value={common??''}
   onChange={feet=>onChange(Object.fromEntries(fields.map(({key})=>[key,feet])))}/>
  {common===null&&<p className="text-slate-400">Individual depths vary.</p>}
  <RoofDisclosure label={thermal?'Individual thermal insets':'Individual overhang depths'}>
   <div className="grid grid-cols-2 gap-1">{fields.map(({key,name})=><RoofDimensionInput key={key} label={name+' '+term}
    unit={unit} value={depths[key]??''} onChange={feet=>onChange({...depths,[key]:feet})}/>)}</div>
  </RoofDisclosure>
 </>;
}
function ManualRoofThickness({feet,unit,onCommit}:{feet:number|undefined;unit:FoundationUnit;onCommit:(feet:number|undefined)=>boolean|undefined}){
 const confirmed=feet===undefined?'':String(feet);
 const [draft,setDraft]=useState<string|null>(null);
 const value=draft??confirmed;
 const commit=()=>{if(value!=='invalid'&&value!==confirmed&&onCommit(value===''?undefined:Number(value)))setDraft(null)};
 return <>
  <RoofDimensionInput label="Thickness" value={value} onChange={setDraft} unit={unit} positive onEnter={commit}/>
  {draft!==null&&draft!==confirmed&&<div className="flex flex-wrap gap-2">
   <button className="rounded bg-sky-800 px-2 py-1 disabled:opacity-40" disabled={value==='invalid'} onClick={commit}>Apply thickness</button>
   <button className="rounded bg-slate-700 px-2 py-1" onClick={()=>setDraft(null)}>Cancel thickness edit</button>
  </div>}
 </>;
}
function Numeric({label,value,onCommit,min,max}:{label:string;value:number|null;onCommit:(n:number|null)=>boolean|undefined;min?:number;max?:number}){
 const [draft,setDraft]=useState(value===null?'':String(value));
 return <label className="block text-xs text-slate-400">{label}<input className={field} type="number" step="any" min={min} max={max} value={draft} placeholder="Not specified" onChange={e=>setDraft(e.target.value)} onBlur={event=>{if(event.relatedTarget?.hasAttribute('data-roof-view'))return;const n=draft.trim()===''?null:Number(draft);if(n!==null&&(!Number.isFinite(n)||(min!==undefined&&n<min)||(max!==undefined&&n>max))){setDraft(value===null?'':String(value));return;}if(n!==value&&!onCommit(n))setDraft(value===null?'':String(value))}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/></label>;
}
const options:Applicability[]=['unspecified','included','excluded'];
type Edge=Extract<RoofEntity,{kind:'roofEdge'}>;
const assemblyKeys=['fascia','gutter','soffit'] as const;
type AssemblyKey=typeof assemblyKeys[number];
type BulkPatch=Partial<Record<AssemblyKey,Applicability>>;
type BulkDraft={
 source:RoofEntity[];
 patch:BulkPatch;
 excludeOther:boolean;
 exclusions:Partial<Record<AssemblyKey,boolean>>;
};
type BulkProposal={source:RoofEntity[];proposed:RoofEntity[];targets:Edge[];others:Edge[];patch:BulkPatch;excludedSystems:AssemblyKey[]};
type BulkReview=BulkProposal&{
 next:RoofEntity[]|null;
 reconciledSoffit:boolean;
 requiresCornerConfirmation:boolean;
 soffitQuantity:string|null;
 cornerTreatments:string[];
};
const assemblyLabels:Record<AssemblyKey,string>={fascia:'Fascia',gutter:'Eavestrough',soffit:'Soffit run'};
const applicabilityLabels:Record<Applicability|'mixed'|'no-targets',string>={included:'Included',excluded:'Excluded',unspecified:'Unspecified',mixed:'Mixed','no-targets':'No applicable edges'};
function committedAssignment(edges:Edge[],system:AssemblyKey):Applicability|'mixed'|'no-targets' {
 if(!edges.length)return 'no-targets';
 const first=edges[0].applicability?.[system]??'unspecified';
 return edges.every(edge=>(edge.applicability?.[system]??'unspecified')===first)?first:'mixed';
}
function BulkAssemblies({entities,workspaceId,onChange,names,metric}:{entities:RoofEntity[];workspaceId:string;onChange:(e:RoofEntity[])=>boolean;names:Map<string,string>;metric:boolean}){
 const [classification,setClassification]=useState<Edge['edgeType']>('eave');
 const [draft,setDraft]=useState<BulkDraft|null>(null);
 const [preview,setPreview]=useState<BulkReview|null>(null);
 const [applied,setApplied]=useState<{source:RoofEntity[];expected:RoofEntity[]|null;message:string}|null>(null);
 const [error,setError]=useState('');
 const currentDraft=draft?.source===entities?draft:null;
 const edges=entities.filter((e):e is Edge=>e.kind==='roofEdge');
 const targets=edges.filter(e=>e.edgeType===classification);
 const others=edges.filter(e=>e.edgeType!==classification&&e.edgeType!=='unclassified');
 const patch=currentDraft?.patch??{};
 const changed=assemblyKeys.filter(key=>patch[key]!==undefined);
 const excludedSystems=currentDraft?.excludeOther&&others.length
  ?assemblyKeys.filter(key=>currentDraft.exclusions[key]??(patch[key]!==undefined)):[];
 const pending=changed.length>0||excludedSystems.length>0;
 const appliedMessage=applied?.source===entities&&!applied.expected?applied.message:null;
 useEffect(()=>{
  if(!applied||applied.source===entities)return;
  // The transaction installs a detached workspace snapshot.
  setApplied(applied.expected&&JSON.stringify(applied.expected)===JSON.stringify(entities)
   ?{source:entities,expected:null,message:applied.message}:null);
 },[applied,entities]);
 const result=useMemo(()=>{try{return measureRoof(workspaceId,entities).rows}catch{return []}},[workspaceId,entities]);
 const actual=(e:Edge)=>result.find(r=>r.elementId===e.id&&r.code==='roof.edge.'+e.edgeType);
 const length=(list:Edge[])=>{const rows=list.map(actual);const measured=rows.filter(r=>r?.status==='measured');const pending=rows.length-measured.length;return pending&&!measured.length?'Not quantified ('+pending+' pending)':formatRoofQuantity(rows.reduce((n,r)=>n+(r?.status==='measured'?r.quantity:0),0),'LF',metric)+(pending?' + pending':'')};
 const cancel=()=>{setDraft(null);setPreview(null);setError('');setApplied(null)};
 const edit=(changes:Partial<Omit<BulkDraft,'source'>>)=>{
  setDraft({...(currentDraft??{source:entities,patch:{},excludeOther:false,exclusions:{}}),...changes});
  setPreview(null);setError('');setApplied(null);
 };
 const reviewAssignments=(proposal:BulkProposal,confirmCorners=false):BulkReview=>{
  const reconciliation=reconcileDerivedSoffit(proposal.source,proposal.proposed,confirmCorners,uuidv4);
  const {next,groupIds,requiresCornerConfirmation,cornerTreatments}=reconciliation;
  const rows=next?measureRoof(workspaceId,next).rows:[];
  let soffitQuantity:string|null=null;
  if(next&&groupIds.length){
   const groups=new Set(groupIds);
   const pieces=new Set(next.filter(entity=>entity.kind==='roofSurface'&&entity.derivation&&groups.has(entity.derivation.groupId)).map(entity=>entity.id));
   let measured=0,known=0,unquantified=0;
   for(const row of rows){
    if(row.code!=='roof.soffit.area'||!pieces.has(row.elementId))continue;
    if(row.status==='measured'){measured+=row.quantity;known++;}
    else unquantified++;
   }
   soffitQuantity=known?formatRoofQuantity(measured,'SF',metric)+(unquantified?' + pending':''):unquantified?'Not quantified (applicability pending)':formatRoofQuantity(0,'SF',metric)+' (physical overhangs retained)';
  }
  return {...proposal,next,reconciledSoffit:groupIds.length>0,requiresCornerConfirmation,cornerTreatments,soffitQuantity};
 };
 const previewAssignments=()=>{
  if(!targets.length||!pending)return;
  const targetIds=new Set(targets.map(edge=>edge.id));
  const otherIds=new Set(others.map(edge=>edge.id));
  const exclusions:BulkPatch={};
  for(const key of excludedSystems)exclusions[key]='excluded';
  const proposed=entities.map(entity=>{
   if(entity.kind!=='roofEdge')return entity;
   const changes=targetIds.has(entity.id)?patch:otherIds.has(entity.id)?exclusions:{};
   if(!assemblyKeys.some(key=>changes[key]!==undefined&&changes[key]!==(entity.applicability?.[key]??'unspecified')))return entity;
   return {...entity,applicability:{...entity.applicability,...changes}};
  });
  try{
   if(proposed.every((entity,index)=>entity===entities[index]))throw Error('The saved assignments already match this proposal.');
   setPreview(reviewAssignments({source:entities,proposed,targets,others:excludedSystems.length?others:[],patch,excludedSystems}));
   setError('');
  }catch(err){setError(err instanceof Error?err.message:String(err))}
 };
 const confirmSoffitCorners=(checked:boolean)=>{
  if(!preview||preview.source!==entities)return;
  try{
   setPreview(reviewAssignments(preview,checked));
   setError('');
  }catch(err){setError(err instanceof Error?err.message:String(err))}
 };
 const applyAssignments=()=>{
  if(!preview)return;
  if(preview.source!==entities){
   cancel();setError('Roof changed. Preview assignments again.');return;
  }
  if(!preview.next)return;
  if(!onChange(preview.next)){setError('Assignment rejected. Review roof measurements.');return;}
  const target=classification==='eave'
   ?preview.targets.length+(preview.targets.length===1?' eave':' eaves')
   :preview.targets.length+' '+classification+(preview.targets.length===1?' edge':' edges');
  const exclusions=preview.others.length>0?' Selected systems excluded on '+preview.others.length+
   (preview.others.length===1?' other classified edge.':' other classified edges.'):'';
  cancel();
  setApplied({source:entities,expected:preview.next,message:Object.keys(preview.patch).length
   ?'Assignments applied to '+target+'.'+exclusions
   :'Selected systems excluded on '+preview.others.length+(preview.others.length===1?' other classified edge.':' other classified edges.')});
 };
 return <section aria-label="Roof perimeter construction" data-roof-review={currentDraft || preview || error ? true : undefined} className="space-y-2 text-xs">
 <RoofDisclosure label="Roof perimeter construction" accent={roofAccents.perimeter} review={!!preview||!!error}
  summary={targets.length?classification+' · '+assemblyKeys.map(key=>assemblyLabels[key]+' '+applicabilityLabels[committedAssignment(targets,key)]).join(' · '):'No applicable '+classification+' edges'}
  notice={targets.length&&assemblyKeys.some(key=>targets.some(edge=>(edge.applicability?.[key]??'unspecified')==='unspecified'))?'Applicability pending':undefined}
  draft={pending?'Pending assignment draft':undefined}>
 <label className="block">Target classification<select aria-label="Target classification" className={field} value={classification} onChange={event=>{
  setClassification(event.target.value as Edge['edgeType']);cancel();
 }}>{['eave','rake','ridge','hip','valley','abutment','parapet'].map(value=><option key={value}>{value}</option>)}</select></label>
 <p>{targets.length?targets.length+' target edges · '+length(targets):'No applicable target edges.'}</p>
 {assemblyKeys.map(key=>{
  const committed=committedAssignment(targets,key);
  return <label key={key} className="block">{assemblyLabels[key]}
   <select aria-label={'Bulk '+assemblyLabels[key].toLowerCase()} className={field} disabled={!targets.length} value={patch[key]??committed}
    onChange={event=>{
     const value=event.target.value as Applicability|'mixed';
     const next={...patch};
     if(value===committed)delete next[key];
     else if(value!=='mixed')next[key]=value;
     edit({patch:next});
    }}>
    {committed==='mixed'&&<option value="mixed">Mixed assignments</option>}
    {committed==='no-targets'&&<option value="no-targets">No applicable target edges</option>}
    {options.map(value=><option key={value} value={value}>{applicabilityLabels[value]}</option>)}
   </select>
  </label>;
 })}
 {targets.length>0&&others.length>0&&<>
  <label className="flex items-start gap-2"><input type="checkbox" checked={currentDraft?.excludeOther??false}
   onChange={event=>edit({excludeOther:event.target.checked,exclusions:{}})}/>Explicitly exclude systems on other classified edges</label>
  {currentDraft?.excludeOther&&<fieldset className="space-y-1 pl-4">
   <legend>Systems to exclude on other edges</legend>
   {assemblyKeys.map(key=><label key={key} className="flex items-start gap-2"><input type="checkbox"
    checked={currentDraft.exclusions[key]??(patch[key]!==undefined)}
    onChange={event=>edit({exclusions:{...currentDraft.exclusions,[key]:event.target.checked}})}/>{assemblyLabels[key]}</label>)}
  </fieldset>}
 </>}
 <p className="text-slate-400">Unclassified edges remain pending. Existing assignments on non-target edges remain unchanged unless explicitly excluded above.</p>
 {pending&&<p role="status" className="text-amber-300">Assignment changes not yet applied.</p>}
 <div className="flex flex-wrap gap-2">
  <button className="rounded bg-sky-800 px-2 py-1 disabled:opacity-40" disabled={!targets.length||!pending} onClick={previewAssignments}>Preview assignments</button>
  {!preview&&currentDraft&&<button className="bg-slate-700 rounded px-2 py-1" onClick={cancel}>Cancel assignments</button>}
 </div>
 {preview&&<div className="border border-sky-700 rounded p-2 space-y-1">
 <p className="font-semibold">Review assignment changes</p>
 <p>{preview.targets.length} target edges · {length(preview.targets)}</p>
 {preview.targets.map(edge=><p key={edge.id}>{names.get(edge.id)} · {edge.edgeType}</p>)}
 {assemblyKeys.map(key=>{const value=preview.patch[key];return value&&<p key={key}>{assemblyLabels[key]} · {applicabilityLabels[value]}</p>})}
 {preview.others.length>0&&<>
  <p>Explicit exclusions: {preview.others.length} other classified edges</p>
  <p>{preview.excludedSystems.map(key=>assemblyLabels[key]).join(', ')}</p>
  {preview.others.map(edge=><p key={edge.id}>{names.get(edge.id)} · {edge.edgeType}</p>)}
 </>}
 {preview.reconciledSoffit&&<>
  <p>Derived soffit will follow these assignments.{preview.source.some(entity=>entity.kind==='roofSurface'&&entity.purpose==='insulation'&&entity.derivation?.purpose==='insulation'&&entity.derivation.boundaryConfirmed)
   ?' Confirmed insulation will be preserved.':''}</p>
  {preview.soffitQuantity&&<p>Proposed derived soffit: {preview.soffitQuantity}.</p>}
  {preview.requiresCornerConfirmation&&<label className="flex gap-2 items-start"><input type="checkbox" disabled={preview.source!==entities}
   checked={preview.source===entities&&preview.next!==null} onChange={event=>confirmSoffitCorners(event.target.checked)}/>
   {preview.cornerTreatments.join(' ')}
  </label>}
 </>}
 <div className="flex gap-2"><button className="bg-sky-700 rounded px-2 py-1 disabled:opacity-40" disabled={!preview.next} onClick={applyAssignments}>Apply assignments</button>
 <button className="bg-slate-700 rounded px-2 py-1" onClick={cancel}>Cancel assignments</button></div>
 </div>}
 {error&&<p role="alert" className="text-amber-300">{error}</p>}
 </RoofDisclosure>
 {appliedMessage&&<p role="status" className="text-teal-300">{appliedMessage}</p>}
 </section>
}
type Surface=Extract<RoofEntity,{kind:'roofSurface'}>;
function DerivedSoffit({entities,planeIds,workspaceId,names,onChange,metric}:{entities:RoofEntity[];planeIds:string[];workspaceId:string;names:Map<string,string>;onChange:(e:RoofEntity[])=>boolean;metric:boolean}){
 const matching=entities.filter((e):e is Surface=>e.kind==='roofSurface'&&e.purpose==='soffit'&&!!e.derivation&&e.derivation.planeIds.length===planeIds.length&&planeIds.every(id=>e.derivation!.planeIds.includes(id)));
 const groupIds=[...new Set(matching.map(e=>e.derivation!.groupId))];
 const existing=matching[0]?.derivation;
 const resolved=useMemo(()=>{
  try{return {source:soffitDerivationSource(entities,planeIds),error:null}}
  catch(err){return {source:null,error:err instanceof Error?err.message:String(err)}}
 },[entities,planeIds]);
 const {source}=resolved;
 const [draft,setDraft]=useState<Record<string,string>|null>(null);
 const unit=sectionUnit(metric);
 const edgeById=new Map(entities.flatMap(e=>e.kind==='roofEdge'?[[e.id,e] as const]:[]));
 const segments=source?.version===2?source.segments:undefined;
 const fields=segments?segments.map(segment=>({key:segment.edgeId,name:names.get(segment.edgeId)??segment.edgeId})):
  sides.map(side=>({key:side,name:side}));
 const sourceEdgeIds=source?.version===1?sides.flatMap(side=>source.boundary[side].edgeIds):segments?.map(segment=>segment.edgeId)??
  [...edgeById.values()].filter(edge=>edge.planeIds.length===1&&planeIds.includes(edge.planeIds[0])).map(edge=>edge.id);
 const finishEdges=sourceEdgeIds.flatMap(id=>edgeById.get(id)??[]);
 const finish=committedAssignment(finishEdges,'soffit');
 const hasPhysical=finishEdges.some(edge=>edge.physicalOverhang!==undefined);
 const legacy=groupIds.length===1&&existing?.version===1?existing:undefined;
 const committedDepths=Object.fromEntries(fields.map(({key})=>{
  const ids=source?.version===1?source.boundary[key as Side].edgeIds:[key];
  const values=ids.map(id=>edgeById.get(id)?.physicalOverhang?.depthFt);
  const first=values[0];
  const depth=hasPhysical?(first!==undefined&&values.every(value=>value===first)?first:undefined):legacy?.depths[key as Side];
  return [key,depth===undefined?'':String(depth)];
 }));
 const missing=fields.filter(({key})=>committedDepths[key]==='');
 const incomplete=hasPhysical&&(!source||missing.length>0);
 const complete=!!source&&missing.length===0;
 const conflictingSide=source?.version===1?sides.find(side=>new Set(source.boundary[side].edgeIds.map(
  id=>edgeById.get(id)?.applicability?.soffit??'unspecified')).size>1):undefined;
 const eligible=!!source&&!hasPhysical&&!matching.length&&!conflictingSide&&finishEdges.some(edge=>edge.applicability?.soffit==='included');
 const [standardRetained,setStandardRetained]=useState(eligible);
 useEffect(()=>{if(eligible)setStandardRetained(true)},[eligible]);
 const standard=!!source&&!draft&&!hasPhysical&&!matching.length&&(standardRetained||eligible);
 const values=draft??(standard?Object.fromEntries(fields.map(({key})=>[key,String(standardOverhangFt)])):committedDepths);
 const common=commonDepthValue(Object.values(committedDepths));
 const physicalSummary=complete?(common===null?'Confirmed individual depths':'Confirmed overhang '+dimensionLabel(Number(common),unit)):
  incomplete?'Incomplete physical overhang specification':hasPhysical?'Retained physical depths':'No physical overhang specification';
 const [preview,setPreview]=useState<{
  source:RoofEntity[];next:RoofEntity[];spec:DerivationSpec;geometry:ReturnType<typeof previewSoffitGeometry>;
  confirmed:boolean;includedSF:number;pendingSF:number;
 }|null>(null);
 const [error,setError]=useState('');
 const [editing,setEditing]=useState(false);
 const reset=()=>{setPreview(null);setError('')};
 const cancel=()=>{reset();setEditing(false)};
 const clear=()=>{cancel();setDraft(null)};
 const edit=(value:Record<string,string>)=>{setEditing(true);setDraft(value);reset()};
 const makePreview=()=>{
  reset();
  try{
   if(groupIds.length>1)throw Error('Multiple derived soffit groups match this selection. Reconcile them before replacing.');
   if(!source)throw Error(resolved.error);
   const common={groupId:existing?.groupId??'derived:'+uuidv4(),planeIds:[...planeIds],purpose:'soffit' as const,basis:'horizontal' as const,cornersConfirmed:false};
   let spec:DerivationSpec;
   if(source.version===1){
    spec={...common,version:1,edgeIds:sides.flatMap(side=>source.boundary[side].edgeIds),
     depths:readDepths(depthDraft(side=>values[side]??'')),exclusions:[],boundaryConfirmed:false};
   }else{
    const edgeDepths=source.segments.map(({edgeId})=>{
     if(!validDepth(values[edgeId]))throw Error('Enter a nonnegative horizontal depth for each exterior segment, including explicit zero.');
     return {edgeId,depthFt:Number(values[edgeId])};
    });
    spec={...common,version:2,edgeIds:edgeDepths.map(entry=>entry.edgeId),edgeDepths};
   }
   const geometry=previewSoffitGeometry(entities,spec);
   const next=applySoffitDerivation(entities,{...spec,cornersConfirmed:geometry.requiresCornerConfirmation},uuidv4);
   const pieceIds=new Set(next.filter(e=>e.kind==='roofSurface'&&e.derivation?.groupId===spec.groupId).map(e=>e.id));
   const includedSF=measureRoof(workspaceId,next).rows.reduce((sum,row)=>
    row.code==='roof.soffit.area'&&row.status==='measured'&&pieceIds.has(row.elementId)?sum+row.quantity:sum,0);
   const pendingSF=geometry.pieces.reduce((sum,p)=>p.applicability==='unspecified'?sum+p.projectedSF:sum,0);
   setPreview({source:entities,next,spec,geometry,confirmed:false,includedSF,pendingSF});
  }catch(err){setError(err instanceof Error?err.message:String(err))}
 };
 const label=(pieceKey:string)=>names.get(pieceKey)??pieceKey;
 const points=(polygon:Point[])=>polygon.map(p=>p.x+','+p.y).join(' ');
 return <section aria-label="Derive soffit surfaces" data-roof-review={editing || preview || error ? true : undefined} className="text-xs">
 <RoofDisclosure label="Soffit" accent={roofAccents.soffit} review={!!preview||!!error}
  summary={'Finished soffit '+applicabilityLabels[finish]+' · '+physicalSummary}
  notice={resolved.error??(incomplete?'Depths required for '+missing.map(field=>field.name).join(', '):
   conflictingSide?'Resolve conflicting finish assignments on the '+conflictingSide+' side.':undefined)}
  draft={standard?'Standard draft · '+dimensionLabel(standardOverhangFt,unit)+' · Pending Apply':draft?'Pending overhang draft':undefined}>
 <p className="text-slate-400">Specify horizontal overhang depths. Use Soffit area in the toolbar for unsupported or sloped soffits.</p>
 {incomplete&&<p className="text-amber-300">Retained depths remain committed. Complete the missing depths individually or deliberately enter a uniform depth.</p>}
 {incomplete&&source?.version===1&&missing.map(({key,name})=>{
  const retained=source.boundary[key as Side].edgeIds.flatMap(id=>{
   const depth=edgeById.get(id)?.physicalOverhang?.depthFt;
   return depth===undefined?[]:[(names.get(id)??id)+' '+dimensionLabel(depth,unit)];
  });
  return retained.length>0&&<p key={key} className="text-slate-300">Retained on {name} side · {retained.join(', ')}</p>;
 })}
 <RoofDepthFields depths={values} fields={fields} unit={unit} onChange={edit}/>
 <button className="rounded bg-sky-800 px-2 py-1" onClick={makePreview}>Preview soffit derivation</button>
 {preview&&<div className="rounded border border-slate-700 p-2 space-y-1">
 <p className="font-semibold">Review soffit derivation</p>
 <svg role="img" aria-label="Soffit derivation plan" viewBox={[preview.geometry.outer.xmin,preview.geometry.outer.ymin,
  preview.geometry.outer.xmax-preview.geometry.outer.xmin,preview.geometry.outer.ymax-preview.geometry.outer.ymin].join(' ')} className="w-full max-h-48 bg-slate-950 rounded">
 <polygon points={points(preview.geometry.perimeter)} fill="#334155"/>
 {preview.geometry.pieces.map(p=><polygon key={p.pieceKey} points={points(p.polygon)} fill={p.applicability==='included'?'#2dd4bf':p.applicability==='excluded'?'#64748b':'#fbbf24'}/>)}
 <polygon points={points(preview.geometry.interior)} fill="#0f172a" stroke="#cbd5e1" strokeWidth="1" vectorEffect="non-scaling-stroke"/>
 </svg>
 <p>Physical overhang: {formatRoofQuantity(preview.geometry.overhangSF,'SF',metric)}</p><p>Interior footprint: {formatRoofQuantity(preview.geometry.interiorSF,'SF',metric)} · {formatRoofQuantity(preview.geometry.interiorLF,'LF',metric)} perimeter (reference only)</p>
 {preview.geometry.pieces.map(p=><p key={p.pieceKey} className="capitalize">{label(p.pieceKey)}: {formatRoofQuantity(p.projectedSF,'SF',metric)} · {p.applicability}</p>)}
 <p className="font-semibold text-teal-300">Included soffit: {formatRoofQuantity(preview.includedSF,'SF',metric)}</p>
 {preview.pendingSF>0&&<p className="text-amber-300">Pending applicability: {formatRoofQuantity(preview.pendingSF,'SF',metric)} (geometry retained; quantity unquantified)</p>}
 {preview.includedSF===0&&preview.pendingSF===0&&<p>Apply to save the physical overhang depths without finished soffit surfaces.</p>}
 {preview.geometry.requiresCornerConfirmation&&<label className="flex gap-2 items-start"><input type="checkbox" disabled={preview.source!==entities}
  checked={preview.confirmed} onChange={event=>setPreview({...preview,confirmed:event.target.checked})}/>
  {preview.spec.version===1?rectangularCornerTreatment:orthogonalCornerTreatment}
 </label>}
 <div className="flex flex-wrap gap-2"><button className="rounded bg-emerald-800 px-2 py-1 disabled:opacity-40"
  disabled={preview.source!==entities||preview.geometry.requiresCornerConfirmation&&!preview.confirmed}
  onClick={()=>{
   if(preview.source!==entities||preview.geometry.requiresCornerConfirmation&&!preview.confirmed)return;
   if(onChange(preview.next))clear();else setError('Derivation rejected. Review roof measurements.');
  }}>Apply soffit derivation</button><button className="rounded bg-slate-700 px-2 py-1" onClick={cancel}>Cancel soffit derivation</button></div>
 {preview.source!==entities&&<p className="text-amber-300">Roof changed. Preview again.</p>}
 </div>}
 {existing&&groupIds.length===1&&<button className="rounded bg-red-900 px-2 py-1" onClick={()=>{try{if(window.confirm('Remove this complete derived soffit group? Source roof geometry is preserved.')&&onChange(removeDerivedRoofGroup(entities,existing.groupId)))clear()}catch(err){setError(err instanceof Error?err.message:String(err))}}}>Remove derived soffit group</button>}
 {error&&<p role="alert" className="text-amber-300">{error}</p>}
 </RoofDisclosure></section>;
}
const insulationMaterials=['blown cellulose','blown fiberglass','fiberglass batt','mineral wool batt','closed cell foam','open cell foam','other'];
type ExclusionDraft=Record<'x'|'y'|'width'|'depth',string>;
type ThermalInsetDraft={
 depths:Record<string,string>;
 origin:'saved'|'manual'|'soffit'|'copied';
 soffitKey:string|null;
};
type ThermalSpec=RectangularDerivationSpec|OrthogonalThermalSpec;
function recordedThermalInsets(spec:ThermalSpec):Record<string,string>{
 return spec.version===1?depthDraft(side=>String(spec.depths[side])):
  Object.fromEntries(spec.edgeInsets.map(({edgeId,depthFt})=>[edgeId,String(depthFt)]));
}
function soffitDepthFeedback(origin:ThermalInsetDraft['origin'],values:string[],unit:FoundationUnit,irregular:boolean):string {
 const common=commonDepthValue(values);
 const source='physical overhang depths';
 const extent=irregular?' on all perimeter segments.':' on all four sides.';
 if(origin==='soffit')return common===null?'Thermal insets initialized from individual '+source+'.':
  'Thermal insets initialized from '+source+'. '+dimensionLabel(Number(common),unit)+extent;
 if(origin==='copied')return common===null?'Individual '+source+' copied. Review the thermal insets.':
  'Physical overhang depths copied. '+dimensionLabel(Number(common),unit)+extent;
 return '';
}
function DerivedInsulation({entities,planeIds,workspaceId,names,onChange,metric}:{entities:RoofEntity[];planeIds:string[];workspaceId:string;names:Map<string,string>;onChange:(e:RoofEntity[])=>boolean;metric:boolean}){
 const sameScope=(e:RoofEntity):e is Surface=>e.kind==='roofSurface'&&!!e.derivation&&e.derivation.planeIds.length===planeIds.length&&planeIds.every(id=>e.derivation!.planeIds.includes(id));
 const matching=entities.filter(sameScope).filter(e=>e.purpose==='insulation');
 const groupIds=[...new Set(matching.map(e=>e.derivation!.groupId))];
 const derivation=matching[0]?.derivation;
 const existing=derivation?.purpose==='insulation'?derivation:undefined;
 const resolved=useMemo(()=>{
  try{return {source:thermalDerivationSource(entities,planeIds),error:null}}
  catch(err){return {source:null,error:err instanceof Error?err.message:String(err)}}
 },[entities,planeIds]);
 const {source}=resolved;
 // Legacy rectangular records keep their established controls when reopened.
 const irregular=source?.version===2;
 const fields=irregular?source.segments.map(segment=>({key:segment.edgeId,name:names.get(segment.edgeId)??segment.edgeId})):
  sides.map(side=>({key:side,name:side}));
 const insetKeys=fields.map(({key})=>key);
 const unit=sectionUnit(metric);
 const exclusionUnit=metric?'m':'ft';
 const physicalDepths=useMemo(()=>{
  if(!source)return null;
  const edges=new Map(entities.flatMap(e=>e.kind==='roofEdge'&&e.physicalOverhang?[[e.id,e.physicalOverhang.depthFt] as const]:[]));
  const fields=source.version===1?sides.map(side=>[side,source.boundary[side].edgeIds] as const):
   source.segments.map(segment=>[segment.edgeId,[segment.edgeId]] as const);
  const entries=fields.map(([key,edgeIds])=>{
   const depth=edges.get(edgeIds[0]);
   return [key,depth!==undefined&&edgeIds.every(id=>edges.get(id)===depth)?String(depth):null] as const;
  });
  return entries.some(([,value])=>value===null)?null:Object.fromEntries(entries) as Record<string,string>;
 },[entities,source]);
 const soffitGroups=new Map(entities.filter(sameScope).filter(e=>e.purpose==='soffit').map(e=>[e.derivation!.groupId,e.derivation!]));
 const legacy=soffitGroups.size===1?soffitGroups.values().next().value:undefined;
 const soffit=useMemo(()=>physicalDepths??(!irregular&&legacy?.version===1?recordedThermalInsets(legacy):null),[physicalDepths,irregular,legacy]);
 const soffitKey=soffit?JSON.stringify([legacy?.groupId??null,soffit]):null;
 const [insets,setInsets]=useState<ThermalInsetDraft|null>(()=>existing?{
  depths:recordedThermalInsets(existing),origin:'saved',soffitKey,
 }:soffit?{depths:soffit,origin:'soffit',soffitKey}:null);
 useEffect(()=>{
  if(!soffit)return;
  // Newly committed physical depths can initialize an untouched thermal draft.
  setInsets(current=>current??{depths:soffit,origin:'soffit',soffitKey});
 },[soffit,soffitKey]);
 const depths=insets?.depths??Object.fromEntries(insetKeys.map(key=>[key,'']));
 const values=insetKeys.map(key=>depths[key]??'');
 const matchesSoffit=soffit&&insetKeys.every(key=>depths[key]!==''&&Number(depths[key])===Number(soffit[key]));
 const differingSoffit=!!(soffit&&insets&&!matchesSoffit&&(insets.soffitKey!==soffitKey||insets.origin==='saved'));
 const sourceFeedback=differingSoffit?'Current physical overhang depths differ from the thermal insets.':
  insets&&matchesSoffit?soffitDepthFeedback(insets.origin,values,unit,irregular):'';
 const [basis,setBasis]=useState<''|'horizontal'|'sloped'>(existing?.basis??'');
 const [material,setMaterial]=useState(existing?.material??'');
 const [thickness,setThickness]=useState(existing?.thicknessFt===undefined?'':String(existing.thicknessFt));
 const [exclusions,setExclusions]=useState<ExclusionDraft[]>(()=>{
  if(!existing)return [];
  try{
   const {bounds}=thermalDerivationFootprint(entities,existing);
   return existing.exclusions.map(b=>({x:String(b.xmin-bounds.xmin),y:String(b.ymin-bounds.ymin),width:String(b.xmax-b.xmin),depth:String(b.ymax-b.ymin)}));
  }catch{return []}
 });
 const [preview,setPreview]=useState<{
  source:RoofEntity[];next:RoofEntity[];spec:ThermalSpec;footprint:ReturnType<typeof thermalDerivationFootprint>;
  pieces:Surface[];projected:number;measured:number;pending:number;excluded:number;foam:number;foamPending:number;
 }|null>(null);
 const [error,setError]=useState('');
 const [editing,setEditing]=useState(false);
 const [dirty,setDirty]=useState(false);
 const editThermal=()=>{setEditing(true);setDirty(true)};
 const reset=()=>{setPreview(null);setError('')};
 const changeInsets=(draft:Record<string,string>)=>{
  setInsets({depths:draft,origin:'manual',soffitKey:insets?insets.soffitKey:soffitKey});
  reset();
 };
 const makePreview=()=>{
  reset();
  try{
   if(groupIds.length>1)throw Error('Multiple insulation groups match this scope. Reconcile before replacing.');
   if(!source)throw Error(resolved.error??'Select a supported roof boundary.');
   if(!basis||!material)throw Error('Choose an explicit insulation surface basis and material.');
   const thicknessFt=thickness.trim()===''?undefined:Number(thickness);
   if(thicknessFt!==undefined&&(!Number.isFinite(thicknessFt)||thicknessFt<=0))throw Error('Enter a positive thickness or leave it unspecified.');
   const common={groupId:existing?.groupId??'derived:'+uuidv4(),planeIds:[...planeIds],purpose:'insulation' as const,basis,exclusions:[],boundaryConfirmed:true,material,thicknessFt};
   let spec:ThermalSpec;
   if(source.version===1){
    spec={...common,version:1,edgeIds:sides.flatMap(side=>source.boundary[side].edgeIds),
     depths:readDepths(depthDraft(side=>depths[side]??'')),cornersConfirmed:false};
   }else{
    const edgeInsets=source.segments.map(({edgeId})=>{
     const depthFt=Number(depths[edgeId]);
     if(!validDepth(depths[edgeId]))throw Error('Enter a nonnegative thermal inset for each exterior segment, including explicit zero.');
     return {edgeId,depthFt};
    });
    spec={...common,version:2,edgeIds:edgeInsets.map(entry=>entry.edgeId),edgeInsets};
   }
   const footprint=thermalDerivationFootprint(entities,spec);
   const {bounds}=footprint;
   spec.exclusions=exclusions.map(b=>{
    if([b.x,b.y,b.width,b.depth].some(v=>v.trim()===''||!Number.isFinite(Number(v))))throw Error('Complete every thermal exclusion dimension.');
    const x=bounds.xmin+Number(b.x),y=bounds.ymin+Number(b.y);
    return {xmin:x,ymin:y,xmax:x+Number(b.width),ymax:y+Number(b.depth)};
   });
   const next=replaceDerivedRoofGroup(entities,spec,uuidv4);
   const pieces=next.filter((e):e is Surface=>e.kind==='roofSurface'&&e.derivation?.groupId===spec.groupId);
   const pieceIds=new Set(pieces.map(piece=>piece.id));
   const rows=measureRoof(workspaceId,next).rows.filter(row=>pieceIds.has(row.elementId));
   const areaRows=rows.filter(row=>row.unit==='SF'),foamRows=rows.filter(row=>row.unit==='BF');
   const total=(items:typeof rows)=>items.reduce((sum,row)=>row.status==='measured'?sum+row.quantity:sum,0);
   const pendingCount=(items:typeof rows)=>items.filter(row=>row.status==='unquantified').length;
   const projected=pieces.reduce((sum,p)=>sum+projectedArea(p.polygon),0);
   setPreview({source:entities,next,spec,footprint,pieces,projected,measured:total(areaRows),pending:pendingCount(areaRows),
    excluded:spec.exclusions.reduce((sum,b)=>sum+(b.xmax-b.xmin)*(b.ymax-b.ymin),0),foam:total(foamRows),foamPending:pendingCount(foamRows)});
  }catch(err){setError(err instanceof Error?err.message:String(err))}
 };
 const confirmAndApply=()=>{
  if(!preview||preview.source!==entities)return;
  if(!onChange(preview.next)){setError('Derivation rejected. Review roof measurements.');return}
  setInsets({depths:recordedThermalInsets(preview.spec),origin:'saved',soffitKey});
  reset();setEditing(false);setDirty(false);
 };
 const updateExclusion=(index:number,key:keyof ExclusionDraft,value:string)=>{setExclusions(old=>old.map((b,i)=>i===index?{...b,[key]:value}:b));reset()};
 const savedDepth=existing?commonDepthValue(Object.values(recordedThermalInsets(existing))):null;
 const savedSummary=existing?
  [existing.basis==='horizontal'?'Horizontal ceiling / attic':'Sloped roof deck',existing.material,
   savedDepth===null?'Individual insets':dimensionLabel(Number(savedDepth),unit)+' inset',
   existing.thicknessFt===undefined?'':dimensionLabel(existing.thicknessFt,unit)+' thickness',
   existing.exclusions.length?existing.exclusions.length+' thermal '+(existing.exclusions.length===1?'exclusion':'exclusions'):''].filter(Boolean).join(' · '):
  'No confirmed thermal specification';
 const unquantified=matching.some(e=>e.pitchRise===null||e.insulationType?.includes('foam')&&e.depthFt===undefined);
 return <section aria-label="Derive insulation surfaces" data-roof-review={editing || preview || error ? true : undefined} onChange={editThermal} className="text-xs">
 <RoofDisclosure label="Thermal insulation" accent={roofAccents.insulation} summary={groupIds.length>1?'Multiple confirmed thermal groups':savedSummary}
  notice={resolved.error??(unquantified?'Insulation quantities pending':undefined)}
  draft={dirty||preview?'Pending thermal draft':insets?.origin==='soffit'?'Thermal inset draft · Pending confirmation':undefined} review={!!preview||!!error}>
 <p className="text-slate-400">Confirm thermal limits independently of finished soffit. Roof openings are separate from thermal exclusions.</p>
 {soffit&&<button className="rounded bg-slate-700 px-2 py-1" onClick={()=>{
  editThermal();
  setInsets({depths:soffit,origin:'copied',soffitKey});
  reset();
 }}>{differingSoffit?'Use updated physical overhang depths':'Copy physical overhang depths'}</button>}
 <p role="status" className={differingSoffit?'text-amber-300':'text-teal-300'}>{sourceFeedback}</p>
 <RoofDepthFields thermal depths={depths} fields={fields} unit={unit} onChange={changeInsets}/>
 <label className="block">Insulation surface basis<select aria-label="Derived insulation basis" className={field} value={basis} onChange={e=>{setBasis(e.target.value as typeof basis);reset()}}><option value="">Choose basis</option><option value="horizontal">Horizontal ceiling / attic</option><option value="sloped">Sloped roof deck</option></select></label>
 <label className="block">Insulation material<select aria-label="Derived insulation material" className={field} value={material} onChange={e=>{setMaterial(e.target.value);reset()}}><option value="">Choose material</option>{insulationMaterials.map(m=><option key={m}>{m}</option>)}</select></label>
 <RoofDimensionInput label="Derived insulation thickness" unit={unit} value={thickness} positive onChange={feet=>{setThickness(feet);reset()}}/>
 <p className="text-slate-400">Material does not determine measurement basis. Foam board feet require thickness; missing thickness remains pending.</p>
 <RoofDisclosure label="Thermal exclusions">
 <p className="text-slate-400">Rectangles measured from the inner footprint's upper-left bounding corner, x right and y down. Confirm garages, porches and other unconditioned areas against drawings.</p>
 {exclusions.map((b,i)=><div key={i} className="rounded border border-slate-700 p-1 space-y-1"><div className="grid grid-cols-2 gap-1">
  {(['x','y','width','depth'] as const).map(k=><RoofDimensionInput key={k} label={'Exclusion '+(i+1)+' '+k} unit={exclusionUnit}
   value={b[k]} positive={k==='width'||k==='depth'} onChange={feet=>updateExclusion(i,k,feet)}/>)}</div>
  <button className="text-red-300" onClick={()=>{editThermal();setExclusions(old=>old.filter((_,j)=>i!==j));reset()}}>Remove exclusion {i+1}</button></div>)}
 <button className="rounded bg-slate-700 px-2 py-1" onClick={()=>{editThermal();setExclusions(old=>[...old,{x:'',y:'',width:'',depth:''}]);reset()}}>Add thermal exclusion</button>
 </RoofDisclosure>
 <button className="rounded bg-sky-800 px-2 py-1" onClick={makePreview}>Preview insulation derivation</button>
 {preview&&<div className="rounded border border-sky-700 p-2 space-y-1">
 <p className="font-semibold">Review insulation derivation</p>
 <svg role="img" aria-label="Insulation derivation plan" viewBox={[preview.footprint.outer.xmin,preview.footprint.outer.ymin,preview.footprint.outer.xmax-preview.footprint.outer.xmin,preview.footprint.outer.ymax-preview.footprint.outer.ymin].join(' ')} className="w-full max-h-48 bg-slate-950 rounded">
 <polygon points={preview.footprint.perimeter.map(q=>q.x+','+q.y).join(' ')} fill="#334155"/>
 {preview.pieces.map(p=><polygon key={p.id} points={p.polygon.map(q=>q.x+','+q.y).join(' ')} fill={p.pitchRise===null?'#fbbf24':'#c084fc'} stroke="#0f172a" strokeWidth=".6" vectorEffect="non-scaling-stroke"/>)}
 {preview.spec.exclusions.map((b,i)=><rect key={i} x={b.xmin} y={b.ymin} width={b.xmax-b.xmin} height={b.ymax-b.ymin} fill="#64748b"/>)}
 <polygon points={preview.footprint.inner.map(q=>q.x+','+q.y).join(' ')} fill="none" stroke="#cbd5e1" strokeWidth="1" vectorEffect="non-scaling-stroke"/>
 </svg>
 <p>Excluded thermal footprint: {formatRoofQuantity(preview.excluded,'SF',metric)}</p><p>Net projected footprint: {formatRoofQuantity(preview.projected,'SF',metric)}</p>
 <p className="font-semibold text-purple-300">{preview.spec.basis==='horizontal'?'Horizontal':'Sloped'} insulation: {preview.pending===preview.pieces.length?'Not quantified':formatRoofQuantity(preview.measured,'SF',metric)}{preview.pending&&preview.pending<preview.pieces.length?' + pending':''}</p>
 {preview.pending>0&&<p className="text-amber-300">{preview.pending} surface piece(s) require source roof pitch.</p>}
 {preview.spec.material?.includes('foam')?<p>Foam: {preview.foamPending===preview.pieces.length?'Not quantified':preview.foam.toFixed(2)+' BF'}{preview.foamPending>0&&preview.foamPending<preview.pieces.length?' + pending':''}</p>:preview.spec.thicknessFt!==undefined&&<p>Geometric volume (reference only): {preview.pending===preview.pieces.length?'Not quantified':(preview.measured*preview.spec.thicknessFt).toFixed(2)+' CF'}{preview.pending&&preview.pending<preview.pieces.length?' + pending':''}; no procurement or R-value calculation.</p>}
 <p>{preview.pieces.length} derived surface piece(s)</p>
 <p>Confirm that the proposed insulation footprint, exclusions and measurement basis match the project drawings.</p>
 <div className="flex flex-wrap gap-2"><button className="rounded bg-emerald-800 px-2 py-1 disabled:opacity-40" disabled={preview.source!==entities}
  onClick={confirmAndApply}>Confirm and apply insulation</button><button className="rounded bg-slate-700 px-2 py-1"
  onClick={()=>{reset();setEditing(false)}}>Cancel insulation derivation</button></div>
 {preview.source!==entities&&<p className="text-amber-300">Roof changed. Preview again.</p>}
 </div>}
 {existing&&groupIds.length===1&&<button className="rounded bg-red-900 px-2 py-1" onClick={()=>{try{if(window.confirm('Remove this complete derived insulation group? Source roof geometry is preserved.')&&onChange(removeDerivedRoofGroup(entities,existing.groupId)))reset()}catch(err){setError(err instanceof Error?err.message:String(err))}}}>Remove derived insulation group</button>}
 {error&&<p role="alert" className="text-amber-300">{error}</p>}
 </RoofDisclosure></section>;
}

export function RoofInspector({onAssemblyHost,workspaceId,metric,entities,selection,onChange,onSelect,onDelete}:{onAssemblyHost:(host:HTMLDivElement|null)=>void;key?:string;workspaceId:string;metric:boolean;entities:RoofEntity[];selection:SelectionState;onChange:(e:RoofEntity[])=>boolean;onSelect:(s:SelectionState)=>void;onDelete:()=>void}){
 const [view,setView]=useState<RoofView>('Construction');
 const byId=useMemo(()=>new Map(entities.map(entity=>[entity.id,entity])),[entities]);
 const selectedIds=selection.type==='roof'?(selection.ids??(selection.id?[selection.id]:[])).filter(id=>byId.has(id)):[];
 const e=selectedIds.length===1?byId.get(selectedIds[0]):undefined;
 const sourceIds=e?.kind==='roofSurface'&&e.derivation?e.derivation.planeIds:entities.filter(q=>q.kind==='roofPlane'&&selectedIds.includes(q.id)).map(q=>q.id);
 const sourcePlanes=new Set(sourceIds);
 const sourceEdgeIds=entities.flatMap(q=>q.kind==='roofEdge'&&q.planeIds.length===1&&sourcePlanes.has(q.planeIds[0])?[q.id]:[]);
 const sourceKey=JSON.stringify([[...sourceIds].sort(),sourceEdgeIds.sort()]);

 const derived=e?.kind==='roofSurface'?e.derivation:undefined;
 const rectangle=(()=>{if(derived||!e||!('polygon' in e)||e.polygon.length!==4)return null;const a=e.polygon[0],b=e.polygon[2],width=Math.abs(b.x-a.x),depth=Math.abs(b.y-a.y);try{resizeRectangle(e.polygon,width,depth);return {width,depth}}catch{return null}})();
 const resize=(w:number,d:number)=>{try{return !!e&&onChange(resizeRoofRectangle(entities,e.id,w,d))}catch(err){alert(err instanceof Error?err.message:String(err));return false}};
 const names=new Map(entities.map((q,i)=>[q.id,(q.kind==='roofPlane'?'Roof plane':q.kind==='roofEdge'?'Roof edge':q.kind==='roofOpening'?'Roof opening':q.purpose==='soffit'?'Soffit area':'Insulation area')+' '+(i+1)]));
 const result=useMemo(()=>{try{return measureRoof(workspaceId,entities)}catch(err){return {rows:[],warnings:[err instanceof Error?err.message:String(err)]}}},[workspaceId,entities]);
 const update=(patch:Partial<RoofEntity>)=>{if(e)return onChange(entities.map(q=>q.id===e.id?{...q,...patch} as RoofEntity:q))};
 const selectedEdge=e?.kind==='roofEdge'?e:null;
 const edgeParents=selectedEdge?entities.filter((q):q is Extract<RoofEntity,{kind:'roofPlane'}>=>q.kind==='roofPlane'&&selectedEdge.planeIds.includes(q.id)):[];
 const edgePending=edgeParents.flatMap(p=>p.pitchRise===null?[names.get(p.id)+': specify pitch']:p.pitchRise>0&&p.slopeDegrees===null?[names.get(p.id)+': specify downslope direction']:[]);
 const actualEdge=selectedEdge&&edgeParents.length===selectedEdge.planeIds.length&&!edgePending.length?edgeLength(selectedEdge.start,selectedEdge.end,edgeParents[0].pitchRise,edgeParents[0].slopeDegrees):null;
 const workspaceScopeLabel='Entire Roof workspace';
 const scope=roofScopeForSelection(entities,selectedIds,selection.type==='roof'&&!!selection.ids);
 const scoped=resolveRoofQuantityScope(entities,result.rows,scope);
 const assemblies=new Map<string,RoofEntity>();
 for(const entity of entities){
  if(entity.kind==='roofPlane'&&entity.roofGroupId&&!assemblies.has(entity.roofGroupId))assemblies.set(entity.roofGroupId,entity);
 }
 const assemblyLabel=(groupId:string)=>'Roof assembly · '+names.get(assemblies.get(groupId)!.id);
 const scopeMember=scope.kind==='assembly'?byId.get(scope.memberId):undefined;
 const scopeGroup=scopeMember&&(scopeMember.kind==='roofPlane'||scopeMember.kind==='roofEdge')?scopeMember.roofGroupId:undefined;
 const entityLabel=(entity:RoofEntity)=>names.get(entity.id)+(entity.kind==='roofEdge'?' · '+entity.edgeType:'');
 const multipleLabel=scope.kind==='selection'?scope.ids.length+' selected Roof entities':'';
 const scopeLabel=scopeGroup?assemblyLabel(scopeGroup):scope.kind==='selection'?multipleLabel:
  scope.kind==='entity'&&e?entityLabel(e):workspaceScopeLabel;
 const scopeValue=scopeGroup?'assembly:'+scopeGroup:scope.kind==='selection'?'selection':
  scope.kind==='entity'?'entity:'+scope.id:'workspace';
 const chooseScope=(value:string)=>{
  if(value==='workspace'){onSelect({type:'none'});return;}
  if(value.startsWith('entity:')){onSelect({type:'roof',id:value.slice('entity:'.length)});return;}
  const member=assemblies.get(value.slice('assembly:'.length));
  if(member)onSelect({type:'roof',ids:roofAssemblyMembers(entities,member.id)});
 };
 const groups=groupRoofQuantities(scoped.rows,entities,metric);
 const covering=groups.find(group=>group.code==='roof.covering');
 const quantityLabel=(code:string)=>roofQuantityLabels[code] ??
  (code.startsWith('roof.insulation.') ? (code.endsWith('.volume') ? 'Insulation board feet' : 'Insulation area')
   : code.startsWith('roof.edge.') ? code.slice('roof.edge.'.length)+' edge length' : code);
 const format=(quantity:number,unit:string)=>formatRoofQuantity(quantity,unit,metric);
 const lengthFactor=metric?0.3048:1;
 const lengthUnit=metric?'m':'ft';
 const isInScope=(id:string)=>scoped.attributedIds.has(id)||scoped.sharedIds.has(id);
 const openingExclusions=entities.filter(entity=>entity.kind==='roofOpening'&&entity.deduction==='excluded'&&(view!=='Quantities'||isInScope(entity.id)))
  .map(entity=>names.get(entity.id)+' · '+entity.source.reference+': excluded from covering deductions');
 const warningSource=(warning:string)=>/^(?:Plane|Edge) (.+): (.+)$/.exec(warning);
 const warningLabel=(warning:string)=>{
  const match=warningSource(warning);
  return match&&names.has(match[1])?names.get(match[1])+': '+match[2]:warning;
 };
 const warnings=result.warnings.filter(w=>!w.includes('explicitly excluded'));
 const hasScopedChecks=view==='Quantities'&&scope.kind!=='workspace';
 const appliesToScope=(warning:string)=>isInScope(warningSource(warning)?.[1]??'');
 const scopedChecks=hasScopedChecks?warnings.filter(appliesToScope):warnings;
 const workspaceChecks=hasScopedChecks?warnings.filter(warning=>!appliesToScope(warning)):[];
 const exclusions=[...result.warnings.filter(w=>w.includes('explicitly excluded')&&(!hasScopedChecks||appliesToScope(w))).map(warningLabel),...openingExclusions];

 return <aside className="w-72 shrink-0 overflow-y-auto bg-slate-900 border-l border-slate-700 p-3 space-y-3 text-slate-200">
 <h2 className="text-sm font-semibold">Roof properties</h2>
 <div role="group" aria-label="Roof inspector views" className="flex gap-1">
 {roofViews.map(option=><button key={option} type="button" data-roof-view aria-pressed={view===option}
  className={'rounded px-2 py-1 text-xs '+(view===option?'bg-sky-700':'bg-slate-800')}
  onClick={()=>setView(option)}>{option}</button>)}
 </div>
 <div ref={onAssemblyHost} className="empty:hidden"/>
 {view!=='Quantities'&&<>
 <select aria-label="Select roof entity" className={field} value={e?.id||''} onChange={ev=>onSelect(ev.target.value?{type:'roof',id:ev.target.value}:{type:'none'})}><option value="">Select a roof item</option>{entities.map(q=><option key={q.id} value={q.id}>{entityLabel(q)}</option>)}</select>
 {selectedIds.length>1&&<section aria-label="Roof selection" className="rounded border border-sky-700 p-2 space-y-2 text-xs"><p className="font-semibold">{selectedIds.length} roof entities selected</p><div className="flex flex-wrap gap-2"><button className="rounded bg-red-900 px-2 py-1" onClick={onDelete}>Delete selected assembly</button><button className="rounded bg-slate-700 px-2 py-1" onClick={()=>onSelect({type:'none'})}>Clear selection</button></div></section>}
 {e&&(e.kind==='roofPlane'||e.kind==='roofEdge')&&e.roofGroupId&&<button className="rounded bg-sky-800 px-2 py-1 text-xs" onClick={()=>onSelect({type:'roof',ids:roofAssemblyMembers(entities,e.id)})}>Select entire roof assembly</button>}
 </>}
 {e&&<div key={JSON.stringify(e)} className="space-y-2">
 <section key={String(metric)} aria-label="Selected roof geometry" hidden={view!=='Geometry'} className="space-y-2">
 {'polygon' in e&&<div className="text-xs">Projected polygon: {format(projectedArea(e.polygon),'SF')}</div>}
 {rectangle&&<><Numeric label={'Projected width ('+lengthUnit+')'} value={rectangle.width*lengthFactor} min={0.000001*lengthFactor} onCommit={v=>v!==null&&resize(v/lengthFactor,rectangle.depth)}/><Numeric label={'Projected depth ('+lengthUnit+')'} value={rectangle.depth*lengthFactor} min={0.000001*lengthFactor} onCommit={v=>v!==null&&resize(rectangle.width,v/lengthFactor)}/><p className="text-xs text-slate-400">First corner fixed; dependent geometry protected.</p></>}
 {e.kind==='roofEdge'&&<p className="text-xs">Projected edge length: {format(Math.hypot(e.end.x-e.start.x,e.end.y-e.start.y),'LF')}</p>}
 <details className="space-y-1"><summary className="text-xs">Advanced geometry and source</summary>
 <label className="block text-xs">Source reference<input className={field} defaultValue={e.source.reference} onBlur={ev=>{if(ev.relatedTarget?.hasAttribute('data-roof-view'))return;if(!ev.target.value.trim()||(ev.target.value!==e.source.reference&&!update({source:{...e.source,reference:ev.target.value.trim()}})))ev.target.value=e.source.reference}}/></label>
 {e.kind==='roofPlane'&&<Numeric label={'Elevation at first vertex ('+lengthUnit+', optional)'} value={e.elevationFt===null?null:e.elevationFt*lengthFactor} onCommit={v=>update({elevationFt:v===null?null:v/lengthFactor})}/>}
 </details>
 </section>
 <section aria-label="Selected roof construction" hidden={view!=='Construction'} className="space-y-2">
 {e.kind==='roofPlane'&&<>
 <div className="flex flex-wrap gap-1">{[0,3,4,6,8,10,12].map(p=><button key={p} type="button" className="rounded bg-slate-800 px-2 py-1 text-xs" onClick={()=>update({pitchRise:p})}>{p}:12</button>)}</div>
 <Numeric label="Pitch rise per 12" value={e.pitchRise} min={0} onCommit={pitchRise=>update({pitchRise})}/>
 <div className="grid grid-cols-2 gap-1">{[[0,'Right'],[90,'Down'],[180,'Left'],[270,'Up']].map(([v,n])=><button key={v} type="button" className="bg-slate-800 rounded p-1 text-xs" onClick={()=>update({slopeDegrees:Number(v)})}>{n} {v}°</button>)}</div>
 <Numeric label="Downslope direction (0 right, 90 down)" value={e.slopeDegrees} min={0} max={359.999999} onCommit={slopeDegrees=>update({slopeDegrees})}/>

 </>}
 {e.kind==='roofEdge'&&<RoofDisclosure label="Selected edge" accent={roofAccents.perimeter} initiallyOpen
  summary={e.edgeType+' · '+assemblyKeys.map(key=>assemblyLabels[key]+' '+applicabilityLabels[e.applicability?.[key]??'unspecified']).join(' · ')}>
 <div className="space-y-1 text-xs">
 <p>Actual edge length: {actualEdge===null?'Not quantified':format(actualEdge,'LF')}</p>
 <p>Source: {edgeParents.map(plane=>names.get(plane.id)).join(', ')}</p>
 {edgePending.map(reason=><p key={reason} className="text-amber-300">{reason}</p>)}
 {e.edgeType==='unclassified'&&<p className="text-amber-300">Choose a classification before assigning assemblies.</p>}
 <p className="text-slate-400">See Geometry for projected length. Actual length follows the roof slope.</p>
 </div>
 <label className="block text-xs">Classification<select aria-label="Classification" className={field} value={e.edgeType} onChange={ev=>update({edgeType:ev.target.value as typeof e.edgeType})}>{['unclassified','eave','rake','ridge','hip','valley','abutment','parapet'].map(v=><option key={v}>{v}</option>)}</select></label>
 <p className="text-xs text-slate-400">Included counts toward the assembly; excluded does not; unspecified remains pending. Soffit run is linear length, not surface area.</p>
 {(['fascia','gutter','soffit'] as const).map(k=><label key={k} className="block text-xs">{k==='gutter'?'Eavestrough (gutter)':k==='soffit'?'Soffit run':k}<select aria-label={k==='gutter'?'Eavestrough (gutter)':k==='soffit'?'Soffit run':'Fascia'} className={field} value={e.applicability?.[k]||'unspecified'} onChange={ev=>update({applicability:{...e.applicability,[k]:ev.target.value as Applicability}})}>{options.map(v=><option key={v}>{v}</option>)}</select></label>)}
 </RoofDisclosure>}
 {e.kind==='roofOpening'&&<label className="block text-xs">Deduction treatment<select className={field} value={e.deduction||'unspecified'} onChange={ev=>update({deduction:ev.target.value as Applicability})}>{options.map(v=><option key={v}>{v}</option>)}</select></label>}
 {derived&&<div className="rounded border border-sky-700 p-2 space-y-1 text-xs"><p className="font-semibold">Derived surface — group controlled</p><p>Revise dimensions, basis, material and thickness using the complete derivation controls below. Individual geometry edits are unavailable.</p>{derived.pendingApplicability&&<p className="text-amber-300">Soffit applicability pending — quantity unquantified.</p>}</div>}
 {e.kind==='roofSurface'&&!derived&&<RoofDisclosure label={e.purpose==='insulation'?'Selected insulation':'Selected soffit'}
  accent={e.purpose==='insulation'?roofAccents.insulation:roofAccents.soffit} initiallyOpen
  summary={[e.surfaceBasis,e.insulationType,e.depthFt===undefined?'':dimensionLabel(e.depthFt,sectionUnit(metric))+' thickness'].filter(Boolean).join(' · ')}>
 <p className="text-xs text-slate-400">Choose the actual surface basis. For horizontal surfaces use zero pitch; for sloped surfaces specify pitch. Insulation requires material and foam volume requires thickness.</p>
 <label className="block text-xs">Surface basis<select className={field} value={e.surfaceBasis||''} onChange={ev=>update({surfaceBasis:ev.target.value as 'horizontal'|'sloped',pitchRise:ev.target.value==='horizontal'?0:null})}><option value="" disabled>Not specified</option><option value="horizontal">Horizontal</option><option value="sloped">Sloped</option></select></label>
 {e.surfaceBasis==='sloped'&&<Numeric label="Surface pitch rise per 12" value={e.pitchRise} min={0} onCommit={pitchRise=>update({pitchRise})}/>}
 {e.purpose==='insulation'&&<>
 <label className="block text-xs">Insulation type<select className={field} value={e.insulationType||''} onChange={ev=>update({insulationType:ev.target.value||undefined})}><option value="">Not specified</option>{insulationMaterials.map(v=><option key={v}>{v}</option>)}</select></label>
 <ManualRoofThickness feet={e.depthFt} unit={sectionUnit(metric)} onCommit={depthFt=>update({depthFt})}/>
 </>}
 </RoofDisclosure>}
 {!derived&&<button className="rounded bg-red-900 px-2 py-1 text-xs" onClick={onDelete}>Delete selected</button>}</section></div>}
 {view==='Geometry'&&!e&&<p className="text-xs text-slate-400">Select one roof item to review dimensions or use the drafting tools to trace or correct geometry.</p>}
 {view==='Construction'&&!sourceIds.length&&<p className="text-xs text-slate-400">Select a roof plane or its assembly to derive surfaces, or use the toolbar to trace a soffit or insulation area.</p>}
 <div className={view==='Construction'?'space-y-3':'space-y-3 [&>div:not(:has([data-roof-review]))]:hidden'}>
 <div key={workspaceId}><BulkAssemblies entities={entities} workspaceId={workspaceId} names={names} onChange={onChange} metric={metric}/></div>
 {sourceIds.length>0&&<div key={workspaceId+sourceKey}><DerivedSoffit entities={entities} planeIds={sourceIds} workspaceId={workspaceId} names={names} onChange={onChange} metric={metric}/></div>}
 {sourceIds.length>0&&<div key={workspaceId+sourceKey+'-insulation'}><DerivedInsulation entities={entities} planeIds={sourceIds} workspaceId={workspaceId} names={names} onChange={onChange} metric={metric}/></div>}
 </div>
 {view==='Quantities'&&<section aria-label="Roof quantities" className="space-y-3">
 <label className="block text-xs">Quantity scope<select className={field} value={scopeValue} onChange={event=>chooseScope(event.target.value)}>
  <option value="workspace">{workspaceScopeLabel}</option>
  {scope.kind==='selection'&&<option value="selection">{multipleLabel}</option>}
  {[...assemblies].map(([groupId])=><option key={groupId} value={'assembly:'+groupId}>{assemblyLabel(groupId)}</option>)}
  {entities.map(entity=><option key={entity.id} value={'entity:'+entity.id}>{entityLabel(entity)}</option>)}
 </select></label>
 <h2 className="text-sm font-semibold">Roof quantities · {scopeLabel}</h2>
 {scope.kind==='entity'&&e?.kind==='roofOpening'&&<div className="space-y-1 text-xs">
  <p>Parent plane: {names.get(e.planeId)}</p>
  <p>Projected opening geometry: {format(projectedArea(e.polygon),'SF')}</p>
  <p>Deduction treatment: {e.deduction??'unspecified'}</p>
  <details><summary>Measurement sources</summary><p>{e.source.reference} · Projected opening polygon</p></details>
  <p>Individual sloped deduction is unavailable. See the aggregate opening deductions under {names.get(e.planeId)}.</p>
 </div>}
 {!groups.length&&scope.kind!=='workspace'&&e?.kind!=='roofOpening'&&<p className="text-xs text-slate-400">No independently attributable ledger quantities for this scope.</p>}
 {(['Measured construction requirements','Geometry and measurement references','Informational equivalents'] as const).map(section=>{
  const items=groups.filter(group=>group.section===section);
  const squares=section==='Informational equivalents'&&covering?.quantity!=null;
  if(!items.length&&!squares)return null;
  return <section key={section} aria-label={section} className="space-y-2">
   <h3 className="text-xs font-semibold">{section}</h3>
   {items.map(group=>{
    const pending=group.rows.filter(row=>row.status==='unquantified');
    return <div key={group.key} className="rounded border border-slate-700 p-2 text-xs">
     <div className="flex justify-between gap-2"><span>{quantityLabel(group.code)}</span>
      <span className={pending.length?'text-amber-300':undefined}>{group.quantity===null?'Not quantified':format(group.quantity,group.unit)+(pending.length?' + pending':'')}</span></div>
     {group.specification&&<p className="text-slate-400">{group.specification}</p>}
     <details><summary>{pending.length?pending.length+' pending · ':''}Measurement sources</summary>
      {group.rows.map(row=><p key={row.elementId}>{names.get(row.elementId)??'Roof measurement'} · {row.source.reference}: {row.status==='unquantified'?row.reason:format(row.quantity,row.unit)}</p>)}
     </details>
    </div>;
   })}
   {squares&&<p className="text-xs">Roofing squares: {format(covering.quantity!/100,'SQ')} ({covering.rows.some(row=>row.status==='unquantified')?'known covering area only':'same covering area'})</p>}
  </section>;
 })}
 {scoped.shared.size>0&&<details className="space-y-1 text-xs">
  <summary>Shared construction · {scoped.shared.size} {scoped.shared.size===1?'item':'items'}</summary>
  <p className="text-slate-400">Shared items require their full source scope. Individual quantities may not add up to the workspace total.</p>
  {[...scoped.shared].map(([key,members])=>{
   const first=members[0];
   const label=first.kind==='roofSurface'?'Derived '+first.purpose+' · '+members.length+' '+(members.length===1?'piece':'pieces'):entityLabel(first);
   const parents=first.kind==='roofEdge'?first.planeIds:first.kind==='roofSurface'?first.derivation?.planeIds??[]:[];
   return <div key={key} className="rounded border border-slate-700 p-2">
    <p>{label}</p><p className="text-slate-400">{parents.map(id=>names.get(id)).join(', ')}</p>
    <details><summary>Measurement sources</summary>
     {result.rows.filter(row=>members.some(member=>member.id===row.elementId)).map(row=><p key={row.elementId+':'+row.code}>
      {quantityLabel(row.code)} · {row.source.reference}: {row.status==='unquantified'?row.reason:format(row.quantity,row.unit)}
     </p>)}
    </details>
   </div>;
  })}
 </details>}
 </section>}
 {scopedChecks.length>0&&<details open><summary className="text-xs text-amber-300">{hasScopedChecks?'Scope measurement checks':'Measurement checks'}</summary>{scopedChecks.map((w,i)=><p key={i} className="text-xs text-amber-300">{warningLabel(w)}</p>)}</details>}
 {workspaceChecks.length>0&&<details><summary className="text-xs text-amber-300">Workspace measurement checks</summary>{workspaceChecks.map((w,i)=><p key={i} className="text-xs text-amber-300">{warningLabel(w)}</p>)}</details>}
 {exclusions.length>0&&<details><summary className="text-xs text-slate-400">Explicit exclusions</summary>{exclusions.map((message,i)=><p key={i} className="text-xs text-slate-400">{message}</p>)}</details>}
 </aside>;
}

const roofQuantityLabels: Record<string,string> = {
 'roof.projected':'Projected gross area', 'roof.gross':'Gross sloped area',
 'roof.opening.projected':'Projected openings', 'roof.deduction':'Opening deductions',
 'roof.covering':'Net covering', 'roof.fascia':'Fascia', 'roof.gutter':'Eavestrough',
 'roof.soffit.run':'Soffit run', 'roof.soffit.area':'Soffit area',
};
