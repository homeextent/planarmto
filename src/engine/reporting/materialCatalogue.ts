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
  | 'concrete_cy'
  | 'cmu_blocks';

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
    match: (c, u) => c === 'floor.platform.joists.i_joist.lf' && u === 'LF',
    build: () => ({
      catalogueKey: 'lumber.floor_joists_i_joist',
      tradePackageId: 'lumber_framing',
      constructionUse: 'Engineered Floor I-Joists (Linear)',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c, u) => c === 'floor.platform.joists.floor_truss.lf' && u === 'LF',
    build: () => ({
      catalogueKey: 'lumber.floor_joists_truss',
      tradePackageId: 'lumber_framing',
      constructionUse: 'Engineered Floor Trusses (Linear)',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c, u) => c.startsWith('floor.platform.joists.engineered.') && u === 'EA',
    build: () => ({
      catalogueKey: 'lumber.floor_joists_engineered_count',
      tradePackageId: 'lumber_framing',
      constructionUse: 'Engineered Floor Joist / Truss Run Reference (Informational)',
      wasteConversionPolicy: 'informational_only',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'EA',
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
    match: (c) => c === 'floor.structural.beam.steel_w8.lf',
    build: (_c, u) => ({
      catalogueKey: 'lumber.structural_beams',
      tradePackageId: 'lumber_framing',
      constructionUse: 'Structural Beams',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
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
    match: (c) => c.startsWith('foundation.wall.cmu.'),
    build: () => ({
      catalogueKey: 'foundation.masonry.cmu_wall',
      tradePackageId: 'foundation_concrete',
      constructionUse: 'Foundation Concrete Block (CMU) Wall',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'cmu_blocks',
      pricingBasisUnit: 'EA',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('foundation.pier.helical.'),
    build: () => ({
      catalogueKey: 'foundation.helical_pier',
      tradePackageId: 'foundation_concrete',
      constructionUse: 'Foundation Helical Piers / Screw Piles',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'EA',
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
    match: (c) => c.startsWith('foundation.') && c.includes('.granular.'),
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
    match: (c) => c.startsWith('foundation.') && c.includes('.waterproofing.'),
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
    match: (c) => c.startsWith('foundation.') && c.includes('.drainage.'),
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

  // --- SITE & EARTHWORKS (SITE-C1D-A) ---
  {
    match: (c) => c === 'site.excavation.bulk.cy',
    build: () => ({
      catalogueKey: 'site.excavation.bulk',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Area Excavation',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'CY',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.excavation.topsoil_strip.cy',
    build: () => ({
      catalogueKey: 'site.excavation.topsoil_strip',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Topsoil Strip Excavation',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'CY',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.excavation.topsoil_strip.sf',
    build: () => ({
      catalogueKey: 'site.reference.topsoil_strip_area',
      tradePackageId: 'site_manual',
      constructionUse: 'Topsoil Strip Surface Reference (Informational)',
      wasteConversionPolicy: 'informational_only',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c, u) => c.startsWith('site.trench.') && u === 'CY',
    build: () => ({
      catalogueKey: 'site.trench.volume',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Utility Trench Excavation (Volume)',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'CY',
      isMapped: true,
    }),
  },
  {
    match: (c, u) => c.startsWith('site.trench.') && u === 'LF',
    build: () => ({
      catalogueKey: 'site.trench.length',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Utility Trench Run (Length)',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.fill.native_backfill.cy',
    build: () => ({
      catalogueKey: 'site.fill.backfill',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Backfill',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'CY',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.fill.imported_structural_fill.cy',
    build: () => ({
      catalogueKey: 'site.fill.imported',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Imported Structural Fill',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'CY',
      isMapped: true,
    }),
  },
  {
    match: (c) =>
      c === 'site.fill.granular_a.cy' ||
      c === 'site.fill.granular_b.cy' ||
      c === 'site.fill.clear_stone_3_4.cy' ||
      c === 'site.subbase.granular_a.cy' ||
      c === 'site.subbase.granular_b.cy',
    build: () => ({
      catalogueKey: 'site.fill.granular',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Granular & Sub-Base Aggregate',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'CY',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.fill.topsoil.cy' || c === 'site.landscape.topsoil.cy',
    build: () => ({
      catalogueKey: 'site.fill.topsoil',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Topsoil',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'CY',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.hardscape.asphalt.sf',
    build: () => ({
      catalogueKey: 'site.hardscape.asphalt',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Asphalt Paving',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.hardscape.concrete.sf',
    build: () => ({
      catalogueKey: 'site.hardscape.concrete_area',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Concrete Flatwork (Surface Area)',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.hardscape.concrete.cy',
    build: () => ({
      catalogueKey: 'site.hardscape.concrete_volume',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Concrete Flatwork (Poured Volume)',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'concrete_cy',
      pricingBasisUnit: 'CY',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.hardscape.pavers.sf',
    build: () => ({
      catalogueKey: 'site.hardscape.pavers',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Interlock Paving',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.hardscape.gravel.sf',
    build: () => ({
      catalogueKey: 'site.reference.gravel_driveway_area',
      tradePackageId: 'site_manual',
      constructionUse: 'Gravel Driveway Surface Reference (Informational)',
      wasteConversionPolicy: 'informational_only',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.hardscape.gravel.cy',
    build: () => ({
      catalogueKey: 'site.hardscape.gravel_volume',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Gravel Driveway (Aggregate Volume)',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'CY',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.landscape.lawn.sf',
    build: () => ({
      catalogueKey: 'site.landscape.lawn',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Lawn & Turf',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.landscape.mulch.sf',
    build: () => ({
      catalogueKey: 'site.landscape.mulch',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Mulch & Planting Beds',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },

  // --- SITE STRUCTURES, DRAINAGE, POINT FEATURES & DECKS (SITE-C1D-B) ---
  {
    match: (c, u) => c.startsWith('site.retaining_wall.') && u === 'SF',
    build: (c) => ({
      catalogueKey: 'site.retaining_wall.face',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Retaining Wall (Face Area)',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: c === 'site.retaining_wall.concrete.sf' ? 5 : 10,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c, u) => c.startsWith('site.retaining_wall.') && u === 'LF',
    build: () => ({
      catalogueKey: 'site.reference.retaining_wall_run',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Retaining Wall Linear Run (Informational)',
      wasteConversionPolicy: 'informational_only',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('site.fence.'),
    build: () => ({
      catalogueKey: 'site.fence',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Fencing',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('site.curb.'),
    build: (c) => ({
      catalogueKey: 'site.curb',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Curbs & Edging',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: c === 'site.curb.concrete.lf' ? 5 : 10,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.drainage.graded_swale.lf',
    build: () => ({
      catalogueKey: 'site.drainage.swale',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Graded Drainage Swale',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('site.drainage.'),
    build: () => ({
      catalogueKey: 'site.drainage.pipe',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Drainage Piping',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.count.catch_basin.ea',
    build: () => ({
      catalogueKey: 'site.point.drainage',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Drainage Point Features',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'EA',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.count.post.ea',
    build: () => ({
      catalogueKey: 'site.point.post',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Posts',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'EA',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.count.bollard.ea',
    build: () => ({
      catalogueKey: 'site.point.bollard',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Bollards',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'EA',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.deck.ledger.lf',
    build: () => ({
      catalogueKey: 'site.deck.ledger',
      tradePackageId: 'site_manual',
      constructionUse: 'Deck House-Attachment Ledger',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.deck.railing.lf',
    build: () => ({
      catalogueKey: 'site.deck.railing',
      tradePackageId: 'site_manual',
      constructionUse: 'Deck Perimeter Guardrail / Railing',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c, u) => c.startsWith('site.deck.') && u === 'SF',
    build: () => ({
      catalogueKey: 'site.deck.surface',
      tradePackageId: 'site_manual',
      constructionUse: 'Site Deck Surface',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },

  // --- PRIORITY 1: SITE DECK & PORCH STRUCTURAL FRAMING & SONOTUBE PIERS ---
  {
    match: (c, u) => c.startsWith('site.deck.framing.joists.') && u === 'EA',
    build: () => ({
      catalogueKey: 'site.deck.framing.joists_count',
      tradePackageId: 'site_manual',
      constructionUse: 'Deck Structural Joists (Pre-Counted Pieces)',
      wasteConversionPolicy: 'waste_already_included',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'EA',
      isMapped: true,
    }),
  },
  {
    match: (c, u) => c.startsWith('site.deck.framing.joists.') && u === 'LF',
    build: () => ({
      catalogueKey: 'site.deck.framing.joists_lf',
      tradePackageId: 'site_manual',
      constructionUse: 'Deck Structural Joist Linear Length (Informational)',
      wasteConversionPolicy: 'informational_only',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('site.deck.framing.rim_joist.'),
    build: () => ({
      catalogueKey: 'site.deck.framing.rim_joist',
      tradePackageId: 'site_manual',
      constructionUse: 'Deck Perimeter Rim / Band Joist Framing',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('site.deck.framing.beam.'),
    build: () => ({
      catalogueKey: 'site.deck.framing.beam',
      tradePackageId: 'site_manual',
      constructionUse: 'Deck Multi-Ply Support Beams (Ply-Multiplied LF)',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('site.deck.framing.post.'),
    build: () => ({
      catalogueKey: 'site.deck.framing.post',
      tradePackageId: 'site_manual',
      constructionUse: 'Deck Structural Support Posts',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'EA',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.deck.pier.sonotube.ea',
    build: () => ({
      catalogueKey: 'site.deck.pier.sonotube',
      tradePackageId: 'site_manual',
      constructionUse: 'Deck Concrete Sonotube Pier Forms',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'EA',
      isMapped: true,
    }),
  },
  {
    match: (c) => c === 'site.deck.pier.concrete.cy',
    build: () => ({
      catalogueKey: 'site.deck.pier.concrete',
      tradePackageId: 'site_manual',
      constructionUse: 'Deck Concrete Sonotube Pier Pour',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'concrete_cy',
      pricingBasisUnit: 'CY',
      isMapped: true,
    }),
  },

  // --- SITE SHARED UTILITY TRENCH SERVICE LINES ---
  {
    match: (c) => c.startsWith('site.utility.water.'),
    build: () => ({
      catalogueKey: 'site.utility.water',
      tradePackageId: 'site_manual',
      constructionUse: 'Underground Water Service Pipe',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('site.utility.sanitary.'),
    build: () => ({
      catalogueKey: 'site.utility.sanitary',
      tradePackageId: 'site_manual',
      constructionUse: 'Underground Sanitary Sewer Pipe',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('site.utility.storm.'),
    build: () => ({
      catalogueKey: 'site.utility.storm',
      tradePackageId: 'site_manual',
      constructionUse: 'Underground Storm Sewer Pipe',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('site.utility.hydro.'),
    build: () => ({
      catalogueKey: 'site.utility.hydro',
      tradePackageId: 'site_manual',
      constructionUse: 'Underground Hydro / Electrical Conduit & Cable',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('site.utility.gas.'),
    build: () => ({
      catalogueKey: 'site.utility.gas',
      tradePackageId: 'site_manual',
      constructionUse: 'Underground Gas Service Pipe',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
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

  // --- WET-ROOM & TILE PACKAGE (WETROOM-R1) ---
  {
    match: (c) => c.startsWith('floor.wetroom.membrane.'),
    build: () => ({
      catalogueKey: 'finishes.tile_underlayment',
      tradePackageId: 'drywall_finishes',
      constructionUse: 'Tile Uncoupling & Heated Floor Membrane',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('floor.wetroom.heating_cable.'),
    build: () => ({
      catalogueKey: 'finishes.radiant_heating_cable',
      tradePackageId: 'drywall_finishes',
      constructionUse: 'Electric Radiant Floor Heating Cable',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 5,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) =>
      c.startsWith('floor.wetroom.shower.wall_tile.') ||
      c.startsWith('floor.wetroom.shower.floor_tile.'),
    build: () => ({
      catalogueKey: 'finishes.shower_tile',
      tradePackageId: 'drywall_finishes',
      constructionUse: 'Custom Shower Wall & Pan Tile',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('floor.wetroom.waterproofing.'),
    build: () => ({
      catalogueKey: 'finishes.shower_waterproofing',
      tradePackageId: 'drywall_finishes',
      constructionUse: 'Custom Shower Waterproofing Membrane',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'SF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('floor.wetroom.shower.tile_edge.'),
    build: () => ({
      catalogueKey: 'finishes.shower_tile_edge',
      tradePackageId: 'drywall_finishes',
      constructionUse: 'Shower Metal Tile Edge Trim',
      wasteConversionPolicy: 'waste_applicable',
      suggestedWastePercent: 10,
      conversionKind: 'none',
      pricingBasisUnit: 'LF',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('floor.wetroom.shower.drain.'),
    build: () => ({
      catalogueKey: 'finishes.shower_drain',
      tradePackageId: 'drywall_finishes',
      constructionUse: 'Custom Shower Drain Assembly',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'EA',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('floor.wetroom.shower.curb.'),
    build: () => ({
      catalogueKey: 'finishes.shower_curb',
      tradePackageId: 'drywall_finishes',
      constructionUse: 'Custom Shower Curb',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'EA',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('floor.wetroom.shower.glass.'),
    build: () => ({
      catalogueKey: 'finishes.shower_glass',
      tradePackageId: 'drywall_finishes',
      constructionUse: 'Frameless 10mm Shower Glass Enclosure',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'EA',
      isMapped: true,
    }),
  },
  {
    match: (c) =>
      c.startsWith('floor.wetroom.shower.niche.') ||
      c.startsWith('floor.wetroom.shower.corner_shelf.'),
    build: () => ({
      catalogueKey: 'finishes.shower_accessories',
      tradePackageId: 'drywall_finishes',
      constructionUse: 'Shower Niches & Corner Shelves',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'EA',
      isMapped: true,
    }),
  },
  {
    match: (c) => c.startsWith('floor.wetroom.shower.bench.'),
    build: () => ({
      catalogueKey: 'finishes.shower_bench',
      tradePackageId: 'drywall_finishes',
      constructionUse: 'Custom Shower Bench',
      wasteConversionPolicy: 'discrete_count_no_default_waste',
      suggestedWastePercent: 0,
      conversionKind: 'none',
      pricingBasisUnit: 'EA',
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
