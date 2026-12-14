/**
 * Cross-Workspace Exterior Envelope Measurement Authority Policy Model.
 * Pure data contract, Schema v3 validation, and recommended split helpers.
 *
 * Strictly zero dependencies on projectDocument.ts or measurement engines
 * to prevent circular module dependencies.
 */

export type ExteriorEnvelopeAuthorityLayer =
  | 'cladding'
  | 'sheathing'
  | 'wrb'
  | 'openingTrim';

export type ExteriorEnvelopeAuthoritySource = 'floor' | 'elevation' | 'excluded';

export const EXTERIOR_ENVELOPE_AUTHORITY_LAYERS: readonly ExteriorEnvelopeAuthorityLayer[] = [
  'cladding',
  'sheathing',
  'wrb',
  'openingTrim',
] as const;

export const EXTERIOR_ENVELOPE_LAYER_LABELS: Record<ExteriorEnvelopeAuthorityLayer, string> = {
  cladding: 'Exterior Cladding',
  sheathing: 'Exterior Sheathing',
  wrb: 'WRB / Housewrap',
  openingTrim: 'Opening Exterior Trim',
};

export interface ExteriorEnvelopeLayerPolicy {
  source: ExteriorEnvelopeAuthoritySource;
  /** Required non-empty string when source === 'excluded'. */
  exclusionReason?: string;
}

export interface ExteriorEnvelopeAuthorityPolicy {
  mode: 'explicit';
  /**
   * Single project-level per-layer authority map (written via PDF import, 1-click preset,
   * or Authority modal). Applies uniformly across all Floor & Elevation workspaces.
   */
  layers: Partial<Record<ExteriorEnvelopeAuthorityLayer, ExteriorEnvelopeLayerPolicy>>;
  /** Optional contractor note. */
  note?: string;
}

const VALID_LAYERS = new Set<string>(EXTERIOR_ENVELOPE_AUTHORITY_LAYERS);
const VALID_SOURCES = new Set<string>(['floor', 'elevation', 'excluded']);

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isNonEmptyString = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0;

function requireAuthority(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error('Invalid project: exteriorEnvelopeAuthority ' + message);
  }
}

/**
 * Validates an optional persisted Schema v3 `exteriorEnvelopeAuthority` policy.
 * Gracefully ignores any legacy `elevationCoverage` property from prior saves.
 */
export function validateExteriorEnvelopeAuthority(
  value: unknown
): asserts value is ExteriorEnvelopeAuthorityPolicy {
  requireAuthority(isRecord(value), 'must be an object');
  requireAuthority(value.mode === 'explicit', 'mode must be "explicit"');
  requireAuthority(isRecord(value.layers), 'layers map missing');

  for (const [key, entry] of Object.entries(value.layers)) {
    requireAuthority(VALID_LAYERS.has(key), `unsupported layer "${key}"`);
    if (entry === undefined) continue;
    requireAuthority(isRecord(entry), `layer "${key}" must be an object`);
    requireAuthority(
      typeof entry.source === 'string' && VALID_SOURCES.has(entry.source),
      `layer "${key}" has invalid source`
    );
    if (entry.source === 'excluded') {
      requireAuthority(
        isNonEmptyString(entry.exclusionReason),
        `layer "${key}" requires a non-empty exclusionReason when excluded`
      );
    } else if (entry.exclusionReason !== undefined) {
      requireAuthority(
        typeof entry.exclusionReason === 'string',
        `layer "${key}" exclusionReason must be a string`
      );
    }
  }

  if (value.note !== undefined) {
    requireAuthority(typeof value.note === 'string', 'note must be a string');
  }
}

/**
 * Recommended per-layer split when Floor and Elevation workspaces coexist:
 * Elevation governs finish siding & exterior opening trim; Floor governs structural sheathing & WRB.
 */
export function buildSuggestedElevationImportAuthorityLayers(): Record<
  ExteriorEnvelopeAuthorityLayer,
  ExteriorEnvelopeLayerPolicy
> {
  return {
    cladding: { source: 'elevation' },
    sheathing: { source: 'floor' },
    wrb: { source: 'floor' },
    openingTrim: { source: 'elevation' },
  };
}

/**
 * Builds a complete Schema v3 authority policy using the recommended Floor/Elevation split.
 */
export function buildRecommendedAuthorityPolicy(
  note?: string
): ExteriorEnvelopeAuthorityPolicy {
  return {
    mode: 'explicit',
    layers: buildSuggestedElevationImportAuthorityLayers(),
    ...(note && note.trim() ? { note: note.trim() } : {}),
  };
}
