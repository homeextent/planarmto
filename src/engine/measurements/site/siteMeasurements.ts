/**
 * SITE-C1D-A & SITE-C1D-B — Authoritative Site Workspace Measurement Engine.
 *
 * Pure full-precision measurement solver for Site Phase 1 & Phase 2 entities:
 * Phase 1 (SITE-C1D-A):
 * - Area Excavation (`siteRegion`, `purpose: 'excavation'`): Bulk / Basement (`CY`), Topsoil Strip (`CY` + `SF` reference)
 * - Trench Excavation (`siteLine`, `purpose: 'trench'`): Uniform OR optional Sloped (Start → End) trapezoidal prism (`CY` + `LF`)
 * - Backfill & Site Granular / Fill (`siteRegion`, `purpose: 'fill'`): Native Backfill, Imported Structural Fill, Granular A/B, 3/4" Clear Stone, Topsoil (`CY`)
 * - Hardscape & Paving (`siteRegion`, `purpose: 'hardscape'`): Asphalt (`SF`), Concrete (`SF` + opt-in `CY`), Pavers (`SF`), Gravel (`CY` + `SF` reference), plus opt-in derived Sub-Base Granular (`CY`)
 * - Grading / Landscape (`siteRegion`, `purpose: 'landscape'`): Sod/Seeded Lawn (`SF`), Mulch/Planting Bed (`SF`), plus opt-in derived Topsoil (`CY`)
 *
 * Phase 2 (SITE-C1D-B):
 * - Retaining Walls (`siteLine`, `purpose: 'retainingWall'`): Face Area (`SF` = length × height; missing height → `unquantified`) + Linear Run (`LF` informational reference)
 * - Fencing (`siteLine`, `purpose: 'fence'`): Linear Run (`LF`, optional `heightFt` surfaced in geometry/attributes without blocking `LF`)
 * - Curbs & Edging (`siteLine`, `purpose: 'curb'`): Linear Run (`LF`)
 * - Site Drainage & Swales (`siteLine`, `purpose: 'drainage'`): Linear Run (`LF`)
 * - Site Point Features (`siteCount`, `purpose: 'catchBasin' | 'post' | 'bollard'`): Count (`EA`)
 * - Site Decks (`siteRegion`, `purpose: 'deck'`) + Synchronized Perimeter Edges (`siteLine`, `parentId`, `purpose: 'ledger' | 'railing' | 'open'`): Deck Area (`SF`), Ledger (`LF`), Railing (`LF`), Open (no material emitted)
 *
 * Guarantees:
 * - Canonical feet & Float64 precision internally; rounding strictly at presentation boundaries.
 * - Missing depth/width/height emits `status: 'unquantified'` — never `0`.
 * - Excluded entities (including child edges of excluded Decks) retain geometry and emit zero quantities.
 */

import {
  SITE_UTILITY_SERVICE_TYPES,
  getSiteLinePoints,
  validateContributionSet,
  validateSpecialistEntities,
  type Point,
  type QuantityContribution,
  type QuantityUnit,
  type SiteCurbPreset,
  type SiteDeckBeamPlacement,
  type SiteDeckBeamSpec,
  type SiteDeckFootingMode,
  type SiteDeckFramingSpec,
  type SiteDeckJoistOrientation,
  type SiteDeckJoistSize,
  type SiteDeckPostSize,
  type SiteDeckPreset,
  type SiteDrainagePreset,
  type SiteEntity,
  type SiteExcavationPreset,
  type SiteFencePreset,
  type SiteFillPreset,
  type SiteGasServiceMaterial,
  type SiteHardscapePreset,
  type SiteHydroServiceMaterial,
  type SiteLandscapePreset,
  type SiteRetainingWallPreset,
  type SiteSanitaryServiceMaterial,
  type SiteStormServiceMaterial,
  type SiteTrenchPreset,
  type SiteUtilityServiceMaterial,
  type SiteUtilityServiceType,
  type SiteWaterServiceMaterial,
} from '../measurementTypes';
import { projectedArea, simplePolygon } from '../roofMeasurements';
import {
  DEFAULT_MAX_DIMENSIONAL_JOIST_STOCK_FT,
  getDeckDimensionalMaxSpanFt,
  solveDimensionalJoistSpan,
  type DimensionalJoistMaxStockFt,
} from '../joistSpanRules';

export type SiteScopeDiagnostic = {
  elementId: string;
  physicalId: string;
  assemblyId: string;
  status: 'included' | 'excluded' | 'pending' | 'legacy';
  reason?: string;
};

export interface SiteMeasurementResult {
  rows: QuantityContribution[];
  warnings: string[];
  scopeDiagnostics: SiteScopeDiagnostic[];
}

export const SITE_EXCAVATION_PRESET_LABELS: Record<SiteExcavationPreset, string> = {
  bulk_basement: 'Bulk / Basement Excavation',
  topsoil_strip: 'Topsoil Strip Excavation',
};

export const SITE_TRENCH_PRESET_LABELS: Record<
  SiteTrenchPreset,
  { volume: string; length: string; short: string }
> = {
  water: {
    short: 'Utility / Service Trench — Water',
    volume: 'Utility Trench Excavation — Water',
    length: 'Utility Trench Run — Water',
  },
  sanitary_storm: {
    short: 'Utility / Service Trench — Sanitary / Storm',
    volume: 'Utility Trench Excavation — Sanitary / Storm',
    length: 'Utility Trench Run — Sanitary / Storm',
  },
  hydro_gas: {
    short: 'Utility / Service Trench — Hydro / Gas',
    volume: 'Utility Trench Excavation — Hydro / Gas',
    length: 'Utility Trench Run — Hydro / Gas',
  },
  general: {
    short: 'General Utility Trench',
    volume: 'General Trench Excavation',
    length: 'General Trench Run',
  },
};

export const SITE_UTILITY_SERVICE_LABELS: Record<
  SiteUtilityServiceType,
  { label: string; short: string; materialLabel: string }
> = {
  water: { label: 'Water Service', short: 'Water', materialLabel: 'Water pipe material' },
  sanitary: { label: 'Sanitary Sewer', short: 'Sanitary', materialLabel: 'Sanitary pipe material' },
  storm: { label: 'Storm Sewer', short: 'Storm', materialLabel: 'Storm pipe material' },
  hydro: { label: 'Hydro / Electrical', short: 'Hydro', materialLabel: 'Hydro conduit / cable' },
  gas: { label: 'Gas Service', short: 'Gas', materialLabel: 'Gas pipe material' },
};

