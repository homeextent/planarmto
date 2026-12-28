/**
 * C.2A — Canonical Material Identity, Trade Package Mapping & Purchasing Policy Registry.
 *
 * Establishes one stable material identity model shared by aggregation (C.2A),
 * purchasing/waste conversions (C.2A), and optional material pricing / CSV exchange (C.2B).
 *
 * Strictly zero dependencies on legacy UnitCostRates, src/constants/rates.ts, or estimator.ts.
 */

import type { QuantityUnit } from '../measurements/measurementTypes';
import type { TakeoffTradePackageId } from '../models/takeoffReporting';

export type WasteConversionPolicy =
  | 'waste_applicable'
  | 'waste_already_included'
  | 'discrete_count_no_default_waste'
  | 'informational_only'
  | 'conversion_undefined';

export type PurchasingConversionKind =
  | 'none'
  | 'plate_sticks'
  | 'sheathing_sheets'
  | 'drywall_sheets'
  | 'ceiling_drywall_sheets'
  | 'wrb_rolls'
  | 'roof_squares_bundles'
  | 'siding_squares'
  | 'concrete_cy';

export interface MaterialCatalogueDefinition {
  /** Stable canonical material family key (e.g., 'lumber.wall_plates', 'envelope.sheathing'). */
  catalogueKey: string;
  /** Default trade package for contractor trade-specific takeoffs. */
  tradePackageId: TakeoffTradePackageId;
  /** Explicit applicable construction use (prevents merging similar specs across incompatible uses). */
  constructionUse: string;
  /** Explicit waste & conversion eligibility policy. */
  wasteConversionPolicy: WasteConversionPolicy;
  /**
   * Editable C.2 suggested waste allowance (%).
   * Only applied when `wasteConversionPolicy === 'waste_applicable'`.
   */
  suggestedWastePercent: number;
  /** Downstream purchasing/stock conversion rule kind. */
  conversionKind: PurchasingConversionKind;
  /** Canonical pricing basis unit (for C.2B unit-compatibility guard). */
  pricingBasisUnit: QuantityUnit;
  /** True when the specialist code is explicitly mapped in the canonical catalogue. */
  isMapped: boolean;
}

export interface MaterialVariantIdentityInput {
  catalogueKey: string;
  specification: string;
  purchasingAttributesKey: string;
  constructionUse: string;
  unit: QuantityUnit;
}

