/**
 * EXT-AUTH-R1-A — Cross-Workspace Exterior Envelope Measurement Authority Policy Model.
 * Pure data contract, Schema v3 validation, non-binding PDF-import suggestions,
 * and Elevation coverage invalidation helper.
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

export type ElevationCoverageStatus = 'complete' | 'partial_unresolved';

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
   * Single project-level per-layer authority map (written via PDF import or Authority modal).
   * Applies uniformly across the project (both Floor & Elevation inspectors display the same policy).
   * Cleanly extensible in EXT-AUTH-R1-B with 'hybrid' + ID-backed allocations per layer.
   */
  layers: Partial<Record<ExteriorEnvelopeAuthorityLayer, ExteriorEnvelopeLayerPolicy>>;
  /**
   * Explicit contractor confirmation of Elevation exterior coverage completeness.
   * Defaults to 'partial_unresolved' — PDF import never auto-certifies 'complete'.
   * Automatically resets to 'partial_unresolved' when assigned Elevation workspaces/pages materially change.
   */
  elevationCoverage?: ElevationCoverageStatus;
  /** Optional contractor note. */
  note?: string;
}

const VALID_LAYERS = new Set<string>(EXTERIOR_ENVELOPE_AUTHORITY_LAYERS);
const VALID_SOURCES = new Set<string>(['floor', 'elevation', 'excluded']);
const VALID_COVERAGE = new Set<string>(['complete', 'partial_unresolved']);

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

  if (value.elevationCoverage !== undefined) {
    requireAuthority(
      typeof value.elevationCoverage === 'string' && VALID_COVERAGE.has(value.elevationCoverage),
      'invalid elevationCoverage status'
    );
  }
  if (value.note !== undefined) {
    requireAuthority(typeof value.note === 'string', 'note must be a string');
  }
}

/**
 * Non-binding initial per-layer suggestions presented during PDF import when both
 * Floor and Elevation workspaces coexist and no project policy exists yet.
 * Contractor retains full control before committing; `elevationCoverage` is never auto-certified.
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
 * Resets `elevationCoverage` from `'complete'` back to `'partial_unresolved'`
 * when the project's assigned Elevation workspaces or Elevation drawing pages
 * materially change (adding/removing an Elevation workspace or assigning/replacing
 * an Elevation drawing). Ordinary geometry/drafting edits never call this helper.
 */
export function invalidateElevationCoverageConfirmation(
  policy: ExteriorEnvelopeAuthorityPolicy | undefined
): ExteriorEnvelopeAuthorityPolicy | undefined {
  if (!policy || policy.elevationCoverage !== 'complete') {
    return policy;
  }
  return {
    ...policy,
    elevationCoverage: 'partial_unresolved',
  };
}