export const SITE_UTILITY_SERVICE_MATERIALS: {
  water: ReadonlyArray<{ value: SiteWaterServiceMaterial; label: string }>;
  sanitary: ReadonlyArray<{ value: SiteSanitaryServiceMaterial; label: string }>;
  storm: ReadonlyArray<{ value: SiteStormServiceMaterial; label: string }>;
  hydro: ReadonlyArray<{ value: SiteHydroServiceMaterial; label: string }>;
  gas: ReadonlyArray<{ value: SiteGasServiceMaterial; label: string }>;
} = {
  water: [
    { value: 'pex_a_1', label: '1" PEX-A Municipal Water Service Pipe' },
    { value: 'copper_type_k_1', label: '1" Type K Soft Copper Water Service Pipe' },
    { value: 'copper_type_k_3_4', label: '3/4" Type K Soft Copper Water Service Pipe' },
    { value: 'hdpe_1', label: '1" HDPE Poly Water Service Pipe' },
  ],
  sanitary: [
    { value: 'abs_dwv_4', label: '4" ABS DWV Sanitary Sewer Pipe' },
    { value: 'pvc_sdr35_4', label: '4" PVC SDR-35 Sanitary Sewer Pipe' },
    { value: 'pvc_sdr35_6', label: '6" PVC SDR-35 Sanitary Sewer Pipe' },
  ],
  storm: [
    { value: 'pvc_sdr35_4', label: '4" PVC SDR-35 Storm Sewer Pipe' },
    { value: 'pvc_sdr35_6', label: '6" PVC SDR-35 Storm Sewer Pipe' },
    { value: 'corrugated_hdpe_4', label: '4" Solid Corrugated HDPE Storm Pipe' },
  ],
  hydro: [
    { value: 'pvc_conduit_2_sch40', label: '2" Rigid PVC Electrical Conduit (Sch 40)' },
    { value: 'pvc_conduit_3_sch40', label: '3" Rigid PVC Electrical Conduit (Sch 40)' },
    { value: 'teck90_200a', label: 'TECK90 Direct-Burial Service Cable (200A)' },
  ],
  gas: [
    { value: 'pe_gas_1', label: '1" MDPE Yellow Polyethylene Gas Pipe' },
    { value: 'pe_gas_1_25', label: '1-1/4" MDPE Yellow Polyethylene Gas Pipe' },
  ],
};

export const DEFAULT_SITE_UTILITY_SERVICE_MATERIAL: {
  water: SiteWaterServiceMaterial;
  sanitary: SiteSanitaryServiceMaterial;
  storm: SiteStormServiceMaterial;
  hydro: SiteHydroServiceMaterial;
  gas: SiteGasServiceMaterial;
} = {
  water: 'pex_a_1',
  sanitary: 'abs_dwv_4',
  storm: 'pvc_sdr35_4',
  hydro: 'pvc_conduit_2_sch40',
  gas: 'pe_gas_1',
};

export function getSiteUtilityMaterialLabel(
  service: SiteUtilityServiceType,
  material: SiteUtilityServiceMaterial | null
): string {
  if (material === null) return 'Unspecified';
  const list = SITE_UTILITY_SERVICE_MATERIALS[service] as ReadonlyArray<{
    value: string;
    label: string;
  }>;
  return list.find((item) => item.value === material)?.label ?? material;
}

export interface EnabledTrenchService {
  service: SiteUtilityServiceType;
  material: SiteUtilityServiceMaterial | null;
}

export function getEnabledTrenchServices(entity: SiteEntity): EnabledTrenchService[] {
  if (entity.kind !== 'siteLine' || entity.purpose !== 'trench') return [];
  const ss = entity.site?.sharedServices;
  if (!ss) return [];
  const enabled: EnabledTrenchService[] = [];
  for (const service of SITE_UTILITY_SERVICE_TYPES) {
    const entry = ss[service];
    if (entry?.enabled) {
      enabled.push({ service, material: entry.material });
    }
  }
  return enabled;
}

export const SITE_FILL_PRESET_LABELS: Record<SiteFillPreset, string> = {
  native_backfill: 'Native Backfill',
  imported_structural_fill: 'Imported Structural Fill',
  granular_a: "Granular 'A' Base Aggregate",
  granular_b: "Granular 'B' Sub-Base Aggregate",
  clear_stone_3_4: '3/4" Clear Crushed Stone (Site)',
  topsoil: 'Screened Topsoil',
};

export const SITE_HARDSCAPE_PRESET_LABELS: Record<SiteHardscapePreset, string> = {
  asphalt_driveway: 'Asphalt Driveway Paving',
  concrete_driveway_walkway: 'Poured Concrete Driveway / Walkway',
  interlock_pavers: 'Interlock Concrete Pavers',
  gravel_driveway: 'Gravel Driveway',
};

export const SITE_LANDSCAPE_PRESET_LABELS: Record<SiteLandscapePreset, string> = {
  sod_seeded_lawn: 'Sod / Seeded Lawn',
  mulch_planting_bed: 'Mulch / Planting Bed',
};

export const SITE_RETAINING_WALL_PRESET_LABELS: Record<SiteRetainingWallPreset, string> = {
  concrete_retaining_wall: 'Concrete Retaining Wall',
  interlock_block_retaining_wall: 'Interlock / Segmental Block Retaining Wall',
  timber_armour_stone_retaining_wall: 'Timber / Armour Stone Retaining Wall',
};

export const SITE_FENCE_PRESET_LABELS: Record<SiteFencePreset, string> = {
  wood_privacy: 'Wood Privacy Fence',
  chain_link: 'Chain-Link Fence',
  ornamental_aluminum: 'Ornamental / Aluminum Fence',
  vinyl_fence: 'Vinyl Fence',
};

export const SITE_CURB_PRESET_LABELS: Record<SiteCurbPreset, string> = {
  poured_concrete_curb: 'Poured Concrete Curb',
  landscape_interlock_edging: 'Landscape / Interlock Edging',
};

export const SITE_DRAINAGE_PRESET_LABELS: Record<SiteDrainagePreset, string> = {
  french_drain_perforated: 'French Drain / Perforated Pipe',
  solid_storm_downspout: 'Solid Storm / Downspout Pipe',
  graded_drainage_swale: 'Graded Drainage Swale',
};

export type SiteCountPurpose = Extract<SiteEntity, { kind: 'siteCount' }>['purpose'];

export const SITE_COUNT_PURPOSE_LABELS: Record<SiteCountPurpose, string> = {
  catchBasin: 'Catch Basin / Yard Drain',
  post: 'Fence / Gate / Site Post',
  bollard: 'Bollard',
};

export const SITE_DECK_PRESET_LABELS: Record<SiteDeckPreset, string> = {
  pressure_treated_wood: 'Pressure-Treated Wood Deck',
  composite_pvc: 'Composite / PVC Decking',
  cedar_deck: 'Cedar Deck',
};

export type SiteDeckEdgePurpose = 'open' | 'railing' | 'ledger';

export const SITE_DECK_EDGE_LABELS: Record<SiteDeckEdgePurpose, string> = {
  open: 'Open Edge (No Railing)',
  railing: 'Guardrail / Railing',
  ledger: 'Ledger (House Attachment)',
};

export const SITE_DECK_JOIST_SIZE_LABELS: Record<SiteDeckJoistSize, string> = {
  '2x8_pt': '2x8 PT',
  '2x10_pt': '2x10 PT',
  '2x12_pt': '2x12 PT',
};

export const SITE_DECK_JOIST_ORIENTATION_LABELS: Record<SiteDeckJoistOrientation, string> = {
  auto: 'Auto (Perp. to Ledger / Short Span)',
  perpendicular_to_ledger: 'Perpendicular to Ledger',
  parallel_to_ledger: 'Parallel to Ledger',
  x_axis: 'Horizontal (X-Axis)',
  y_axis: 'Vertical (Y-Axis)',
};

export const SITE_DECK_BEAM_SPEC_LABELS: Record<SiteDeckBeamSpec, string> = {
  '2ply_2x8_pt': '2-Ply 2x8 PT',
  '2ply_2x10_pt': '2-Ply 2x10 PT',
  '3ply_2x10_pt': '3-Ply 2x10 PT',
  '2ply_2x12_pt': '2-Ply 2x12 PT',
};

export const SITE_DECK_BEAM_PLIES: Record<SiteDeckBeamSpec, number> = {
  '2ply_2x8_pt': 2,
  '2ply_2x10_pt': 2,
  '3ply_2x10_pt': 3,
  '2ply_2x12_pt': 2,
};

export const SITE_DECK_BEAM_PLACEMENT_LABELS: Record<SiteDeckBeamPlacement, string> = {
  drop: 'Drop Beam',
  flush: 'Flush Beam',
};

