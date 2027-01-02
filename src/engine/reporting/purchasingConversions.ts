/**
 * C.2A — Downstream-Once 4-Stage Purchasing, Waste & Stock Conversion Engine.
 *
 * Guarantees:
 * 1. Never mutates authoritative Net Measured Quantities.
 * 2. Applies waste and stock conversions downstream and strictly ONCE.
 * 3. Withheld rows (`authoritativeQuantity === null`) never enter purchasing conversion.
 * 4. Distinguishes `default_preset_assumed` from explicitly confirmed `confirmed_product_spec`.
 * 5. Protects pre-counted specialist rows (`waste_already_included`) and flags any explicit override.
 */

import type { QuantityUnit } from '../measurements/measurementTypes';
import type {
  TakeoffPurchasingConfig,
  TakeoffStockConversionPreset,
  TakeoffStockPresetKey,
  TakeoffTradePackageId,
} from '../models/takeoffReporting';
import type { PurchasingConversionKind, WasteConversionPolicy } from './materialCatalogue';

export type WasteResolutionSource =
  | 'row_override'
  | 'trade_override'
  | 'suggested_default'
  | 'none';

export type PurchasingConversionConfidence =
  | 'default_preset_assumed'
  | 'confirmed_product_spec'
  | 'none';

export interface ResolvedStockPresets {
  plateStockLengthFt: 8 | 10 | 12 | 16;
  maxDimensionalJoistStockFt: 16 | 20;
  drywallSheetAreaSf: 32 | 40 | 48;
  ceilingDrywallSheetAreaSf: 32 | 40 | 48;
  sheathingSheetAreaSf: 32 | 40 | 48;
  wrbRollAreaSf: number;
  roofBundlesPerSquare: number;
  concreteOrderIncrementCy: 0 | 0.25 | 0.5;
  enablePlateStockSnapping: boolean;
  confirmedPresets: Partial<Record<TakeoffStockPresetKey, boolean>>;
}

export const DEFAULT_STOCK_PRESETS: ResolvedStockPresets = {
  plateStockLengthFt: 16,
  maxDimensionalJoistStockFt: 16,
  drywallSheetAreaSf: 32,
  ceilingDrywallSheetAreaSf: 40,
  sheathingSheetAreaSf: 32,
  wrbRollAreaSf: 900,
  roofBundlesPerSquare: 3,
  concreteOrderIncrementCy: 0,
  enablePlateStockSnapping: true,
  confirmedPresets: {},
};

export function resolveStockPresets(
  presets?: TakeoffStockConversionPreset
): ResolvedStockPresets {
  return {
    plateStockLengthFt: presets?.plateStockLengthFt ?? DEFAULT_STOCK_PRESETS.plateStockLengthFt,
    maxDimensionalJoistStockFt:
      presets?.maxDimensionalJoistStockFt ?? DEFAULT_STOCK_PRESETS.maxDimensionalJoistStockFt,
    drywallSheetAreaSf: presets?.drywallSheetAreaSf ?? DEFAULT_STOCK_PRESETS.drywallSheetAreaSf,
    ceilingDrywallSheetAreaSf:
      presets?.ceilingDrywallSheetAreaSf ?? DEFAULT_STOCK_PRESETS.ceilingDrywallSheetAreaSf,
    sheathingSheetAreaSf: presets?.sheathingSheetAreaSf ?? DEFAULT_STOCK_PRESETS.sheathingSheetAreaSf,
    wrbRollAreaSf: presets?.wrbRollAreaSf ?? DEFAULT_STOCK_PRESETS.wrbRollAreaSf,
    roofBundlesPerSquare: presets?.roofBundlesPerSquare ?? DEFAULT_STOCK_PRESETS.roofBundlesPerSquare,
    concreteOrderIncrementCy:
      presets?.concreteOrderIncrementCy ?? DEFAULT_STOCK_PRESETS.concreteOrderIncrementCy,
    enablePlateStockSnapping:
      presets?.enablePlateStockSnapping ?? DEFAULT_STOCK_PRESETS.enablePlateStockSnapping,
    confirmedPresets: { ...(presets?.confirmedPresets ?? {}) },
  };
}

