import {
  DEFAULT_EXTERIOR_ENVELOPE,
  type CadWall,
  type ExteriorCladdingMaterial,
  type ExteriorEnvelopeLayerOverride,
  type ExteriorEnvelopeSpec,
  type ExteriorSheathingMaterial,
  type ExteriorWrbMode,
  type FloorPlatformSpec,
} from '../../../types';

export const EXTERIOR_SHEATHING_LABELS: Record<ExteriorSheathingMaterial, string> = {
  osb_7_16: '7/16" OSB',
  osb_1_2: '1/2" OSB',
  plywood_1_2: '1/2" Plywood',
  plywood_5_8: '5/8" Plywood',
  integrated_wrb_sheathing: 'Integrated WRB Sheathing',
  integrated_wrb_insulated_sheathing: 'Integrated WRB & Insulated Sheathing',
  none: 'None (Excluded)',
};

export const EXTERIOR_WRB_LABELS: Record<ExteriorWrbMode, string> = {
  separate_housewrap: 'Weather-Resistive Barrier (Housewrap)',
  integrated: 'Integrated with Sheathing',
  none: 'None (Excluded)',
};

export const EXTERIOR_CLADDING_LABELS: Record<ExteriorCladdingMaterial, string> = {
  vinyl_siding: 'Vinyl Horizontal / Lap Siding',
  vinyl_board_batten: 'Vinyl Board & Batten / Vertical Siding',
  brick_veneer: 'Brick / Stone Veneer',
  fiber_cement: 'Fiber Cement Siding',
  stucco: 'Cement Stucco',
  none: 'None (Excluded)',
};

export const ENGINEERED_FRAMING_DEPTH_PRESETS = [
  { inches: 9.5, label: '9-1/2"' },
  { inches: 11.875, label: '11-7/8"' },
  { inches: 14, label: '14"' },
  { inches: 16, label: '16"' },
  { inches: 18, label: '18"' },
] as const;

export const NOMINAL_DIMENSIONAL_DEPTH_INCHES: Record<'2x10_spf' | '2x12_spf', number> = {
  '2x10_spf': 9.25,
  '2x12_spf': 11.25,
};

const VALID_SHEATHING_KEYS = new Set<string>(Object.keys(EXTERIOR_SHEATHING_LABELS));
const VALID_WRB_KEYS = new Set<string>(Object.keys(EXTERIOR_WRB_LABELS));
const VALID_CLADDING_KEYS = new Set<string>(Object.keys(EXTERIOR_CLADDING_LABELS));

export function isIntegratedWrbSheathing(sheathing?: ExteriorSheathingMaterial): boolean {
  return (
    sheathing === 'integrated_wrb_sheathing' ||
    sheathing === 'integrated_wrb_insulated_sheathing'
  );
}

/**
 * Single source of truth for exterior-envelope wall classification.
 * Walls explicitly drawn as interior/partition/separation types remain interior walls
 * even when closing a single-room addition perimeter (preserving closed Floor Platform
 * footprints without emitting exterior sheathing, WRB, cladding, rim-band envelope, or gables).
 */
export function isExteriorEnvelopeWall(
  wall: Pick<CadWall, 'wallType' | 'isExteriorManualOverride'>
): boolean {
  return wall.wallType === 'exterior_2x6' || Boolean(wall.isExteriorManualOverride);
}

export function formatDepthInchesLabel(inches: number): string {
  const known: Array<[number, string]> = [
    [9.25, '9-1/4"'],
    [9.5, '9-1/2"'],
    [11.25, '11-1/4"'],
    [11.875, '11-7/8"'],
    [14, '14"'],
    [16, '16"'],
    [18, '18"'],
  ];
  for (const [val, lbl] of known) {
    if (Math.abs(inches - val) < 1e-4) return lbl;
  }
  const rounded = Number(inches.toFixed(3));
  return `${rounded}"`;
}

export type ResolvedPlatformFramingDepth =
  | { applicable: false; status: 'not_applicable' }
  | {
      applicable: true;
      status: 'confirmed';
      depthInches: number;
      depthFt: number;
      depthLabel: string;
      source: 'nominal_dimensional' | 'confirmed_engineered';
    }
  | {
      applicable: true;
      status: 'unresolved';
      reason: string;
    };