export const SITE_DECK_POST_SIZE_LABELS: Record<SiteDeckPostSize, string> = {
  '4x4_pt': '4x4 PT',
  '6x6_pt': '6x6 PT',
};

export const SITE_DECK_FOOTING_MODE_LABELS: Record<SiteDeckFootingMode, string> = {
  none: 'None / Existing Footings',
  concrete_sonotube: 'Concrete Sonotube Piers',
  foundation_helical: 'Coordinate with Foundation Helical Piers',
};

export const SITE_DECK_DEFAULT_HEIGHT_ABOVE_GROUND_FT = 16 / 12;
export const SITE_DECK_GUARDRAIL_THRESHOLD_FT = 2;

export const DEFAULT_SITE_DECK_FRAMING: SiteDeckFramingSpec = {
  includeFraming: true,
  heightAboveGroundFt: SITE_DECK_DEFAULT_HEIGHT_ABOVE_GROUND_FT,
  joistSize: '2x10_pt',
  joistSpacingInches: 16,
  joistOrientation: 'auto',
  beamSpec: '2ply_2x10_pt',
  beamPlacement: 'drop',
  beamLineCount: 1,
  beamLineCountAuto: true,
  postSize: '6x6_pt',
  postHeightFt: SITE_DECK_DEFAULT_HEIGHT_ABOVE_GROUND_FT,
  postHeightAuto: true,
  postCountMode: 'spacing',
  postSpacingFt: 8,
  postCountOverride: null,
  footingMode: 'none',
  pierDiameterIn: 10,
  pierDepthFt: 4,
};

export const SITE_CODE_SPECIFICATIONS: Record<string, string> = {
  // Phase 1 (SITE-C1D-A)
  'site.excavation.bulk.cy': 'Bulk / Basement Excavation',
  'site.excavation.topsoil_strip.cy': 'Topsoil Strip Excavation',
  'site.excavation.topsoil_strip.sf': 'Topsoil Strip Surface Area (Reference)',
  'site.trench.water.cy': 'Utility Trench Excavation — Water',
  'site.trench.water.lf': 'Utility Trench Run — Water',
  'site.trench.sanitary_storm.cy': 'Utility Trench Excavation — Sanitary / Storm',
  'site.trench.sanitary_storm.lf': 'Utility Trench Run — Sanitary / Storm',
  'site.trench.hydro_gas.cy': 'Utility Trench Excavation — Hydro / Gas',
  'site.trench.hydro_gas.lf': 'Utility Trench Run — Hydro / Gas',
  'site.trench.general.cy': 'General Trench Excavation',
  'site.trench.general.lf': 'General Trench Run',
  'site.fill.native_backfill.cy': 'Native Backfill',
  'site.fill.imported_structural_fill.cy': 'Imported Structural Fill',
  'site.fill.granular_a.cy': "Granular 'A' Base Aggregate",
  'site.fill.granular_b.cy': "Granular 'B' Sub-Base Aggregate",
  'site.fill.clear_stone_3_4.cy': '3/4" Clear Crushed Stone (Site)',
  'site.fill.topsoil.cy': 'Screened Topsoil',
  'site.hardscape.asphalt.sf': 'Asphalt Driveway Paving',
  'site.hardscape.concrete.sf': 'Poured Concrete Driveway / Walkway (Area)',
  'site.hardscape.concrete.cy': 'Poured Concrete Driveway / Walkway (Volume)',
  'site.hardscape.pavers.sf': 'Interlock Concrete Pavers',
  'site.hardscape.gravel.sf': 'Gravel Driveway Surface Area (Reference)',
  'site.hardscape.gravel.cy': 'Gravel Driveway Aggregate',
  'site.subbase.granular_a.cy': "Granular 'A' Base Aggregate",
  'site.subbase.granular_b.cy': "Granular 'B' Sub-Base Aggregate",
  'site.landscape.lawn.sf': 'Sod / Seeded Lawn',
  'site.landscape.mulch.sf': 'Mulch / Planting Bed',
  'site.landscape.topsoil.cy': 'Screened Topsoil',

  // Phase 2 (SITE-C1D-B)
  'site.retaining_wall.concrete.sf': 'Concrete Retaining Wall (Face Area)',
  'site.retaining_wall.interlock_block.sf': 'Interlock / Segmental Block Retaining Wall (Face Area)',
  'site.retaining_wall.timber_armour_stone.sf': 'Timber / Armour Stone Retaining Wall (Face Area)',
  'site.retaining_wall.concrete.lf': 'Concrete Retaining Wall Run (Reference)',
  'site.retaining_wall.interlock_block.lf': 'Interlock / Segmental Block Retaining Wall Run (Reference)',
  'site.retaining_wall.timber_armour_stone.lf': 'Timber / Armour Stone Retaining Wall Run (Reference)',
  'site.fence.wood_privacy.lf': 'Wood Privacy Fence',
  'site.fence.chain_link.lf': 'Chain-Link Fence',
  'site.fence.ornamental_aluminum.lf': 'Ornamental / Aluminum Fence',
  'site.fence.vinyl.lf': 'Vinyl Fence',
  'site.curb.concrete.lf': 'Poured Concrete Curb',
  'site.curb.landscape_edging.lf': 'Landscape / Interlock Edging',
  'site.drainage.french_drain.lf': 'French Drain / Perforated Pipe',
  'site.drainage.solid_storm.lf': 'Solid Storm / Downspout Pipe',
  'site.drainage.graded_swale.lf': 'Graded Drainage Swale',
  'site.count.catch_basin.ea': 'Catch Basin / Yard Drain',
  'site.count.post.ea': 'Fence / Gate / Site Post',
  'site.count.bollard.ea': 'Bollard',
  'site.deck.pressure_treated.sf': 'Pressure-Treated Wood Deck',
  'site.deck.composite_pvc.sf': 'Composite / PVC Decking',
  'site.deck.cedar.sf': 'Cedar Deck',
  'site.deck.ledger.lf': 'Deck Ledger (House Attachment)',
  'site.deck.railing.lf': 'Deck Guardrail / Railing',

  // Priority 1: Deck & Porch Structural Framing (Opt-In)
  'site.deck.framing.joists.2x8_pt.ea': '2x8 PT Deck Joists',
  'site.deck.framing.joists.2x10_pt.ea': '2x10 PT Deck Joists',
  'site.deck.framing.joists.2x12_pt.ea': '2x12 PT Deck Joists',
  'site.deck.framing.joists.2x8_pt.lf': '2x8 PT Deck Joists (Total LF Reference)',
  'site.deck.framing.joists.2x10_pt.lf': '2x10 PT Deck Joists (Total LF Reference)',
  'site.deck.framing.joists.2x12_pt.lf': '2x12 PT Deck Joists (Total LF Reference)',
  'site.deck.framing.rim_joist.2x8_pt.lf': '2x8 PT Deck Rim / Band Joist',
  'site.deck.framing.rim_joist.2x10_pt.lf': '2x10 PT Deck Rim / Band Joist',
  'site.deck.framing.rim_joist.2x12_pt.lf': '2x12 PT Deck Rim / Band Joist',
  'site.deck.framing.beam.2ply_2x8_pt.lf': '2-Ply 2x8 PT Deck Beam (Ply LF)',
  'site.deck.framing.beam.2ply_2x10_pt.lf': '2-Ply 2x10 PT Deck Beam (Ply LF)',
  'site.deck.framing.beam.3ply_2x10_pt.lf': '3-Ply 2x10 PT Deck Beam (Ply LF)',
  'site.deck.framing.beam.2ply_2x12_pt.lf': '2-Ply 2x12 PT Deck Beam (Ply LF)',
  'site.deck.framing.post.4x4_pt.ea': '4x4 PT Deck Support Post',
  'site.deck.framing.post.6x6_pt.ea': '6x6 PT Deck Support Post',
  'site.deck.pier.sonotube.ea': 'Concrete Sonotube Deck Pier Form',
  'site.deck.pier.concrete.cy': 'Poured Concrete — Deck Sonotube Piers',

  // Shared Utility Trench Service Lines
  'site.utility.water.copper_type_k_3_4.lf': '3/4" Type K Soft Copper Water Service Pipe',
  'site.utility.water.copper_type_k_1.lf': '1" Type K Soft Copper Water Service Pipe',
  'site.utility.water.pex_a_1.lf': '1" PEX-A Municipal Water Service Pipe',
  'site.utility.water.hdpe_1.lf': '1" HDPE Poly Water Service Pipe',
  'site.utility.water.unspecified.lf': 'Water Service Line (Material Unspecified)',
  'site.utility.sanitary.abs_dwv_4.lf': '4" ABS DWV Sanitary Sewer Pipe',
  'site.utility.sanitary.pvc_sdr35_4.lf': '4" PVC SDR-35 Sanitary Sewer Pipe',
  'site.utility.sanitary.pvc_sdr35_6.lf': '6" PVC SDR-35 Sanitary Sewer Pipe',
  'site.utility.sanitary.unspecified.lf': 'Sanitary Sewer Line (Material Unspecified)',
  'site.utility.storm.pvc_sdr35_4.lf': '4" PVC SDR-35 Storm Sewer Pipe',
  'site.utility.storm.pvc_sdr35_6.lf': '6" PVC SDR-35 Storm Sewer Pipe',
  'site.utility.storm.corrugated_hdpe_4.lf': '4" Solid Corrugated HDPE Storm Pipe',
  'site.utility.storm.unspecified.lf': 'Storm Sewer Line (Material Unspecified)',
  'site.utility.hydro.pvc_conduit_2_sch40.lf': '2" Rigid PVC Electrical Conduit (Sch 40)',
  'site.utility.hydro.pvc_conduit_3_sch40.lf': '3" Rigid PVC Electrical Conduit (Sch 40)',
  'site.utility.hydro.teck90_200a.lf': 'TECK90 Direct-Burial Service Cable (200A)',
  'site.utility.hydro.unspecified.lf': 'Hydro / Electrical Service Line (Material Unspecified)',
  'site.utility.gas.pe_gas_1.lf': '1" MDPE Yellow Polyethylene Gas Pipe',
  'site.utility.gas.pe_gas_1_25.lf': '1-1/4" MDPE Yellow Polyethylene Gas Pipe',
  'site.utility.gas.unspecified.lf': 'Gas Service Line (Material Unspecified)',
};

