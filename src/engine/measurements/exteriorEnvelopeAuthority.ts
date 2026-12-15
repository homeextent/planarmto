import type { ProjectDocument, EstimatingWorkspace } from '../projectDocument';
import { workspaceFloorplan } from '../projectDocument';
import { getUnderlayCalibrationDisplay } from '../pdfScaleCalibration';
import {
  EXTERIOR_ENVELOPE_AUTHORITY_LAYERS,
  EXTERIOR_ENVELOPE_LAYER_LABELS,
  type ExteriorEnvelopeAuthorityLayer,
} from '../models/exteriorEnvelopeAuthority';
import { measureFloor } from './floor/measureFloor';
import type { FloorMaterialFamily, FloorMeasurementResult } from './floor/floorMeasurementTypes';
import {
  measureElevationWorkspace,
  type ElevationMeasurementLedger,
} from './elevationMeasurements';

export type AuthorityContributionState =
  | 'measured_valid'
  | 'unresolved_or_invalid'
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
  issues: AuthorityIssue[];
}

export interface ProjectExteriorEnvelopeLedger {
  hasFloorWorkspaces: boolean;
  hasElevationWorkspaces: boolean;
  elevationWorkspaceCount: number;
  unverifiedElevationWorkspaceIds: string[];
  layers: Record<ExteriorEnvelopeAuthorityLayer, ReconciledExteriorLayer>;
  /** Elevation-exclusive non-opening linear features (strictly excludes opening_trim). */
  elevationExclusiveLinear: {
    eligibility: AuthorityLayerEligibility;
    measuredSubtotal: number;
    authoritativeTotal: number | null;
    contributions: ReconciledExteriorContribution[];
    issues: AuthorityIssue[];
  };
  issues: AuthorityIssue[];
  hasBlockingConflicts: boolean;
  hasUnresolvedItems: boolean;
}

