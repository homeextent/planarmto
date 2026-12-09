import type { ProjectDocument, EstimatingWorkspace } from '../projectDocument';
import { workspaceFloorplan } from '../projectDocument';
import { getUnderlayCalibrationDisplay } from '../pdfScaleCalibration';
import {
  EXTERIOR_ENVELOPE_AUTHORITY_LAYERS,
  EXTERIOR_ENVELOPE_LAYER_LABELS,
  type ElevationCoverageStatus,
  type ExteriorEnvelopeAuthorityLayer,
} from '../models/exteriorEnvelopeAuthority';
import { measureFloor } from './floor/measureFloor';
import type { FloorMaterialFamily } from './floor/floorMeasurementTypes';
import { measureElevationWorkspace } from './elevationMeasurements';

export type AuthorityContributionState =
  | 'measured_valid'
  | 'unresolved_or_invalid'
  | 'informational_advisory'
  | 'superseded_or_excluded';

export type AuthorityPolicyOrigin = 'confirmed' | 'automatic' | 'unset';

export type AuthorityLayerEligibility =
  | 'eligible'
  | 'partially_unresolved'
  | 'ineligible'
  | 'excluded'
  | 'not_applicable';

export interface AuthorityIssue {
  severity: 'conflict' | 'unresolved' | 'advisory';
  code:
    | 'dual_source_conflict'
    | 'integrated_wrb_spec_conflict'
    | 'elevation_coverage_unconfirmed'
    | 'scale_unverified'
    | 'specialist_unresolved'
    | 'specialist_conflict';
  layer?: ExteriorEnvelopeAuthorityLayer | 'linear';
  workspaceId?: string;
  message: string;
}

export interface ReconciledExteriorContribution {
  sourceFamily: 'floor' | 'elevation';
  workspaceId: string;
  workspaceName: string;
  elementId: string;
  physicalId: string;
  assemblyId?: string;
  code: string;
  specification: string;
  unit: 'SF' | 'LF';
  state: AuthorityContributionState;
  quantity?: number;
  reason?: string;
}

export interface ReconciledExteriorGroupedRow {
  key: string;
  code: string;
  specification: string;
  unit: 'SF' | 'LF';
  sourceFamily: 'floor' | 'elevation';
  /** Full Float64 sum of all measured_valid contributions in this group. */
  measuredSubtotal: number;
  /** Populated ONLY when the parent layer/pathway is fully eligible; null otherwise. */
  authoritativeTotal: number | null;
  sourceWorkspaceIds: string[];
  contributionCount: number;
}

export interface ReconciledExteriorLayer {
  layer: ExteriorEnvelopeAuthorityLayer;
  label: string;
  unit: 'SF' | 'LF';
  selectedSource: 'floor' | 'elevation' | 'excluded' | 'unresolved_conflict' | 'not_applicable';
  policyOrigin: AuthorityPolicyOrigin;
  exclusionReason?: string;
  eligibility: AuthorityLayerEligibility;
  /** Local Floor family measured subtotal (for side-by-side comparison). */
  floorMeasuredSubtotal: number;
  /** Local Elevation family measured subtotal (for side-by-side comparison). */
  elevationMeasuredSubtotal: number;
  /** True when Floor emits any relevant contribution (measured, unresolved, or conflict). */
  hasRelevantFloor: boolean;
  /** True when Elevation emits any relevant contribution (measured, unresolved, scale_unverified, or conflict). */
  hasRelevantElevation: boolean;
  /** Full Float64 sum of all measured_valid contributions for the selected source. */
  measuredSubtotal: number;
  /** Populated ONLY when eligibility === 'eligible'; strictly null otherwise. */
  authoritativeTotal: number | null;
  contributions: ReconciledExteriorContribution[];
  groups: ReconciledExteriorGroupedRow[];
  issues: AuthorityIssue[];
}

export interface ProjectExteriorEnvelopeLedger {
  hasFloorWorkspaces: boolean;
  hasElevationWorkspaces: boolean;
  elevationCoverage: ElevationCoverageStatus;
  unverifiedElevationWorkspaceIds: string[];
  layers: Record<ExteriorEnvelopeAuthorityLayer, ReconciledExteriorLayer>;
  /** Elevation-exclusive non-opening linear features (strictly excludes opening_trim). */
  elevationExclusiveLinear: {
    eligibility: AuthorityLayerEligibility;
    measuredSubtotal: number;
    authoritativeTotal: number | null;
    contributions: ReconciledExteriorContribution[];
    groups: ReconciledExteriorGroupedRow[];
    issues: AuthorityIssue[];
  };
  issues: AuthorityIssue[];
  hasBlockingConflicts: boolean;
  hasUnresolvedItems: boolean;
}