const SITE_INFORMATIONAL_CODES = new Set<string>([
  'site.excavation.topsoil_strip.sf',
  'site.hardscape.gravel.sf',
  'site.retaining_wall.concrete.lf',
  'site.retaining_wall.interlock_block.lf',
  'site.retaining_wall.timber_armour_stone.lf',
  'site.deck.framing.joists.2x8_pt.lf',
  'site.deck.framing.joists.2x10_pt.lf',
  'site.deck.framing.joists.2x12_pt.lf',
]);

export function isSiteInformationalCode(code: string): boolean {
  return SITE_INFORMATIONAL_CODES.has(code);
}

const DECK_EDGE_PURPOSES = new Set(['ledger', 'railing', 'open']);
const DECK_EDGE_EPS = 1e-4;

function pointsClose(a: Point, b: Point): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) <= DECK_EDGE_EPS;
}

function edgeMatchesPolygonSegment(
  start: Point,
  end: Point,
  a: Point,
  b: Point
): boolean {
  return (
    (pointsClose(start, a) && pointsClose(end, b)) ||
    (pointsClose(start, b) && pointsClose(end, a))
  );
}

export function siteLineLength(
  line: Pick<Extract<SiteEntity, { kind: 'siteLine' }>, 'start' | 'end' | 'points'>
): number {
  const pts = getSiteLinePoints(line);
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
  }
  return total;
}

export interface SiteMeasurementOptions {
  maxDimensionalJoistStockFt?: DimensionalJoistMaxStockFt;
}

export interface DeckFramingComputation {
  hasLedger: boolean;
  ledgerLf: number;
  totalPerimeterLf: number;
  rimBandLf: number;
  spanDepthFt: number;
  runWidthFt: number;
  uJoist: Point;
  uDist: Point;
  minJ: number;
  maxJ: number;
  primaryLedgerJ: number | null;
  orientationSummary: string;
  joistRunCount: number;
  maxAllowedSpanFt: number;
  maxStockLengthFt: DimensionalJoistMaxStockFt;
  requiredBays: number;
  autoBeamLineCount: number;
  effectiveBeamLines: number;
  beamLineCountAuto: boolean;
  bays: number;
  baySpanFt: number;
  piecesPerRun: number;
  lapAllowanceFt: number;
  joistCount: number;
  stockLengthFt: number;
  totalJoistLf: number;
  beamPlyCount: number;
  beamPlyLf: number;
  obcAdvisory: string | null;
  postCount: number | null;
  postMissingReason: string | null;
  postHeightMissingReason: string | null;
  pierCount: number | null;
  pierConcreteCy: number | null;
  pierMissingReason: string | null;
}

/**
 * Pure deterministic framing solver shared by `measureSite()`, `groupSiteTakeoff()`,
 * `SiteDeckCard`, `SiteInspector`, and `siteCanvasRenderer`. Preserves full Float64 precision internally.
 */
