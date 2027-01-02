/** C.1A persisted specialist contracts; all dimensions in feet unless named otherwise. */
export type Point = { x: number; y: number };
export type SpecialistKind = 'roof' | 'foundation' | 'site';
export type MeasurementSource = { reference: string; note?: string };
type Identity = { id: string; physicalId: string; assemblyId: string; source: MeasurementSource };
export type Applicability = 'included'|'excluded'|'unspecified';
/** Additive v3 metadata. Group identity is independent of quantity identity. */
export type RoofDerivationBounds={xmin:number;ymin:number;xmax:number;ymax:number};
export type RoofPhysicalOverhang={version:1;depthFt:number};
type RoofDerivedPiece={
 groupId:string;
 planeIds:string[];
 edgeIds:string[];
 pieceKey:string;
 /** Omitted means included; unresolved soffit pieces retain geometry without measured quantity. */
 pendingApplicability?:true;
};
export type RectangularRoofDerivation=RoofDerivedPiece & {
 version:1;
 cornersConfirmed:boolean;
 depths:Record<'north'|'east'|'south'|'west',number>;
 purpose:'soffit'|'insulation';
 basis:'horizontal'|'sloped';
 exclusions:RoofDerivationBounds[];
 boundaryConfirmed:boolean;
 material?:string;
 thicknessFt?:number;
};
export type OrthogonalRoofDerivation=RoofDerivedPiece & {
 version:2;
 purpose:'soffit';
 cornersConfirmed:boolean;
 basis:'horizontal';
 edgeDepths:{edgeId:string;depthFt:number}[];
};
export type OrthogonalThermalDerivation=RoofDerivedPiece & {
 version:2;
 purpose:'insulation';
 basis:'horizontal'|'sloped';
 edgeInsets:{edgeId:string;depthFt:number}[];
 boundaryConfirmed:boolean;
 exclusions:RoofDerivationBounds[];
 material:string;
 thicknessFt?:number;
};
export type RoofDerivationMetadata=RectangularRoofDerivation|OrthogonalRoofDerivation|OrthogonalThermalDerivation;
export type RoofEntity = Identity & (
  | { kind: 'roofPlane'; roofGroupId?: string; polygon: Point[]; pitchRise: number | null; slopeDegrees: number | null; elevationFt: number | null }
  | { kind: 'roofEdge'; roofGroupId?: string; physicalOverhang?: RoofPhysicalOverhang; start: Point; end: Point; planeIds: string[]; applicability?: { fascia?: Applicability; gutter?: Applicability; soffit?: Applicability }; edgeType: 'eave'|'rake'|'ridge'|'hip'|'valley'|'abutment'|'parapet'|'unclassified' }
  | { kind: 'roofOpening'; polygon: Point[]; planeId: string; deduction?: Applicability }
  | { kind: 'roofSurface'; derivation?: RoofDerivationMetadata; polygon: Point[]; purpose: 'soffit'|'insulation'; pitchRise: number | null; depthFt?: number; insulationType?: string; surfaceBasis?: 'horizontal'|'sloped' }
);
/** Explicit v3 foundation semantics; absent metadata on older records is not confirmation. */
export type WallOpening={id:string;offsetFt:number;widthFt:number;sillFt:number;heightFt:number};
export type SlabOpening={id:string;polygon:Point[]};
export type SlabThickening={id:string;polygon:Point[];depthFt:number;basis:'total'|'additional'};
export type FoundationCoverage = { layerId:string; confirmed:true; foam?:true; thicknessFt?:number; openingTreatment?:'none'|'alreadyDeducted' };
export type FoundationStripSource={version:1;wallIds?:string[];wallId:string;groupId:string;offsetFt:number;widthFt:number;depthFt:number};
export type FoundationEnvelopeSource={sourceIds?:string[];offsetBelowSlabFt?:number;perimeterWallIds?:string[];version:1;sourceId:string;groupId:string;purpose:'waterproofing'|'verticalInsulation'|'horizontalInsulation'|'granular';side?:'left'|'right';heightFt?:number;coverageMode?:'fullWallHeight';depthFt?:number;material:string;layerId:string;foam?:true};
export type FoundationDrainageSource={version:1;wallIds:string[];groupId:string;edge:number;offsetFt:number;material:string;layerId:string};
export type FoundationPerimeterReference={version:1;kind:'rectangle'|'orthogonal';reference:'exterior'|'centreline'|'interior';points:Point[];widthFt:number;edge:number};
export const foundationSlabFootprintEstimate='Estimated full slab footprint; actual net installed coverage may differ';
export type ElevationReference =
  | {kind:'assembly';id:string}
  | {kind:'project'|'unresolved'|'historical'};

export function comparableFoundationElevations(a:FoundationEntity,b:FoundationEntity):boolean{
  const x=a.foundation?.elevationReference,y=b.foundation?.elevationReference;
  const left=x?.kind??'historical',right=y?.kind??'historical';
  if(left!==right||left==='unresolved')return false;
  return left!=='assembly'||x?.kind==='assembly'&&y?.kind==='assembly'&&x.id===y.id;
}

export type FoundationDrainageSpec = {
  diameterFt?: number | null;
  pipeMaterial?: string;
  perforation?: 'perforated' | 'solid';
};