interface RawContribution {
  sourceFamily: 'floor' | 'elevation';
  workspaceId: string;
  workspaceName: string;
  elementId: string;
  physicalId: string;
  assemblyId?: string;
  code: string;
  specification: string;
  unit: 'SF' | 'LF';
  status: 'measured' | 'unresolved' | 'conflict' | 'scale_unverified';
  quantity?: number;
  reason?: string;
  isIntegratedWrbSheathing?: boolean;
}

const FLOOR_FAMILY_BY_LAYER: Record<ExteriorEnvelopeAuthorityLayer, FloorMaterialFamily> = {
  cladding: '08_exterior_cladding',
  sheathing: '06_exterior_sheathing',
  wrb: '07_housewrap',
  openingTrim: '19_exterior_opening_trim',
};

const LAYER_UNIT: Record<ExteriorEnvelopeAuthorityLayer, 'SF' | 'LF'> = {
  cladding: 'SF',
  sheathing: 'SF',
  wrb: 'SF',
  openingTrim: 'LF',
};

function isIntegratedWrbSheathingRow(code: string, specification: string, assemblyId?: string): boolean {
  return (
    code.includes('integrated_wrb') ||
    (assemblyId?.includes('integrated_wrb') ?? false) ||
    specification.toLowerCase().includes('integrated wrb')
  );
}

function buildGroupedRows(
  contributions: readonly ReconciledExteriorContribution[],
  isLayerEligible: boolean
): ReconciledExteriorGroupedRow[] {
  const map = new Map<string, ReconciledExteriorGroupedRow>();
  for (const c of contributions) {
    if (c.state !== 'measured_valid' || typeof c.quantity !== 'number') continue;
    const key = `${c.sourceFamily}::${c.code}::${c.specification}::${c.unit}`;
    let row = map.get(key);
    if (!row) {
      row = {
        key,
        code: c.code,
        specification: c.specification,
        unit: c.unit,
        sourceFamily: c.sourceFamily,
        measuredSubtotal: 0,
        authoritativeTotal: null,
        sourceWorkspaceIds: [],
        contributionCount: 0,
      };
      map.set(key, row);
    }
    row.measuredSubtotal += c.quantity;
    row.contributionCount += 1;
    if (!row.sourceWorkspaceIds.includes(c.workspaceId)) {
      row.sourceWorkspaceIds.push(c.workspaceId);
    }
  }
  const rows = Array.from(map.values());
  for (const r of rows) {
    r.authoritativeTotal = isLayerEligible ? r.measuredSubtotal : null;
  }
  rows.sort((a, b) => a.specification.localeCompare(b.specification, undefined, { numeric: true }));
  return rows;
}

/**
 * Pure Cross-Workspace Exterior Envelope Measurement Authority Reconciliation Engine (EXT-AUTH-R1-A).
 *
 * - Aggregates all applicable Floor workspaces and all applicable Elevation workspaces at full Float64 precision.
 * - Preserves existing Floor (`measureFloor`) and Elevation (`measureElevationWorkspace`) specialist validity rules.
 * - Strictly separates Authority Policy (`Automatic` vs. `Confirmed`) from Measurement Eligibility
 *   (`Eligible`, `Partially Unresolved`, `Ineligible`, `Excluded`, `Not Applicable`).
 * - Exposes distinct `measuredSubtotal` (preserved whenever valid measurements exist) vs.
 *   `authoritativeTotal` (populated ONLY when `eligibility === 'eligible'`; `null` otherwise).
 * - Enforces scale-verification eligibility (`UWS-PRJ-08`), Elevation coverage confirmation,
 *   conservative project-level integrated-WRB specification conflict detection, and strict
 *   `openingTrim` vs. Elevation-exclusive linear feature routing.
 */