export function computeDeckFramingGeometry(
  deck: Extract<SiteEntity, { kind: 'siteRegion' }>,
  entities: readonly SiteEntity[],
  framingOverride?: SiteDeckFramingSpec,
  options?: SiteMeasurementOptions
): DeckFramingComputation {
  const framing = framingOverride ?? deck.site?.deckFraming ?? DEFAULT_SITE_DECK_FRAMING;
  const poly = deck.polygon;

  let totalPerimeterLf = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    totalPerimeterLf += Math.hypot(b.x - a.x, b.y - a.y);
  }

  const ledgerEdges = entities.filter(
    (ent): ent is Extract<SiteEntity, { kind: 'siteLine' }> =>
      ent.kind === 'siteLine' &&
      ent.parentId === deck.id &&
      ent.purpose === 'ledger' &&
      ent.scopeApplicability?.status !== 'excluded'
  );

  let ledgerLf = 0;
  let primaryLedger: Extract<SiteEntity, { kind: 'siteLine' }> | null = null;
  let primaryLedgerLen = -1;
  for (const edge of ledgerEdges) {
    const len = siteLineLength(edge);
    ledgerLf += len;
    const edgeIdx = edge.site?.deckEdgeIndex ?? 999;
    const curIdx = primaryLedger?.site?.deckEdgeIndex ?? 999;
    if (
      len > primaryLedgerLen + 1e-6 ||
      (Math.abs(len - primaryLedgerLen) <= 1e-6 && edgeIdx < curIdx)
    ) {
      primaryLedger = edge;
      primaryLedgerLen = len;
    }
  }

  const hasLedger = primaryLedger !== null && primaryLedgerLen > 1e-6;
  const rimBandLf = Math.max(0, totalPerimeterLf - ledgerLf);

  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y);
  const bboxW = Math.max(...xs) - Math.min(...xs);
  const bboxH = Math.max(...ys) - Math.min(...ys);

  let uLedger: Point | null = null;
  let nLedger: Point | null = null;
  if (hasLedger && primaryLedger) {
    const dx = primaryLedger.end.x - primaryLedger.start.x;
    const dy = primaryLedger.end.y - primaryLedger.start.y;
    const len = Math.hypot(dx, dy);
    if (len > 1e-6) {
      uLedger = { x: dx / len, y: dy / len };
      nLedger = { x: -dy / len, y: dx / len };
    }
  }

  let uJoist: Point;
  let uDist: Point;
  let orientationSummary: string;

  if (framing.joistOrientation === 'x_axis') {
    uJoist = { x: 1, y: 0 };
    uDist = { x: 0, y: 1 };
    orientationSummary = 'Horizontal (X-axis)';
  } else if (framing.joistOrientation === 'y_axis') {
    uJoist = { x: 0, y: 1 };
    uDist = { x: 1, y: 0 };
    orientationSummary = 'Vertical (Y-axis)';
  } else if (framing.joistOrientation === 'parallel_to_ledger') {
    if (uLedger && nLedger) {
      uJoist = uLedger;
      uDist = nLedger;
      orientationSummary = 'Parallel to ledger';
    } else if (bboxW >= bboxH) {
      uJoist = { x: 1, y: 0 };
      uDist = { x: 0, y: 1 };
      orientationSummary = 'Long span X-axis (no ledger classified)';
    } else {
      uJoist = { x: 0, y: 1 };
      uDist = { x: 1, y: 0 };
      orientationSummary = 'Long span Y-axis (no ledger classified)';
    }
  } else if (framing.joistOrientation === 'perpendicular_to_ledger') {
    if (uLedger && nLedger) {
      uJoist = nLedger;
      uDist = uLedger;
      orientationSummary = 'Perpendicular to ledger';
    } else if (bboxW <= bboxH) {
      uJoist = { x: 1, y: 0 };
      uDist = { x: 0, y: 1 };
      orientationSummary = 'Short span X-axis (no ledger classified)';
    } else {
      uJoist = { x: 0, y: 1 };
      uDist = { x: 1, y: 0 };
      orientationSummary = 'Short span Y-axis (no ledger classified)';
    }
  } else {
    // 'auto'
    if (uLedger && nLedger) {
      uJoist = nLedger;
      uDist = uLedger;
      orientationSummary = 'Perpendicular to ledger';
    } else if (bboxW <= bboxH) {
      uJoist = { x: 1, y: 0 };
      uDist = { x: 0, y: 1 };
      orientationSummary = 'Short span (X-axis)';
    } else {
      uJoist = { x: 0, y: 1 };
      uDist = { x: 1, y: 0 };
      orientationSummary = 'Short span (Y-axis)';
    }
  }

  let minJ = Infinity;
  let maxJ = -Infinity;
  let minD = Infinity;
  let maxD = -Infinity;
  for (const p of poly) {
    const j = p.x * uJoist.x + p.y * uJoist.y;
    const d = p.x * uDist.x + p.y * uDist.y;
    if (j < minJ) minJ = j;
    if (j > maxJ) maxJ = j;
    if (d < minD) minD = d;
    if (d > maxD) maxD = d;
  }

  const spanDepthFt = Math.max(0, maxJ - minJ);
  const runWidthFt = Math.max(0, maxD - minD);
  const primaryLedgerJ =
    hasLedger && primaryLedger
      ? ((primaryLedger.start.x + primaryLedger.end.x) / 2) * uJoist.x +
        ((primaryLedger.start.y + primaryLedger.end.y) / 2) * uJoist.y
      : null;

  const spacingFt = framing.joistSpacingInches / 12;
  const joistRunCount = Math.ceil(runWidthFt / spacingFt - 1e-9) + 1;
  const maxAllowedSpanFt = getDeckDimensionalMaxSpanFt(
    framing.joistSize,
    framing.joistSpacingInches
  );
  const maxStockLengthFt: DimensionalJoistMaxStockFt =
    options?.maxDimensionalJoistStockFt === 20 ? 20 : DEFAULT_MAX_DIMENSIONAL_JOIST_STOCK_FT;
  const requiredBays = Math.max(1, Math.ceil(spanDepthFt / maxAllowedSpanFt - 1e-9));
  const autoBeamLineCount = hasLedger ? requiredBays : requiredBays + 1;
  const beamLineCountAuto = framing.beamLineCountAuto !== false;
  const effectiveBeamLines = beamLineCountAuto
    ? autoBeamLineCount
    : Math.max(1, Math.floor(framing.beamLineCount));
  const bays = hasLedger
    ? Math.max(1, effectiveBeamLines)
    : Math.max(1, effectiveBeamLines - 1);

  const solved = solveDimensionalJoistSpan({
    totalSpanFt: spanDepthFt,
    joistRunCount,
    bays,
    maxAllowedSpanFt,
    placement: framing.beamPlacement,
    maxStockLengthFt,
    memberLabel: SITE_DECK_JOIST_SIZE_LABELS[framing.joistSize],
    spacingInches: framing.joistSpacingInches,
  });

  const joistCount = solved.totalPieceCount;
  const stockLengthFt = solved.stockLengthFt;
  const totalJoistLf = solved.totalJoistLf;

  const beamPlyCount = SITE_DECK_BEAM_PLIES[framing.beamSpec];
  const beamPlyLf = effectiveBeamLines * runWidthFt * beamPlyCount;

  let postCount: number | null = null;
  let postMissingReason: string | null = null;
  if (framing.postCountMode === 'explicit') {
    if (
      framing.postCountOverride !== null &&
      Number.isSafeInteger(framing.postCountOverride) &&
      framing.postCountOverride >= 1
    ) {
      postCount = framing.postCountOverride;
    } else {
      postMissingReason = 'Enter deck post count';
    }
  } else {
    if (
      framing.postSpacingFt !== null &&
      Number.isFinite(framing.postSpacingFt) &&
      framing.postSpacingFt > 0
    ) {
      const postsPerBeam = Math.max(2, Math.ceil(runWidthFt / framing.postSpacingFt - 1e-9) + 1);
      postCount = effectiveBeamLines * postsPerBeam;
    } else {
      postMissingReason = 'Enter deck post spacing';
    }
  }

  const postHeightMissingReason =
    framing.postHeightFt === null ||
    !Number.isFinite(framing.postHeightFt) ||
    framing.postHeightFt <= 0
      ? 'Enter deck post height'
      : null;

  let pierCount: number | null = null;
  let pierConcreteCy: number | null = null;
  let pierMissingReason: string | null = null;

  if (framing.footingMode === 'concrete_sonotube') {
    const missingPierParts: string[] = [];
    if (postCount === null) {
      missingPierParts.push(
        framing.postCountMode === 'explicit' ? 'deck post count' : 'deck post spacing'
      );
    }
    if (
      framing.pierDiameterIn === null ||
      !Number.isFinite(framing.pierDiameterIn) ||
      framing.pierDiameterIn <= 0
    ) {
      missingPierParts.push('pier diameter');
    }
    if (
      framing.pierDepthFt === null ||
      !Number.isFinite(framing.pierDepthFt) ||
      framing.pierDepthFt <= 0
    ) {
      missingPierParts.push('pier depth');
    }

    if (missingPierParts.length > 0 || postCount === null) {
      pierMissingReason = `Enter ${missingPierParts.join(' and ')}`;
    } else {
      pierCount = postCount;
      const radiusFt = framing.pierDiameterIn! / 24;
      pierConcreteCy = (pierCount * Math.PI * radiusFt * radiusFt * framing.pierDepthFt!) / 27;
    }
  }

  return {
    hasLedger,
    ledgerLf,
    totalPerimeterLf,
    rimBandLf,
    spanDepthFt,
    runWidthFt,
    uJoist,
    uDist,
    minJ,
    maxJ,
    primaryLedgerJ,
    orientationSummary,
    joistRunCount,
    maxAllowedSpanFt,
    maxStockLengthFt,
    requiredBays,
    autoBeamLineCount,
    effectiveBeamLines,
    beamLineCountAuto,
    bays: solved.bays,
    baySpanFt: solved.baySpanFt,
    piecesPerRun: solved.piecesPerRun,
    lapAllowanceFt: solved.lapAllowanceFt,
    joistCount,
    stockLengthFt,
    totalJoistLf,
    beamPlyCount,
    beamPlyLf,
    obcAdvisory: solved.obcAdvisory,
    postCount,
    postMissingReason,
    postHeightMissingReason,
    pierCount,
    pierConcreteCy,
    pierMissingReason,
  };
}