export type FoundationMetadata = { elevationReference?:ElevationReference; perimeterReference?:FoundationPerimeterReference; granularLayerId?:string; drainageSource?:FoundationDrainageSource; envelopeSource?:FoundationEnvelopeSource; stripSource?:FoundationStripSource; coverage?:FoundationCoverage; wallOpenings?:WallOpening[]; slabOpenings?:SlabOpening[]; slabThickenings?:SlabThickening[]; version:1; material:string; baseElevationConfirmed?:true; centrelineConfirmed?:true; joinStartFt?:number; joinEndFt?:number; attachedToWallId?:string; stepDropFt?:number; drainageSpec?:FoundationDrainageSpec; wallGraphVersion?:2 };
export type FoundationApplicability={status:'included'}|{status:'excluded'|'pending';reason:string};
export type FoundationEntity = Identity & { foundation?:FoundationMetadata; scopeApplicability?:FoundationApplicability } & (
  | { kind: 'foundationWall'|'stripFooting'; start: Point; end: Point; widthFt: number | null; heightFt: number | null; elevationFt: number | null }
  | { kind: 'padFooting'|'slab'|'foundationRegion'; polygon: Point[]; depthFt: number | null; purpose: 'concrete'|'insulation'|'excavation'|'backfill'|'granular'; elevationFt: number | null }
  | { kind:'foundationTrench'; start:Point; end:Point; widthFt:number|null; heightFt:number|null; elevationFt:number|null }
  | { kind: 'foundationLine'; start: Point; end: Point; purpose: 'drainage'|'waterproofing'|'insulation'; heightFt?: number }
  | { kind: 'foundationPier'; point: Point; purpose: 'helicalPier'; count: number }
);
export type SiteExcavationPreset = 'bulk_basement' | 'topsoil_strip';
export type SiteTrenchPreset = 'water' | 'sanitary_storm' | 'hydro_gas' | 'general';
export type SiteTrenchDepthMode = 'uniform' | 'sloped';
export type SiteUtilityServiceType = 'water' | 'sanitary' | 'storm' | 'hydro' | 'gas';
export const SITE_UTILITY_SERVICE_TYPES = ['water', 'sanitary', 'storm', 'hydro', 'gas'] as const;
export type SiteWaterServiceMaterial =
  | 'copper_type_k_3_4'
  | 'copper_type_k_1'
  | 'pex_a_1'
  | 'hdpe_1';
export type SiteSanitaryServiceMaterial =
  | 'abs_dwv_4'
  | 'pvc_sdr35_4'
  | 'pvc_sdr35_6';
export type SiteStormServiceMaterial =
  | 'pvc_sdr35_4'
  | 'pvc_sdr35_6'
  | 'corrugated_hdpe_4';
export type SiteHydroServiceMaterial =
  | 'pvc_conduit_2_sch40'
  | 'pvc_conduit_3_sch40'
  | 'teck90_200a';
export type SiteGasServiceMaterial =
  | 'pe_gas_1'
  | 'pe_gas_1_25';
export type SiteUtilityServiceMaterial =
  | SiteWaterServiceMaterial
  | SiteSanitaryServiceMaterial
  | SiteStormServiceMaterial
  | SiteHydroServiceMaterial
  | SiteGasServiceMaterial;
export type SiteUtilityServiceEntry<M extends string> = {
  enabled: boolean;
  /** `null` = enabled but material unspecified (emits unquantified; never masked as 0 LF or $0.00). */
  material: M | null;
};
export type SiteTrenchSharedServicesSpec = {
  water?: SiteUtilityServiceEntry<SiteWaterServiceMaterial>;
  sanitary?: SiteUtilityServiceEntry<SiteSanitaryServiceMaterial>;
  storm?: SiteUtilityServiceEntry<SiteStormServiceMaterial>;
  hydro?: SiteUtilityServiceEntry<SiteHydroServiceMaterial>;
  gas?: SiteUtilityServiceEntry<SiteGasServiceMaterial>;
};
export type SiteFillPreset =
  | 'native_backfill'
  | 'imported_structural_fill'
  | 'granular_a'
  | 'granular_b'
  | 'clear_stone_3_4'
  | 'topsoil';
export type SiteHardscapePreset =
  | 'asphalt_driveway'
  | 'concrete_driveway_walkway'
  | 'interlock_pavers'
  | 'gravel_driveway';
export type SiteLandscapePreset = 'sod_seeded_lawn' | 'mulch_planting_bed';
export type SiteRetainingWallPreset =
  | 'concrete_retaining_wall'
  | 'interlock_block_retaining_wall'
  | 'timber_armour_stone_retaining_wall';
export type SiteFencePreset =
  | 'wood_privacy'
  | 'chain_link'
  | 'ornamental_aluminum'
  | 'vinyl_fence';
export type SiteCurbPreset =
  | 'poured_concrete_curb'
  | 'landscape_interlock_edging';
export type SiteDrainagePreset =
  | 'french_drain_perforated'
  | 'solid_storm_downspout'
  | 'graded_drainage_swale';
export type SiteCountPreset =
  | 'catch_basin_yard_drain'
  | 'fence_gate_site_post'
  | 'bollard';
export type SiteDeckPreset =
  | 'pressure_treated_wood'
  | 'composite_pvc'
  | 'cedar_deck';
export type SiteDeckEdgePreset =
  | 'deck_edge_open'
  | 'deck_railing'
  | 'deck_ledger';
export type SiteDeckJoistSize = '2x8_pt' | '2x10_pt' | '2x12_pt';
export type SiteDeckJoistSpacing = 12 | 16 | 24;
export type SiteDeckJoistOrientation =
  | 'auto'
  | 'perpendicular_to_ledger'
  | 'parallel_to_ledger'
  | 'x_axis'
  | 'y_axis';
export type SiteDeckBeamSpec =
  | '2ply_2x8_pt'
  | '2ply_2x10_pt'
  | '3ply_2x10_pt'
  | '2ply_2x12_pt';