export function resolvePlatformFramingDepth(
  platform: FloorPlatformSpec
): ResolvedPlatformFramingDepth {
  if (platform.system === 'slab_on_grade') {
    return { applicable: false, status: 'not_applicable' };
  }
  if (platform.system === '2x10_spf' || platform.system === '2x12_spf') {
    const depthInches = NOMINAL_DIMENSIONAL_DEPTH_INCHES[platform.system];
    return {
      applicable: true,
      status: 'confirmed',
      depthInches,
      depthFt: depthInches / 12,
      depthLabel: formatDepthInchesLabel(depthInches),
      source: 'nominal_dimensional',
    };
  }
  const raw = platform.framingDepthInches;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return {
      applicable: true,
      status: 'confirmed',
      depthInches: raw,
      depthFt: raw / 12,
      depthLabel: formatDepthInchesLabel(raw),
      source: 'confirmed_engineered',
    };
  }
  return {
    applicable: true,
    status: 'unresolved',
    reason: `Confirmed framing depth required for ${
      platform.system === 'i_joist' ? 'Engineered I-Joist' : 'Floor Truss'
    } rim-band exterior envelope`,
  };
}

export type ResolvedRimBandHeight =
  | { status: 'not_applicable'; reason: string }
  | { status: 'excluded'; reason: string }
  | {
      status: 'confirmed';
      heightInches: number;
      heightFt: number;
      heightLabel: string;
      isOverride: boolean;
    }
  | { status: 'unresolved'; reason: string };

export function resolveRimBandHeight(platform: FloorPlatformSpec): ResolvedRimBandHeight {
  if (platform.system === 'slab_on_grade') {
    return {
      status: 'not_applicable',
      reason: 'Excluded (Slab-on-Grade has no wood-framed floor platform rim band)',
    };
  }
  if (platform.rimEnvelope?.excluded) {
    return {
      status: 'excluded',
      reason: 'Excluded (Rim-band exterior envelope explicitly excluded on platform assembly)',
    };
  }
  const overrideInches = platform.rimEnvelope?.bandHeightInches;
  if (typeof overrideInches === 'number' && Number.isFinite(overrideInches) && overrideInches > 0) {
    return {
      status: 'confirmed',
      heightInches: overrideInches,
      heightFt: overrideInches / 12,
      heightLabel: formatDepthInchesLabel(overrideInches),
      isOverride: true,
    };
  }
  const framingDepth = resolvePlatformFramingDepth(platform);
  if (framingDepth.status === 'confirmed') {
    return {
      status: 'confirmed',
      heightInches: framingDepth.depthInches,
      heightFt: framingDepth.depthFt,
      heightLabel: framingDepth.depthLabel,
      isOverride: false,
    };
  }
  if (framingDepth.status === 'unresolved') {
    return { status: 'unresolved', reason: framingDepth.reason };
  }
  return { status: 'not_applicable', reason: 'Not applicable' };
}

export type ResolvedEnvelopeLayer<K extends string> =
  | { status: 'measured'; key: K; specification: string; productName?: string }
  | { status: 'excluded'; reason: string }
  | { status: 'integrated'; reason: string }
  | { status: 'unresolved'; reason: string };

export interface ResolvedExteriorEnvelope {
  sheathing: ResolvedEnvelopeLayer<Exclude<ExteriorSheathingMaterial, 'none'>>;
  wrb: ResolvedEnvelopeLayer<'separate_housewrap'>;
  cladding: ResolvedEnvelopeLayer<Exclude<ExteriorCladdingMaterial, 'none'>>;
}

function appendProductName(baseLabel: string, productName?: string): { specification: string; productName?: string } {
  const trimmed = productName?.trim();
  if (!trimmed) return { specification: baseLabel };
  return { specification: `${baseLabel} — ${trimmed}`, productName: trimmed };
}

/**
 * Extracts normalized exterior envelope input from a CadWall, respecting explicit
 * finishExterior: 'none' exclusion without silent fallback to vinyl_siding.
 */