export function validateSiteTopology(entities: SiteEntity[]): void {
  validateSpecialistEntities('site', entities);
  const byId = new Map(entities.map((e) => [e.id, e]));
  const seenDeckEdgeIndices = new Map<string, Set<number>>();

  for (const e of entities) {
    if (e.kind === 'siteRegion') {
      if (!simplePolygon(e.polygon)) {
        throw new Error('Invalid site polygon (self-intersecting or degenerate): ' + e.id);
      }
      if (projectedArea(e.polygon) <= 1e-6) {
        throw new Error('Site region must enclose a nonzero area: ' + e.id);
      }
    } else if (e.kind === 'siteLine') {
      const pts = getSiteLinePoints(e);
      let totalLen = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const segLen = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
        if (!Number.isFinite(segLen) || segLen <= 1e-6) {
          throw new Error('Invalid site line segment length: ' + e.id);
        }
        totalLen += segLen;
      }
      if (!Number.isFinite(totalLen) || totalLen <= 1e-6) {
        throw new Error('Invalid site line length: ' + e.id);
      }
      if (DECK_EDGE_PURPOSES.has(e.purpose)) {
        const parent = e.parentId ? byId.get(e.parentId) : undefined;
        if (!parent || parent.kind !== 'siteRegion' || parent.purpose !== 'deck') {
          throw new Error('Deck perimeter edge missing parent deck: ' + e.id);
        }
        const n = parent.polygon.length;
        const idx = e.site?.deckEdgeIndex;
        if (idx !== undefined) {
          if (idx < 0 || idx >= n) {
            throw new Error('Deck perimeter edge index out of range: ' + e.id);
          }
          const seen = seenDeckEdgeIndices.get(parent.id) ?? new Set<number>();
          if (seen.has(idx)) {
            throw new Error('Duplicate deck perimeter edge index: ' + e.id);
          }
          seen.add(idx);
          seenDeckEdgeIndices.set(parent.id, seen);

          const a = parent.polygon[idx];
          const b = parent.polygon[(idx + 1) % n];
          if (!edgeMatchesPolygonSegment(e.start, e.end, a, b)) {
            throw new Error('Deck perimeter edge out of sync with parent polygon: ' + e.id);
          }
        }
      }
    }
  }
}

