declare global {
  interface Window {
    planarMTOConfig?: {
      restUrl: string;
      nonce: string;
      currentUserId: number;
      loginUrl?: string;
      retailFeedConfigured?: boolean;
    };
  }

  interface ImportMetaEnv {
    readonly VITE_GSHEET_WEBAPP_URL?: string;
    readonly VITE_TAKEOFF_SYNC_APP_URL?: string;
    [key: string]: any;
  }

  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

export type UnitSystem = 'imperial' | 'metric'; // imperial: feet/inches & SF, metric: meters & m²
export type CanvasTheme = 'dark' | 'light' | 'blueprint';
export type WallJustification = 'interior_face' | 'centerline' | 'exterior_face';

export type WallType = 'exterior_2x6' | 'interior_2x4' | 'partition_2x4' | 'plumbing_2x6' | 'bearing_2x6' | 'garage_separation' | 'foundation_wall';

export type FloorPlatformSystem = '2x10_spf' | '2x12_spf' | 'i_joist' | 'floor_truss' | 'slab_on_grade';
export type FloorSubfloorMaterial = 'osb_34_tg' | 'osb_58_tg' | 'plywood_34_tg' | 'plywood_58_tg';
export type FloorJoistSpacing = 12 | 16 | 19.2 | 24;

export type ExteriorSheathingMaterial =
  | 'osb_7_16'
  | 'osb_1_2'
  | 'plywood_1_2'
  | 'plywood_5_8'
  | 'integrated_wrb_sheathing'
  | 'integrated_wrb_insulated_sheathing'
  | 'none';

export type ExteriorWrbMode =
  | 'separate_housewrap'
  | 'integrated'
  | 'none';

export type ExteriorCladdingMaterial =
  | 'vinyl_siding'
  | 'vinyl_board_batten'
  | 'brick_veneer'
  | 'fiber_cement'
  | 'stucco'
  | 'none';

export interface ExteriorEnvelopeSpec {
  sheathing?: ExteriorSheathingMaterial;
  sheathingProduct?: string;
  wrb?: ExteriorWrbMode;
  wrbProduct?: string;
  cladding?: ExteriorCladdingMaterial;
  claddingProduct?: string;
}

export interface ExteriorEnvelopeLayerOverride {
  /** Optional layer overrides; omitted layers inherit from adjoining exterior walls. */
  sheathing?: ExteriorSheathingMaterial;
  sheathingProduct?: string;
  wrb?: ExteriorWrbMode;
  wrbProduct?: string;
  cladding?: ExteriorCladdingMaterial;
  claddingProduct?: string;
}

export interface FloorRimEnvelopeOverride extends ExteriorEnvelopeLayerOverride {
  /** Explicitly exclude the rim-band exterior envelope for this platform assembly. */
  excluded?: boolean;
  /** Optional exceptional rim-band height override in inches (omitted = confirmed framing depth). */
  bandHeightInches?: number;
}

export type FloorGableOpening =
  | {
      id: string;
      label?: string;
      widthFt: number;
      heightFt: number;
      customAreaSf?: undefined;
    }
  | {
      id: string;
      label?: string;
      customAreaSf: number;
      widthFt?: undefined;
      heightFt?: undefined;
    };

export interface FloorGableSpec {
  id: string;
  label?: string;
  /** Ordered collinear exterior wall IDs forming the supporting gable run. */
  wallIds: string[];
  /** Confirmed roof pitch expressed as rise per 12 (positive finite number). */
  pitchRise: number;
  /** Optional confirmed partial-span physical coverage along the collinear run (feet). */
  spanOverrideFt?: number;
  /** Start offset along canonical run orientation when partial-span coverage is used (feet, default 0). */
  startOffsetFt?: number;
  /** Confirmed canonical run start point at creation/confirmation to detect movement on partial-span gables. */
  anchorStart?: { x: number; y: number };
  /** Confirmed canonical run unit direction vector to detect rotation/orientation shifts. */
  anchorDirection?: { x: number; y: number };
  /** Gable-only openings/exclusions above wall top plate (never Floor apertures; never schedule items). */
  openings?: FloorGableOpening[];
  /** Optional per-layer exterior envelope overrides; omitted layers inherit from covered exterior walls. */
  envelopeOverride?: ExteriorEnvelopeLayerOverride;
  /** Explicit contractor exclusion. */
  excluded?: boolean;
}

export const DEFAULT_EXTERIOR_ENVELOPE: Required<
  Pick<ExteriorEnvelopeSpec, 'sheathing' | 'wrb' | 'cladding'>
> = {
  sheathing: 'osb_7_16',
  wrb: 'separate_housewrap',
  cladding: 'vinyl_siding',
};

export type FloorPlatformBearingBeamSpec =
  | 'none'
  | '3ply_2x10_spf'
  | '3ply_2x12_spf'
  | '2ply_lvl'
  | '3ply_lvl'
  | 'w8_steel'
  | 'glulam';

export type FloorPlatformBearingBeamPlacement = 'drop' | 'flush';

export interface FloorPlatformSpec {
  system: FloorPlatformSystem;
  subfloor?: FloorSubfloorMaterial;
  joistSpacingInches?: FloorJoistSpacing;
  rimBoard?: boolean;
  /** Contractor-confirmed framing depth in inches (required for i_joist and floor_truss). */
  framingDepthInches?: number;
  /** Optional advanced rim-band exterior envelope exceptions and overrides. */
  rimEnvelope?: FloorRimEnvelopeOverride;
  /** Auto-calculate intermediate bearing lines from OBC Part 9 dimensional joist spans (default true). */
  bearingLinesAuto?: boolean;
  /** Manual override for intermediate interior bearing/beam lines (0..6) when bearingLinesAuto is false. */
  intermediateBearingLines?: number;
  /** Opt-in platform support beam material (default 'none' — Bearing Wall or Drawn Beam, zero double-counting). */
  bearingBeamSpec?: FloorPlatformBearingBeamSpec;
  /** Drop Beam (+1.0' interior splice lap) vs Flush Beam (0' lap) for dimensional joists (default 'drop'). */
  bearingBeamPlacement?: FloorPlatformBearingBeamPlacement;
  /** Optional engineered layout / quote member length in canonical feet (i_joist / floor_truss informational schedule only). */
  engineeredMemberLengthFt?: number;
  /** Optional supplier-confirmed shop-drawing piece count (EA), recorded alongside engineeredMemberLengthFt without double-counting LF. */
  engineeredConfirmedPieceCount?: number;
}

export interface FloorPlatformAssemblyOverride {
  id: string;
  name?: string;
  anchorNodeIds: string[];
  platform: FloorPlatformSpec;
}

export const DEFAULT_FLOOR_PLATFORM: FloorPlatformSpec = {
  system: '2x10_spf',
  subfloor: 'osb_34_tg',
  joistSpacingInches: 16,
  rimBoard: true,
};

export type FloorLayerVisibility = 'all' | 'framing_finishes' | 'electrical_lighting' | 'plumbing' | 'hvac_mechanical';

export type WallPreset = 'interior_2x4' | 'exterior_2x6' | 'foundation_10';

export interface CadNode {
  id: string;
  x: number; // in feet (or meters if metric mode, internally normalized to feet: 1 unit = 1 ft)
  y: number;
}

export type ApertureType =
  | 'window_standard'
  | 'window_slider'
  | 'window_picture'
  | 'door_passage'
  | 'door_pocket'
  | 'door_exterior'
  | 'door_garage'
  | 'door_sliding_patio'
  | 'door_bifold_single'
  | 'door_bifold_double'
  | 'cased_opening';

export type FloorOpeningHeaderSpec =
  | '2ply_2x6'
  | '2ply_2x8'
  | '2ply_2x10'
  | '2ply_2x12'
  | '2ply_lvl'
  | '3ply_lvl'
  | 'span_only';

export interface Aperture {
  id: string;
  wallId: string;
  offset: number; // distance from startNode along wall centerline in feet
  width: number; // in feet (e.g. 3.0 for 3ft door, 4.0 for window)
  height: number; // in feet (e.g. 6.67 for 80" door, 4.0 for window)
  sillHeight?: number; // in feet from floor (default 0 for doors, 3.0 for windows)
  type: ApertureType;
  label?: string;
  windowFinish?: 'white' | 'black';
  windowStyle?: 'slider' | 'fixed' | 'casement' | 'single_hung' | 'double_hung' | 'awning';
  swingSide?: 'left' | 'right' | 'inward' | 'outward';
  hingeSide?: 'left' | 'right';
  pocketDirection?: 'left' | 'right';
  casingSides?: 1 | 2; // 2 for interior passage doors, 1 for exterior doors
  windowInteriorTrim?: 'picture_frame' | 'stool_apron' | 'none';
  rotation?: number;
  exteriorTrim?: 'fin' | 'brickmold' | 'capping' | 'brickmold_subsill';
  headerSpec?: FloorOpeningHeaderSpec;
}

export type StampCategory =
  | 'structural'
  | 'electrical_switch'
  | 'electrical_outlet'
  | 'lighting'
  | 'fan_vent'
  | 'safety'
  | 'plumbing'
  | 'civil_trench'
  | 'deck_hardscape';

export type StampType =
  // Structural
  | 'column_post'
  | 'helical_pier'
  | 'beam_segment'
  | 'stair_run'
  // Electrical
  | 'switch_std'
  | 'switch_dimmer'
  | 'switch_3way'
  | 'electrical_panel'
  | 'outlet_std'
  | 'outlet_gfci'
  | 'outlet_240v'
  | 'outlet_ev'
  // Lighting
  | 'light_fixture'
  | 'light_coach'
  | 'light_soffit'
  | 'light_potlight'
  // Fans / HVAC
  | 'fan_ceiling'
  | 'fan_exhaust'
  | 'fan_rangehood'
  // Safety
  | 'alarm_smoke_co'
  // Plumbing
  | 'plumbing_fixture'
  | 'plumbing_toilet'
  | 'plumbing_sink'
  | 'plumbing_shower'
  | 'plumbing_tub'
  | 'plumbing_hose_bib'
  | 'plumbing_water_heater'
  // HVAC & Mechanical
  | 'hvac_furnace'
  | 'hvac_ac_condenser'
  | 'hvac_heat_pump_outdoor'
  | 'hvac_heat_pump_head'
  | 'hvac_air_handler'
  | 'hvac_hrv_erv'
  | 'hvac_baseboard_heater'
  | 'hvac_thermostat'
  | 'hvac_gas_fireplace'
  | 'hvac_dryer_vent'
  // Civil / Trenching
  | 'utility_trench'
  // Site
  | 'deck_point'
  | 'hardscape_point';

export type FloorColumnSpec = 'telepost_steel' | 'wood_4x4' | 'wood_6x6';
export type FloorBeamSpec =
  | 'unspecified'
  | '3ply_2x10'
  | '3ply_2x12'
  | '2ply_lvl'
  | '3ply_lvl'
  | 'steel_w8'
  | 'glulam';

export type ShowerMode = 'prefab' | 'custom_tiled';
export type ShowerWallCount = 2 | 3;
export type ShowerPanType = 'custom_tiled' | 'prefab_pan';
export type ShowerDrainType = 'kerdi_square' | 'kerdi_line' | 'none';
export type ShowerCurbType = 'curbed' | 'barrier_free';
export type ShowerWaterproofingType = 'kerdi_sheet' | 'liquid_applied' | 'none';
export type ShowerGlassType = 'none' | 'fixed_panel' | 'door_inline' | 'corner_90';
export type ShowerBenchType = 'none' | 'built_in_kerdi' | 'folding_teak';

export interface CadStamp {
  id: string;
  type: StampType;
  x: number; // in feet
  y: number; // in feet
  parentType: 'wall' | 'room' | 'canvas';
  parentId?: string; // wallId or roomId if snapped
  rotation?: number; // in degrees (0, 90, 180, 270, etc.)
  label?: string;
  // Specific attributes:
  length?: number; // For beam or trench (in feet)
  columnSpec?: FloorColumnSpec;
  columnHeight?: number; // Post height in feet (default 9.0)
  beamSpec?: FloorBeamSpec;
  points?: Array<{ x: number; y: number }>; // For multi-point paths like trenching or stair run
  stairRisers?: number; // Calculated or custom stair risers
  stairWidth?: number; // Stair width in feet (default 3.0 = 36")
  stairTreadRunInches?: number; // Tread run in inches (default 10" per 2024 OBC)
  panelType?: 'main' | 'subpanel';
  panelAmperage?: '60A' | '100A' | '125A' | '200A' | '400A';
  heaterType?: 'tank_40' | 'tank_50' | 'tankless' | 'hybrid';
  // Parametric Custom Shower (plumbing_shower)
  showerMode?: ShowerMode; // default 'prefab'
  showerWidth?: number; // canonical feet (default 5.0 = 60")
  showerDepth?: number; // canonical feet (default 3.0 = 36")
  showerWallCount?: ShowerWallCount; // 2 = corner, 3 = alcove (default 3)
  showerTileHeight?: number; // canonical feet (default 8.0 = 8'-0")
  showerTileCeiling?: boolean; // default false
  showerPanType?: ShowerPanType; // default 'custom_tiled'
  showerDrainType?: ShowerDrainType; // default 'kerdi_square' when custom_tiled
  showerCurbType?: ShowerCurbType; // default 'curbed' when custom_tiled
  showerWaterproofing?: ShowerWaterproofingType; // default 'kerdi_sheet'
  showerIncludeTileEdge?: boolean; // default true
  showerGlassType?: ShowerGlassType; // default 'door_inline'
  showerGlassHeight?: number; // canonical feet (default 6.5 = 78")
  showerNicheCount?: number; // whole integer >= 0 (default 0)
  showerCornerShelfCount?: number; // whole integer >= 0 (default 0)
  showerBenchType?: ShowerBenchType; // default 'none'
}

export interface CadWall {
  id: string;
  startNodeId: string;
  endNodeId: string;
  thickness: number; // in feet (e.g., 0.375 ft = 4.5", 0.54 ft = 6.5")
  height: number; // in feet (e.g., 8.0, 9.0, 10.0)
  wallType: WallType;
  isExteriorManualOverride?: boolean; // optional override
  customStudSpacing?: 16 | 24; // inches on center (default 16)
  studLengthOverride?: string; // optional override (e.g., '92-5/8" Precut', "12' Stock", custom); omitted = Auto
  finishExterior?: ExteriorCladdingMaterial;
  exteriorEnvelope?: ExteriorEnvelopeSpec;
  soundInsulated?: boolean;
  insulationType?: string;
  insulationDepthInches?: number;
  foundationDetails?: {
    wallHeight?: number; // ft
    footingWidth?: number; // inches
    footingThickness?: number; // inches
    slabThickness?: number; // inches
  };
}

export type WallSegment = CadWall;

export type FloorFinish =
  | 'hardwood'
  | 'engineered_wood'
  | 'porcelain_tile'
  | 'carpet'
  | 'luxury_vinyl_plank'
  | 'polished_concrete'
  | 'osb_subfloor_only';

export type CeilingType = 'flat' | 'vaulted' | 'tray' | 'coffered' | 'custom';

export const CEILING_MULTIPLIERS: Record<CeilingType, number> = {
  flat: 1.00,
  vaulted: 1.18,
  tray: 1.25,
  coffered: 1.45,
  custom: 1.00,
};

export type TileUnderlaymentMode = 'none' | 'ditra_uncoupling' | 'ditra_heat';

export interface RoomPolygon {
  id: string;
  name: string;
  nodeIds: string[]; // ordered node IDs forming the polygon boundary
  points: Array<{ x: number; y: number }>; // coordinate polygon
  wallIds: string[]; // corresponding wall IDs along edges
  area: number; // net interior square feet
  perimeter: number; // net interior linear feet
  centroid: { x: number; y: number };
  floorFinish: FloorFinish;
  tileUnderlaymentMode?: TileUnderlaymentMode;
  heatedFloorCoveragePct?: number; // 1–100 (default 80 when ditra_heat is active)
  heatedFloorDedicated240v?: boolean; // opt-in callout (default false)
  ceilingHeight: number; // in feet (defaults to project default)
  ceilingHeightMode?: 'match_walls' | 'custom';
  includeCeilingDrywall?: boolean;
  includeResilientChannel?: boolean;
  ceilingType?: CeilingType;
  ceilingMultiplier?: number;
  roomType?: string;
  slabThickness?: number;
  wallDrywallType?: 'drywall_12' | 'drywall_58' | 'drywall_greenboard_12';
  ceilingDrywallType?: 'drywall_12' | 'drywall_58';
  floorInsulationType?: string; // 'none' | 'closed_cell_foam_floor_r31' | 'fiberglass_floor_batt_r30' | 'mineral_wool_batt_r22'
  floorInsulationDepthInches?: number;
}

export interface DeckArea {
  id: string;
  name: string;
  points: Array<{ x: number; y: number }>;
  area: number; // SF
  perimeter: number; // LF
  ledgerLengthLf?: number; // LF of edges attached to exterior building walls
}

export interface HardscapeArea {
  id: string;
  name: string;
  points: Array<{ x: number; y: number }>;
  area: number; // SF
}

export interface CostRateItem {
  material: number;
  labor: number;
}

export interface UnitCostRates {
  drywall12PerSf: CostRateItem;
  drywall58PerSf: CostRateItem;
  drywallGreenboard12PerSf: CostRateItem;
  paintPerSf: CostRateItem;
  flooringPerSf: CostRateItem;
  extInsulationPerSf: CostRateItem;
  insulationFiberglassBattPerSf: CostRateItem;
  insulationMineralWoolBattPerSf: CostRateItem;
  insulationClosedCellWallPerBf: CostRateItem;
  insulationClosedCellFloorPerBf: CostRateItem;
  insulationClosedCellRoofPerBf: CostRateItem;
  insulationOpenCellFoamPerBf: CostRateItem;
  insulationBlownCellulosePerSf: CostRateItem;
  insulationSoundBattPerSf: CostRateItem;
  insulationFiberglassFloorBattPerSf: CostRateItem;
  studFramingPerLf: CostRateItem;
  osbSubfloorPerSf: CostRateItem;
  beamPerLf: CostRateItem;
  postPerUnit: CostRateItem;
  baseboardPerLf: CostRateItem;
  casingPerLf: CostRateItem;
  stairRiserPerUnit: CostRateItem;
  windowPerSf: CostRateItem;
  passageDoorPerUnit: CostRateItem;
  doorBifoldSinglePerUnit: CostRateItem;
  doorBifoldDoublePerUnit: CostRateItem;
  doorPatioSliderPerUnit: CostRateItem;
  doorCasedOpeningPerUnit: CostRateItem;
  pocketDoorPerUnit: CostRateItem;
  exteriorDoorPerUnit: CostRateItem;
  garageDoorPerBay: CostRateItem;
  doorHardwarePerSet: CostRateItem;
  switchPerUnit: CostRateItem;
  switchDimmer: CostRateItem;
  switch3Way: CostRateItem;
  electricalPanelMain100A: CostRateItem;
  electricalPanelMain200A: CostRateItem;
  electricalPanelMain400A: CostRateItem;
  electricalPanelSub60A: CostRateItem;
  electricalPanelSub100A: CostRateItem;
  electricalPanelSub125A: CostRateItem;
  fixtureSconce: CostRateItem;
  exteriorCoachLight: CostRateItem;
  soffitLight: CostRateItem;
  outletPerUnit: CostRateItem;
  gfciPerUnit: CostRateItem;
  outlet240v: CostRateItem;
  evChargerPerUnit: CostRateItem;
  potlightPerUnit: CostRateItem;
  plumbingPerFixture: CostRateItem;
  concretePerCy: CostRateItem;
  pierPerUnit: CostRateItem;
  roofingPerSq: CostRateItem;
  sidingPerSf: CostRateItem;
  deckingPerSf: CostRateItem;
  // Extra trades & envelope items
  ceilingFanPerUnit: CostRateItem;
  exhaustFanPerUnit: CostRateItem;
  rangeHoodPerUnit: CostRateItem;
  smokeAlarmPerUnit: CostRateItem;
  waterHeaterTank40PerUnit: CostRateItem;
  waterHeaterTank50PerUnit: CostRateItem;
  waterHeaterTanklessPerUnit: CostRateItem;
  waterHeaterHybridPerUnit: CostRateItem;
  utilityTrenchPerLf: CostRateItem;
  soffitPerLf: CostRateItem;
  fasciaPerLf: CostRateItem;
  eavestroughPerLf: CostRateItem;
  deckRailingPerLf: CostRateItem;
  hardscapePerSf: CostRateItem;
  resilientChannelPerLf: CostRateItem;
  trimBrickmoldPerLf: CostRateItem;
  trimCappingPerLf: CostRateItem;
  trimBrickmoldSubsillPerLf: CostRateItem;
  categoryLastUpdated?: Record<string, string>; // Map of category name to ISO timestamp
}

export interface CadAnnotation {
  id: string;
  x: number;
  y: number;
  text: string;
  fontSize: number; // e.g. 14, 18, 24, 32
  style?: 'title' | 'level_label' | 'note' | 'dimension_callout';
  rotation?: number; // 0, 90, 180, 270
  color?: string;
}

export type CalculationMode = 'interior_finish' | 'exterior_framing';

export interface CategoryInclusions {
  finishes: boolean;
  carpentryFraming: boolean;
  fenestration: boolean;
  electricalSafety: boolean;
  plumbingCivil: boolean;
  concreteFoundations: boolean;
  roofingEnvelope: boolean;
}

export const DEFAULT_CATEGORY_INCLUSIONS: CategoryInclusions = {
  finishes: true,
  carpentryFraming: true,
  fenestration: true,
  electricalSafety: true,
  plumbingCivil: true,
  concreteFoundations: true,
  roofingEnvelope: true,
};

export interface ItemInclusions {
  // Finishes
  drywallBoard?: boolean;
  paintCoverage?: boolean;
  flooringPackage?: boolean;
  extWallInsulation?: boolean;
  atticRoofInsulation?: boolean;
  floorInsulation?: boolean;

  // Carpentry & Framing
  wallStudFraming?: boolean;
  osbSubfloorDecking?: boolean;
  structuralBeams?: boolean;
  supportColumnsPosts?: boolean;
  baseboardTrims?: boolean;
  apertureCasing?: boolean;
  stairHandGuardrail?: boolean;
  calculatedStairRisers?: boolean;

  // Fenestration
  totalWindows?: boolean;
  patioSliderDoors?: boolean;
  bifoldDoors?: boolean;
  casedOpenings?: boolean;
  passageDoors?: boolean;
  pocketDoors?: boolean;
  exteriorDoors?: boolean;
  overheadGarageBays?: boolean;
  doorHardwareSets?: boolean;
  trimBrickmold?: boolean;
  trimCapping?: boolean;
  trimBrickmoldSubsill?: boolean;

  // Electrical
  stdSwitches?: boolean;
  switch3Way?: boolean;
  dimmers?: boolean;
  stdOutlets?: boolean;
  gfciOutlets?: boolean;
  heavyOutlets24v?: boolean;
  evChargers?: boolean;
  potlights?: boolean;
  fixturesSconces?: boolean;
  exteriorCoachLights?: boolean;
  soffitLights?: boolean;
  ceilingFans?: boolean;
  spotExhaustFans?: boolean;
  rangeHoods?: boolean;
  electricalPanels?: boolean;
  smokeCoAlarms?: boolean;

  // Plumbing & Civil
  plumbingFixtures?: boolean;
  utilityTrenching?: boolean;

  // Concrete & Foundations
  pouredConcreteCy?: boolean;
  helicalPiersPiles?: boolean;
  foundationSlabInsulation?: boolean;

  // Roofing & Envelope
  roofingArea?: boolean;
  primarySiding?: boolean;
  stoneBrickVeneer?: boolean;
  soffitFasciaEaves?: boolean;
  timberDecking?: boolean;
  deckRailing?: boolean;
  siteHardscaping?: boolean;
}

export const DEFAULT_ITEM_INCLUSIONS: ItemInclusions = {
  drywallBoard: true,
  paintCoverage: true,
  flooringPackage: true,
  extWallInsulation: true,
  atticRoofInsulation: true,
  floorInsulation: true,
  wallStudFraming: true,
  osbSubfloorDecking: true,
  structuralBeams: true,
  supportColumnsPosts: true,
  baseboardTrims: true,
  apertureCasing: true,
  stairHandGuardrail: true,
  calculatedStairRisers: true,
  totalWindows: true,
  patioSliderDoors: true,
  bifoldDoors: true,
  casedOpenings: true,
  passageDoors: true,
  pocketDoors: true,
  exteriorDoors: true,
  overheadGarageBays: true,
  doorHardwareSets: true,
  trimBrickmold: true,
  trimCapping: true,
  trimBrickmoldSubsill: true,
  stdSwitches: true,
  switch3Way: true,
  dimmers: true,
  stdOutlets: true,
  gfciOutlets: true,
  heavyOutlets24v: true,
  evChargers: true,
  potlights: true,
  fixturesSconces: true,
  exteriorCoachLights: true,
  soffitLights: true,
  ceilingFans: true,
  spotExhaustFans: true,
  rangeHoods: true,
  electricalPanels: true,
  smokeCoAlarms: true,
  plumbingFixtures: true,
  utilityTrenching: true,
  pouredConcreteCy: true,
  helicalPiersPiles: true,
  foundationSlabInsulation: true,
  roofingArea: true,
  primarySiding: true,
  stoneBrickVeneer: true,
  soffitFasciaEaves: true,
  timberDecking: true,
  deckRailing: true,
  siteHardscaping: true,
};

export interface CompanyBranding {
  companyName?: string;
  address?: string;
  contact?: string; // phone / email / website
  logoUrl?: string; // Data URL or Image URL
  estimatorName?: string;
  projectNumber?: string;
  clientName?: string;
  jobsiteAddress?: string;
}

export interface ProjectSettings {
  unitSystem: UnitSystem;
  theme: CanvasTheme;
  calculationMode: CalculationMode;
  wallJustification: WallJustification;
  defaultWallHeight: number; // e.g. 9.0 ft
  defaultCeilingHeight: number; // e.g. 9.0 ft
  defaultWallThickness: number; // e.g. 0.375 ft (4.5")
  defaultWallInsulationType?: string; // default 'fiberglass_batt_r20'
  defaultAtticInsulationType?: string; // default 'blown_cellulose_r60'
  defaultFloorInsulationType?: string; // default 'none'
  slabThicknessInches: number; // e.g. 4 inches (concrete CY calculation)
  roofPitchScale: number; // e.g. 4 (for 4:12 pitch -> sqrt(1 + (4/12)^2) = 1.054)
  roofOverhangInches: number; // e.g. 18 inches
  studSpacingInches: 16 | 24; // 16" or 24" O.C.
  gridSnap?: boolean; // Optional for legacy projects
  gridSnapSize: number; // 0.5 ft (6") or 1.0 ft
  angleSnapIncrement: number; // 15, 45, or 90 degrees
  orthoMode: boolean;
  showDimensions: boolean;
  showRoomLabels: boolean;
  showMepIcons: boolean;
  wasteFactorPercentage: number; // e.g. 10 for 10%
  overheadPercentage: number;
  profitPercentage: number;
  projectContingencyPercentage: number;
  projectManagementPercentage: number;
  costRates?: UnitCostRates;
  categoryInclusions?: CategoryInclusions;
  itemInclusions?: ItemInclusions;
  companyBranding?: CompanyBranding;
}

export type ActiveTool =
  | 'foundation_rectangle' | 'foundation_perimeter' | 'foundation_wall' | 'foundation_strip' | 'foundation_pad' | 'foundation_slab' | 'foundation_pier' | 'foundation_granular' | 'foundation_insulation' | 'foundation_vertical_insulation' | 'foundation_waterproofing' | 'foundation_drainage'
  | 'site_excavation' | 'site_trench' | 'site_fill' | 'site_hardscape' | 'site_landscape' | 'site_retaining_wall' | 'site_fence' | 'site_curb' | 'site_drainage' | 'site_deck' | 'site_count' | 'site_deck_edge'
  | 'roof_generate' | 'roof_plane' | 'roof_edge' | 'roof_flip_end' | 'roof_opening' | 'roof_soffit' | 'roof_insulation' | 'roof_vertex'
  | 'elevation_surface_polygon' | 'elevation_surface_rect' | 'elevation_divide_surface' | 'elevation_opening_rect' | 'elevation_opening_polygon' | 'elevation_linear'
  | 'select'
  | 'wall_pen'
  | 'wall_rect'
  | 'room_box'
  | 'floor_polygon'
  | 'text_label'
  | 'aperture_window'
  | 'aperture_door'
  | 'aperture_pocket_door'
  | 'aperture_exterior_door'
  | 'aperture_garage'
  | 'aperture_patio_slider'
  | 'aperture_bifold_single'
  | 'aperture_bifold_double'
  | 'aperture_cased_opening'
  | 'stamp_column'
  | 'stamp_pier'
  | 'stamp_beam'
  | 'stamp_stair'
  | 'stamp_switch'
  | 'stamp_dimmer'
  | 'stamp_3way'
  | 'stamp_electrical_panel'
  | 'stamp_outlet'
  | 'stamp_gfci'
  | 'stamp_240v'
  | 'stamp_ev'
  | 'stamp_potlight'
  | 'stamp_sconce'
  | 'stamp_coach_light'
  | 'stamp_soffit_light'
  | 'stamp_fan_ceiling'
  | 'stamp_fan_exhaust'
  | 'stamp_rangehood'
  | 'alarm_smoke_co'
  | 'stamp_plumbing_toilet'
  | 'stamp_plumbing_sink'
  | 'stamp_plumbing_shower'
  | 'stamp_plumbing_tub'
  | 'stamp_plumbing_hose_bib'
  | 'stamp_plumbing_water_heater'
  | 'stamp_plumbing_fixture'
  | 'stamp_hvac_furnace'
  | 'stamp_hvac_ac_condenser'
  | 'stamp_hvac_heat_pump_outdoor'
  | 'stamp_hvac_heat_pump_head'
  | 'stamp_hvac_air_handler'
  | 'stamp_hvac_hrv_erv'
  | 'stamp_hvac_baseboard_heater'
  | 'stamp_hvac_thermostat'
  | 'stamp_hvac_gas_fireplace'
  | 'stamp_hvac_dryer_vent'
  | 'stamp_utility_trench'
  | 'polygon_deck'
  | 'polygon_hardscape'
  | 'ruler_measure'
  | 'calibrate_scale';

export interface SelectionState {
  type: 'foundation' | 'roof' | 'elevation' | 'site' | 'none' | 'node' | 'wall' | 'aperture' | 'stamp' | 'room' | 'deck' | 'hardscape' | 'annotation' | 'underlay' | 'multiple';
  id?: string;
  ids?: string[];
  /** Optional selected material region ID when `type === 'elevation'` selects a surface region. */
  regionId?: string;
}

export interface InsulationTakeoffItem {
  id: string;
  category: 'wall' | 'attic' | 'floor' | 'sound';
  label: string;
  insulationType: string;
  isVolumeBased: boolean;
  depthInches?: number;
  areaSf: number;
  boardFeet?: number;
  unit: 'SF' | 'BF';
  qty: number;
  matRate: number;
  labRate: number;
  matCost: number;
  labCost: number;
  totalCost: number;
}

export interface MTOReport {
  // Global Floor Area Metrics
  grossFootprintSf: number;
  netFloorAreaSf: number;

  // 1. Board & Finishes
  drywall12Sf: number;
  drywall58Sf: number;
  drywallGreenboard12Sf: number;
  drywallBoardSf: number; // Keep for backward compat or sum? The task says aggregate totals into separated report metrics.
  paintCoverageSf: number;
  flooringPackageSf: number;
  extWallInsulationSf: number;
  atticInsulationSf: number;
  floorInsulationSf: number;
  floorInsulationBf: number;
  insulationTakeoffs: InsulationTakeoffItem[];
  resilientChannelLf: number;
  resilientChannelCost: number;

  // 2. Carpentry, Framing & Substructures
  wallStudFramingLf: number;
  wallStudCount: number;
  osbSubfloorDeckingSf: number;
  structuralBeamsLf: number;
  apertureHeadersLf: number; // LF of structural header lumber (king+jack studs, header beam) for all openings
  supportColumnsPosts: number;
  baseboardTrimsLf: number;
  apertureCasingLf: number;
  stairHandGuardrailLf: number;
  calculatedStairRisers: number;

  // 3. Apertures, Doors & Fenestration
  totalWindowsUnits: number;
  totalWindowsSf: number;
  passageDoorsUnits: number;
  bifoldDoorsCount: number;
  bifoldDoorsCost: number;
  patioSliderDoorsCount: number;
  patioSliderDoorsCost: number;
  casedOpeningsCount: number;
  casedOpeningsCost: number;
  pocketDoorsUnits: number;
  exteriorDoorsUnits: number;
  overheadGarageBays: number;
  doorHardwareSets: number;
  trimBrickmoldLf: number;
  trimCappingLf: number;
  trimBrickmoldSubsillLf: number;
  windowTrimCost: number;
  exteriorDoorTrimCost: number;
  trimTotalCost: number;

  // 4. Electrical, Lighting & Safety
  stdSwitchesUnits: number;
  dimmersUnits: number;
  stdOutletsUnits: number;
  gfciOutletsUnits: number;
  heavyOutlets24vUnits: number;
  evChargersUnits: number;
  fixturesSconcesUnits: number;
  exteriorCoachLightsUnits: number;
  soffitLightsUnits: number;
  potlightsUnits: number;
  ceilingFansUnits: number;
  spotExhaustFansUnits: number;
  rangeHoodsUnits: number;
  electricalPanelsUnits: number;
  panelBreakdown: Array<{
    type: 'main' | 'subpanel';
    amperage: string;
    count: number;
  }>;
  switch3WayUnits: number;
  smokeCoAlarmsUnits: number;

  // 5. Mechanical Plumbing & Civil
  plumbingFixturesUnits: number;
  waterHeaterBreakdown: Array<{
    type: 'tank_40' | 'tank_50' | 'tankless' | 'hybrid';
    count: number;
  }>;
  utilityTrenchingLf: number;

  // 6. Concrete & Foundations
  pouredConcreteCy: number;
  helicalPiersPiles: number;
  foundationSlabInsulationSf: number;

  // 7. Roofing, Facades & Site Envelope
  roofingAreaSq: number;
  roofingAreaSf: number;
  primarySidingSf: number;
  stoneBrickVeneerSf: number;
  soffitTotalLf: number;
  fasciaTotalLf: number;
  eavestroughsLf: number;
  timberDeckingSf: number;
  deckPerimeterRailingLf: number; // Freestanding (non-ledger) edges that need railing
  deckLedgerLf: number; // LF of deck edges bolted to building ledger board
  siteHardscapingSf: number;

  // Detailed breakdowns for inspector / itemization
  wallDetails: Array<{
    wallId: string;
    length: number;
    height: number;
    grossArea: number;
    apertureDeduction: number;
    netDrywallArea: number;
    classification: 'exterior' | 'shared_interior' | 'partition';
    adjacentRoomsCount: number;
    studsCalculated: number;
    insulationType?: string;
    insulationDepthInches?: number;
    extNetArea?: number;
    soundInsulated?: boolean;
  }>;
  roomDetails: Array<{
    roomId: string;
    name: string;
    area: number;
    perimeter: number;
    floorFinish: string;
    baseboardLf: number;
    hasCeilingDrywall?: boolean;
  }>;
}

export type PdfPageRotation = 0 | 90 | 180 | 270;

export interface PdfSourceMetadata {
  filename: string;
  page: number;
  width: number;
  height: number;
  sourceDocumentId?: string;
  pageWidthPoints?: number;
  pageHeightPoints?: number;
  rotation?: PdfPageRotation;
  userUnit?: number;
  renderScale?: number;
  downsampleRatio?: number;
  pdfTransform?: [number, number, number, number, number, number];
}

export interface PhotoRectificationMetadata {
  referenceWidthFeet: number;
  referenceHeightFeet: number;
  referencePresetLabel?: string;
  cropped: boolean;
}

export interface PhotoSourceMetadata {
  filename: string;
  originalWidth: number;
  originalHeight: number;
  width: number;
  height: number;
  rectified: boolean;
  rectification?: PhotoRectificationMetadata;
  downsampleRatio?: number;
  mime: string;
}

export type UnderlayCalibrationStatus = 'uncalibrated' | 'preset_unverified' | 'verified';

export type UnderlayCalibrationMethod =
  | 'none'
  | 'preset'
  | 'custom_scale'
  | 'photo_rectification'
  | 'preset_confirmed'
  | 'two_point';

export interface UnderlayCalibrationMetadata {
  status: UnderlayCalibrationStatus;
  method: UnderlayCalibrationMethod;
  presetId?: string;
  scaleLabel?: string;
  worldFeetPerPaperInch?: number;
  verifiedAt?: number;
  referenceDistanceFeet?: number;
  measuredDistanceFeet?: number;
  discrepancyRatio?: number;
  mixedScaleAdvisory?: boolean;
}

export interface UnderlayImage {
  pdfSource?: PdfSourceMetadata;
  photoSource?: PhotoSourceMetadata;
  calibration?: UnderlayCalibrationMetadata;
  src: string;
  url?: string;
  worldX: number; // Top-left corner X in World Feet relative to CAD (0,0)
  worldY: number; // Top-left corner Y in World Feet relative to CAD (0,0)
  feetPerPixel: number; // Single scale factor: World Feet per native image pixel
  opacity: number;
  isVisible: boolean;
  isLocked: boolean;
  lastCenteredAt?: number;
}

export interface ClipboardState {
  nodes: CadNode[];
  walls: CadWall[];
  apertures: Aperture[];
  stamps: CadStamp[];
  annotations: CadAnnotation[];
  rooms: RoomPolygon[];
}

export interface FloorplanState {
  activeProjectId: string | null;
  activeProjectName: string;
  nodes: CadNode[];
  walls: CadWall[];
  apertures: Aperture[];
  stamps: CadStamp[];
  annotations?: CadAnnotation[];
  rooms: RoomPolygon[];
  decks: DeckArea[];
  hardscapes: HardscapeArea[];
  floorPlatform?: FloorPlatformSpec;
  floorPlatformAssemblies?: FloorPlatformAssemblyOverride[];
  floorGables?: FloorGableSpec[];
  settings: ProjectSettings;
  underlay?: UnderlayImage;
}