export interface PremeasuredExteriorWorkspaces {
  floorByWorkspaceId?: ReadonlyMap<string, FloorMeasurementResult>;
  elevationByWorkspaceId?: ReadonlyMap<string, ElevationMeasurementLedger>;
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

function isIntegratedWrbSheathingRow(
  code: string,
  specification: string,
  assemblyId?: string
): boolean {
  return (
    code.includes('integrated_wrb') ||
    (assemblyId?.includes('integrated_wrb') ?? false) ||
    specification.toLowerCase().includes('integrated wrb')
  );
}

function toContribution(
  raw: RawContribution,
  state: AuthorityContributionState,
  reason?: string
): ReconciledExteriorContribution {
  return {
    sourceFamily: raw.sourceFamily,
    workspaceId: raw.workspaceId,
    workspaceName: raw.workspaceName,
    elementId: raw.elementId,
    physicalId: raw.physicalId,
    assemblyId: raw.assemblyId,
    code: raw.code,
    specification: raw.specification,
    unit: raw.unit,
    state,
    ...(raw.quantity !== undefined ? { quantity: raw.quantity } : {}),
    ...(reason !== undefined ? { reason } : {}),
  };
}

function evaluateActiveContributions(
  activeRaw: readonly RawContribution[],
  layerKey: ExteriorEnvelopeAuthorityLayer | 'linear',
  fallbackLabel: string,
  blockedReason?: string
): {
  contributions: ReconciledExteriorContribution[];
  issues: AuthorityIssue[];
  measuredValidCount: number;
  measuredSubtotal: number;
  unresolvedCount: number;
} {
  const contributions: ReconciledExteriorContribution[] = [];
  const issues: AuthorityIssue[] = [];
  const seenIssueKeys = new Set<string>();
  let measuredValidCount = 0;
  let measuredSubtotal = 0;
  let unresolvedCount = 0;

  for (const raw of activeRaw) {
    if (blockedReason) {
      unresolvedCount++;
      contributions.push(toContribution(raw, 'unresolved_or_invalid', blockedReason));
      continue;
    }

    if (raw.status === 'measured') {
      measuredValidCount++;
      measuredSubtotal += raw.quantity ?? 0;
      contributions.push(toContribution(raw, 'measured_valid'));
      continue;
    }

    unresolvedCount++;
    const issueCode: AuthorityIssue['code'] =
      raw.status === 'scale_unverified'
        ? 'scale_unverified'
        : raw.status === 'conflict'
          ? 'specialist_conflict'
          : 'specialist_unresolved';
    const severity: AuthorityIssue['severity'] =
      raw.status === 'conflict' ? 'conflict' : 'unresolved';
    const msg = raw.reason || `Unresolved ${fallbackLabel} contribution in "${raw.workspaceName}".`;
    const dedupeKey = `${issueCode}::${raw.workspaceId}::${msg}`;
    if (!seenIssueKeys.has(dedupeKey)) {
      seenIssueKeys.add(dedupeKey);
      issues.push({
        severity,
        code: issueCode,
        layer: layerKey,
        workspaceId: raw.workspaceId,
        message: msg,
      });
    }
    contributions.push(toContribution(raw, 'unresolved_or_invalid', msg));
  }

  return { contributions, issues, measuredValidCount, measuredSubtotal, unresolvedCount };
}

/**
 * Pure Cross-Workspace Exterior Envelope Measurement Authority Reconciliation Engine.
 *
 * - Aggregates Floor and Exterior Elevation workspaces at full Float64 precision.
 * - Accepts optional pre-measured workspace maps so consolidated takeoff reporting
 *   never runs `measureFloor` or `measureElevationWorkspace` twice.
 * - Enforces single-source-per-layer routing (preventing double-counting), explicit exclusions,
 *   conservative integrated-WRB conflict detection, `UWS-PRJ-08` unverified-scale withholding,
 *   and strict separation of `openingTrim` vs. Elevation-exclusive linear features.
 */
export function reconcileProjectExteriorEnvelope(
  doc: ProjectDocument,
  premeasured?: PremeasuredExteriorWorkspaces
): ProjectExteriorEnvelopeLedger {
  const policy = doc.exteriorEnvelopeAuthority;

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

  // 1. Collect Floor exterior-envelope contributions (reusing pre-measured results when provided)
  for (const ws of floorWorkspaces) {
    const floorResult =
      premeasured?.floorByWorkspaceId?.get(ws.id) ??
      measureFloor(ws.id, workspaceFloorplan(doc, ws.id));

    for (const row of floorResult.rows) {
      if (row.status === 'measured' && row.informational) continue;
      for (const layer of EXTERIOR_ENVELOPE_AUTHORITY_LAYERS) {
        if (row.family !== FLOOR_FAMILY_BY_LAYER[layer]) continue;
        const unit = LAYER_UNIT[layer];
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

  // 2. Collect Exterior Elevation contributions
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

    const ledger =
      premeasured?.elevationByWorkspaceId?.get(ws.id) ??
      measureElevationWorkspace(
        ws.id,
        ws.elevationAssemblies ?? [],
        ws.elevationEntities ?? [],
        underlay
      );

    const scaleReason = scaleNeedsVerification
      ? `Elevation workspace "${ws.name}" sheet scale is unverified — verify with Tape Measure before relying on authoritative project totals.`
      : undefined;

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

    let wsHasAnyElevationContribution = false;
    for (const contrib of ledger.contributions) {
      let targetLayer: ExteriorEnvelopeAuthorityLayer | 'exclusive_linear' | null = null;
      if (contrib.code.startsWith('elevation.cladding.')) targetLayer = 'cladding';
      else if (contrib.code.startsWith('elevation.sheathing.')) targetLayer = 'sheathing';
      else if (contrib.code.startsWith('elevation.wrb.')) targetLayer = 'wrb';
      else if (contrib.code.startsWith('elevation.linear.opening_trim')) targetLayer = 'openingTrim';
      else if (contrib.code.startsWith('elevation.linear.')) targetLayer = 'exclusive_linear';

      if (!targetLayer) continue;
      wsHasAnyElevationContribution = true;

      const isLinear = targetLayer === 'openingTrim' || targetLayer === 'exclusive_linear';
      const unit: 'SF' | 'LF' = isLinear ? 'LF' : 'SF';
      const specification = isLinear
        ? (ledger.linearRows.find((r) => r.code === contrib.code)?.specification ?? contrib.basis)
        : (specByRegionLayer.get(`${contrib.elementId}::${targetLayer}`) ?? contrib.basis);

      let raw: RawContribution;
      if (contrib.status === 'measured') {
        if (targetLayer !== 'exclusive_linear') {
          elevationLocalSubtotal[targetLayer] += contrib.quantity;
        }
        raw = {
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
      } else {
        const isConflict =
          Boolean(
            conflictIssueByEntityLayer.get(`${contrib.elementId}::${isLinear ? 'linear' : targetLayer}`)
          ) || contrib.reason.toLowerCase().includes('overlap');
        raw = {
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
      }

      if (targetLayer === 'exclusive_linear') elevationExclusiveLinearRaw.push(raw);
      else elevationRawByLayer[targetLayer].push(raw);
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

  // 3. Resolve per-layer authority source & origin
  const policyInfoByLayer = {} as Record<
    ExteriorEnvelopeAuthorityLayer,
    {
      selectedSource: 'floor' | 'elevation' | 'excluded' | 'unresolved_conflict' | 'not_applicable';
      policyOrigin: AuthorityPolicyOrigin;
      exclusionReason?: string;
      hasRelevantFloor: boolean;
      hasRelevantElevation: boolean;
    }
  >;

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

  const hasIntegratedWrbSpecConflict =
    (sheathingSource === 'floor' || sheathingSource === 'elevation') &&
    (wrbSource === 'floor' || wrbSource === 'elevation') &&
    sheathingActiveRaw.some(
      (c) => c.isIntegratedWrbSheathing && (c.status === 'measured' || c.status === 'scale_unverified')
    ) &&
    wrbActiveRaw.some((c) => c.status === 'measured' || c.status === 'scale_unverified');

  const allIssues: AuthorityIssue[] = [];
  const reconciledLayers = {} as Record<ExteriorEnvelopeAuthorityLayer, ReconciledExteriorLayer>;

  // 5. Evaluate each exterior envelope layer
  for (const layer of EXTERIOR_ENVELOPE_AUTHORITY_LAYERS) {
    const info = policyInfoByLayer[layer];
    const label = EXTERIOR_ENVELOPE_LAYER_LABELS[layer];
    const unit = LAYER_UNIT[layer];
    const floorRaw = floorRawByLayer[layer];
    const elevRaw = elevationRawByLayer[layer];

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
        issues: [],
      };
      continue;
    }

    if (info.selectedSource === 'excluded') {
      const reason = info.exclusionReason || 'Explicitly excluded by project authority policy.';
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
        contributions: [...floorRaw, ...elevRaw].map((raw) =>
          toContribution(raw, 'superseded_or_excluded', reason)
        ),
        issues: [],
      };
      continue;
    }

    if (info.selectedSource === 'unresolved_conflict') {
      const msg = `Both Floor and Exterior Elevation workspaces emit ${label.toLowerCase()} contributions. Select one authoritative source to prevent double-counting.`;
      const conflictIssue: AuthorityIssue = {
        severity: 'conflict',
        code: 'dual_source_conflict',
        layer,
        message: msg,
      };
      allIssues.push(conflictIssue);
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
        contributions: [...floorRaw, ...elevRaw].map((raw) =>
          toContribution(raw, 'unresolved_or_invalid', msg)
        ),
        issues: [conflictIssue],
      };
      continue;
    }

    // Selected source is 'floor' or 'elevation'
    const isElevAuth = info.selectedSource === 'elevation';
    const activeRaw = isElevAuth ? elevRaw : floorRaw;
    const supersededRaw = isElevAuth ? floorRaw : elevRaw;
    const supersededReason = `Superseded in project totals by ${isElevAuth ? 'Elevation' : 'Floor'} authority.`;

    const layerIssues: AuthorityIssue[] = [];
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

    const evaluated = evaluateActiveContributions(
      activeRaw,
      layer,
      label.toLowerCase(),
      blockedByIntegratedWrb
        ? 'Held by project-level integrated-WRB construction-specification conflict.'
        : undefined
    );
    layerIssues.push(...evaluated.issues);

    if (activeRaw.length === 0 && supersededRaw.length > 0) {
      layerIssues.push({
        severity: 'unresolved',
        code: 'specialist_unresolved',
        layer,
        message: `${isElevAuth ? 'Elevation' : 'Floor'} is selected as authority for ${label.toLowerCase()}, but has no traced measurements yet.`,
      });
    }

    let eligibility: AuthorityLayerEligibility;
    if (blockedByIntegratedWrb) {
      eligibility = 'ineligible';
    } else if (activeRaw.length === 0) {
      eligibility = supersededRaw.length > 0 ? 'ineligible' : 'not_applicable';
    } else if (evaluated.measuredValidCount > 0 && evaluated.unresolvedCount === 0) {
      eligibility = 'eligible';
    } else if (evaluated.measuredValidCount > 0 && evaluated.unresolvedCount > 0) {
      eligibility = 'partially_unresolved';
    } else {
      eligibility = 'ineligible';
    }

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
      measuredSubtotal: evaluated.measuredSubtotal,
      authoritativeTotal: eligibility === 'eligible' ? evaluated.measuredSubtotal : null,
      contributions: [
        ...supersededRaw.map((raw) => toContribution(raw, 'superseded_or_excluded', supersededReason)),
        ...evaluated.contributions,
      ],
      issues: layerIssues,
    };
  }

  // 6. Elevation-exclusive non-opening linear features (strictly excludes opening_trim)
  const linEval = evaluateActiveContributions(
    elevationExclusiveLinearRaw,
    'linear',
    'Elevation linear feature'
  );
  let linearEligibility: AuthorityLayerEligibility;
  if (elevationExclusiveLinearRaw.length === 0) {
    linearEligibility = 'not_applicable';
  } else if (linEval.measuredValidCount > 0 && linEval.unresolvedCount === 0) {
    linearEligibility = 'eligible';
  } else if (linEval.measuredValidCount > 0 && linEval.unresolvedCount > 0) {
    linearEligibility = 'partially_unresolved';
  } else {
    linearEligibility = 'ineligible';
  }
  allIssues.push(...linEval.issues);

  // Deduplicate top-level issues while preserving order
  const dedupedIssues: AuthorityIssue[] = [];
  const seenTop = new Set<string>();
  for (const iss of allIssues) {
    const k = `${iss.code}::${iss.layer ?? ''}::${iss.workspaceId ?? ''}::${iss.message}`;
    if (seenTop.has(k)) continue;
    seenTop.add(k);
    dedupedIssues.push(iss);
  }
  for (const sIss of elevationWorkspaceScaleIssues) {
    if (!dedupedIssues.some((i) => i.code === 'scale_unverified' && i.workspaceId === sIss.workspaceId)) {
      dedupedIssues.push(sIss);
    }
  }

  return {
    hasFloorWorkspaces: floorWorkspaces.length > 0,
    hasElevationWorkspaces: elevationWorkspaces.length > 0,
    elevationWorkspaceCount: elevationWorkspaces.length,
    unverifiedElevationWorkspaceIds,
    layers: reconciledLayers,
    elevationExclusiveLinear: {
      eligibility: linearEligibility,
      measuredSubtotal: linEval.measuredSubtotal,
      authoritativeTotal: linearEligibility === 'eligible' ? linEval.measuredSubtotal : null,
      contributions: linEval.contributions,
      issues: linEval.issues,
    },
    issues: dedupedIssues,
    hasBlockingConflicts: dedupedIssues.some((i) => i.severity === 'conflict'),
    hasUnresolvedItems: dedupedIssues.some((i) => i.severity === 'unresolved'),
  };
}