export function getWallExteriorEnvelopeSpec(wall: CadWall): ExteriorEnvelopeSpec {
  const env = wall.exteriorEnvelope;
  const cladding: ExteriorCladdingMaterial =
    env?.cladding !== undefined
      ? env.cladding
      : wall.finishExterior !== undefined
      ? wall.finishExterior
      : DEFAULT_EXTERIOR_ENVELOPE.cladding;

  const sheathing: ExteriorSheathingMaterial =
    env?.sheathing !== undefined ? env.sheathing : DEFAULT_EXTERIOR_ENVELOPE.sheathing;

  const wrb: ExteriorWrbMode =
    env?.wrb !== undefined
      ? env.wrb
      : isIntegratedWrbSheathing(sheathing)
      ? 'integrated'
      : DEFAULT_EXTERIOR_ENVELOPE.wrb;

  return {
    sheathing,
    ...(env?.sheathingProduct ? { sheathingProduct: env.sheathingProduct } : {}),
    wrb,
    ...(env?.wrbProduct ? { wrbProduct: env.wrbProduct } : {}),
    cladding,
    ...(env?.claddingProduct ? { claddingProduct: env.claddingProduct } : {}),
  };
}

/**
 * Authoritative exterior envelope resolution shared by exterior walls and rim-band
 * platform assemblies. Enforces integrated-WRB duplicate suppression and explicit
 * 'none' exclusions in the measurement engine.
 */
export function resolveExteriorEnvelope(
  baseSpec: ExteriorEnvelopeSpec,
  override?: ExteriorEnvelopeLayerOverride
): ResolvedExteriorEnvelope {
  const rawSheathing = override?.sheathing !== undefined ? override.sheathing : baseSpec.sheathing;
  const rawSheathingProduct =
    override?.sheathing !== undefined ? override.sheathingProduct : baseSpec.sheathingProduct;

  const rawWrb = override?.wrb !== undefined ? override.wrb : baseSpec.wrb;
  const rawWrbProduct =
    override?.wrb !== undefined ? override.wrbProduct : baseSpec.wrbProduct;

  const rawCladding = override?.cladding !== undefined ? override.cladding : baseSpec.cladding;
  const rawCladdingProduct =
    override?.cladding !== undefined ? override.claddingProduct : baseSpec.claddingProduct;

  // 1. Exterior Sheathing
  let sheathing: ResolvedEnvelopeLayer<Exclude<ExteriorSheathingMaterial, 'none'>>;
  let sheathingIntegratesWrb = false;
  if (rawSheathing === 'none') {
    sheathing = { status: 'excluded', reason: 'Exterior sheathing explicitly excluded' };
  } else if (!rawSheathing || !VALID_SHEATHING_KEYS.has(rawSheathing)) {
    sheathing = {
      status: 'unresolved',
      reason: `Unsupported or unspecified exterior sheathing (${String(rawSheathing ?? 'missing')})`,
    };
  } else {
    sheathingIntegratesWrb = isIntegratedWrbSheathing(rawSheathing);
    const { specification, productName } = appendProductName(
      EXTERIOR_SHEATHING_LABELS[rawSheathing],
      rawSheathingProduct
    );
    sheathing = { status: 'measured', key: rawSheathing, specification, productName };
  }

  // 2. Weather-Resistive Barrier (WRB) — engine-enforced integrated WRB suppression
  let wrb: ResolvedEnvelopeLayer<'separate_housewrap'>;
  if (sheathingIntegratesWrb) {
    wrb = {
      status: 'integrated',
      reason: 'WRB integrated within exterior sheathing substrate (no duplicate standalone housewrap)',
    };
  } else if (rawWrb === 'none') {
    wrb = { status: 'excluded', reason: 'Weather-resistive barrier explicitly excluded' };
  } else if (rawWrb === 'integrated') {
    // Integrated WRB requested without an integrated-WRB sheathing substrate -> unresolved
    wrb = {
      status: 'unresolved',
      reason: 'Integrated WRB selected without an integrated-WRB sheathing substrate',
    };
  } else if (!rawWrb || !VALID_WRB_KEYS.has(rawWrb)) {
    wrb = {
      status: 'unresolved',
      reason: `Unsupported or unspecified weather-resistive barrier (${String(rawWrb ?? 'missing')})`,
    };
  } else {
    const { specification, productName } = appendProductName(
      EXTERIOR_WRB_LABELS.separate_housewrap,
      rawWrbProduct
    );
    wrb = { status: 'measured', key: 'separate_housewrap', specification, productName };
  }

  // 3. Exterior Cladding — explicit 'none' excludes rather than falling back to vinyl_siding
  let cladding: ResolvedEnvelopeLayer<Exclude<ExteriorCladdingMaterial, 'none'>>;
  if (rawCladding === 'none') {
    cladding = { status: 'excluded', reason: 'Exterior cladding explicitly excluded' };
  } else if (!rawCladding || !VALID_CLADDING_KEYS.has(rawCladding)) {
    cladding = {
      status: 'unresolved',
      reason: `Unsupported or unspecified exterior cladding (${String(rawCladding ?? 'missing')})`,
    };
  } else {
    const { specification, productName } = appendProductName(
      EXTERIOR_CLADDING_LABELS[rawCladding],
      rawCladdingProduct
    );
    cladding = { status: 'measured', key: rawCladding, specification, productName };
  }

  return { sheathing, wrb, cladding };
}