export interface PurchasingConversionInput {
  materialVariantKey: string;
  tradePackageId: TakeoffTradePackageId;
  measurementUnit: QuantityUnit;
  /** Authoritative net quantity; strictly null when withheld/unresolved/unverified. */
  authoritativeQuantity: number | null;
  wasteConversionPolicy: WasteConversionPolicy;
  suggestedWastePercent: number;
  conversionKind: PurchasingConversionKind;
  /** Optional explicit per-item waste override (e.g., from a manual takeoff item). */
  itemWastePercentOverride?: number;
  purchasingConfig?: TakeoffPurchasingConfig;
}

export interface PurchasingConversionResult {
  /** Stage 2: Effective waste % applied (null when withheld or informational). */
  wastePercent: number | null;
  wasteSource: WasteResolutionSource;
  /** True when user explicitly overrode waste on a `waste_already_included` specialist row. */
  overrideOnPreCountedWarning: boolean;
  /** Stage 3: Adjusted quantity in canonical measurementUnit (null when withheld). */
  adjustedQuantity: number | null;
  /** Canonical pricing basis quantity (expressed in `pricingBasisUnit`, e.g., SQ for roof covering). */
  pricingQuantity: number | null;
  pricingBasisUnit: QuantityUnit;
  /** Stage 4: Final discrete or rounded purchase quantity (null when withheld). */
  finalPurchaseQuantity: number | null;
  finalPurchaseUnit: string | null;
  /** Secondary reference for roof covering (e.g., exact SQ alongside bundle count) or plates (ordered LF). */
  secondaryPurchaseNote?: string;
  conversionConfidence: PurchasingConversionConfidence;
  conversionFormula: string | null;
}

function sheetDimensionLabel(areaSf: 32 | 40 | 48): string {
  if (areaSf === 40) return "4'×10'";
  if (areaSf === 48) return "4'×12'";
  return "4'×8'";
}

function confidenceFor(
  presets: ResolvedStockPresets,
  key: TakeoffStockPresetKey
): PurchasingConversionConfidence {
  return presets.confirmedPresets[key] === true
    ? 'confirmed_product_spec'
    : 'default_preset_assumed';
}