export type SiteDeckBeamPlacement = 'drop' | 'flush';
export type SiteDeckPostSize = '4x4_pt' | '6x6_pt';
export type SiteDeckPostCountMode = 'spacing' | 'explicit';
export type SiteDeckFootingMode = 'none' | 'concrete_sonotube' | 'foundation_helical';
export type SiteDeckFramingSpec = {
  includeFraming: boolean;
  heightAboveGroundFt?: number | null;
  postHeightAuto?: boolean;
  guardrailAutoApplied?: boolean;
  joistSize: SiteDeckJoistSize;
  joistSpacingInches: SiteDeckJoistSpacing;
  joistOrientation: SiteDeckJoistOrientation;
  beamSpec: SiteDeckBeamSpec;
  beamPlacement: SiteDeckBeamPlacement;
  beamLineCount: number;
  beamLineCountAuto?: boolean;
  postSize: SiteDeckPostSize;
  postHeightFt: number | null;
  postCountMode: SiteDeckPostCountMode;
  postSpacingFt: number | null;
  postCountOverride: number | null;
  footingMode: SiteDeckFootingMode;
  pierDiameterIn: number | null;
  pierDepthFt: number | null;
};
export type SiteSubBaseMaterial = 'granular_a' | 'granular_b';
export type SiteSubBaseSpec = { enabled: boolean; material: SiteSubBaseMaterial; depthFt: number | null };
export type SiteTopsoilLayerSpec = { enabled: boolean; depthFt: number | null };
export type SiteScopeApplicability = { status: 'included' } | { status: 'excluded' | 'pending'; reason: string };
export type SiteMetadata = {
  version: 1;
  preset:
    | SiteExcavationPreset
    | SiteTrenchPreset
    | SiteFillPreset
    | SiteHardscapePreset
    | SiteLandscapePreset
    | SiteRetainingWallPreset
    | SiteFencePreset
    | SiteCurbPreset
    | SiteDrainagePreset
    | SiteCountPreset
    | SiteDeckPreset
    | SiteDeckEdgePreset;
  label?: string;
  includeConcreteVolume?: boolean;
  subBase?: SiteSubBaseSpec;
  topsoilLayer?: SiteTopsoilLayerSpec;
  deckEdgeIndex?: number;
  deckFraming?: SiteDeckFramingSpec;
  sharedServices?: SiteTrenchSharedServicesSpec;
};
export type SiteEntity = Identity & { site?: SiteMetadata; scopeApplicability?: SiteScopeApplicability } & (
  | { kind: 'siteRegion'; polygon: Point[]; purpose: 'hardscape'|'excavation'|'fill'|'deck'|'landscape'|'reference'; depthFt: number | null; elevationFt: number | null }
  | {
      kind: 'siteLine';
      start: Point;
      end: Point;
      /** Optional additive vertices `[p0, ..., pn-1]` for multi-bend standalone runs (`!parentId`). */
      points?: Point[];
      purpose: 'trench'|'fence'|'curb'|'drainage'|'ledger'|'railing'|'open'|'retainingWall';
      parentId?: string;
      heightFt?: number | null;
      widthFt?: number | null;
      depthFt?: number | null;
      depthMode?: SiteTrenchDepthMode;
      startDepthFt?: number | null;
      endDepthFt?: number | null;
    }
  | { kind: 'siteCount'; point: Point; purpose: 'post'|'bollard'|'catchBasin'; count: number }
);
export function getSiteLinePoints(
  line: Pick<Extract<SiteEntity, { kind: 'siteLine' }>, 'start' | 'end' | 'points'>
): Point[] {
  return line.points && line.points.length >= 2 ? line.points : [line.start, line.end];
}
export type SpecialistEntity = RoofEntity | FoundationEntity | SiteEntity;
export type QuantityUnit = 'SF'|'LF'|'CY'|'EA'|'SQ'|'BF';
export type QuantityContribution = {
  workspaceId: string; elementId: string; physicalId: string; assemblyId: string;
  code: string; unit: QuantityUnit; basis: string; source: MeasurementSource;
} & ({ status: 'measured'; quantity: number } | { status: 'unquantified'; reason: string });
export type ScopeAssignment = { status: 'unquantified' } | { status: 'excluded'; reason: string }
  | { status: 'assigned'; workspaceIds: string[] };