export function exteriorEnvelopesEqual(a?: ExteriorEnvelopeSpec, b?: ExteriorEnvelopeSpec): boolean {
  const norm = (s?: ExteriorEnvelopeSpec) => ({
    sheathing: s?.sheathing ?? DEFAULT_EXTERIOR_ENVELOPE.sheathing,
    sheathingProduct: (s?.sheathingProduct ?? '').trim(),
    wrb:
      s?.wrb ??
      (isIntegratedWrbSheathing(s?.sheathing) ? 'integrated' : DEFAULT_EXTERIOR_ENVELOPE.wrb),
    wrbProduct: (s?.wrbProduct ?? '').trim(),
    cladding: s?.cladding ?? DEFAULT_EXTERIOR_ENVELOPE.cladding,
    claddingProduct: (s?.claddingProduct ?? '').trim(),
  });
  const na = norm(a);
  const nb = norm(b);
  return (
    na.sheathing === nb.sheathing &&
    na.sheathingProduct === nb.sheathingProduct &&
    na.wrb === nb.wrb &&
    na.wrbProduct === nb.wrbProduct &&
    na.cladding === nb.cladding &&
    na.claddingProduct === nb.claddingProduct
  );
}

export interface ExteriorEnvelopeConsensus {
  baseSpec: ExteriorEnvelopeSpec;
  conflicts: {
    sheathing?: string;
    wrb?: string;
    cladding?: string;
  };
}

/**
 * Resolves per-layer exterior envelope consensus across a set of covered exterior walls.
 * Unanimous layers inherit automatically; conflicting layers are flagged so callers
 * require an explicit override rather than arbitrarily choosing one wall's material.
 */
export function resolveConsensusExteriorEnvelope(
  walls: CadWall[]
): ExteriorEnvelopeConsensus {
  if (walls.length === 0) {
    return {
      baseSpec: { ...DEFAULT_EXTERIOR_ENVELOPE },
      conflicts: {
        sheathing: 'No covered exterior walls available to inherit sheathing',
        wrb: 'No covered exterior walls available to inherit weather-resistive barrier',
        cladding: 'No covered exterior walls available to inherit cladding',
      },
    };
  }

  const specs = walls.map(getWallExteriorEnvelopeSpec);
  const first = specs[0];
  const conflicts: ExteriorEnvelopeConsensus['conflicts'] = {};

  const sheathingUnanimous = specs.every(
    (s) =>
      s.sheathing === first.sheathing &&
      (s.sheathingProduct ?? '').trim() === (first.sheathingProduct ?? '').trim()
  );
  if (!sheathingUnanimous) {
    conflicts.sheathing =
      'Mixed adjoining exterior wall sheathing along covered gable span — select an explicit gable sheathing override';
  }

  const wrbUnanimous = specs.every(
    (s) =>
      s.wrb === first.wrb &&
      (s.wrbProduct ?? '').trim() === (first.wrbProduct ?? '').trim()
  );
  if (!wrbUnanimous) {
    conflicts.wrb =
      'Mixed adjoining exterior wall WRB along covered gable span — select an explicit gable WRB override';
  }

  const claddingUnanimous = specs.every(
    (s) =>
      s.cladding === first.cladding &&
      (s.claddingProduct ?? '').trim() === (first.claddingProduct ?? '').trim()
  );
  if (!claddingUnanimous) {
    conflicts.cladding =
      'Mixed adjoining exterior wall cladding along covered gable span — select an explicit gable cladding override';
  }

  const baseSpec: ExteriorEnvelopeSpec = {
    sheathing: first.sheathing,
    ...(first.sheathingProduct ? { sheathingProduct: first.sheathingProduct } : {}),
    wrb: first.wrb,
    ...(first.wrbProduct ? { wrbProduct: first.wrbProduct } : {}),
    cladding: first.cladding,
    ...(first.claddingProduct ? { claddingProduct: first.claddingProduct } : {}),
  };

  return { baseSpec, conflicts };
}