export function measureSite(
  workspaceId: string,
  entities: SiteEntity[],
  options?: SiteMeasurementOptions
): SiteMeasurementResult {
  validateSiteTopology(entities);

  const byId = new Map(entities.map((e) => [e.id, e]));

  const scopeDiagnostics: SiteScopeDiagnostic[] = entities.map((e) => ({
    elementId: e.id,
    physicalId: e.physicalId,
    assemblyId: e.assemblyId,
    status: e.scopeApplicability?.status ?? 'legacy',
    ...(e.scopeApplicability && 'reason' in e.scopeApplicability
      ? { reason: e.scopeApplicability.reason }
      : {}),
  }));

  const isEffectivelyExcluded = (e: SiteEntity): boolean => {
    if (e.scopeApplicability?.status === 'excluded') return true;
    if (e.kind === 'siteLine' && e.parentId) {
      const parent = byId.get(e.parentId);
      if (parent?.scopeApplicability?.status === 'excluded') return true;
    }
    return false;
  };

  const effectivePendingReason = (e: SiteEntity): string | null => {
    if (e.scopeApplicability?.status === 'pending') {
      return e.scopeApplicability.reason;
    }
    if (e.kind === 'siteLine' && e.parentId) {
      const parent = byId.get(e.parentId);
      if (parent?.scopeApplicability?.status === 'pending') {
        return parent.scopeApplicability.reason;
      }
    }
    return null;
  };

  const active = entities.filter((e) => !isEffectivelyExcluded(e));
  const rows: QuantityContribution[] = [];
  const warnings: string[] = [];

  const add = (
    e: SiteEntity,
    code: string,
    unit: QuantityUnit,
    basis: string,
    value: number | null,
    reason = 'Missing or unconfirmed site input'
  ) => {
    const base = {
      workspaceId,
      elementId: e.id,
      physicalId: e.physicalId,
      assemblyId: e.assemblyId,
      source: e.source,
      code,
      unit,
      basis,
    };
    let finalValue = value;
    let finalReason = reason;
    const pendingReason = effectivePendingReason(e);
    if (pendingReason !== null) {
      finalValue = null;
      finalReason = 'Scope pending: ' + pendingReason;
    }
    rows.push(
      finalValue === null
        ? { ...base, status: 'unquantified', reason: finalReason }
        : { ...base, status: 'measured', quantity: finalValue }
    );
    if (finalValue === null && !isSiteInformationalCode(code)) {
      warnings.push(`${e.id}: ${finalReason}`);
    }
  };

  for (const e of active) {
    if (e.kind === 'siteLine') {
      const lengthFt = siteLineLength(e);

      if (e.purpose === 'trench') {
        const preset: SiteTrenchPreset =
          (e.site?.preset as SiteTrenchPreset | undefined) ?? 'general';
        const lengthCode = `site.trench.${preset}.lf`;
        const volumeCode = `site.trench.${preset}.cy`;

        // Trench run length (LF) is always measured for valid segments
        add(e, lengthCode, 'LF', 'traced trench centreline length', lengthFt);

        const isSloped = e.depthMode === 'sloped';
        const missingParts: string[] = [];
        if (e.widthFt === null || e.widthFt === undefined || e.widthFt <= 0) {
          missingParts.push('trench width');
        }

        if (isSloped) {
          if (e.startDepthFt === null || e.startDepthFt === undefined || e.startDepthFt <= 0) {
            missingParts.push('start depth');
          }
          if (e.endDepthFt === null || e.endDepthFt === undefined || e.endDepthFt <= 0) {
            missingParts.push('end depth');
          }
          if (missingParts.length > 0) {
            add(
              e,
              volumeCode,
              'CY',
              'trench length × width × average sloped depth',
              null,
              `Enter ${missingParts.join(' and ')}`
            );
          } else {
            const avgDepthFt = (e.startDepthFt! + e.endDepthFt!) / 2;
            const volumeCy = (lengthFt * e.widthFt! * avgDepthFt) / 27;
            add(
              e,
              volumeCode,
              'CY',
              'trench length × width × average sloped depth',
              volumeCy
            );
          }
        } else {
          if (e.depthFt === null || e.depthFt === undefined || e.depthFt <= 0) {
            missingParts.push('trench depth');
          }
          if (missingParts.length > 0) {
            add(
              e,
              volumeCode,
              'CY',
              'trench length × width × depth',
              null,
              `Enter ${missingParts.join(' and ')}`
            );
          } else {
            const volumeCy = (lengthFt * e.widthFt! * e.depthFt!) / 27;
            add(e, volumeCode, 'CY', 'trench length × width × depth', volumeCy);
          }
        }

        // Opt-in Shared Utility Trench Service Lines — zero double-excavation; each enabled
        // service emits its own linear pipe/conduit LF along the traced trench centerline.
        const enabledServices = getEnabledTrenchServices(e);
        if (enabledServices.length > 0) {
          const serviceBasis =
            enabledServices.length >= 2
              ? 'shared utility trench centreline pipe/conduit run'
              : 'utility trench centreline pipe/conduit run';
          for (const { service, material } of enabledServices) {
            if (material === null) {
              add(
                e,
                `site.utility.${service}.unspecified.lf`,
                'LF',
                serviceBasis,
                null,
                `Select ${SITE_UTILITY_SERVICE_LABELS[service].label} material`
              );
            } else {
              add(e, `site.utility.${service}.${material}.lf`, 'LF', serviceBasis, lengthFt);
            }
          }
        }
        continue;
      }

      if (e.purpose === 'retainingWall') {
        const preset: SiteRetainingWallPreset =
          (e.site?.preset as SiteRetainingWallPreset | undefined) ?? 'concrete_retaining_wall';
        const suffix =
          preset === 'interlock_block_retaining_wall'
            ? 'interlock_block'
            : preset === 'timber_armour_stone_retaining_wall'
              ? 'timber_armour_stone'
              : 'concrete';
        const faceCode = `site.retaining_wall.${suffix}.sf`;
        const runCode = `site.retaining_wall.${suffix}.lf`;

        // Informational linear run reference (prevents double-pricing against SF face area)
        add(
          e,
          runCode,
          'LF',
          'retaining wall run length (informational)',
          lengthFt
        );

        // Purchasable face area (SF = length × height); missing height -> unquantified, never 0
        if (e.heightFt === null || e.heightFt === undefined || e.heightFt <= 0) {
          add(
            e,
            faceCode,
            'SF',
            'retaining wall length × height',
            null,
            'Enter retaining wall height'
          );
        } else {
          add(
            e,
            faceCode,
            'SF',
            'retaining wall length × height',
            lengthFt * e.heightFt
          );
        }
        continue;
      }

      if (e.purpose === 'fence') {
        const preset: SiteFencePreset =
          (e.site?.preset as SiteFencePreset | undefined) ?? 'wood_privacy';
        const suffix =
          preset === 'chain_link'
            ? 'chain_link'
            : preset === 'ornamental_aluminum'
              ? 'ornamental_aluminum'
              : preset === 'vinyl_fence'
                ? 'vinyl'
                : 'wood_privacy';
        add(e, `site.fence.${suffix}.lf`, 'LF', 'traced fence run length', lengthFt);
        continue;
      }

      if (e.purpose === 'curb') {
        const preset: SiteCurbPreset =
          (e.site?.preset as SiteCurbPreset | undefined) ?? 'poured_concrete_curb';
        const code =
          preset === 'landscape_interlock_edging'
            ? 'site.curb.landscape_edging.lf'
            : 'site.curb.concrete.lf';
        add(e, code, 'LF', 'traced curb / edging run length', lengthFt);
        continue;
      }

      if (e.purpose === 'drainage') {
        const preset: SiteDrainagePreset =
          (e.site?.preset as SiteDrainagePreset | undefined) ?? 'french_drain_perforated';
        const code =
          preset === 'solid_storm_downspout'
            ? 'site.drainage.solid_storm.lf'
            : preset === 'graded_drainage_swale'
              ? 'site.drainage.graded_swale.lf'
              : 'site.drainage.french_drain.lf';
        add(e, code, 'LF', 'traced site drainage run length', lengthFt);
        continue;
      }

      if (e.purpose === 'ledger') {
        add(e, 'site.deck.ledger.lf', 'LF', 'deck house-attachment ledger edge length', lengthFt);
        continue;
      }

      if (e.purpose === 'railing') {
        add(e, 'site.deck.railing.lf', 'LF', 'deck perimeter guardrail / railing length', lengthFt);
        continue;
      }

      // `purpose === 'open'`: Open Deck Edge (No Railing) — emits zero material rows.
      continue;
    }

    if (e.kind === 'siteCount') {
      const code =
        e.purpose === 'catchBasin'
          ? 'site.count.catch_basin.ea'
          : e.purpose === 'bollard'
            ? 'site.count.bollard.ea'
            : 'site.count.post.ea';
      add(e, code, 'EA', 'placed site feature count', e.count);
      continue;
    }

    // `siteRegion`
    if (e.purpose === 'reference') {
      continue;
    }

    const areaSF = projectedArea(e.polygon);

    if (e.purpose === 'deck') {
      const preset: SiteDeckPreset =
        (e.site?.preset as SiteDeckPreset | undefined) ?? 'pressure_treated_wood';
      const code =
        preset === 'composite_pvc'
          ? 'site.deck.composite_pvc.sf'
          : preset === 'cedar_deck'
            ? 'site.deck.cedar.sf'
            : 'site.deck.pressure_treated.sf';
      add(e, code, 'SF', 'traced deck footprint area', areaSF);

      const framing = e.site?.deckFraming;
      if (framing?.includeFraming) {
        const calc = computeDeckFramingGeometry(e, active, framing, options);

        // 1. Bounded joist piece count (EA, snapped to 2-ft commercial stock, capped at maxStockLengthFt) + informational total LF
        add(
          e,
          `site.deck.framing.joists.${framing.joistSize}.ea`,
          'EA',
          calc.piecesPerRun > 1
            ? `bounded deck joist convention (${calc.orientationSummary}): (ceil(${calc.runWidthFt.toFixed(2)}' / ${framing.joistSpacingInches}") + 1) × ${calc.piecesPerRun} pcs/run (${calc.bays} bay(s), ${calc.baySpanFt.toFixed(2)}' bay + ${calc.lapAllowanceFt.toFixed(1)}' lap → ${calc.stockLengthFt}' stock, max ${calc.maxStockLengthFt}')`
            : `bounded deck joist convention (${calc.orientationSummary}): ceil(${calc.runWidthFt.toFixed(2)}' / ${framing.joistSpacingInches}") + 1; span ${calc.spanDepthFt.toFixed(2)}' → ${calc.stockLengthFt}' stock`,
          calc.joistCount
        );
        add(
          e,
          `site.deck.framing.joists.${framing.joistSize}.lf`,
          'LF',
          `${calc.joistRunCount} joist runs × ${calc.spanDepthFt.toFixed(2)}' span (informational reference)`,
          calc.totalJoistLf
        );

        // 2. Perimeter rim / band joists (LF) deducting synchronized child ledger edges
        if (calc.rimBandLf > 1e-6) {
          add(
            e,
            `site.deck.framing.rim_joist.${framing.joistSize}.lf`,
            'LF',
            calc.hasLedger
              ? `deck perimeter (${calc.totalPerimeterLf.toFixed(2)}') − synchronized ledger (${calc.ledgerLf.toFixed(2)}')`
              : `freestanding deck full perimeter (${calc.totalPerimeterLf.toFixed(2)}')`,
            calc.rimBandLf
          );
        }

        // 3. Support beams (ply-multiplied LF)
        const placementLabel = SITE_DECK_BEAM_PLACEMENT_LABELS[framing.beamPlacement];
        add(
          e,
          `site.deck.framing.beam.${framing.beamSpec}.lf`,
          'LF',
          `${calc.effectiveBeamLines} beam line(s) × ${calc.runWidthFt.toFixed(2)}' run × ${calc.beamPlyCount} plies (${placementLabel})`,
          calc.beamPlyLf
        );

        // 4. Support posts (whole-integer EA with confirmed height)
        const postCode = `site.deck.framing.post.${framing.postSize}.ea`;
        const missingPostParts: string[] = [];
        if (calc.postMissingReason) missingPostParts.push(calc.postMissingReason);
        if (calc.postHeightMissingReason) missingPostParts.push(calc.postHeightMissingReason);
        if (missingPostParts.length > 0 || calc.postCount === null) {
          add(
            e,
            postCode,
            'EA',
            'deck support post count with confirmed height',
            null,
            missingPostParts.join(' and ') || 'Enter deck post parameters'
          );
        } else {
          add(
            e,
            postCode,
            'EA',
            framing.postCountMode === 'explicit'
              ? `explicit post count (${calc.postCount} EA @ ${framing.postHeightFt!.toFixed(2)}' H)`
              : `${calc.effectiveBeamLines} beam line(s) @ ${framing.postSpacingFt!.toFixed(2)}' max spacing (${calc.postCount} EA @ ${framing.postHeightFt!.toFixed(2)}' H)`,
            calc.postCount
          );
        }

        // 5. Footings / Piers — emitted ONLY when footingMode === 'concrete_sonotube'
        //    ('none' and 'foundation_helical' emit zero pier rows so Foundation foundationPier is never double-counted)
        if (framing.footingMode === 'concrete_sonotube') {
          if (calc.pierMissingReason || calc.pierCount === null || calc.pierConcreteCy === null) {
            add(
              e,
              'site.deck.pier.sonotube.ea',
              'EA',
              'concrete Sonotube pier form count matching deck support posts',
              null,
              calc.pierMissingReason ?? 'Enter Sonotube pier dimensions'
            );
            add(
              e,
              'site.deck.pier.concrete.cy',
              'CY',
              'poured cylinder concrete volume: count × π × (D/2)² × depth / 27',
              null,
              calc.pierMissingReason ?? 'Enter Sonotube pier dimensions'
            );
          } else {
            add(
              e,
              'site.deck.pier.sonotube.ea',
              'EA',
              `${calc.pierCount} Sonotube pier form(s) (${framing.pierDiameterIn}" Ø × ${framing.pierDepthFt!.toFixed(2)}' D)`,
              calc.pierCount
            );
            add(
              e,
              'site.deck.pier.concrete.cy',
              'CY',
              `${calc.pierCount} piers × π × (${framing.pierDiameterIn}"/2)² × ${framing.pierDepthFt!.toFixed(2)}' / 27`,
              calc.pierConcreteCy
            );
          }
        }
      }
      continue;
    }

    if (e.purpose === 'excavation') {
      const preset: SiteExcavationPreset =
        (e.site?.preset as SiteExcavationPreset | undefined) ?? 'bulk_basement';
      const volCode =
        preset === 'topsoil_strip'
          ? 'site.excavation.topsoil_strip.cy'
          : 'site.excavation.bulk.cy';

      if (e.depthFt === null || e.depthFt <= 0) {
        add(e, volCode, 'CY', 'traced area × excavation depth', null, 'Enter excavation depth');
      } else {
        add(e, volCode, 'CY', 'traced area × excavation depth', (areaSF * e.depthFt) / 27);
      }

      if (preset === 'topsoil_strip') {
        add(
          e,
          'site.excavation.topsoil_strip.sf',
          'SF',
          'topsoil strip surface reference (informational)',
          areaSF
        );
      }
      continue;
    }

    if (e.purpose === 'fill') {
      const preset: SiteFillPreset =
        (e.site?.preset as SiteFillPreset | undefined) ?? 'native_backfill';
      const code = `site.fill.${preset}.cy`;
      if (e.depthFt === null || e.depthFt <= 0) {
        add(e, code, 'CY', 'traced area × fill depth', null, 'Enter backfill / fill depth');
      } else {
        add(e, code, 'CY', 'traced area × fill depth', (areaSF * e.depthFt) / 27);
      }
      continue;
    }

    if (e.purpose === 'hardscape') {
      const preset: SiteHardscapePreset =
        (e.site?.preset as SiteHardscapePreset | undefined) ?? 'asphalt_driveway';

      if (preset === 'asphalt_driveway') {
        add(e, 'site.hardscape.asphalt.sf', 'SF', 'traced hardscape surface area', areaSF);
      } else if (preset === 'interlock_pavers') {
        add(e, 'site.hardscape.pavers.sf', 'SF', 'traced hardscape surface area', areaSF);
      } else if (preset === 'concrete_driveway_walkway') {
        add(e, 'site.hardscape.concrete.sf', 'SF', 'traced concrete flatwork area', areaSF);
        if (e.site?.includeConcreteVolume) {
          if (e.depthFt === null || e.depthFt <= 0) {
            add(
              e,
              'site.hardscape.concrete.cy',
              'CY',
              'traced area × concrete slab thickness',
              null,
              'Enter concrete slab thickness'
            );
          } else {
            add(
              e,
              'site.hardscape.concrete.cy',
              'CY',
              'traced area × concrete slab thickness',
              (areaSF * e.depthFt) / 27
            );
          }
        }
      } else if (preset === 'gravel_driveway') {
        // Surface area is informational reference only (prevents double-pricing against gravel CY)
        add(
          e,
          'site.hardscape.gravel.sf',
          'SF',
          'gravel driveway surface reference (informational)',
          areaSF
        );
        if (e.depthFt === null || e.depthFt <= 0) {
          add(
            e,
            'site.hardscape.gravel.cy',
            'CY',
            'traced area × gravel depth',
            null,
            'Enter gravel driveway depth'
          );
        } else {
          add(
            e,
            'site.hardscape.gravel.cy',
            'CY',
            'traced area × gravel depth',
            (areaSF * e.depthFt) / 27
          );
        }
      }

      // Opt-in Derived Sub-Base Granular layer sharing the same traced hardscape footprint
      const subBase = e.site?.subBase;
      if (subBase?.enabled) {
        const sbCode =
          subBase.material === 'granular_b'
            ? 'site.subbase.granular_b.cy'
            : 'site.subbase.granular_a.cy';
        if (subBase.depthFt === null || subBase.depthFt <= 0) {
          add(
            e,
            sbCode,
            'CY',
            'derived hardscape footprint × sub-base depth',
            null,
            'Enter sub-base granular depth'
          );
        } else {
          add(
            e,
            sbCode,
            'CY',
            'derived hardscape footprint × sub-base depth',
            (areaSF * subBase.depthFt) / 27
          );
        }
      }
      continue;
    }

    if (e.purpose === 'landscape') {
      const preset: SiteLandscapePreset =
        (e.site?.preset as SiteLandscapePreset | undefined) ?? 'sod_seeded_lawn';
      const surfCode =
        preset === 'mulch_planting_bed'
          ? 'site.landscape.mulch.sf'
          : 'site.landscape.lawn.sf';
      add(e, surfCode, 'SF', 'traced landscape surface area', areaSF);

      // Opt-in Derived Topsoil layer sharing the same traced landscape footprint
      const topsoilLayer = e.site?.topsoilLayer;
      if (topsoilLayer?.enabled) {
        if (topsoilLayer.depthFt === null || topsoilLayer.depthFt <= 0) {
          add(
            e,
            'site.landscape.topsoil.cy',
            'CY',
            'derived landscape footprint × topsoil depth',
            null,
            'Enter topsoil depth'
          );
        } else {
          add(
            e,
            'site.landscape.topsoil.cy',
            'CY',
            'derived landscape footprint × topsoil depth',
            (areaSF * topsoilLayer.depthFt) / 27
          );
        }
      }
    }
  }

  validateContributionSet(rows);
  return { rows, warnings, scopeDiagnostics };
}