export function computeRowPurchasingConversion(
  input: PurchasingConversionInput
): PurchasingConversionResult {
  const {
    materialVariantKey,
    tradePackageId,
    measurementUnit,
    authoritativeQuantity,
    wasteConversionPolicy,
    suggestedWastePercent,
    conversionKind,
    itemWastePercentOverride,
    purchasingConfig,
  } = input;

  const defaultPricingUnit: QuantityUnit =
    conversionKind === 'roof_squares_bundles'
      ? 'SQ'
      : conversionKind === 'cmu_blocks'
        ? 'EA'
        : measurementUnit;

  // Informational or withheld quantities NEVER enter purchasing conversion.
  if (
    authoritativeQuantity === null ||
    wasteConversionPolicy === 'informational_only'
  ) {
    return {
      wastePercent: null,
      wasteSource: 'none',
      overrideOnPreCountedWarning: false,
      adjustedQuantity: null,
      pricingQuantity: null,
      pricingBasisUnit: defaultPricingUnit,
      finalPurchaseQuantity: null,
      finalPurchaseUnit: null,
      conversionConfidence: 'none',
      conversionFormula: null,
    };
  }

  // Stage 2: Resolve waste percentage strictly once.
  const rowOverride =
    itemWastePercentOverride !== undefined
      ? itemWastePercentOverride
      : purchasingConfig?.rowWasteOverrides?.[materialVariantKey];
  const tradeOverride = purchasingConfig?.tradeWasteOverrides?.[tradePackageId];

  let wastePercent = 0;
  let wasteSource: WasteResolutionSource = 'none';
  let overrideOnPreCountedWarning = false;

  if (rowOverride !== undefined) {
    wastePercent = rowOverride;
    wasteSource = 'row_override';
    if (wasteConversionPolicy === 'waste_already_included' && rowOverride > 0) {
      overrideOnPreCountedWarning = true;
    }
  } else if (wasteConversionPolicy === 'waste_applicable') {
    if (tradeOverride !== undefined) {
      wastePercent = tradeOverride;
      wasteSource = 'trade_override';
    } else {
      wastePercent = suggestedWastePercent;
      wasteSource = suggestedWastePercent > 0 ? 'suggested_default' : 'none';
    }
  } else {
    // waste_already_included, discrete_count_no_default_waste, or conversion_undefined
    wastePercent = 0;
    wasteSource = 'none';
  }

  // Stage 3: Full Float64 adjusted quantity.
  const adjustedQuantity = authoritativeQuantity * (1 + wastePercent / 100);
  const presets = resolveStockPresets(purchasingConfig?.stockPresets);

  // Stage 4: Stock / pack conversion (downstream, strictly once).
  if (
    wasteConversionPolicy === 'waste_already_included' ||
    wasteConversionPolicy === 'conversion_undefined'
  ) {
    const finalQty = measurementUnit === 'EA' ? Math.ceil(adjustedQuantity) : adjustedQuantity;
    return {
      wastePercent,
      wasteSource,
      overrideOnPreCountedWarning,
      adjustedQuantity,
      pricingQuantity: adjustedQuantity,
      pricingBasisUnit: measurementUnit,
      finalPurchaseQuantity: finalQty,
      finalPurchaseUnit: measurementUnit,
      conversionConfidence: 'none',
      conversionFormula:
        wasteConversionPolicy === 'waste_already_included'
          ? 'Specialist quantity already reflects piece/stock convention (no second conversion)'
          : 'Unmapped material — no automatic stock conversion applied',
    };
  }

  switch (conversionKind) {
    case 'plate_sticks': {
      if (!presets.enablePlateStockSnapping) {
        return {
          wastePercent,
          wasteSource,
          overrideOnPreCountedWarning,
          adjustedQuantity,
          pricingQuantity: adjustedQuantity,
          pricingBasisUnit: 'LF',
          finalPurchaseQuantity: adjustedQuantity,
          finalPurchaseUnit: 'LF',
          conversionConfidence: 'none',
          conversionFormula: 'Plate stock snapping disabled — ordered in linear feet',
        };
      }
      const stockLen = presets.plateStockLengthFt;
      const sticks = Math.ceil(adjustedQuantity / stockLen);
      const orderedLf = sticks * stockLen;
      return {
        wastePercent,
        wasteSource,
        overrideOnPreCountedWarning,
        adjustedQuantity,
        pricingQuantity: adjustedQuantity,
        pricingBasisUnit: 'LF',
        finalPurchaseQuantity: sticks,
        finalPurchaseUnit: `sticks (${stockLen}')`,
        secondaryPurchaseNote: `${orderedLf} LF ordered`,
        conversionConfidence: confidenceFor(presets, 'plateStockLengthFt'),
        conversionFormula: `ceil(${adjustedQuantity.toFixed(2)} LF / ${stockLen}' stick) = ${sticks} sticks`,
      };
    }

    case 'sheathing_sheets': {
      const sheetSf = presets.sheathingSheetAreaSf;
      const sheets = Math.ceil(adjustedQuantity / sheetSf);
      const label = sheetDimensionLabel(sheetSf);
      return {
        wastePercent,
        wasteSource,
        overrideOnPreCountedWarning,
        adjustedQuantity,
        pricingQuantity: adjustedQuantity,
        pricingBasisUnit: 'SF',
        finalPurchaseQuantity: sheets,
        finalPurchaseUnit: `sheets (${label})`,
        secondaryPurchaseNote: `${sheets * sheetSf} SF coverage`,
        conversionConfidence: confidenceFor(presets, 'sheathingSheetAreaSf'),
        conversionFormula: `ceil(${adjustedQuantity.toFixed(2)} SF / ${sheetSf} SF per ${label} sheet) = ${sheets} sheets`,
      };
    }

    case 'drywall_sheets': {
      const sheetSf = presets.drywallSheetAreaSf;
      const sheets = Math.ceil(adjustedQuantity / sheetSf);
      const label = sheetDimensionLabel(sheetSf);
      return {
        wastePercent,
        wasteSource,
        overrideOnPreCountedWarning,
        adjustedQuantity,
        pricingQuantity: adjustedQuantity,
        pricingBasisUnit: 'SF',
        finalPurchaseQuantity: sheets,
        finalPurchaseUnit: `sheets (${label})`,
        secondaryPurchaseNote: `${sheets * sheetSf} SF coverage`,
        conversionConfidence: confidenceFor(presets, 'drywallSheetAreaSf'),
        conversionFormula: `ceil(${adjustedQuantity.toFixed(2)} SF / ${sheetSf} SF per ${label} wall sheet) = ${sheets} sheets`,
      };
    }

    case 'ceiling_drywall_sheets': {
      const sheetSf = presets.ceilingDrywallSheetAreaSf;
      const sheets = Math.ceil(adjustedQuantity / sheetSf);
      const label = sheetDimensionLabel(sheetSf);
      return {
        wastePercent,
        wasteSource,
        overrideOnPreCountedWarning,
        adjustedQuantity,
        pricingQuantity: adjustedQuantity,
        pricingBasisUnit: 'SF',
        finalPurchaseQuantity: sheets,
        finalPurchaseUnit: `sheets (${label})`,
        secondaryPurchaseNote: `${sheets * sheetSf} SF coverage`,
        conversionConfidence: confidenceFor(presets, 'ceilingDrywallSheetAreaSf'),
        conversionFormula: `ceil(${adjustedQuantity.toFixed(2)} SF / ${sheetSf} SF per ${label} ceiling sheet) = ${sheets} sheets`,
      };
    }

    case 'wrb_rolls': {
      const rollSf = presets.wrbRollAreaSf;
      const rolls = Math.ceil(adjustedQuantity / rollSf);
      return {
        wastePercent,
        wasteSource,
        overrideOnPreCountedWarning,
        adjustedQuantity,
        pricingQuantity: adjustedQuantity,
        pricingBasisUnit: 'SF',
        finalPurchaseQuantity: rolls,
        finalPurchaseUnit: `rolls (${rollSf} SF)`,
        secondaryPurchaseNote: `${rolls * rollSf} SF roll coverage`,
        conversionConfidence: confidenceFor(presets, 'wrbRollAreaSf'),
        conversionFormula: `ceil(${adjustedQuantity.toFixed(2)} SF / ${rollSf} SF per roll) = ${rolls} rolls`,
      };
    }

    case 'roof_squares_bundles': {
      const squares = adjustedQuantity / 100;
      const bundlesPerSq = presets.roofBundlesPerSquare;
      const bundles = Math.ceil(squares * bundlesPerSq);
      return {
        wastePercent,
        wasteSource,
        overrideOnPreCountedWarning,
        adjustedQuantity,
        pricingQuantity: squares,
        pricingBasisUnit: 'SQ',
        finalPurchaseQuantity: bundles,
        finalPurchaseUnit: `bundles (${bundlesPerSq}/SQ)`,
        secondaryPurchaseNote: `${squares.toFixed(2)} SQ`,
        conversionConfidence: confidenceFor(presets, 'roofBundlesPerSquare'),
        conversionFormula: `ceil((${adjustedQuantity.toFixed(2)} SF / 100) × ${bundlesPerSq} bundles/SQ) = ${bundles} bundles`,
      };
    }

    case 'siding_squares': {
      const squares = Math.ceil(adjustedQuantity / 100);
      return {
        wastePercent,
        wasteSource,
        overrideOnPreCountedWarning,
        adjustedQuantity,
        pricingQuantity: adjustedQuantity,
        pricingBasisUnit: 'SF',
        finalPurchaseQuantity: squares,
        finalPurchaseUnit: 'SQ (100 SF)',
        secondaryPurchaseNote: `${(adjustedQuantity / 100).toFixed(2)} exact SQ`,
        conversionConfidence: 'default_preset_assumed',
        conversionFormula: `ceil(${adjustedQuantity.toFixed(2)} SF / 100 SF per SQ) = ${squares} SQ`,
      };
    }

    case 'concrete_cy': {
      const inc = presets.concreteOrderIncrementCy;
      if (inc > 0) {
        const roundedCy = Math.ceil(adjustedQuantity / inc) * inc;
        return {
          wastePercent,
          wasteSource,
          overrideOnPreCountedWarning,
          adjustedQuantity,
          pricingQuantity: adjustedQuantity,
          pricingBasisUnit: 'CY',
          finalPurchaseQuantity: roundedCy,
          finalPurchaseUnit: 'CY',
          secondaryPurchaseNote: `Rounded up to ${inc} CY increment`,
          conversionConfidence: confidenceFor(presets, 'concreteOrderIncrementCy'),
          conversionFormula: `ceil(${adjustedQuantity.toFixed(2)} CY / ${inc}) × ${inc} = ${roundedCy.toFixed(2)} CY`,
        };
      }
      return {
        wastePercent,
        wasteSource,
        overrideOnPreCountedWarning,
        adjustedQuantity,
        pricingQuantity: adjustedQuantity,
        pricingBasisUnit: 'CY',
        finalPurchaseQuantity: adjustedQuantity,
        finalPurchaseUnit: 'CY',
        conversionConfidence: 'none',
        conversionFormula: 'Exact adjusted volume (CY)',
      };
    }

    case 'cmu_blocks': {
      // Standard modular hollow CMU (16" × 8" nominal face including 3/8" mortar joint) = 8/9 SF/block => 1.125 blocks/SF.
      const blocksPerSf = 1.125;
      const exactBlocks = adjustedQuantity * blocksPerSf;
      const blocks = Math.ceil(exactBlocks);
      return {
        wastePercent,
        wasteSource,
        overrideOnPreCountedWarning,
        adjustedQuantity,
        pricingQuantity: exactBlocks,
        pricingBasisUnit: 'EA',
        finalPurchaseQuantity: blocks,
        finalPurchaseUnit: 'blocks (16"×8")',
        secondaryPurchaseNote: `${exactBlocks.toFixed(1)} exact blocks (1.125/SF)`,
        conversionConfidence: 'default_preset_assumed',
        conversionFormula: `ceil(${adjustedQuantity.toFixed(2)} SF × 1.125 blocks/SF) = ${blocks} blocks`,
      };
    }

    case 'none':
    default: {
      const finalQty = measurementUnit === 'EA' ? Math.ceil(adjustedQuantity) : adjustedQuantity;
      return {
        wastePercent,
        wasteSource,
        overrideOnPreCountedWarning,
        adjustedQuantity,
        pricingQuantity: adjustedQuantity,
        pricingBasisUnit: measurementUnit,
        finalPurchaseQuantity: finalQty,
        finalPurchaseUnit: measurementUnit,
        conversionConfidence: 'none',
        conversionFormula:
          measurementUnit === 'EA'
            ? `Whole unit count (${finalQty} EA)`
            : `Adjusted quantity (${measurementUnit})`,
      };
    }
  }
}