function normalizeIdentityPart(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Builds the canonical composite `materialVariantKey` used uniformly across:
 * - Consolidated report rows (C.2A)
 * - Per-row waste overrides (C.2A)
 * - Project pricing snapshots, Master Catalogue & CSV import/export (C.2B)
 *
 * Note: Specialist `code` is intentionally excluded when a canonical `catalogueKey` exists,
 * so equivalent material specs from different source codes consolidate cleanly while
 * specialist codes remain preserved in `sourceProvenance[]`.
 */
export function buildMaterialVariantKey(input: MaterialVariantIdentityInput): string {
  return [
    normalizeIdentityPart(input.catalogueKey),
    normalizeIdentityPart(input.specification),
    normalizeIdentityPart(input.purchasingAttributesKey || 'standard'),
    normalizeIdentityPart(input.constructionUse),
    input.unit,
  ].join('::');
}

interface CatalogueRule {
  match: (code: string, unit: QuantityUnit) => boolean;
  build: (code: string, unit: QuantityUnit) => MaterialCatalogueDefinition;
}

const CATALOGUE_RULES: readonly CatalogueRule[] = [
  // --- LUMBER & FRAMING ---
  {
    match: (c) => c.startsWith('floor.platform.subfloor.'),
    build: (_c, u) => ({
      catalogueKey: 'lumber.subfloor_sheathing',
      tradePackageId: 'lumber_framing',
      constructionUse: 'Floor Subfloor Decking',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'sheathing_sheets',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },
  {
    match: (c, u) => c.startsWith('floor.platform.joists.') && u === 'EA',
    build: () => ({
      catalogueKey: 'lumber.floor_joists_count',
      tradePackageId: 'lumber_framing',
      constructionUse: 'Floor Platform Joists (Pre-Counted Pieces)',
      wasteConversionPolicy: 'waste_already_included',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'EA',
      isMapped: true,
    }),
  },
  {
    match: (c, u) => c.startsWith('floor.platform.joists.') && u === 'LF',
    build: () => ({
      catalogueKey: 'lumber.floor_joists_lf',
      tradePackageId: 'lumber_framing',
      constructionUse: 'Floor Platform Joist Linear Length (Informational)',
      wasteConversionPolicy: 'informational_only',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('floor.platform.rim_board.') || c.startsWith('floor.platform.rim_joist.'),
    build: (_c, u) => ({
      catalogueKey: 'lumber.rim_joist_board',
      tradePackageId: 'lumber_framing',
      constructionUse: 'Floor Platform Rim Joist Framing',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },
  {
    match: (c) => c.includes('.plates.'),
    build: () => ({
      catalogueKey: 'lumber.wall_plates',
      tradePackageId: 'lumber_framing',
      constructionUse: 'Wall Framing Top & Bottom Plates',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'plate_sticks',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.includes('.studs.'),
    build: (_c, u) => ({
      catalogueKey: 'lumber.wall_studs',
      tradePackageId: 'lumber_framing',
      constructionUse: 'Wall Framing Studs',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('floor.structural.header.'),
    build: (_c, u) => ({
      catalogueKey: 'lumber.opening_headers',
      tradePackageId: 'lumber_framing',
      constructionUse: 'Structural Opening Headers',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('floor.structural.beam.'),
    build: (_c, u) => ({
      catalogueKey: 'lumber.structural_beams',
      tradePackageId: 'lumber_framing',
      constructionUse: 'Structural Beams',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('floor.structural.column.') || c.startsWith('floor.structural.post.'),
    build: (_c, u) => ({
      catalogueKey: 'lumber.structural_columns',
      tradePackageId: 'lumber_framing',
      constructionUse: 'Structural Columns & Posts',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('floor.stairs.'),
    build: (_c, u) => ({
      catalogueKey: 'lumber.stairs_railings',
      tradePackageId: 'lumber_framing',
      constructionUse: 'Stairs & Railings',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },

  // --- EXTERIOR ENVELOPE / SIDING (Reconciled via EXT-AUTH-R1-A across Floor & Elevation) ---
  {
    match: (c) =>
      c.includes('sheathing') &&
      (c.startsWith('floor.') || c.startsWith('elevation.')),
    build: () => ({
      catalogueKey: 'envelope.exterior_sheathing',
      tradePackageId: 'exterior_envelope',
      constructionUse: 'Exterior Wall / Rim / Gable Sheathing',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'sheathing_sheets',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) =>
      (c.includes('.wrb.') || c.includes('housewrap')) &&
      (c.startsWith('floor.') || c.startsWith('elevation.')),
    build: () => ({
      catalogueKey: 'envelope.wrb_housewrap',
      tradePackageId: 'exterior_envelope',
      constructionUse: 'Exterior Weather-Resistive Barrier (WRB)',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'wrb_rolls',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) =>
      c.includes('cladding') &&
      (c.startsWith('floor.') || c.startsWith('elevation.')),
    build: () => ({
      catalogueKey: 'envelope.exterior_cladding',
      tradePackageId: 'exterior_envelope',
      constructionUse: 'Exterior Wall / Rim / Gable Cladding',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'siding_squares',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) =>
      c.startsWith('floor.opening.exterior_trim.') ||
      c.startsWith('elevation.linear.opening_trim'),
    build: () => ({
      catalogueKey: 'envelope.opening_exterior_trim',
      tradePackageId: 'exterior_envelope',
      constructionUse: 'Exterior Opening Trim / Brickmold / Capping',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('elevation.linear.'),
    build: () => ({
      catalogueKey: 'envelope.elevation_linear_trim',
      tradePackageId: 'exterior_envelope',
      constructionUse: 'Exterior Elevation Linear Trim & Flashing',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },

  // --- ROOFING ---
  {
    match: (c) => c === 'roof.covering',
    build: () => ({
      catalogueKey: 'roof.covering_sloped',
      tradePackageId: 'roofing',
      constructionUse: 'Net Sloped Roof Covering',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'roof_squares_bundles',
      pricingBasisUnit: 'SQ',
      isMapped: true,
    }),
  },
  {
    match: (c) =>
      c === 'roof.projected' ||
      c === 'roof.gross' ||
      c === 'roof.opening.projected' ||
      c === 'roof.deduction',
    build: (c, u) => ({
      catalogueKey: `roof.reference.${c}`,
      tradePackageId: 'roofing',
      constructionUse: 'Roof Geometric Reference (Informational)',
      wasteConversionPolicy: 'informational_only',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('roof.edge.'),
    build: () => ({
      catalogueKey: 'roof.classified_edges',
      tradePackageId: 'roofing',
      constructionUse: 'Roof Classified Edges (Eave / Rake / Ridge / Hip / Valley)',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'roof.fascia',
    build: () => ({
      catalogueKey: 'roof.fascia',
      tradePackageId: 'roofing',
      constructionUse: 'Roof Perimeter Fascia',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'roof.gutter',
    build: () => ({
      catalogueKey: 'roof.eavestrough',
      tradePackageId: 'roofing',
      constructionUse: 'Roof Perimeter Eavestrough / Gutter',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'roof.soffit.run',
    build: () => ({
      catalogueKey: 'roof.soffit_run',
      tradePackageId: 'roofing',
      constructionUse: 'Roof Perimeter Soffit Run',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'roof.soffit.area',
    build: () => ({
      catalogueKey: 'roof.soffit_area',
      tradePackageId: 'roofing',
      constructionUse: 'Roof Finished Soffit Surface',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },

  // --- INSULATION & THERMAL (Cross-Workspace: Floor, Roof, Foundation) ---
  {
    match: (c, u) =>
      (c.startsWith('roof.insulation.') ||
        c.includes('.insulation.') ||
        c.includes('.acoustic_insulation.')) &&
      u === 'BF',
    build: () => ({
      catalogueKey: 'insulation.spray_foam_bf',
      tradePackageId: 'insulation_thermal',
      constructionUse: 'Spray Foam Board-Foot Informational Equivalent',
      wasteConversionPolicy: 'informational_only',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'BF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('roof.insulation.'),
    build: () => ({
      catalogueKey: 'insulation.roof_thermal',
      tradePackageId: 'insulation_thermal',
      constructionUse: 'Roof / Attic Thermal Insulation',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('foundation.insulation.'),
    build: () => ({
      catalogueKey: 'insulation.foundation_thermal',
      tradePackageId: 'insulation_thermal',
      constructionUse: 'Foundation Thermal Insulation',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) =>
      (c.includes('.insulation.') || c.includes('.acoustic_insulation.')) &&
      c.startsWith('floor.'),
    build: (c) => ({
      catalogueKey: c.includes('acoustic')
        ? 'insulation.interior_acoustic'
        : c.includes('platform')
          ? 'insulation.floor_cavity'
          : 'insulation.wall_cavity',
      tradePackageId: 'insulation_thermal',
      constructionUse: c.includes('acoustic')
        ? 'Interior Partition Acoustic Insulation'
        : c.includes('platform')
          ? 'Floor Platform Cavity Insulation'
          : 'Exterior Wall Cavity Insulation',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },

  // --- FOUNDATION & CONCRETE ---
  {
    match: (c, u) =>
      (c === 'foundation.footing.strip.concrete' || c === 'foundation.footing.pad.concrete') &&
      u === 'CY',
    build: () => ({
      catalogueKey: 'foundation.concrete.footing',
      tradePackageId: 'foundation_concrete',
      constructionUse: 'Foundation Footing Concrete',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'concrete_cy',
      pricingBasisUnit: 'CY',
      isMapped: true,
    }),
  },
  {
    match: (c, u) => c === 'foundation.wall.concrete' && u === 'CY',
    build: () => ({
      catalogueKey: 'foundation.concrete.wall',
      tradePackageId: 'foundation_concrete',
      constructionUse: 'Foundation Wall Concrete',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'concrete_cy',
      pricingBasisUnit: 'CY',
      isMapped: true,
    }),
  },
  {
    match: (c, u) => c === 'foundation.slab.concrete' && u === 'CY',
    build: () => ({
      catalogueKey: 'foundation.concrete.slab',
      tradePackageId: 'foundation_concrete',
      constructionUse: 'Foundation Slab Concrete',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'concrete_cy',
      pricingBasisUnit: 'CY',
      isMapped: true,
    }),
  },
  {
    match: (c, u) => c.startsWith('foundation.') && c.includes('.concrete') && u === 'CY',
    build: () => ({
      catalogueKey: 'foundation.concrete',
      tradePackageId: 'foundation_concrete',
      constructionUse: 'Foundation Poured Concrete',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'concrete_cy',
      pricingBasisUnit: 'CY',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'foundation.footing.pad.count',
    build: () => ({
      catalogueKey: 'foundation.pad_footing_count',
      tradePackageId: 'foundation_concrete',
      constructionUse: 'Foundation Pad Footings (Count)',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'EA',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.includes('.granular.'),
    build: (_c, u) => ({
      catalogueKey: 'foundation.granular_base',
      tradePackageId: 'foundation_concrete',
      constructionUse: 'Foundation Granular Base / Aggregate',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },
  {
    match: (c) => c.includes('.waterproofing.'),
    build: (_c, u) => ({
      catalogueKey: 'foundation.waterproofing',
      tradePackageId: 'foundation_concrete',
      constructionUse: 'Foundation Exterior Waterproofing / Dampproofing',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },
  {
    match: (c) => c.includes('.drainage.'),
    build: (_c, u) => ({
      catalogueKey: 'foundation.perimeter_drainage',
      tradePackageId: 'foundation_concrete',
      constructionUse: 'Foundation Perimeter Drainage Pipe',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },
  {
    match: (c) => c.includes('.excavation.') || c.includes('.backfill.'),
    build: (c, u) => ({
      catalogueKey: c.includes('.excavation.') ? 'foundation.excavation' : 'foundation.backfill',
      tradePackageId: 'foundation_concrete',
      constructionUse: c.includes('.excavation.')
        ? 'Foundation Building Excavation'
        : 'Foundation Building Backfill',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },

  // --- DRYWALL & INTERIOR FINISHES ---
  {
    match: (c) => c.includes('.drywall.') && c.startsWith('floor.'),
    build: (c) => ({
      catalogueKey: c.includes('ceiling') ? 'finishes.ceiling_drywall' : 'finishes.wall_drywall',
      tradePackageId: 'drywall_finishes',
      constructionUse: c.includes('ceiling') ? 'Interior Ceiling Drywall' : 'Interior Wall Drywall',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: c.includes('ceiling') ? 'ceiling_drywall_sheets' : 'drywall_sheets',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.includes('resilient_channel'),
    build: () => ({
      catalogueKey: 'finishes.resilient_channel',
      tradePackageId: 'drywall_finishes',
      constructionUse: 'Ceiling Resilient Sound Channel',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.includes('.paint.'),
    build: () => ({
      catalogueKey: 'finishes.interior_paint',
      tradePackageId: 'drywall_finishes',
      constructionUse: 'Interior Wall & Ceiling Paint',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.includes('.flooring.'),
    build: () => ({
      catalogueKey: 'finishes.finish_flooring',
      tradePackageId: 'drywall_finishes',
      constructionUse: 'Interior Finish Flooring',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.includes('.baseboard.') || c.includes('.casing.') || c.includes('.interior_trim.'),
    build: (c) => ({
      catalogueKey: c.includes('baseboard') ? 'finishes.baseboard' : 'finishes.interior_casing',
      tradePackageId: 'drywall_finishes',
      constructionUse: c.includes('baseboard') ? 'Interior Baseboard Trim' : 'Interior Opening Casing & Trim',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },

  // --- WINDOWS & DOORS ---
  {
    match: (c, u) => c.startsWith('floor.opening.window.') && u === 'SF',
    build: () => ({
      catalogueKey: 'openings.windows_area',
      tradePackageId: 'windows_doors',
      constructionUse: 'Window Opening Area (Informational)',
      wasteConversionPolicy: 'informational_only',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('floor.opening.window.'),
    build: (_c, u) => ({
      catalogueKey: 'openings.windows_count',
      tradePackageId: 'windows_doors',
      constructionUse: 'Windows',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('floor.opening.door.') || c.startsWith('floor.opening.cased_opening.') || c.startsWith('floor.opening.hardware.'),
    build: (c, u) => ({
      catalogueKey: c.includes('hardware') ? 'openings.door_hardware' : 'openings.doors',
      tradePackageId: 'windows_doors',
      constructionUse: c.includes('hardware') ? 'Door Hardware Sets' : 'Doors & Cased Openings',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },

  // --- ELECTRICAL / PLUMBING / HVAC (Measured Fixture Counts from Floor C.1E) ---
  {
    match: (c) => c.startsWith('floor.mep.electrical.'),
    build: (_c, u) => ({
      catalogueKey: 'mep.electrical_fixtures',
      tradePackageId: 'electrical',
      constructionUse: 'Electrical Devices, Panels & Lighting Fixtures (Measured Counts)',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('floor.mep.plumbing.'),
    build: (_c, u) => ({
      catalogueKey: 'mep.plumbing_fixtures',
      tradePackageId: 'plumbing',
      constructionUse: 'Plumbing Fixtures & Water Heaters (Measured Counts)',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('floor.mep.hvac.'),
    build: (_c, u) => ({
      catalogueKey: 'mep.hvac_equipment',
      tradePackageId: 'hvac_mechanical',
      constructionUse: 'HVAC & Mechanical Equipment (Measured Counts)',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: u,
      isMapped: true,
    }),
  },
];

/**
 * Resolves a specialist measurement contribution code into its canonical C.2 material catalogue
 * definition. Unknown specialist codes are NEVER silently assigned a generic identity or default waste %.
 */
export function resolveMaterialCatalogueDefinition(
  code: string,
  unit: QuantityUnit,
  informational = false
): MaterialCatalogueDefinition {
  if (informational) {
    for (const rule of CATALOGUE_RULES) {
      if (rule.match(code, unit)) {
        const def = rule.build(code, unit);
        return {
          ...def,
          wasteConversionPolicy: 'informational_only',
          suggestedWastePercent: 0,
          conversionKind: 'none',
        };
      }
    }
    return {
      catalogueKey: `informational::${code}`,
      tradePackageId: 'site_manual',
      constructionUse: 'Informational Reference',
      wasteConversionPolicy: 'informational_only',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: unit,
      isMapped: false,
    };
  }

  for (const rule of CATALOGUE_RULES) {
    if (rule.match(code, unit)) {
      return rule.build(code, unit);
    }
  }

  return {
    catalogueKey: `unmapped::${code}`,
    tradePackageId: 'site_manual',
    constructionUse: 'Unmapped Specialist Material',
    wasteConversionPolicy: 'conversion_undefined',
    suggestedWastePercent: 0,
    conversionKind: 'none',
    pricingBasisUnit: unit,
    isMapped: false,
  };
}