export function reconcileProjectExteriorEnvelope(
  doc: ProjectDocument
): ProjectExteriorEnvelopeLedger {
  const policy = doc.exteriorEnvelopeAuthority;
  const elevationCoverage: ElevationCoverageStatus =
    policy?.elevationCoverage ?? 'partial_unresolved';

  const floorWorkspaces: EstimatingWorkspace[] = [];
  const elevationWorkspaces: EstimatingWorkspace[] = [];
  for (const ws of doc.workspaces) {
    if (ws.type === 'floor') floorWorkspaces.push(ws);
    else if (ws.type === 'elevation') elevationWorkspaces.push(ws);
  }

  const floorRawByLayer: Record<ExteriorEnvelopeAuthorityLayer, RawContribution[]> = {
    cladding: [],
    sheathing: [],
    wrb: [],
    openingTrim: [],
  };
  const elevationRawByLayer: Record<ExteriorEnvelopeAuthorityLayer, RawContribution[]> = {
    cladding: [],
    sheathing: [],
    wrb: [],
    openingTrim: [],
  };
  const elevationExclusiveLinearRaw: RawContribution[] = [];

  const floorLocalSubtotal: Record<ExteriorEnvelopeAuthorityLayer, number> = {
    cladding: 0,
    sheathing: 0,
    wrb: 0,
    openingTrim: 0,
  };
  const elevationLocalSubtotal: Record<ExteriorEnvelopeAuthorityLayer, number> = {
    cladding: 0,
    sheathing: 0,
    wrb: 0,
    openingTrim: 0,
  };

  // 1. Collect all relevant Floor contributions across all Floor workspaces
  for (const ws of floorWorkspaces) {
    const floorState = workspaceFloorplan(doc, ws.id);
    const floorResult = measureFloor(ws.id, floorState);

    for (const row of floorResult.rows) {
      if (row.status === 'measured' && row.informational) continue;
      for (const layer of EXTERIOR_ENVELOPE_AUTHORITY_LAYERS) {
        if (row.family !== FLOOR_FAMILY_BY_LAYER[layer]) continue;
        const unit: 'SF' | 'LF' = LAYER_UNIT[layer];
        if (row.status === 'measured') {
          floorLocalSubtotal[layer] += row.quantity;
          floorRawByLayer[layer].push({
            sourceFamily: 'floor',
            workspaceId: ws.id,
            workspaceName: ws.name,
            elementId: row.elementId,
            physicalId: row.physicalId,
            assemblyId: row.assemblyId,
            code: row.code,
            specification: row.specification,
            unit,
            status: 'measured',
            quantity: row.quantity,
            isIntegratedWrbSheathing:
              layer === 'sheathing' &&
              isIntegratedWrbSheathingRow(row.code, row.specification, row.assemblyId),
          });
        } else {
          floorRawByLayer[layer].push({
            sourceFamily: 'floor',
            workspaceId: ws.id,
            workspaceName: ws.name,
            elementId: row.elementId,
            physicalId: row.physicalId,
            assemblyId: row.assemblyId,
            code: row.code,
            specification: row.specification,
            unit,
            status: 'unresolved',
            reason: row.reason,
          });
        }
      }
    }
  }

  // 2. Collect all relevant Elevation contributions across all Elevation workspaces
  const unverifiedElevationWorkspaceIds: string[] = [];
  const elevationWorkspaceScaleIssues: AuthorityIssue[] = [];

  for (const ws of elevationWorkspaces) {
    const underlay = ws.geometry.underlay;
    const scaleNeedsVerification = Boolean(
      underlay && getUnderlayCalibrationDisplay(underlay).needsVerification
    );
    if (scaleNeedsVerification) {
      unverifiedElevationWorkspaceIds.push(ws.id);
    }

    const ledger = measureElevationWorkspace(
      ws.id,
      ws.elevationAssemblies ?? [],
      ws.elevationEntities ?? [],
      underlay
    );

    const scaleReason = scaleNeedsVerification
      ? `Elevation workspace "${ws.name}" sheet scale is unverified — verify with Tape Measure before relying on authoritative project totals.`
      : undefined;

    let wsHasAnyElevationContribution = false;

    // 2a. Area layers: cladding, sheathing, wrb (from authoritative per-region breakdown & contributions)
    const specByRegionLayer = new Map<string, string>();
    for (const reg of ledger.regions) {
      for (const layer of ['cladding', 'sheathing', 'wrb'] as const) {
        const st = reg.layerStatuses[layer];
        if (st.status === 'measured') {
          specByRegionLayer.set(`${reg.regionId}::${layer}`, st.specification);
        }
      }
    }

    const conflictIssueByEntityLayer = new Map<string, string>();
    for (const iss of ledger.issues) {
      if (iss.severity === 'conflict' && iss.layer) {
        conflictIssueByEntityLayer.set(`${iss.entityId}::${iss.layer}`, iss.message);
      }
    }

    for (const contrib of ledger.contributions) {
      let targetLayer: ExteriorEnvelopeAuthorityLayer | 'exclusive_linear' | null = null;
      if (contrib.code.startsWith('elevation.cladding.')) targetLayer = 'cladding';
      else if (contrib.code.startsWith('elevation.sheathing.')) targetLayer = 'sheathing';
      else if (contrib.code.startsWith('elevation.wrb.')) targetLayer = 'wrb';
      else if (contrib.code.startsWith('elevation.linear.opening_trim')) targetLayer = 'openingTrim';
      else if (contrib.code.startsWith('elevation.linear.')) targetLayer = 'exclusive_linear';

      if (!targetLayer) continue;
      wsHasAnyElevationContribution = true;

      const unit: 'SF' | 'LF' =
        targetLayer === 'openingTrim' || targetLayer === 'exclusive_linear' ? 'LF' : 'SF';

      let specification = contrib.basis;
      if (targetLayer === 'cladding' || targetLayer === 'sheathing' || targetLayer === 'wrb') {
        specification =
          specByRegionLayer.get(`${contrib.elementId}::${targetLayer}`) ?? contrib.basis;
      } else {
        // Match linear specification from ledger.linearRows when measured
        const matchingRow = ledger.linearRows.find((r) => r.code === contrib.code);
        if (matchingRow) specification = matchingRow.specification;
      }

      if (contrib.status === 'measured') {
        if (targetLayer !== 'exclusive_linear') {
          elevationLocalSubtotal[targetLayer] += contrib.quantity;
        }
        const raw: RawContribution = {
          sourceFamily: 'elevation',
          workspaceId: ws.id,
          workspaceName: ws.name,
          elementId: contrib.elementId,
          physicalId: contrib.physicalId,
          assemblyId: contrib.assemblyId,
          code: contrib.code,
          specification,
          unit,
          status: scaleNeedsVerification ? 'scale_unverified' : 'measured',
          quantity: contrib.quantity,
          ...(scaleReason ? { reason: scaleReason } : {}),
          isIntegratedWrbSheathing:
            targetLayer === 'sheathing' &&
            isIntegratedWrbSheathingRow(contrib.code, specification, contrib.assemblyId),
        };
        if (targetLayer === 'exclusive_linear') {
          elevationExclusiveLinearRaw.push(raw);
        } else {
          elevationRawByLayer[targetLayer].push(raw);
        }
      } else {
        const isConflict =
          Boolean(
            conflictIssueByEntityLayer.get(
              `${contrib.elementId}::${targetLayer === 'openingTrim' || targetLayer === 'exclusive_linear' ? 'linear' : targetLayer}`
            )
          ) || contrib.reason.toLowerCase().includes('overlap');
        const raw: RawContribution = {
          sourceFamily: 'elevation',
          workspaceId: ws.id,
          workspaceName: ws.name,
          elementId: contrib.elementId,
          physicalId: contrib.physicalId,
          assemblyId: contrib.assemblyId,
          code: contrib.code,
          specification,
          unit,
          status: isConflict ? 'conflict' : 'unresolved',
          reason: contrib.reason,
        };
        if (targetLayer === 'exclusive_linear') {
          elevationExclusiveLinearRaw.push(raw);
        } else {
          elevationRawByLayer[targetLayer].push(raw);
        }
      }
    }

    if (scaleNeedsVerification && wsHasAnyElevationContribution && scaleReason) {
      elevationWorkspaceScaleIssues.push({
        severity: 'unresolved',
        code: 'scale_unverified',
        workspaceId: ws.id,
        message: scaleReason,
      });
    }
  }

  // 3. First pass: resolve per-layer policy source & origin (Automatic vs. Confirmed vs. Unset)
  interface ResolvedPolicyInfo {
    selectedSource: 'floor' | 'elevation' | 'excluded' | 'unresolved_conflict' | 'not_applicable';
    policyOrigin: AuthorityPolicyOrigin;
    exclusionReason?: string;
    hasRelevantFloor: boolean;
    hasRelevantElevation: boolean;
  }

  const policyInfoByLayer = {} as Record<ExteriorEnvelopeAuthorityLayer, ResolvedPolicyInfo>;

  for (const layer of EXTERIOR_ENVELOPE_AUTHORITY_LAYERS) {
    const hasRelevantFloor = floorRawByLayer[layer].length > 0;
    const hasRelevantElevation = elevationRawByLayer[layer].length > 0;
    const saved = policy?.layers?.[layer];

    if (saved) {
      policyInfoByLayer[layer] = {
        selectedSource: saved.source,
        policyOrigin: 'confirmed',
        ...(saved.source === 'excluded' && saved.exclusionReason
          ? { exclusionReason: saved.exclusionReason }
          : {}),
        hasRelevantFloor,
        hasRelevantElevation,
      };
    } else if (hasRelevantFloor && hasRelevantElevation) {
      policyInfoByLayer[layer] = {
        selectedSource: 'unresolved_conflict',
        policyOrigin: 'unset',
        hasRelevantFloor,
        hasRelevantElevation,
      };
    } else if (hasRelevantFloor) {
      policyInfoByLayer[layer] = {
        selectedSource: 'floor',
        policyOrigin: 'automatic',
        hasRelevantFloor,
        hasRelevantElevation,
      };
    } else if (hasRelevantElevation) {
      policyInfoByLayer[layer] = {
        selectedSource: 'elevation',
        policyOrigin: 'automatic',
        hasRelevantFloor,
        hasRelevantElevation,
      };
    } else {
      policyInfoByLayer[layer] = {
        selectedSource: 'not_applicable',
        policyOrigin: 'unset',
        hasRelevantFloor,
        hasRelevantElevation,
      };
    }
  }

  // 4. Conservative project-level integrated-WRB construction-specification conflict check
  const sheathingSource = policyInfoByLayer.sheathing.selectedSource;
  const wrbSource = policyInfoByLayer.wrb.selectedSource;

  const sheathingActiveRaw =
    sheathingSource === 'floor'
      ? floorRawByLayer.sheathing
      : sheathingSource === 'elevation'
      ? elevationRawByLayer.sheathing
      : [];
  const wrbActiveRaw =
    wrbSource === 'floor'
      ? floorRawByLayer.wrb
      : wrbSource === 'elevation'
      ? elevationRawByLayer.wrb
      : [];

  const authoritativeSheathingHasIntegratedWrb = sheathingActiveRaw.some(
    (c) => c.isIntegratedWrbSheathing && (c.status === 'measured' || c.status === 'scale_unverified')
  );
  const authoritativeWrbHasSeparateHousewrap = wrbActiveRaw.some(
    (c) => c.status === 'measured' || c.status === 'scale_unverified'
  );
  const hasIntegratedWrbSpecConflict =
    (sheathingSource === 'floor' || sheathingSource === 'elevation') &&
    (wrbSource === 'floor' || wrbSource === 'elevation') &&
    authoritativeSheathingHasIntegratedWrb &&
    authoritativeWrbHasSeparateHousewrap;

  const allIssues: AuthorityIssue[] = [];
  const reconciledLayers = {} as Record<ExteriorEnvelopeAuthorityLayer, ReconciledExteriorLayer>;

  // 5. Evaluate contribution-level states, eligibility, measuredSubtotal & authoritativeTotal per layer
  for (const layer of EXTERIOR_ENVELOPE_AUTHORITY_LAYERS) {
    const info = policyInfoByLayer[layer];
    const label = EXTERIOR_ENVELOPE_LAYER_LABELS[layer];
    const unit = LAYER_UNIT[layer];
    const floorRaw = floorRawByLayer[layer];
    const elevRaw = elevationRawByLayer[layer];
    const layerIssues: AuthorityIssue[] = [];
    const contributions: ReconciledExteriorContribution[] = [];

    if (info.selectedSource === 'not_applicable') {
      reconciledLayers[layer] = {
        layer,
        label,
        unit,
        selectedSource: 'not_applicable',
        policyOrigin: 'unset',
        eligibility: 'not_applicable',
        floorMeasuredSubtotal: floorLocalSubtotal[layer],
        elevationMeasuredSubtotal: elevationLocalSubtotal[layer],
        hasRelevantFloor: false,
        hasRelevantElevation: false,
        measuredSubtotal: 0,
        authoritativeTotal: null,
        contributions: [],
        groups: [],
        issues: [],
      };
      continue;
    }

    if (info.selectedSource === 'excluded') {
      const reason = info.exclusionReason || 'Explicitly excluded by project authority policy.';
      for (const raw of [...floorRaw, ...elevRaw]) {
        contributions.push({
          sourceFamily: raw.sourceFamily,
          workspaceId: raw.workspaceId,
          workspaceName: raw.workspaceName,
          elementId: raw.elementId,
          physicalId: raw.physicalId,
          assemblyId: raw.assemblyId,
          code: raw.code,
          specification: raw.specification,
          unit: raw.unit,
          state: 'superseded_or_excluded',
          ...(raw.quantity !== undefined ? { quantity: raw.quantity } : {}),
          reason,
        });
      }
      reconciledLayers[layer] = {
        layer,
        label,
        unit,
        selectedSource: 'excluded',
        policyOrigin: info.policyOrigin,
        exclusionReason: info.exclusionReason,
        eligibility: 'excluded',
        floorMeasuredSubtotal: floorLocalSubtotal[layer],
        elevationMeasuredSubtotal: elevationLocalSubtotal[layer],
        hasRelevantFloor: info.hasRelevantFloor,
        hasRelevantElevation: info.hasRelevantElevation,
        measuredSubtotal: 0,
        authoritativeTotal: null,
        contributions,
        groups: [],
        issues: [],
      };
      continue;
    }

    if (info.selectedSource === 'unresolved_conflict') {
      const msg = `Both Floor and Exterior Elevation workspaces emit ${label.toLowerCase()} contributions. Select one authoritative source to prevent double-counting.`;
      layerIssues.push({
        severity: 'conflict',
        code: 'dual_source_conflict',
        layer,
        message: msg,
      });
      for (const raw of [...floorRaw, ...elevRaw]) {
        contributions.push({
          sourceFamily: raw.sourceFamily,
          workspaceId: raw.workspaceId,
          workspaceName: raw.workspaceName,
          elementId: raw.elementId,
          physicalId: raw.physicalId,
          assemblyId: raw.assemblyId,
          code: raw.code,
          specification: raw.specification,
          unit: raw.unit,
          state: 'unresolved_or_invalid',
          ...(raw.quantity !== undefined ? { quantity: raw.quantity } : {}),
          reason: msg,
        });
      }
      allIssues.push(...layerIssues);
      reconciledLayers[layer] = {
        layer,
        label,
        unit,
        selectedSource: 'unresolved_conflict',
        policyOrigin: 'unset',
        eligibility: 'ineligible',
        floorMeasuredSubtotal: floorLocalSubtotal[layer],
        elevationMeasuredSubtotal: elevationLocalSubtotal[layer],
        hasRelevantFloor: info.hasRelevantFloor,
        hasRelevantElevation: info.hasRelevantElevation,
        measuredSubtotal: 0,
        authoritativeTotal: null,
        contributions,
        groups: [],
        issues: layerIssues,
      };
      continue;
    }

    // Selected source is 'floor' or 'elevation'
    const isElevAuth = info.selectedSource === 'elevation';
    const activeRaw = isElevAuth ? elevRaw : floorRaw;
    const supersededRaw = isElevAuth ? floorRaw : elevRaw;
    const supersededLabel = isElevAuth ? 'Elevation' : 'Floor';

    // Record superseded workspace family contributions for transparent provenance
    for (const raw of supersededRaw) {
      contributions.push({
        sourceFamily: raw.sourceFamily,
        workspaceId: raw.workspaceId,
        workspaceName: raw.workspaceName,
        elementId: raw.elementId,
        physicalId: raw.physicalId,
        assemblyId: raw.assemblyId,
        code: raw.code,
        specification: raw.specification,
        unit: raw.unit,
        state: 'superseded_or_excluded',
        ...(raw.quantity !== undefined ? { quantity: raw.quantity } : {}),
        reason: `Superseded in project totals by ${supersededLabel} authority.`,
      });
    }

    // Check conservative project-level integrated-WRB specification conflict on WRB layer
    const blockedByIntegratedWrb = layer === 'wrb' && hasIntegratedWrbSpecConflict;
    if (blockedByIntegratedWrb) {
      const sheathingLabel = sheathingSource === 'floor' ? 'Floor' : 'Elevation';
      const wrbLabel = wrbSource === 'floor' ? 'Floor' : 'Elevation';
      layerIssues.push({
        severity: 'conflict',
        code: 'integrated_wrb_spec_conflict',
        layer: 'wrb',
        message: `Project-level construction-specification conflict: ${sheathingLabel} sheathing includes Integrated WRB while ${wrbLabel} WRB contributes separate housewrap. Align specifications or exclude WRB before relying on project totals.`,
      });
    }

    // Check Elevation coverage completeness gate
    const coverageUnconfirmed = isElevAuth && elevationCoverage !== 'complete';
    if (coverageUnconfirmed) {
      layerIssues.push({
        severity: 'unresolved',
        code: 'elevation_coverage_unconfirmed',
        layer,
        message: `Elevation coverage for ${label.toLowerCase()} is not yet confirmed complete. Confirm Complete Exterior Coverage once all applicable elevations are traced.`,
      });
    }

    let measuredValidCount = 0;
    let measuredSubtotal = 0;
    let unresolvedCount = 0;
    const seenIssueKeys = new Set<string>();

    for (const raw of activeRaw) {
      if (blockedByIntegratedWrb) {
        unresolvedCount++;
        contributions.push({
          sourceFamily: raw.sourceFamily,
          workspaceId: raw.workspaceId,
          workspaceName: raw.workspaceName,
          elementId: raw.elementId,
          physicalId: raw.physicalId,
          assemblyId: raw.assemblyId,
          code: raw.code,
          specification: raw.specification,
          unit: raw.unit,
          state: 'unresolved_or_invalid',
          ...(raw.quantity !== undefined ? { quantity: raw.quantity } : {}),
          reason: 'Held by project-level integrated-WRB construction-specification conflict.',
        });
        continue;
      }

      if (raw.status === 'measured') {
        measuredValidCount++;
        measuredSubtotal += raw.quantity ?? 0;
        contributions.push({
          sourceFamily: raw.sourceFamily,
          workspaceId: raw.workspaceId,
          workspaceName: raw.workspaceName,
          elementId: raw.elementId,
          physicalId: raw.physicalId,
          assemblyId: raw.assemblyId,
          code: raw.code,
          specification: raw.specification,
          unit: raw.unit,
          state: 'measured_valid',
          quantity: raw.quantity,
        });
      } else {
        unresolvedCount++;
        const issueCode: AuthorityIssue['code'] =
          raw.status === 'scale_unverified'
            ? 'scale_unverified'
            : raw.status === 'conflict'
            ? 'specialist_conflict'
            : 'specialist_unresolved';
        const severity: AuthorityIssue['severity'] =
          raw.status === 'conflict' ? 'conflict' : 'unresolved';
        const msg = raw.reason || `Unresolved ${label.toLowerCase()} contribution in "${raw.workspaceName}".`;
        const dedupeKey = `${issueCode}::${raw.workspaceId}::${msg}`;
        if (!seenIssueKeys.has(dedupeKey)) {
          seenIssueKeys.add(dedupeKey);
          layerIssues.push({
            severity,
            code: issueCode,
            layer,
            workspaceId: raw.workspaceId,
            message: msg,
          });
        }
        contributions.push({
          sourceFamily: raw.sourceFamily,
          workspaceId: raw.workspaceId,
          workspaceName: raw.workspaceName,
          elementId: raw.elementId,
          physicalId: raw.physicalId,
          assemblyId: raw.assemblyId,
          code: raw.code,
          specification: raw.specification,
          unit: raw.unit,
          state: 'unresolved_or_invalid',
          ...(raw.quantity !== undefined ? { quantity: raw.quantity } : {}),
          reason: msg,
        });
      }
    }

    // If the confirmed source has zero contributions while the superseded source has quantities,
    // surface an explicit unresolved notice so missing geometry is never mistaken for zero.
    if (activeRaw.length === 0 && supersededRaw.length > 0) {
      layerIssues.push({
        severity: 'unresolved',
        code: 'specialist_unresolved',
        layer,
        message: `${isElevAuth ? 'Elevation' : 'Floor'} is selected as authority for ${label.toLowerCase()}, but has no traced measurements yet.`,
      });
    }

    let eligibility: AuthorityLayerEligibility;
    if (blockedByIntegratedWrb || coverageUnconfirmed) {
      eligibility = 'ineligible';
    } else if (activeRaw.length === 0) {
      eligibility = supersededRaw.length > 0 ? 'ineligible' : 'not_applicable';
    } else if (measuredValidCount > 0 && unresolvedCount === 0) {
      eligibility = 'eligible';
    } else if (measuredValidCount > 0 && unresolvedCount > 0) {
      eligibility = 'partially_unresolved';
    } else {
      eligibility = 'ineligible';
    }

    const isEligible = eligibility === 'eligible';
    const groups = buildGroupedRows(contributions, isEligible);
    const authoritativeTotal = isEligible ? measuredSubtotal : null;

    allIssues.push(...layerIssues);
    reconciledLayers[layer] = {
      layer,
      label,
      unit,
      selectedSource: info.selectedSource,
      policyOrigin: info.policyOrigin,
      eligibility,
      floorMeasuredSubtotal: floorLocalSubtotal[layer],
      elevationMeasuredSubtotal: elevationLocalSubtotal[layer],
      hasRelevantFloor: info.hasRelevantFloor,
      hasRelevantElevation: info.hasRelevantElevation,
      measuredSubtotal,
      authoritativeTotal,
      contributions,
      groups,
      issues: layerIssues,
    };
  }

  // 6. Elevation-exclusive non-opening linear features (strictly excludes opening_trim)
  const linearIssues: AuthorityIssue[] = [];
  const linearContributions: ReconciledExteriorContribution[] = [];
  let linMeasuredCount = 0;
  let linMeasuredSubtotal = 0;
  let linUnresolvedCount = 0;
  const seenLinIssues = new Set<string>();

  for (const raw of elevationExclusiveLinearRaw) {
    if (raw.status === 'measured') {
      linMeasuredCount++;
      linMeasuredSubtotal += raw.quantity ?? 0;
      linearContributions.push({
        sourceFamily: 'elevation',
        workspaceId: raw.workspaceId,
        workspaceName: raw.workspaceName,
        elementId: raw.elementId,
        physicalId: raw.physicalId,
        assemblyId: raw.assemblyId,
        code: raw.code,
        specification: raw.specification,
        unit: 'LF',
        state: 'measured_valid',
        quantity: raw.quantity,
      });
    } else {
      linUnresolvedCount++;
      const issueCode: AuthorityIssue['code'] =
        raw.status === 'scale_unverified'
          ? 'scale_unverified'
          : raw.status === 'conflict'
          ? 'specialist_conflict'
          : 'specialist_unresolved';
      const severity: AuthorityIssue['severity'] =
        raw.status === 'conflict' ? 'conflict' : 'unresolved';
      const msg = raw.reason || `Unresolved Elevation linear feature in "${raw.workspaceName}".`;
      const dedupeKey = `${issueCode}::${raw.workspaceId}::${msg}`;
      if (!seenLinIssues.has(dedupeKey)) {
        seenLinIssues.add(dedupeKey);
        linearIssues.push({
          severity,
          code: issueCode,
          layer: 'linear',
          workspaceId: raw.workspaceId,
          message: msg,
        });
      }
      linearContributions.push({
        sourceFamily: 'elevation',
        workspaceId: raw.workspaceId,
        workspaceName: raw.workspaceName,
        elementId: raw.elementId,
        physicalId: raw.physicalId,
        assemblyId: raw.assemblyId,
        code: raw.code,
        specification: raw.specification,
        unit: 'LF',
        state: 'unresolved_or_invalid',
        ...(raw.quantity !== undefined ? { quantity: raw.quantity } : {}),
        reason: msg,
      });
    }
  }

  let linearEligibility: AuthorityLayerEligibility;
  if (elevationExclusiveLinearRaw.length === 0) {
    linearEligibility = 'not_applicable';
  } else if (linMeasuredCount > 0 && linUnresolvedCount === 0) {
    linearEligibility = 'eligible';
  } else if (linMeasuredCount > 0 && linUnresolvedCount > 0) {
    linearEligibility = 'partially_unresolved';
  } else {
    linearEligibility = 'ineligible';
  }

  const linearGroups = buildGroupedRows(linearContributions, linearEligibility === 'eligible');
  const linearAuthoritativeTotal = linearEligibility === 'eligible' ? linMeasuredSubtotal : null;
  allIssues.push(...linearIssues);

  // Deduplicate top-level issues while preserving order
  const dedupedIssues: AuthorityIssue[] = [];
  const seenTop = new Set<string>();
  for (const iss of allIssues) {
    const k = `${iss.code}::${iss.layer ?? ''}::${iss.workspaceId ?? ''}::${iss.message}`;
    if (seenTop.has(k)) continue;
    seenTop.add(k);
    dedupedIssues.push(iss);
  }
  // Keep workspace-level scale advisories visible if not already represented by a layer issue
  for (const sIss of elevationWorkspaceScaleIssues) {
    const alreadyPresent = dedupedIssues.some(
      (i) => i.code === 'scale_unverified' && i.workspaceId === sIss.workspaceId
    );
    if (!alreadyPresent) dedupedIssues.push(sIss);
  }

  const hasBlockingConflicts = dedupedIssues.some((i) => i.severity === 'conflict');
  const hasUnresolvedItems = dedupedIssues.some((i) => i.severity === 'unresolved');

  return {
    hasFloorWorkspaces: floorWorkspaces.length > 0,
    hasElevationWorkspaces: elevationWorkspaces.length > 0,
    elevationCoverage,
    unverifiedElevationWorkspaceIds,
    layers: reconciledLayers,
    elevationExclusiveLinear: {
      eligibility: linearEligibility,
      measuredSubtotal: linMeasuredSubtotal,
      authoritativeTotal: linearAuthoritativeTotal,
      contributions: linearContributions,
      groups: linearGroups,
      issues: linearIssues,
    },
    issues: dedupedIssues,
    hasBlockingConflicts,
    hasUnresolvedItems,
  };
}