export const specialistKinds = ['roof','foundation','site'] as const;
const allowed = {
  roof: ['roofPlane','roofEdge','roofOpening','roofSurface'],
  foundation: ['foundationWall','stripFooting','padFooting','slab','foundationRegion','foundationLine','foundationTrench','foundationPier'],
  site: ['siteRegion','siteLine','siteCount']
};
const obj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
const str = (x: unknown) => typeof x === 'string' && x.trim().length > 0;
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const positiveOrMissing = (x: unknown) => x === null || (num(x) && x > 0);
const finiteOrMissing = (x: unknown) => x === null || num(x);
const applicability = (v: unknown) => v === undefined || ['included','excluded','unspecified'].includes(v as string);
const pitch = (x: unknown) => x === null || (num(x) && x >= 0);
const point = (x: unknown): x is Point => obj(x) && num(x.x) && num(x.y);
function check(ok: unknown, msg: string): asserts ok { if (!ok) throw new Error('Invalid measurement: '+msg); }
function polygon(p: unknown): p is Point[] {
  if (!Array.isArray(p) || p.length < 3 || !p.every(point)) return false;
  if(new Set(p.map(q=>JSON.stringify([q.x,q.y]))).size!==p.length) return false;
  const area = p.reduce((a,q,i)=>a+q.x*p[(i+1)%p.length].y-q.y*p[(i+1)%p.length].x,0);
  return Number.isFinite(area) && Math.abs(area)>1e-9;
}
const line = (e: Record<string,any>) => point(e.start) && point(e.end) && (e.start.x!==e.end.x || e.start.y!==e.end.y);
function siteLineGeometryValid(e: Record<string, any>): boolean {
  if (!point(e.start) || !point(e.end)) return false;
  if (e.points === undefined) {
    return e.start.x !== e.end.x || e.start.y !== e.end.y;
  }
  // Deck child perimeter edges (`parentId` or `ledger`/`railing`/`open`) remain strictly 2-point segments.
  if (e.parentId !== undefined || ['ledger', 'railing', 'open'].includes(e.purpose)) {
    return false;
  }
  if (!Array.isArray(e.points) || e.points.length < 2 || !e.points.every(point)) {
    return false;
  }
  for (let i = 0; i < e.points.length - 1; i++) {
    const a = e.points[i];
    const b = e.points[i + 1];
    if (Math.hypot(b.x - a.x, b.y - a.y) <= 1e-6) return false;
  }
  const first = e.points[0];
  const last = e.points[e.points.length - 1];
  if (Math.hypot(first.x - e.start.x, first.y - e.start.y) > 1e-4) return false;
  if (Math.hypot(last.x - e.end.x, last.y - e.end.y) > 1e-4) return false;
  return true;
}
export function validateSpecialistEntities(type: string, entities: unknown): asserts entities is SpecialistEntity[] {
  check(Array.isArray(entities),'entities missing');
  if(type==='floor') { check(entities.length===0,'floor cannot own specialist entities'); return; }
  if(type==='elevation') { check(entities.length===0,'elevation cannot own non-elevation specialist entities'); return; }
  check(specialistKinds.includes(type as SpecialistKind),'unknown workspace type');
  const ids=new Set<string>();
  const physicalKeys=new Set<string>();
  for(const e of entities) {
    check(obj(e) && str(e.id) && str(e.physicalId) && str(e.assemblyId) && obj(e.source) && str(e.source.reference),'invalid identity/source');
    check(!ids.has(e.id),'duplicate entity ID'); ids.add(e.id);
    const key=JSON.stringify([e.physicalId,e.assemblyId,e.kind]);
    check(!physicalKeys.has(key),'duplicate specialist physical identity'); physicalKeys.add(key);
    check(e.source.note===undefined||typeof e.source.note==='string','invalid source note');
    check(allowed[type as SpecialistKind].includes(e.kind),'entity incompatible with workspace');
    if(e.scopeApplicability!==undefined){const a=e.scopeApplicability;check((type==='foundation'||type==='site')&&obj(a)&&(a.status==='included'?a.reason===undefined:['excluded','pending'].includes(a.status)&&str(a.reason)),'invalid specialist scope applicability');}
    if(e.roofGroupId!==undefined)check((e.kind==='roofPlane'||e.kind==='roofEdge')&&str(e.roofGroupId),'invalid roof group identity');
    if(e.physicalOverhang!==undefined){
      const o=e.physicalOverhang;
      check(e.kind==='roofEdge'&&Array.isArray(e.planeIds)&&e.planeIds.length===1&&['eave','rake','abutment','parapet'].includes(e.edgeType)&&
        obj(o)&&o.version===1&&num(o.depthFt)&&o.depthFt>=0,'invalid physical roof overhang');
    }
    if(e.derivation!==undefined){
      const d=e.derivation;
      const refs=(v:unknown)=>Array.isArray(v)&&v.length>0&&v.every(str)&&new Set(v).size===v.length;
      check(e.kind==='roofSurface'&&obj(d)&&(d.version===1||d.version===2)&&str(d.groupId)&&str(d.pieceKey)&&refs(d.planeIds)&&refs(d.edgeIds),'invalid roof derivation identity/references');
      check(d.pendingApplicability===undefined||(d.pendingApplicability===true&&d.purpose==='soffit'),'invalid derived pending applicability');
      const validExclusions=(value:unknown)=>Array.isArray(value)&&value.every(b=>obj(b)&&[b.xmin,b.ymin,b.xmax,b.ymax].every(num)&&b.xmax>b.xmin&&b.ymax>b.ymin);
      if(d.version===2){
        if(d.purpose==='insulation'){
          check(e.purpose==='insulation'&&['horizontal','sloped'].includes(d.basis)&&d.basis===e.surfaceBasis&&d.boundaryConfirmed===true&&
            str(d.material)&&d.material===e.insulationType&&d.thicknessFt===e.depthFt&&validExclusions(d.exclusions)&&
            ['depths','edgeDepths','cornersConfirmed'].every(key=>d[key]===undefined),'invalid orthogonal thermal derivation');
        }else{
          check(d.purpose==='soffit'&&e.purpose==='soffit'&&d.basis==='horizontal'&&e.surfaceBasis==='horizontal'&&typeof d.cornersConfirmed==='boolean'&&
            e.depthFt===undefined&&e.insulationType===undefined&&['depths','edgeInsets','exclusions','boundaryConfirmed','material','thicknessFt'].every(key=>d[key]===undefined),'invalid orthogonal soffit derivation');
        }
        const dimensions=d.purpose==='insulation'?d.edgeInsets:d.edgeDepths;
        check(Array.isArray(dimensions)&&dimensions.length===d.edgeIds.length&&dimensions.every((entry:unknown)=>obj(entry)&&str(entry.edgeId)&&num(entry.depthFt)&&entry.depthFt>=0)&&
          new Set(dimensions.map((entry:{edgeId:string})=>entry.edgeId)).size===d.edgeIds.length&&
          dimensions.every((entry:{edgeId:string})=>d.edgeIds.includes(entry.edgeId)),'invalid orthogonal derivation edge dimensions');
      }else{
        check(typeof d.cornersConfirmed==='boolean','invalid derivation corner confirmation');
        check(d.edgeDepths===undefined&&d.edgeInsets===undefined,'invalid rectangular derivation depths');
        check(obj(d.depths)&&Object.keys(d.depths).length===4&&['north','east','south','west'].every(k=>num(d.depths[k])&&d.depths[k]>=0),'invalid derivation depths');
        check(d.purpose===e.purpose&&d.basis===e.surfaceBasis&&['horizontal','sloped'].includes(d.basis)&&typeof d.boundaryConfirmed==='boolean','invalid derivation purpose/basis');
        check(validExclusions(d.exclusions),'invalid derivation exclusions');
        check(d.material===e.insulationType&&d.thicknessFt===e.depthFt,'derived surface material/thickness mismatch');
        check(d.purpose==='soffit'?d.basis==='horizontal'&&d.exclusions.length===0&&d.material===undefined&&d.thicknessFt===undefined:d.boundaryConfirmed===true&&str(d.material),'invalid derivation confirmation');
      }
    }
    if(e.foundation!==undefined){
      const f=e.foundation;
      check(type==='foundation'&&obj(f)&&f.version===1&&str(f.material),'invalid foundation metadata');
      check(f.baseElevationConfirmed===undefined||f.baseElevationConfirmed===true,'invalid foundation datum confirmation');
      if(f.elevationReference!==undefined){
        const r=f.elevationReference;
        check(obj(r)&&(r.kind==='assembly'?str(r.id)&&Object.keys(r).length===2:['project','unresolved','historical'].includes(r.kind)&&Object.keys(r).length===1),'invalid foundation elevation reference');
      }
      check(f.centrelineConfirmed===undefined||((e.kind==='foundationWall'||e.kind==='stripFooting'||e.kind==='foundationTrench')&&f.centrelineConfirmed===true),'invalid foundation centreline confirmation');
      if(f.drainageSource!==undefined){const s=f.drainageSource;check(e.kind==='foundationLine'&&e.purpose==='drainage'&&obj(s)&&s.version===1&&Array.isArray(s.wallIds)&&s.wallIds.length>=4&&s.wallIds.length<=64&&s.wallIds.every(str)&&new Set(s.wallIds).size===s.wallIds.length&&str(s.groupId)&&Number.isInteger(s.edge)&&s.edge>=0&&s.edge<s.wallIds.length&&num(s.offsetFt)&&s.offsetFt>=0&&str(s.material)&&str(s.layerId),'invalid perimeter drainage source');}
      if(f.granularLayerId!==undefined)check(e.kind==='foundationRegion'&&e.purpose==='granular'&&str(f.granularLayerId),'invalid granular layer identity');
      if(f.envelopeSource!==undefined){const s=f.envelopeSource;check(obj(s)&&s.version===1&&str(s.sourceId)&&(s.sourceIds===undefined||Array.isArray(s.sourceIds)&&s.sourceIds.length>0&&s.sourceIds.every(str)&&new Set(s.sourceIds).size===s.sourceIds.length&&s.sourceIds.includes(s.sourceId))&&str(s.groupId)&&str(s.material)&&str(s.layerId)&&['waterproofing','verticalInsulation','horizontalInsulation','granular'].includes(s.purpose),'invalid foundation envelope source');check(s.foam===undefined||s.foam===true&&['verticalInsulation','horizontalInsulation'].includes(s.purpose),'invalid derived foam');check(s.coverageMode===undefined||s.coverageMode==='fullWallHeight'&&['verticalInsulation','waterproofing'].includes(s.purpose)&&s.perimeterWallIds===undefined&&Array.isArray(s.sourceIds)&&s.sourceIds.length===1,'invalid full-height coverage source');check(s.offsetBelowSlabFt===undefined||(['horizontalInsulation','granular'].includes(s.purpose)&&num(s.offsetBelowSlabFt)&&s.offsetBelowSlabFt>=0),'invalid below-slab offset');check(s.perimeterWallIds===undefined||(['waterproofing','verticalInsulation'].includes(s.purpose)&&Array.isArray(s.perimeterWallIds)&&s.perimeterWallIds.length>=4&&s.perimeterWallIds.length<=64&&s.perimeterWallIds.every(str)&&new Set(s.perimeterWallIds).size===s.perimeterWallIds.length&&s.perimeterWallIds.includes(s.sourceId)),'invalid envelope perimeter sources');check(['waterproofing','verticalInsulation'].includes(s.purpose)?e.kind==='foundationLine'&&e.purpose===(s.purpose==='waterproofing'?'waterproofing':'insulation')&&['left','right'].includes(s.side)&&num(s.heightFt)&&s.heightFt>0&&(s.depthFt===undefined||s.purpose==='verticalInsulation'&&num(s.depthFt)&&s.depthFt>0):e.kind==='foundationRegion'&&e.purpose===(s.purpose==='granular'?'granular':'insulation')&&s.side===undefined&&s.heightFt===undefined&&num(s.depthFt)&&s.depthFt>0,'invalid foundation envelope dimensions');}
      if(f.perimeterReference!==undefined){const p=f.perimeterReference;check(e.kind==='foundationWall'&&obj(p)&&p.version===1&&['rectangle','orthogonal'].includes(p.kind)&&['exterior','centreline','interior'].includes(p.reference)&&Array.isArray(p.points)&&p.points.length>=4&&p.points.length<=64&&p.points.every(point)&&(p.kind!=='rectangle'||p.points.length===4)&&num(p.widthFt)&&p.widthFt>0&&Number.isInteger(p.edge)&&p.edge>=0&&p.edge<p.points.length,'invalid foundation perimeter reference');}
      if(f.stripSource!==undefined){const s=f.stripSource;check(e.kind==='stripFooting'&&obj(s)&&s.version===1&&str(s.wallId)&&(s.wallIds===undefined||Array.isArray(s.wallIds)&&s.wallIds.length>0&&s.wallIds.every(str)&&new Set(s.wallIds).size===s.wallIds.length&&s.wallIds.includes(s.wallId))&&str(s.groupId)&&num(s.offsetFt)&&num(s.widthFt)&&s.widthFt>0&&num(s.depthFt)&&s.depthFt>0,'invalid strip footing derivation');}
      if(f.coverage!==undefined){
        const c=f.coverage;
        check((e.kind==='foundationLine'||e.kind==='foundationRegion'&&e.purpose==='insulation')&&obj(c)&&str(c.layerId)&&c.confirmed===true,'invalid foundation coverage');
        check(c.foam===undefined||c.foam===true&&e.purpose==='insulation','invalid foam coverage');
        check(c.thicknessFt===undefined||e.purpose==='insulation'&&num(c.thicknessFt)&&c.thicknessFt>0,'invalid coverage thickness');
        check(c.openingTreatment===undefined||e.kind==='foundationLine'&&e.purpose!=='drainage'&&['none','alreadyDeducted'].includes(c.openingTreatment),'invalid coverage opening treatment');
      }
      if(f.wallOpenings!==undefined)check(e.kind==='foundationWall'&&Array.isArray(f.wallOpenings)&&f.wallOpenings.every(o=>obj(o)&&str(o.id)&&num(o.offsetFt)&&o.offsetFt>=0&&num(o.widthFt)&&o.widthFt>0&&num(o.sillFt)&&o.sillFt>=0&&num(o.heightFt)&&o.heightFt>0),'invalid wall openings');
      if(f.slabOpenings!==undefined)check(e.kind==='slab'&&Array.isArray(f.slabOpenings)&&f.slabOpenings.every(o=>obj(o)&&str(o.id)&&polygon(o.polygon)),'invalid slab openings');
      if(f.slabThickenings!==undefined)check(e.kind==='slab'&&Array.isArray(f.slabThickenings)&&f.slabThickenings.every(o=>obj(o)&&str(o.id)&&polygon(o.polygon)&&num(o.depthFt)&&o.depthFt>0&&['total','additional'].includes(o.basis)),'invalid slab thickening');
      const detailIds=[...(f.wallOpenings??[]),...(f.slabOpenings??[]),...(f.slabThickenings??[])].map(o=>o.id);
      check(new Set(detailIds).size===detailIds.length,'duplicate foundation detail ID');
      for(const k of ['joinStartFt','joinEndFt'])check(f[k]===undefined||((e.kind==='foundationWall'||e.kind==='stripFooting'||e.kind==='foundationTrench')&&f.centrelineConfirmed===true&&num(f[k])&&f[k]>=0),'invalid foundation junction extension');
      if(f.attachedToWallId!==undefined)check(str(f.attachedToWallId),'invalid attached foundation parent id');
      if(f.stepDropFt!==undefined)check(e.kind==='stripFooting'&&num(f.stepDropFt)&&f.stepDropFt>=0,'invalid footing step drop');
      if(f.wallGraphVersion!==undefined)check(f.wallGraphVersion===2,'invalid foundation wall graph version');
      if(f.drainageSpec!==undefined){
        const d=f.drainageSpec;
        check(e.kind==='foundationLine'&&e.purpose==='drainage'&&obj(d)&&(d.diameterFt===undefined||d.diameterFt===null||(num(d.diameterFt)&&d.diameterFt>0))&&(d.pipeMaterial===undefined||str(d.pipeMaterial))&&(d.perforation===undefined||d.perforation==='perforated'||d.perforation==='solid'),'invalid foundation drainage spec');
      }
    }
    if(e.site!==undefined){
      const s=e.site;
      check(type==='site'&&obj(s)&&s.version===1,'invalid site metadata');
      check(s.label===undefined||typeof s.label==='string','invalid site label');
      const allowedPresets:Record<string,readonly string[]>={
        'siteRegion:excavation':['bulk_basement','topsoil_strip'],
        'siteLine:trench':['water','sanitary_storm','hydro_gas','general'],
        'siteRegion:fill':['native_backfill','imported_structural_fill','granular_a','granular_b','clear_stone_3_4','topsoil'],
        'siteRegion:hardscape':['asphalt_driveway','concrete_driveway_walkway','interlock_pavers','gravel_driveway'],
        'siteRegion:landscape':['sod_seeded_lawn','mulch_planting_bed'],
        'siteLine:retainingWall':['concrete_retaining_wall','interlock_block_retaining_wall','timber_armour_stone_retaining_wall'],
        'siteLine:fence':['wood_privacy','chain_link','ornamental_aluminum','vinyl_fence'],
        'siteLine:curb':['poured_concrete_curb','landscape_interlock_edging'],
        'siteLine:drainage':['french_drain_perforated','solid_storm_downspout','graded_drainage_swale'],
        'siteCount:catchBasin':['catch_basin_yard_drain'],
        'siteCount:post':['fence_gate_site_post'],
        'siteCount:bollard':['bollard'],
        'siteRegion:deck':['pressure_treated_wood','composite_pvc','cedar_deck'],
        'siteLine:open':['deck_edge_open'],
        'siteLine:railing':['deck_railing'],
        'siteLine:ledger':['deck_ledger'],
      };
      const expected=allowedPresets[`${e.kind}:${e.purpose}`];
      check(Boolean(expected&&expected.includes(s.preset)),'invalid site preset for entity purpose');
      if(s.includeConcreteVolume!==undefined){
        check(e.kind==='siteRegion'&&e.purpose==='hardscape'&&s.preset==='concrete_driveway_walkway'&&typeof s.includeConcreteVolume==='boolean','invalid site concrete volume flag');
      }
      if(s.subBase!==undefined){
        const sb=s.subBase;
        check(e.kind==='siteRegion'&&e.purpose==='hardscape'&&obj(sb)&&typeof sb.enabled==='boolean'&&['granular_a','granular_b'].includes(sb.material)&&positiveOrMissing(sb.depthFt),'invalid site sub-base spec');
      }
      if(s.topsoilLayer!==undefined){
        const ts=s.topsoilLayer;
        check(e.kind==='siteRegion'&&e.purpose==='landscape'&&obj(ts)&&typeof ts.enabled==='boolean'&&positiveOrMissing(ts.depthFt),'invalid site topsoil layer spec');
      }
      if(s.deckEdgeIndex!==undefined){
        check(e.kind==='siteLine'&&['ledger','railing','open'].includes(e.purpose)&&Number.isSafeInteger(s.deckEdgeIndex)&&s.deckEdgeIndex>=0,'invalid site deck edge index');
      }
      if(s.deckFraming!==undefined){
        const df=s.deckFraming;
        check(
          e.kind==='siteRegion'&&e.purpose==='deck'&&obj(df)&&
          typeof df.includeFraming==='boolean'&&
          (df.heightAboveGroundFt===undefined||positiveOrMissing(df.heightAboveGroundFt))&&
          (df.postHeightAuto===undefined||typeof df.postHeightAuto==='boolean')&&
          (df.guardrailAutoApplied===undefined||typeof df.guardrailAutoApplied==='boolean')&&
          ['2x8_pt','2x10_pt','2x12_pt'].includes(df.joistSize)&&
          (df.joistSpacingInches===12||df.joistSpacingInches===16||df.joistSpacingInches===24)&&
          ['auto','perpendicular_to_ledger','parallel_to_ledger','x_axis','y_axis'].includes(df.joistOrientation)&&
          ['2ply_2x8_pt','2ply_2x10_pt','3ply_2x10_pt','2ply_2x12_pt'].includes(df.beamSpec)&&
          ['drop','flush'].includes(df.beamPlacement)&&
          Number.isSafeInteger(df.beamLineCount)&&df.beamLineCount>=1&&df.beamLineCount<=20&&
          (df.beamLineCountAuto===undefined||typeof df.beamLineCountAuto==='boolean')&&
          ['4x4_pt','6x6_pt'].includes(df.postSize)&&
          positiveOrMissing(df.postHeightFt)&&
          ['spacing','explicit'].includes(df.postCountMode)&&
          positiveOrMissing(df.postSpacingFt)&&
          (df.postCountOverride===null||(Number.isSafeInteger(df.postCountOverride)&&df.postCountOverride>=1))&&
          ['none','concrete_sonotube','foundation_helical'].includes(df.footingMode)&&
          positiveOrMissing(df.pierDiameterIn)&&
          positiveOrMissing(df.pierDepthFt),
          'invalid site deck framing spec'
        );
      }
      if(s.sharedServices!==undefined){
        const ss=s.sharedServices;
        const allowedServiceMaterials:Record<SiteUtilityServiceType,readonly string[]>={
          water:['copper_type_k_3_4','copper_type_k_1','pex_a_1','hdpe_1'],
          sanitary:['abs_dwv_4','pvc_sdr35_4','pvc_sdr35_6'],
          storm:['pvc_sdr35_4','pvc_sdr35_6','corrugated_hdpe_4'],
          hydro:['pvc_conduit_2_sch40','pvc_conduit_3_sch40','teck90_200a'],
          gas:['pe_gas_1','pe_gas_1_25'],
        };
        check(
          e.kind==='siteLine'&&e.purpose==='trench'&&obj(ss)&&
          Object.keys(ss).every((k)=>k in allowedServiceMaterials),
          'invalid site trench shared services spec'
        );
        for(const svc of SITE_UTILITY_SERVICE_TYPES){
          const entry=ss[svc];
          if(entry===undefined)continue;
          check(
            obj(entry)&&
            Object.keys(entry).every((k)=>k==='enabled'||k==='material')&&
            typeof entry.enabled==='boolean'&&
            (entry.material===null||(typeof entry.material==='string'&&allowedServiceMaterials[svc].includes(entry.material))),
            'invalid site trench shared services spec'
          );
        }
      }
    }
    switch(e.kind) {
      case 'roofPlane': check(polygon(e.polygon)&&pitch(e.pitchRise)&&finiteOrMissing(e.elevationFt)&&(e.slopeDegrees===null||(num(e.slopeDegrees)&&e.slopeDegrees>=0&&e.slopeDegrees<360)),'roof plane'); break;
      case 'roofEdge': check(line(e)&&Array.isArray(e.planeIds)&&e.planeIds.length>0&&e.planeIds.length<=2&&new Set(e.planeIds).size===e.planeIds.length&&['eave','rake','ridge','hip','valley','abutment','parapet','unclassified'].includes(e.edgeType),'roof edge'); check(e.applicability===undefined||(obj(e.applicability)&&Object.keys(e.applicability).every(k=>['fascia','gutter','soffit'].includes(k))&&Object.values(e.applicability).every(applicability)),'edge applicability'); break;
      case 'roofOpening': check(polygon(e.polygon)&&str(e.planeId),'roof opening'); check(applicability(e.deduction),'opening deduction'); break;
      case 'roofSurface': check(polygon(e.polygon)&&['soffit','insulation'].includes(e.purpose)&&pitch(e.pitchRise)&&(e.depthFt===undefined||num(e.depthFt)&&e.depthFt>0),'roof surface'); check((e.insulationType===undefined||str(e.insulationType))&&(e.surfaceBasis===undefined||['horizontal','sloped'].includes(e.surfaceBasis))&&(e.surfaceBasis!=='horizontal'||e.pitchRise===0),'surface basis'); break;
      case 'foundationWall': case 'stripFooting': case 'foundationTrench': check(line(e)&&positiveOrMissing(e.widthFt)&&positiveOrMissing(e.heightFt)&&finiteOrMissing(e.elevationFt),'foundation line assembly'); break;
      case 'padFooting': case 'slab': case 'foundationRegion': check(polygon(e.polygon)&&positiveOrMissing(e.depthFt)&&finiteOrMissing(e.elevationFt)&&['concrete','insulation','excavation','backfill','granular'].includes(e.purpose)&&(!['padFooting','slab'].includes(e.kind)||e.purpose==='concrete'),'foundation region'); break;
      case 'foundationLine': check(line(e)&&['drainage','waterproofing','insulation'].includes(e.purpose)&&(e.heightFt===undefined||num(e.heightFt)&&e.heightFt>0),'foundation linear feature'); break;
      case 'foundationPier': check(point(e.point)&&Number.isSafeInteger(e.count)&&e.count>0&&e.purpose==='helicalPier','foundation pier'); break;
      case 'siteRegion': check(polygon(e.polygon)&&positiveOrMissing(e.depthFt)&&finiteOrMissing(e.elevationFt)&&['hardscape','excavation','fill','deck','landscape','reference'].includes(e.purpose),'site region'); break;
      case 'siteLine': check(siteLineGeometryValid(e)&&['trench','fence','curb','drainage','ledger','railing','open','retainingWall'].includes(e.purpose)&&(e.heightFt===undefined||positiveOrMissing(e.heightFt))&&(e.widthFt===undefined||positiveOrMissing(e.widthFt))&&(e.depthFt===undefined||positiveOrMissing(e.depthFt))&&(e.depthMode===undefined||(e.purpose==='trench'&&(e.depthMode==='uniform'||e.depthMode==='sloped')))&&(e.startDepthFt===undefined||(e.purpose==='trench'&&positiveOrMissing(e.startDepthFt)))&&(e.endDepthFt===undefined||(e.purpose==='trench'&&positiveOrMissing(e.endDepthFt)))&&(e.parentId===undefined||['ledger','railing','open'].includes(e.purpose)),'site line'); break;
      case 'siteCount': check(point(e.point)&&Number.isSafeInteger(e.count)&&e.count>0&&['post','bollard','catchBasin'].includes(e.purpose),'site count'); break;
    }
  }
  const byId=new Map(entities.map(e=>[e.id,e]));
  const quantityIds=new Set(entities.flatMap(e=>[e.id,e.physicalId,e.assemblyId]));
  const roofGroups=new Set(entities.filter(e=>e.kind==='roofPlane'&&e.roofGroupId!==undefined).map(e=>e.roofGroupId));
  const derivationPieces=new Set<string>();
  const derivationSpecs=new Map<string,string>();
  for(const e of entities) {
    if(e.roofGroupId!==undefined){
      check(!quantityIds.has(e.roofGroupId),'roof group identity collides with quantity identity');
      check(roofGroups.has(e.roofGroupId),'roof group has no plane');
      if(e.kind==='roofEdge')check(e.planeIds.every((id:string)=>byId.get(id)?.roofGroupId===e.roofGroupId),'roof group edge crosses group ownership');
    }
    if(e.kind==='roofSurface'&&e.derivation!==undefined){
      const d=e.derivation;
      check(d.planeIds.every((id:string)=>byId.get(id)?.kind==='roofPlane')&&d.edgeIds.every((id:string)=>byId.get(id)?.kind==='roofEdge'&&byId.get(id).planeIds.every((p:string)=>d.planeIds.includes(p))),'missing derivation source reference');
      check(!quantityIds.has(d.groupId),'derivation group identity collides with quantity identity');
      check(!roofGroups.has(d.groupId),'roof and derivation group identities must be distinct');
      const key=JSON.stringify([d.groupId,d.pieceKey]);
      check(!derivationPieces.has(key),'duplicate derivation piece');derivationPieces.add(key);
      const {pieceKey,...spec}=d;
      const canonical=JSON.stringify(spec.version===2
        ? [spec.version,[...spec.planeIds].sort(),[...spec.edgeIds].sort(),spec.purpose,
          (spec.purpose==='insulation'?spec.edgeInsets:spec.edgeDepths).map((entry:{edgeId:string;depthFt:number})=>[entry.edgeId,entry.depthFt]).sort(),
          spec.purpose==='insulation'?[spec.basis,spec.boundaryConfirmed,spec.material,spec.thicknessFt,
            spec.exclusions.map((b:RoofDerivationBounds)=>[b.xmin,b.ymin,b.xmax,b.ymax]).sort()]:spec.cornersConfirmed]
        : [spec.version,spec.planeIds,spec.edgeIds,spec.depths.north,spec.depths.east,spec.depths.south,spec.depths.west,spec.purpose,spec.basis,spec.exclusions.map((b:RoofDerivationBounds)=>[b.xmin,b.ymin,b.xmax,b.ymax]),spec.boundaryConfirmed,spec.cornersConfirmed,spec.material,spec.thicknessFt]);
      check(!derivationSpecs.has(d.groupId)||derivationSpecs.get(d.groupId)===canonical,'inconsistent derivation group parameters');
      derivationSpecs.set(d.groupId,canonical);
    }
    if(e.kind==='roofEdge') check(e.planeIds.every((id:string)=>byId.get(id)?.kind==='roofPlane'),'missing roof plane reference');
    if(e.kind==='roofOpening') check(byId.get(e.planeId)?.kind==='roofPlane','missing opening plane');
    if(e.kind==='siteLine'&&['ledger','railing','open'].includes(e.purpose)) {
      const parent=byId.get(e.parentId); check(parent?.kind==='siteRegion'&&parent.purpose==='deck','missing deck parent');
    }
  }
}
/** Structural validation only. Topology, intersections and completeness belong to specialist engines. */
export function validateContributionSet(rows: readonly QuantityContribution[]): void {
  const keys=new Set<string>();
  for(const r of rows) {
    check(str(r.workspaceId)&&str(r.elementId)&&str(r.physicalId)&&str(r.assemblyId)&&str(r.code)&&str(r.basis)&&obj(r.source)&&str(r.source.reference),'contribution identity');
    check(['SF','LF','CY','EA','SQ','BF'].includes(r.unit),'unit');
    check(r.status==='measured'?num(r.quantity)&&r.quantity>=0:r.status==='unquantified'&&str(r.reason)&&!('quantity' in r),'invalid contribution status');
    const key=JSON.stringify([r.physicalId,r.assemblyId,r.code]);
    check(!keys.has(key),'duplicate physical quantity contribution'); keys.add(key);
  }
}
