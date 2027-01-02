/**
 * C.2A — Consolidated Project Material Takeoff Engine.
 *
 * Pure read-only aggregator over existing specialist measurement workspaces:
 * - Floor (C.1E + RIM-ENV-R1 + GABLE-ENV-R1 via measureFloor)
 * - Exterior Elevation (ELEV-R1-A/B/C via EXT-AUTH-R1-A reconcileProjectExteriorEnvelope)
 * - Roof (C.1S-B1 via measureRoof)
 * - Foundation (R5.12 via measureFoundation + groupFoundationTakeoff)
 * - Site & General Sourced Manual Quantities (ProjectDocument.takeoffReporting.manualItems)
 *
 * Non-negotiable guarantees:
 * 1. Never modifies specialist measurement math or mutates ProjectDocument.
 * 2. Always executes EXT-AUTH-R1-A reconciliation project-wide BEFORE workspace filtering,
 *    preventing a filtered workspace from reclaiming exterior-envelope quantities assigned elsewhere.
 * 3. Preserves full Float64 precision internally; applies downstream-once purchasing conversion
 *    strictly to eligible authoritative rows (withheld rows never enter purchasing conversion).
 * 4. Tracks completeness independently at Project, Trade Package, Material Line, and Workspace levels.
 */

import type { EstimatingWorkspace, ProjectDocument, ScopeKind, WorkspaceType } from '../projectDocument';
import { workspaceFloorplan } from '../projectDocument';
import { getUnderlayCalibrationDisplay } from '../pdfScaleCalibration';
import { measureFloor } from '../measurements/floor/measureFloor';
import type { FloorMaterialFamily } from '../measurements/floor/floorMeasurementTypes';
import { measureRoof } from '../measurements/roofMeasurements';
import { measureFoundation } from '../measurements/foundationMeasurements';
import { describeFoundationTakeoff, groupFoundationTakeoff } from '../measurements/foundationTakeoff';
import { measureSite } from '../measurements/site/siteMeasurements';
import {
  formatSiteFencePurchasingAttributes,
  groupSiteTakeoff,
  type SiteServiceOriginBadge,
} from '../measurements/site/siteTakeoff';
import { siteEntityLabel } from '../measurements/site/siteController';
import type {
  FoundationEntity,
  QuantityUnit,
  RoofEntity,
  ScopeAssignment,
  SiteEntity,
} from '../measurements/measurementTypes';
import {
  reconcileProjectExteriorEnvelope,
  type ProjectExteriorEnvelopeLedger,
} from '../measurements/exteriorEnvelopeAuthority';
import {
  EXTERIOR_ENVELOPE_AUTHORITY_LAYERS,
  type ExteriorEnvelopeAuthorityLayer,
} from '../models/exteriorEnvelopeAuthority';
import {
  TAKEOFF_TRADE_PACKAGE_IDS,
  TAKEOFF_TRADE_PACKAGE_LABELS,
  type ProjectTakeoffManualItem,
  type TakeoffTradePackageId,
} from '../models/takeoffReporting';
import {
  buildMaterialVariantKey,
  resolveMaterialCatalogueDefinition,
  type PurchasingConversionKind,
  type WasteConversionPolicy,
} from './materialCatalogue';
import {
  computeRowPurchasingConversion,
  resolveStockPresets,
  type PurchasingConversionConfidence,
  type WasteResolutionSource,
} from './purchasingConversions';

export type TakeoffScopeMode = 'project' | 'workspace' | 'selected';

export interface TakeoffFilterOptions {
  scopeMode?: TakeoffScopeMode;
  /** Used when scopeMode === 'workspace' (single) or 'selected' (subset). */
  workspaceIds?: string[];
  /** Optional trade-package filter (omit or empty = all trades). */
  tradePackageIds?: TakeoffTradePackageId[];
}

export interface TakeoffSourceProvenance {
  workspaceId: string;
  workspaceName: string;
  workspaceType: WorkspaceType | 'manual';
  specialistCode: string;
  elementCount: number;
  sourceReference?: string;
}

export type TakeoffRowStatus =
  | 'authoritative'
  | 'withheld_unverified_scale'
  | 'withheld_unresolved'
  | 'withheld_conflict'
  | 'manual_sourced';

export interface ConsolidatedTakeoffRow {
  /** Canonical composite variant key shared across C.2A and C.2B. */
  materialVariantKey: string;
  /** Canonical material family key. */
  catalogueKey: string;
  tradePackageId: TakeoffTradePackageId;
  tradePackageLabel: string;
  origin: 'specialist_measured' | 'manual_sourced';
  isMapped: boolean;
  specification: string;
  purchasingAttributes: string;
  /** Optional non-key badge for shared utility trench service runs. */
  serviceOriginBadge?: SiteServiceOriginBadge;
  constructionUse: string;
  /** Stage 1: Measurement unit from specialist engine or manual entry. */
  measurementUnit: QuantityUnit;
  /** Full Float64 sum of valid measured contributions (always preserved for visibility). */
  measuredSubtotal: number;
  /** Populated ONLY when row is eligible/authoritative or manual_sourced; strictly null when withheld. */
  authoritativeQuantity: number | null;
  status: TakeoffRowStatus;
  withheldReason?: string;
  /** Explicit waste & conversion policy. */
  wasteConversionPolicy: WasteConversionPolicy;
  suggestedWastePercent: number;
  /** Stage 2: Effective waste % applied (null when withheld). */
  wastePercent: number | null;
  wasteSource: WasteResolutionSource;
  overrideOnPreCountedWarning: boolean;
  /** Stage 3: Full Float64 adjusted quantity (null when withheld). */
  adjustedQuantity: number | null;
  /** Explicit pricing contract for C.2B. */
  pricingBasisUnit: QuantityUnit;
  pricingQuantity: number | null;
  /** Stage 4: Final discrete/rounded purchase quantity (null when withheld). */
  finalPurchaseQuantity: number | null;
  finalPurchaseUnit: string | null;
  secondaryPurchaseNote?: string;
  conversionConfidence: PurchasingConversionConfidence;
  conversionFormula: string | null;
  /** Full traceability back to contributing workspaces, specialist codes, and manual references. */
  sourceProvenance: TakeoffSourceProvenance[];
  manualItemId?: string;
  manualNote?: string;
}

export interface TakeoffInformationalRow {
  key: string;
  tradePackageId: TakeoffTradePackageId;
  tradePackageLabel: string;
  specification: string;
  constructionUse: string;
  unit: QuantityUnit;
  quantity: number;
  workspaceNames: string[];
  specialistCodes: string[];
  note: string;
}

export interface TakeoffExclusionEntry {
  source: 'scope_assignment' | 'exterior_envelope_authority' | 'specialist_workspace' | 'manual_item';
  tradePackageId?: TakeoffTradePackageId;
  workspaceName?: string;
  label: string;
  reason: string;
}

export interface TakeoffUnresolvedIssue {
  severity: 'conflict' | 'unresolved' | 'scale_unverified';
  tradePackageId?: TakeoffTradePackageId;
  workspaceId?: string;
  workspaceName?: string;
  code: string;
  message: string;
}

export interface TakeoffWorkspaceSummary {
  workspaceId: string;
  workspaceName: string;
  workspaceType: WorkspaceType;
  includedInFilter: boolean;
  scaleStatus: 'verified' | 'unverified' | 'no_underlay';
  scaleLabel?: string;
  unresolvedCount: number;
  conflictCount: number;
}

export type TradePackageCompletenessStatus =
  | 'complete'
  | 'partial'
  | 'not_quantified'
  | 'excluded';

export interface TakeoffTradeSummary {
  tradePackageId: TakeoffTradePackageId;
  label: string;
  status: TradePackageCompletenessStatus;
  measuredRowCount: number;
  manualRowCount: number;
  authoritativeRowCount: number;
  withheldRowCount: number;
  unresolvedCount: number;
  conflictCount: number;
  exclusionCount: number;
  /** Explicit scope disclosure for trades where automated measurement covers only fixtures/counts. */
  scopeDisclosure?: string;
}

export interface ProjectTakeoffReport {
  projectName: string;
  scopeMode: TakeoffScopeMode;
  selectedWorkspaceIds: string[];
  selectedTradePackageIds: TakeoffTradePackageId[];
  /** Authoritative & withheld consolidated material rows matching active filters. */
  rows: ConsolidatedTakeoffRow[];
  /** Non-additive informational equivalents (spray-foam BF, roof geometric refs, etc.). */
  informationalRows: TakeoffInformationalRow[];
  /** Explicit exclusions with reasons (scope, authority, specialist, manual). */
  exclusions: TakeoffExclusionEntry[];
  /** Unresolved items, scale-unverified warnings, and blocking conflicts. */
  issues: TakeoffUnresolvedIssue[];
  /** Project-level EXT-AUTH-R1-A reconciliation ledger (always computed project-wide). */
  exteriorEnvelopeLedger: ProjectExteriorEnvelopeLedger;
  /** Project scope assignments snapshot. */
  scopeAssignments: Record<ScopeKind, ScopeAssignment>;
  /** Workspace-level authority & scale summary. */
  workspaceSummaries: TakeoffWorkspaceSummary[];
  /** Trade-package-level completeness summary (all 11 packages). */
  tradeSummaries: TakeoffTradeSummary[];
  /** Project-level (filtered) completeness overview. */
  completeness: {
    status: 'complete' | 'partial' | 'empty';
    authoritativeRowCount: number;
    withheldRowCount: number;
    manualRowCount: number;
    exclusionCount: number;
    unresolvedCount: number;
    conflictCount: number;
    unverifiedWorkspaceCount: number;
  };
}

const EXTERIOR_ENVELOPE_FLOOR_FAMILIES = new Set<FloorMaterialFamily>([
  '06_exterior_sheathing',
  '07_housewrap',
  '08_exterior_cladding',
  '19_exterior_opening_trim',
]);

const MEP_SCOPE_DISCLOSURES: Partial<Record<TakeoffTradePackageId, string>> = {
  electrical:
    'Automated Floor measurement covers placed electrical devices, panels & lighting counts; cable/conduit distribution requires manual sourced entries.',
  plumbing:
    'Automated Floor measurement covers placed plumbing fixtures & water heaters; supply/DWV piping distribution requires manual sourced entries.',
  hvac_mechanical:
    'Automated Floor measurement covers placed HVAC equipment counts; ductwork & refrigerant distribution requires manual sourced entries.',
  site_manual:
    'Site quantities can be measured in a Site workspace (earthworks, trenching, backfill/granular, hardscape, landscape) or tracked via exclusions and Sourced Manual Quantities.',
};

const SITE_ACTIVE_SCOPE_DISCLOSURE =
  'Automated Site measurement covers Phase 1 & 2 earthworks (uniform/sloped trenching with opt-in shared utility pipe/conduit service runs), backfill/granular fill, hardscape/paving, grading/landscape, retaining walls, fencing, curbs/edging, site drainage/swales, site point features, and decks with perimeter ledger/railing plus opt-in PT structural framing & concrete Sonotube piers; helical piers belong to Foundation scope (foundationPier), while utility pipe fittings/elbows, unmodeled bedding lifts, stub-ups/connection fees, attached deck stairs, and specialized civil structures require manual sourced entries.';

interface RawAccumulator {
  materialVariantKey: string;
  catalogueKey: string;
  tradePackageId: TakeoffTradePackageId;
  isMapped: boolean;
  specification: string;
  purchasingAttributes: string;
  /** Optional non-key badge for shared utility trench service runs. */
  serviceOriginBadge?: SiteServiceOriginBadge;
  constructionUse: string;
  measurementUnit: QuantityUnit;
  wasteConversionPolicy: WasteConversionPolicy;
  suggestedWastePercent: number;
  conversionKind: PurchasingConversionKind;
  measuredSubtotal: number;
  hasUnverifiedScale: boolean;
  hasUnresolved: boolean;
  hasConflict: boolean;
  withheldReasons: Set<string>;
  provenanceByKey: Map<string, TakeoffSourceProvenance>;
}

function resolveSelectedWorkspaces(
  doc: ProjectDocument,
  options?: TakeoffFilterOptions
): { scopeMode: TakeoffScopeMode; selectedIds: Set<string> } {
  const scopeMode: TakeoffScopeMode = options?.scopeMode ?? 'project';
  const allIds = new Set(doc.workspaces.map((w) => w.id));
  if (scopeMode === 'project') {
    return { scopeMode, selectedIds: allIds };
  }
  const requested = (options?.workspaceIds ?? []).filter((id) => allIds.has(id));
  if (scopeMode === 'workspace') {
    const single = requested[0] ?? doc.activeWorkspaceId;
    return { scopeMode, selectedIds: new Set(allIds.has(single) ? [single] : []) };
  }
  return { scopeMode, selectedIds: new Set(requested) };
}

function getWorkspaceScaleInfo(ws: EstimatingWorkspace): {
  status: 'verified' | 'unverified' | 'no_underlay';
  scaleLabel?: string;
} {
  const underlay = ws.geometry.underlay;
  if (!underlay) return { status: 'no_underlay' };
  const display = getUnderlayCalibrationDisplay(underlay);
  return {
    status: display.needsVerification ? 'unverified' : 'verified',
    scaleLabel: display.shortLabel,
  };
}

function formatRoofCodeSpecification(code: string, basis: string): string {
  if (code === 'roof.covering') return 'Sloped Roof Covering (Net)';
  if (code === 'roof.projected') return 'Roof Projected Footprint Area (Reference)';
  if (code === 'roof.gross') return 'Roof Gross Sloped Area (Reference)';
  if (code === 'roof.opening.projected') return 'Roof Opening Projected Area (Reference)';
  if (code === 'roof.deduction') return 'Roof Opening Sloped Deduction (Reference)';
  if (code === 'roof.fascia') return 'Roof Perimeter Fascia';
  if (code === 'roof.gutter') return 'Roof Perimeter Eavestrough / Gutter';
  if (code === 'roof.soffit.run') return 'Roof Perimeter Soffit Run';
  if (code === 'roof.soffit.area') return 'Roof Finished Soffit Area';
  if (code.startsWith('roof.edge.')) {
    const edgeType = code.slice('roof.edge.'.length);
    const label = edgeType.charAt(0).toUpperCase() + edgeType.slice(1);
    return `Roof ${label} Edge`;
  }
  if (code.startsWith('roof.insulation.')) {
    const suffix = code.slice('roof.insulation.'.length);
    return `Roof Insulation (${suffix.replace(/\./g, ' · ')})`;
  }
  return basis || code;
}

export function buildProjectTakeoffReport(
  doc: ProjectDocument,
  options?: TakeoffFilterOptions
): ProjectTakeoffReport {
  const { scopeMode, selectedIds } = resolveSelectedWorkspaces(doc, options);
  const selectedTradeSet =
    options?.tradePackageIds && options.tradePackageIds.length > 0
      ? new Set<TakeoffTradePackageId>(options.tradePackageIds)
      : null;

  const isMetric = doc.settings.unitSystem === 'metric';
  const purchasingConfig = doc.takeoffReporting?.purchasing;
  const maxDimensionalJoistStockFt = resolveStockPresets(
    purchasingConfig?.stockPresets
  ).maxDimensionalJoistStockFt;
  const joistMeasurementOptions = { maxDimensionalJoistStockFt };

  // 1. Pre-measure Floor workspaces once and run Exterior Envelope Authority reconciliation project-wide FIRST
  //    (never reclaimed by workspace filters).
  const floorByWorkspaceId = new Map<string, ReturnType<typeof measureFloor>>();
  for (const ws of doc.workspaces) {
    if (ws.type === 'floor') {
      floorByWorkspaceId.set(
        ws.id,
        measureFloor(ws.id, workspaceFloorplan(doc, ws.id), joistMeasurementOptions)
      );
    }
  }
  const extLedger = reconcileProjectExteriorEnvelope(doc, { floorByWorkspaceId });

  const accumulators = new Map<string, RawAccumulator>();
  const infoMap = new Map<string, TakeoffInformationalRow>();
  const exclusions: TakeoffExclusionEntry[] = [];
  const issues: TakeoffUnresolvedIssue[] = [];

  const workspaceIssueCounts = new Map<string, { unresolved: number; conflict: number }>();
  const bumpWorkspaceIssue = (workspaceId: string | undefined, kind: 'unresolved' | 'conflict') => {
    if (!workspaceId) return;
    const prev = workspaceIssueCounts.get(workspaceId) ?? { unresolved: 0, conflict: 0 };
    prev[kind] += 1;
    workspaceIssueCounts.set(workspaceId, prev);
  };

  const addMeasuredContribution = (params: {
    workspaceId: string;
    workspaceName: string;
    workspaceType: WorkspaceType;
    specialistCode: string;
    specification: string;
    purchasingAttributes?: string;
    serviceOriginBadge?: SiteServiceOriginBadge;
    unit: QuantityUnit;
    quantity: number;
    elementCount?: number;
    unverifiedScale?: boolean;
    unresolved?: boolean;
    conflict?: boolean;
    withheldReason?: string;
  }) => {
    const def = resolveMaterialCatalogueDefinition(params.specialistCode, params.unit, false);
    const purchasingAttributes = (params.purchasingAttributes ?? '').trim() || 'Standard';
    const materialVariantKey = buildMaterialVariantKey({
      catalogueKey: def.catalogueKey,
      specification: params.specification,
      purchasingAttributesKey: purchasingAttributes,
      constructionUse: def.constructionUse,
      unit: params.unit,
    });

    let acc = accumulators.get(materialVariantKey);
    if (!acc) {
      acc = {
        materialVariantKey,
        catalogueKey: def.catalogueKey,
        tradePackageId: def.tradePackageId,
        isMapped: def.isMapped,
        specification: params.specification,
        purchasingAttributes,
        ...(params.serviceOriginBadge ? { serviceOriginBadge: params.serviceOriginBadge } : {}),
        constructionUse: def.constructionUse,
        measurementUnit: params.unit,
        wasteConversionPolicy: def.wasteConversionPolicy,
        suggestedWastePercent: def.suggestedWastePercent,
        conversionKind: def.conversionKind,
        measuredSubtotal: 0,
        hasUnverifiedScale: false,
        hasUnresolved: false,
        hasConflict: false,
        withheldReasons: new Set<string>(),
        provenanceByKey: new Map(),
      };
      accumulators.set(materialVariantKey, acc);
    }

    acc.measuredSubtotal += params.quantity;
    if (params.serviceOriginBadge === 'Shared Trench') {
      acc.serviceOriginBadge = 'Shared Trench';
    } else if (params.serviceOriginBadge && !acc.serviceOriginBadge) {
      acc.serviceOriginBadge = params.serviceOriginBadge;
    }
    if (params.unverifiedScale) acc.hasUnverifiedScale = true;
    if (params.unresolved) acc.hasUnresolved = true;
    if (params.conflict) acc.hasConflict = true;
    if (params.withheldReason) acc.withheldReasons.add(params.withheldReason);

    const provKey = `${params.workspaceId}::${params.specialistCode}`;
    const existingProv = acc.provenanceByKey.get(provKey);
    if (existingProv) {
      existingProv.elementCount += params.elementCount ?? 1;
    } else {
      acc.provenanceByKey.set(provKey, {
        workspaceId: params.workspaceId,
        workspaceName: params.workspaceName,
        workspaceType: params.workspaceType,
        specialistCode: params.specialistCode,
        elementCount: params.elementCount ?? 1,
      });
    }
  };

  const addInformational = (params: {
    specialistCode: string;
    specification: string;
    unit: QuantityUnit;
    quantity: number;
    workspaceName: string;
    note: string;
  }) => {
    const def = resolveMaterialCatalogueDefinition(params.specialistCode, params.unit, true);
    const key = `${def.catalogueKey}::${params.specification.trim().toLowerCase()}::${params.unit}`;
    let row = infoMap.get(key);
    if (!row) {
      row = {
        key,
        tradePackageId: def.tradePackageId,
        tradePackageLabel: TAKEOFF_TRADE_PACKAGE_LABELS[def.tradePackageId],
        specification: params.specification,
        constructionUse: def.constructionUse,
        unit: params.unit,
        quantity: 0,
        workspaceNames: [],
        specialistCodes: [],
        note: params.note,
      };
      infoMap.set(key, row);
    }
    row.quantity += params.quantity;
    if (!row.workspaceNames.includes(params.workspaceName)) {
      row.workspaceNames.push(params.workspaceName);
    }
    if (!row.specialistCodes.includes(params.specialistCode)) {
      row.specialistCodes.push(params.specialistCode);
    }
  };

  // Pre-compute scale status for every workspace.
  const wsScaleById = new Map<string, ReturnType<typeof getWorkspaceScaleInfo>>();
  const defaultTradeForWorkspaceType = (
    type: WorkspaceType
  ): TakeoffTradePackageId | undefined => {
    if (type === 'elevation') return 'exterior_envelope';
    if (type === 'roof') return 'roofing';
    if (type === 'foundation') return 'foundation_concrete';
    if (type === 'site') return 'site_manual';
    return undefined; // Floor spans multiple trades
  };
  for (const ws of doc.workspaces) {
    const info = getWorkspaceScaleInfo(ws);
    wsScaleById.set(ws.id, info);
    if (selectedIds.has(ws.id) && info.status === 'unverified') {
      bumpWorkspaceIssue(ws.id, 'unresolved');
      issues.push({
        severity: 'scale_unverified',
        tradePackageId: defaultTradeForWorkspaceType(ws.type),
        workspaceId: ws.id,
        workspaceName: ws.name,
        code: 'UWS-PRJ-08',
        message: `Workspace "${ws.name}" blueprint scale is unverified — measured subtotals remain visible, but authoritative purchasing totals are withheld until verified with Tape Measure.`,
      });
    }
  }

  // 2. Scope Assignment Exclusions (Roof, Foundation, Site)
  const scopeTradeMap: Record<ScopeKind, TakeoffTradePackageId> = {
    roof: 'roofing',
    foundation: 'foundation_concrete',
    site: 'site_manual',
  };
  for (const kind of ['roof', 'foundation', 'site'] as const) {
    const assignment = doc.scope.assignments[kind];
    if (assignment.status === 'excluded') {
      exclusions.push({
        source: 'scope_assignment',
        tradePackageId: scopeTradeMap[kind],
        label: `${kind.charAt(0).toUpperCase() + kind.slice(1)} Scope`,
        reason: assignment.reason,
      });
    }
  }

  // 3. Ingest Reconciled Exterior Envelope Layers from EXT-AUTH-R1-A (project-wide authority, then filter display by selectedIds)
  for (const layerKey of EXTERIOR_ENVELOPE_AUTHORITY_LAYERS) {
    const layer = extLedger.layers[layerKey];
    if (layer.selectedSource === 'excluded') {
      exclusions.push({
        source: 'exterior_envelope_authority',
        tradePackageId: 'exterior_envelope',
        label: layer.label,
        reason: layer.exclusionReason || 'Excluded by project exterior envelope authority policy.',
      });
      continue;
    }

    for (const iss of layer.issues) {
      if (iss.workspaceId && !selectedIds.has(iss.workspaceId)) continue;
      // Avoid duplicating workspace-level UWS-PRJ-08 scale warnings already emitted above.
      if (
        iss.code === 'scale_unverified' &&
        iss.workspaceId &&
        wsScaleById.get(iss.workspaceId)?.status === 'unverified'
      ) {
        continue;
      }
      const severity =
        iss.severity === 'conflict'
          ? 'conflict'
          : iss.code === 'scale_unverified'
            ? 'scale_unverified'
            : 'unresolved';
      if (severity === 'conflict') bumpWorkspaceIssue(iss.workspaceId, 'conflict');
      else bumpWorkspaceIssue(iss.workspaceId, 'unresolved');
      issues.push({
        severity,
        tradePackageId: 'exterior_envelope',
        workspaceId: iss.workspaceId,
        workspaceName: iss.workspaceId
          ? doc.workspaces.find((w) => w.id === iss.workspaceId)?.name
          : undefined,
        code: iss.code,
        message: iss.message,
      });
    }

    const layerWithheld = layer.eligibility !== 'eligible';
    const layerConflict =
      layer.selectedSource === 'unresolved_conflict' ||
      layer.issues.some((i) => i.severity === 'conflict');
    const layerWithheldReason = layerWithheld
      ? layer.issues[0]?.message || `${layer.label} authority eligibility is ${layer.eligibility}.`
      : undefined;

    for (const contrib of layer.contributions) {
      // Strictly skip superseded_or_excluded contributions — filtered workspaces NEVER reclaim them.
      if (contrib.state !== 'measured_valid') continue;
      if (!selectedIds.has(contrib.workspaceId)) continue;
      if (typeof contrib.quantity !== 'number') continue;

      const wsScale = wsScaleById.get(contrib.workspaceId);
      const scaleUnverified = wsScale?.status === 'unverified';

      addMeasuredContribution({
        workspaceId: contrib.workspaceId,
        workspaceName: contrib.workspaceName,
        workspaceType: contrib.sourceFamily,
        specialistCode: contrib.code,
        specification: contrib.specification,
        unit: contrib.unit,
        quantity: contrib.quantity,
        unverifiedScale: scaleUnverified,
        unresolved: layerWithheld && !layerConflict && !scaleUnverified,
        conflict: layerConflict,
        withheldReason:
          scaleUnverified
            ? `Workspace "${contrib.workspaceName}" scale is unverified (UWS-PRJ-08).`
            : layerWithheldReason,
      });
    }
  }

  // 3b. Elevation-exclusive non-opening linear features from EXT-AUTH-R1-A
  {
    const excl = extLedger.elevationExclusiveLinear;
    const exclWithheld = excl.eligibility !== 'eligible';
    const exclConflict = excl.issues.some((i) => i.severity === 'conflict');
    for (const iss of excl.issues) {
      if (iss.workspaceId && !selectedIds.has(iss.workspaceId)) continue;
      if (
        iss.code === 'scale_unverified' &&
        iss.workspaceId &&
        wsScaleById.get(iss.workspaceId)?.status === 'unverified'
      ) {
        continue;
      }
      const severity =
        iss.severity === 'conflict'
          ? 'conflict'
          : iss.code === 'scale_unverified'
            ? 'scale_unverified'
            : 'unresolved';
      if (severity === 'conflict') bumpWorkspaceIssue(iss.workspaceId, 'conflict');
      else bumpWorkspaceIssue(iss.workspaceId, 'unresolved');
      issues.push({
        severity,
        tradePackageId: 'exterior_envelope',
        workspaceId: iss.workspaceId,
        workspaceName: iss.workspaceId
          ? doc.workspaces.find((w) => w.id === iss.workspaceId)?.name
          : undefined,
        code: iss.code,
        message: iss.message,
      });
    }
    for (const contrib of excl.contributions) {
      if (contrib.state !== 'measured_valid') continue;
      if (!selectedIds.has(contrib.workspaceId)) continue;
      if (typeof contrib.quantity !== 'number') continue;

      const wsScale = wsScaleById.get(contrib.workspaceId);
      const scaleUnverified = wsScale?.status === 'unverified';

      addMeasuredContribution({
        workspaceId: contrib.workspaceId,
        workspaceName: contrib.workspaceName,
        workspaceType: 'elevation',
        specialistCode: contrib.code,
        specification: contrib.specification,
        unit: contrib.unit,
        quantity: contrib.quantity,
        unverifiedScale: scaleUnverified,
        unresolved: exclWithheld && !exclConflict && !scaleUnverified,
        conflict: exclConflict,
        withheldReason: scaleUnverified
          ? `Workspace "${contrib.workspaceName}" scale is unverified (UWS-PRJ-08).`
          : exclWithheld
            ? excl.issues[0]?.message || 'Elevation linear features have unresolved items.'
            : undefined,
      });
    }
  }

  // 4. Ingest Non-Envelope Floor Workspaces, Roof Workspaces, and Foundation Workspaces
  for (const ws of doc.workspaces) {
    if (!selectedIds.has(ws.id)) continue;
    const wsScale = wsScaleById.get(ws.id);
    const scaleUnverified = wsScale?.status === 'unverified';

    if (ws.type === 'floor') {
      const floorResult =
        floorByWorkspaceId.get(ws.id) ??
        measureFloor(ws.id, workspaceFloorplan(doc, ws.id), joistMeasurementOptions);

      for (const excl of floorResult.excludedItems) {
        if (EXTERIOR_ENVELOPE_FLOOR_FAMILIES.has(excl.family)) continue;
        const def = resolveMaterialCatalogueDefinition(excl.code, 'SF', false);
        exclusions.push({
          source: 'specialist_workspace',
          tradePackageId: def.tradePackageId,
          workspaceName: ws.name,
          label: excl.label,
          reason: excl.reason,
        });
      }

      for (const row of floorResult.rows) {
        // Exterior-envelope families are strictly governed by EXT-AUTH-R1-A above.
        if (EXTERIOR_ENVELOPE_FLOOR_FAMILIES.has(row.family)) continue;

        if (row.status === 'unquantified') {
          const def = resolveMaterialCatalogueDefinition(row.code, row.unit, false);
          bumpWorkspaceIssue(ws.id, 'unresolved');
          issues.push({
            severity: 'unresolved',
            tradePackageId: def.tradePackageId,
            workspaceId: ws.id,
            workspaceName: ws.name,
            code: row.code,
            message: `${ws.name} — ${row.label}: ${row.reason}`,
          });
          continue;
        }

        const floorDef = resolveMaterialCatalogueDefinition(row.code, row.unit, false);
        if (row.informational || floorDef.wasteConversionPolicy === 'informational_only') {
          addInformational({
            specialistCode: row.code,
            specification: row.specification,
            unit: row.unit,
            quantity: row.quantity,
            workspaceName: ws.name,
            note: row.code.startsWith('floor.platform.joists.engineered.')
              ? row.basis
              : row.informational
                ? 'Informational equivalent (non-additive; excluded from purchasing totals)'
                : 'Secondary measurement unit routed to informational equivalents to prevent duplicate purchasing rows',
          });
          continue;
        }

        addMeasuredContribution({
          workspaceId: ws.id,
          workspaceName: ws.name,
          workspaceType: 'floor',
          specialistCode: row.code,
          specification: row.specification,
          unit: row.unit,
          quantity: row.quantity,
          unverifiedScale: scaleUnverified,
          withheldReason: scaleUnverified
            ? `Workspace "${ws.name}" scale is unverified (UWS-PRJ-08).`
            : undefined,
        });
      }
    } else if (ws.type === 'roof') {
      if (doc.scope.assignments.roof.status === 'excluded') continue;
      const roofEntities = ws.measurements as RoofEntity[];
      if (roofEntities.length === 0) continue;
      const roofResult = measureRoof(ws.id, roofEntities);

      const unquantifiedRoofCodes = new Set<string>();
      for (const row of roofResult.rows) {
        if (row.status === 'unquantified') {
          const def = resolveMaterialCatalogueDefinition(row.code, row.unit, false);
          if (def.wasteConversionPolicy === 'informational_only') continue;
          unquantifiedRoofCodes.add(row.code);
          bumpWorkspaceIssue(ws.id, 'unresolved');
          issues.push({
            severity: 'unresolved',
            tradePackageId: def.tradePackageId,
            workspaceId: ws.id,
            workspaceName: ws.name,
            code: row.code,
            message: `${ws.name} — ${formatRoofCodeSpecification(row.code, row.basis)}: ${row.reason}`,
          });
        }
      }

      for (const row of roofResult.rows) {
        if (row.status !== 'measured') continue;
        const spec = formatRoofCodeSpecification(row.code, row.basis);
        const def = resolveMaterialCatalogueDefinition(row.code, row.unit, false);
        if (def.wasteConversionPolicy === 'informational_only') {
          addInformational({
            specialistCode: row.code,
            specification: spec,
            unit: row.unit,
            quantity: row.quantity,
            workspaceName: ws.name,
            note: 'Geometric reference / informational equivalent (non-additive)',
          });
          continue;
        }

        const hasUnresolvedSibling = unquantifiedRoofCodes.has(row.code);
        addMeasuredContribution({
          workspaceId: ws.id,
          workspaceName: ws.name,
          workspaceType: 'roof',
          specialistCode: row.code,
          specification: spec,
          unit: row.unit,
          quantity: row.quantity,
          unverifiedScale: scaleUnverified,
          unresolved: hasUnresolvedSibling,
          withheldReason: scaleUnverified
            ? `Workspace "${ws.name}" scale is unverified (UWS-PRJ-08).`
            : hasUnresolvedSibling
              ? `${ws.name} has unresolved "${spec}" contributions.`
              : undefined,
        });
      }
    } else if (ws.type === 'foundation') {
      if (doc.scope.assignments.foundation.status === 'excluded') continue;
      const foundationEntities = ws.measurements as FoundationEntity[];
      if (foundationEntities.length === 0) continue;

      // Record entity-level exclusions with reasons.
      for (const ent of foundationEntities) {
        if (ent.scopeApplicability?.status === 'excluded') {
          exclusions.push({
            source: 'specialist_workspace',
            tradePackageId: 'foundation_concrete',
            workspaceName: ws.name,
            label: ent.foundation?.material || ent.kind,
            reason: ent.scopeApplicability.reason,
          });
        }
      }

      const foundationResult = measureFoundation(ws.id, foundationEntities);
      const grouped = groupFoundationTakeoff(
        foundationResult.rows,
        foundationEntities,
        ws.foundationAssemblies ?? []
      );

      for (const grp of grouped) {
        const description = describeFoundationTakeoff(grp, isMetric);
        const attrs: string[] = [];
        if (grp.thicknessFt !== undefined) {
          attrs.push(grp.thicknessFt === null ? 'Thickness unspecified' : `t=${grp.thicknessFt.toFixed(4)}ft`);
        }
        if (grp.diameterFt !== undefined) {
          attrs.push(grp.diameterFt === null ? 'Diameter unspecified' : `d=${grp.diameterFt.toFixed(4)}ft`);
        }
        if (grp.pipeMaterial) attrs.push(grp.pipeMaterial);
        if (grp.perforation) attrs.push(grp.perforation);
        const purchasingAttributes = attrs.length > 0 ? attrs.join(' · ') : 'Standard';

        if (grp.category === 'Informational' || grp.unit === 'BF') {
          if (grp.known > 0) {
            addInformational({
              specialistCode: grp.code,
              specification: description,
              unit: grp.unit,
              quantity: grp.quantity,
              workspaceName: ws.name,
              note: 'Foundation insulation board-foot informational equivalent (non-additive)',
            });
          }
          continue;
        }

        const def = resolveMaterialCatalogueDefinition(grp.code, grp.unit, false);
        if (grp.pending > 0) {
          bumpWorkspaceIssue(ws.id, 'unresolved');
          issues.push({
            severity: 'unresolved',
            tradePackageId: def.tradePackageId,
            workspaceId: ws.id,
            workspaceName: ws.name,
            code: grp.code,
            message: `${ws.name} — ${description}: ${grp.pending} pending/unresolved contribution(s).`,
          });
        }

        if (grp.known > 0) {
          addMeasuredContribution({
            workspaceId: ws.id,
            workspaceName: ws.name,
            workspaceType: 'foundation',
            specialistCode: grp.code,
            specification: description,
            purchasingAttributes,
            unit: grp.unit,
            quantity: grp.quantity,
            elementCount: grp.known,
            unverifiedScale: scaleUnverified,
            unresolved: grp.pending > 0,
            withheldReason: scaleUnverified
              ? `Workspace "${ws.name}" scale is unverified (UWS-PRJ-08).`
              : grp.pending > 0
                ? `${grp.pending} pending foundation contribution(s) withhold authoritative total.`
                : undefined,
          });
        }
      }
    } else if (ws.type === 'site') {
      if (doc.scope.assignments.site.status === 'excluded') continue;
      const siteEntities = ws.measurements as SiteEntity[];
      if (siteEntities.length === 0) continue;

      for (const ent of siteEntities) {
        if (ent.scopeApplicability?.status === 'excluded') {
          exclusions.push({
            source: 'specialist_workspace',
            tradePackageId: 'site_manual',
            workspaceName: ws.name,
            label: siteEntityLabel(ent),
            reason: ent.scopeApplicability.reason,
          });
        }
      }

      const siteResult = measureSite(ws.id, siteEntities, joistMeasurementOptions);
      const grouped = groupSiteTakeoff(siteResult.rows, siteEntities, joistMeasurementOptions);

      for (const grp of grouped) {
        const def = resolveMaterialCatalogueDefinition(grp.code, grp.unit, grp.informational);

        if (grp.informational || def.wasteConversionPolicy === 'informational_only') {
          if (grp.known > 0) {
            addInformational({
              specialistCode: grp.code,
              specification: grp.specification,
              unit: grp.unit,
              quantity: grp.quantity,
              workspaceName: ws.name,
              note: grp.code.startsWith('site.retaining_wall.')
                ? 'Site retaining wall linear run reference (non-additive; excluded from purchasing & pricing totals)'
                : grp.code.startsWith('site.deck.framing.joists.')
                  ? 'Deck joist linear footage reference (non-additive; excluded from purchasing & pricing totals)'
                  : 'Site surface reference (non-additive; excluded from purchasing & pricing totals)',
            });
          }
          continue;
        }

        if (grp.pending > 0) {
          bumpWorkspaceIssue(ws.id, 'unresolved');
          const firstReason = grp.contributions.find((c) => c.status === 'unquantified');
          const detail =
            firstReason && firstReason.status === 'unquantified'
              ? firstReason.reason
              : `${grp.pending} pending/unresolved contribution(s)`;
          issues.push({
            severity: 'unresolved',
            tradePackageId: def.tradePackageId,
            workspaceId: ws.id,
            workspaceName: ws.name,
            code: grp.code,
            message: `${ws.name} — ${grp.specification}: ${detail}.`,
          });
        }

        if (grp.known > 0) {
          const purchasingAttributes =
            grp.purchasingAttributes ??
            (grp.heightFt !== undefined
              ? formatSiteFencePurchasingAttributes(grp.heightFt, isMetric)
              : undefined);
          addMeasuredContribution({
            workspaceId: ws.id,
            workspaceName: ws.name,
            workspaceType: 'site',
            specialistCode: grp.code,
            specification: grp.specification,
            purchasingAttributes,
            serviceOriginBadge: grp.serviceOriginBadge,
            unit: grp.unit,
            quantity: grp.quantity,
            elementCount: grp.known,
            unverifiedScale: scaleUnverified,
            unresolved: grp.pending > 0,
            withheldReason: scaleUnverified
              ? `Workspace "${ws.name}" scale is unverified (UWS-PRJ-08).`
              : grp.pending > 0
                ? `${grp.pending} pending site contribution(s) withhold authoritative total.`
                : undefined,
          });
        }
      }
    }
  }

  // 5. Build Consolidated Specialist Rows with Downstream-Once Purchasing Conversions
  const allRows: ConsolidatedTakeoffRow[] = [];

  for (const acc of accumulators.values()) {
    let status: TakeoffRowStatus = 'authoritative';
    if (acc.hasConflict) status = 'withheld_conflict';
    else if (acc.hasUnverifiedScale) status = 'withheld_unverified_scale';
    else if (acc.hasUnresolved) status = 'withheld_unresolved';

    const authoritativeQuantity = status === 'authoritative' ? acc.measuredSubtotal : null;
    const conv = computeRowPurchasingConversion({
      materialVariantKey: acc.materialVariantKey,
      tradePackageId: acc.tradePackageId,
      measurementUnit: acc.measurementUnit,
      authoritativeQuantity,
      wasteConversionPolicy: acc.wasteConversionPolicy,
      suggestedWastePercent: acc.suggestedWastePercent,
      conversionKind: acc.conversionKind,
      purchasingConfig,
    });

    allRows.push({
      materialVariantKey: acc.materialVariantKey,
      catalogueKey: acc.catalogueKey,
      tradePackageId: acc.tradePackageId,
      tradePackageLabel: TAKEOFF_TRADE_PACKAGE_LABELS[acc.tradePackageId],
      origin: 'specialist_measured',
      isMapped: acc.isMapped,
      specification: acc.specification,
      purchasingAttributes: acc.purchasingAttributes,
      ...(acc.serviceOriginBadge ? { serviceOriginBadge: acc.serviceOriginBadge } : {}),
      constructionUse: acc.constructionUse,
      measurementUnit: acc.measurementUnit,
      measuredSubtotal: acc.measuredSubtotal,
      authoritativeQuantity,
      status,
      withheldReason:
        status !== 'authoritative' ? Array.from(acc.withheldReasons).join(' ') : undefined,
      wasteConversionPolicy: acc.wasteConversionPolicy,
      suggestedWastePercent: acc.suggestedWastePercent,
      wastePercent: conv.wastePercent,
      wasteSource: conv.wasteSource,
      overrideOnPreCountedWarning: conv.overrideOnPreCountedWarning,
      adjustedQuantity: conv.adjustedQuantity,
      pricingBasisUnit: conv.pricingBasisUnit,
      pricingQuantity: conv.pricingQuantity,
      finalPurchaseQuantity: conv.finalPurchaseQuantity,
      finalPurchaseUnit: conv.finalPurchaseUnit,
      secondaryPurchaseNote: conv.secondaryPurchaseNote,
      conversionConfidence: conv.conversionConfidence,
      conversionFormula: conv.conversionFormula,
      sourceProvenance: Array.from(acc.provenanceByKey.values()),
    });
  }

  // 6. Ingest Sourced Manual Quantities (never merged with specialist rows; excluded items routed to exclusions)
  const manualItems: readonly ProjectTakeoffManualItem[] = doc.takeoffReporting?.manualItems ?? [];
  // Show manual items in full-project mode or when matching selected workspace domain/site.
  const selectedTypes = new Set<string>(
    doc.workspaces.filter((w) => selectedIds.has(w.id)).map((w) => w.type)
  );

  for (const item of manualItems) {
    const domainVisible =
      scopeMode === 'project' ||
      item.domain === 'general' ||
      item.domain === 'site' ||
      selectedTypes.has(item.domain);
    if (!domainVisible) continue;

    if (item.excluded) {
      exclusions.push({
        source: 'manual_item',
        tradePackageId: item.tradePackageId,
        label: `${item.specification} (Manual)`,
        reason: item.exclusionReason || 'Excluded manual takeoff item.',
      });
      continue;
    }

    const constructionUse = (item.constructionUse ?? '').trim() || 'Manual Sourced Material';
    const catalogueKey = `manual.${item.tradePackageId}`;
    const materialVariantKey = buildMaterialVariantKey({
      catalogueKey,
      specification: item.specification,
      purchasingAttributesKey: `manual::${item.id}`,
      constructionUse,
      unit: item.unit,
    });

    const policy: WasteConversionPolicy =
      item.unit === 'EA' ? 'discrete_count_no_default_waste' : 'waste_applicable';
    const conv = computeRowPurchasingConversion({
      materialVariantKey,
      tradePackageId: item.tradePackageId,
      measurementUnit: item.unit,
      authoritativeQuantity: item.quantity,
      wasteConversionPolicy: policy,
      suggestedWastePercent: 0,
      conversionKind: 'none',
      itemWastePercentOverride: item.wastePercentOverride,
      purchasingConfig,
    });

    allRows.push({
      materialVariantKey,
      catalogueKey,
      tradePackageId: item.tradePackageId,
      tradePackageLabel: TAKEOFF_TRADE_PACKAGE_LABELS[item.tradePackageId],
      origin: 'manual_sourced',
      isMapped: true,
      specification: item.specification,
      purchasingAttributes: `Source: ${item.sourceReference}`,
      constructionUse,
      measurementUnit: item.unit,
      measuredSubtotal: item.quantity,
      authoritativeQuantity: item.quantity,
      status: 'manual_sourced',
      wasteConversionPolicy: policy,
      suggestedWastePercent: 0,
      wastePercent: conv.wastePercent,
      wasteSource: conv.wasteSource,
      overrideOnPreCountedWarning: false,
      adjustedQuantity: conv.adjustedQuantity,
      pricingBasisUnit: conv.pricingBasisUnit,
      pricingQuantity: conv.pricingQuantity,
      finalPurchaseQuantity: conv.finalPurchaseQuantity,
      finalPurchaseUnit: conv.finalPurchaseUnit,
      conversionConfidence: 'none',
      conversionFormula: conv.conversionFormula,
      sourceProvenance: [
        {
          workspaceId: `manual:${item.id}`,
          workspaceName: `Manual (${item.domain})`,
          workspaceType: 'manual',
          specialistCode: 'manual.sourced',
          elementCount: 1,
          sourceReference: item.sourceReference,
        },
      ],
      manualItemId: item.id,
      manualNote: item.note,
    });
  }

  // Sort rows deterministically by trade package order, then specification.
  const tradeRank = new Map<TakeoffTradePackageId, number>(
    TAKEOFF_TRADE_PACKAGE_IDS.map((id, idx) => [id, idx])
  );
  allRows.sort((a, b) => {
    const td = (tradeRank.get(a.tradePackageId) ?? 99) - (tradeRank.get(b.tradePackageId) ?? 99);
    if (td !== 0) return td;
    if (a.origin !== b.origin) return a.origin === 'specialist_measured' ? -1 : 1;
    return a.specification.localeCompare(b.specification, undefined, { numeric: true });
  });

  // 7. Compute Trade-Package-Level Completeness (independent per trade!)
  const tradeSummaries: TakeoffTradeSummary[] = TAKEOFF_TRADE_PACKAGE_IDS.map((tradeId) => {
    const tradeRows = allRows.filter((r) => r.tradePackageId === tradeId);
    const tradeIssues = issues.filter((i) => i.tradePackageId === tradeId);
    const tradeExclusions = exclusions.filter((e) => e.tradePackageId === tradeId);

    const measuredRowCount = tradeRows.filter((r) => r.origin === 'specialist_measured').length;
    const manualRowCount = tradeRows.filter((r) => r.origin === 'manual_sourced').length;
    const authoritativeRowCount = tradeRows.filter(
      (r) => r.status === 'authoritative' || r.status === 'manual_sourced'
    ).length;
    const withheldRowCount = tradeRows.length - authoritativeRowCount;
    const conflictCount = tradeIssues.filter((i) => i.severity === 'conflict').length;
    const unresolvedCount = tradeIssues.filter((i) => i.severity !== 'conflict').length;

    let status: TradePackageCompletenessStatus = 'not_quantified';
    if (tradeRows.length === 0) {
      const scopeExcluded =
        (tradeId === 'roofing' && doc.scope.assignments.roof.status === 'excluded') ||
        (tradeId === 'foundation_concrete' && doc.scope.assignments.foundation.status === 'excluded') ||
        (tradeId === 'site_manual' && doc.scope.assignments.site.status === 'excluded');
      status = scopeExcluded ? 'excluded' : 'not_quantified';
    } else if (withheldRowCount > 0 || conflictCount > 0 || unresolvedCount > 0) {
      status = 'partial';
    } else {
      status = 'complete';
    }

    const hasCommittedSiteEntities = doc.workspaces.some(
      (w) => selectedIds.has(w.id) && w.type === 'site' && w.measurements.length > 0
    );

    return {
      tradePackageId: tradeId,
      label: TAKEOFF_TRADE_PACKAGE_LABELS[tradeId],
      status,
      measuredRowCount,
      manualRowCount,
      authoritativeRowCount,
      withheldRowCount,
      unresolvedCount,
      conflictCount,
      exclusionCount: tradeExclusions.length,
      scopeDisclosure:
        tradeId === 'site_manual' && hasCommittedSiteEntities
          ? SITE_ACTIVE_SCOPE_DISCLOSURE
          : MEP_SCOPE_DISCLOSURES[tradeId],
    };
  });

  // 8. Apply Trade Package Filter for display/export output
  const filteredRows = selectedTradeSet
    ? allRows.filter((r) => selectedTradeSet.has(r.tradePackageId))
    : allRows;
  const filteredInfo = Array.from(infoMap.values())
    .filter((r) => !selectedTradeSet || selectedTradeSet.has(r.tradePackageId))
    .sort((a, b) => a.specification.localeCompare(b.specification, undefined, { numeric: true }));
  const filteredExclusions = selectedTradeSet
    ? exclusions.filter((e) => !e.tradePackageId || selectedTradeSet.has(e.tradePackageId))
    : exclusions;
  const contributingWorkspaceIds = new Set<string>(
    filteredRows.flatMap((r) => r.sourceProvenance.map((p) => p.workspaceId))
  );
  const filteredIssues = selectedTradeSet
    ? issues.filter((i) => {
        if (i.tradePackageId) return selectedTradeSet.has(i.tradePackageId);
        return Boolean(i.workspaceId && contributingWorkspaceIds.has(i.workspaceId));
      })
    : issues;

  // 9. Workspace Summaries
  const workspaceSummaries: TakeoffWorkspaceSummary[] = doc.workspaces.map((ws) => {
    const sc = wsScaleById.get(ws.id) ?? { status: 'no_underlay' as const };
    const counts = workspaceIssueCounts.get(ws.id) ?? { unresolved: 0, conflict: 0 };
    return {
      workspaceId: ws.id,
      workspaceName: ws.name,
      workspaceType: ws.type,
      includedInFilter: selectedIds.has(ws.id),
      scaleStatus: sc.status,
      scaleLabel: sc.scaleLabel,
      unresolvedCount: counts.unresolved,
      conflictCount: counts.conflict,
    };
  });

  // 10. Project-level (filtered) completeness overview
  const authoritativeRowCount = filteredRows.filter(
    (r) => r.status === 'authoritative' || r.status === 'manual_sourced'
  ).length;
  const withheldRowCount = filteredRows.length - authoritativeRowCount;
  const manualRowCount = filteredRows.filter((r) => r.origin === 'manual_sourced').length;
  const conflictCount = filteredIssues.filter((i) => i.severity === 'conflict').length;
  const unresolvedCount = filteredIssues.filter((i) => i.severity !== 'conflict').length;
  const unverifiedWorkspaceCount = workspaceSummaries.filter(
    (w) => w.includedInFilter && w.scaleStatus === 'unverified'
  ).length;

  const overallStatus: 'complete' | 'partial' | 'empty' =
    filteredRows.length === 0
      ? 'empty'
      : withheldRowCount > 0 || conflictCount > 0 || unresolvedCount > 0
        ? 'partial'
        : 'complete';

  return {
    projectName: doc.activeProjectName,
    scopeMode,
    selectedWorkspaceIds: Array.from(selectedIds),
    selectedTradePackageIds: selectedTradeSet ? Array.from(selectedTradeSet) : [],
    rows: filteredRows,
    informationalRows: filteredInfo,
    exclusions: filteredExclusions,
    issues: filteredIssues,
    exteriorEnvelopeLedger: extLedger,
    scopeAssignments: doc.scope.assignments,
    workspaceSummaries,
    tradeSummaries,
    completeness: {
      status: overallStatus,
      authoritativeRowCount,
      withheldRowCount,
      manualRowCount,
      exclusionCount: filteredExclusions.length,
      unresolvedCount,
      conflictCount,
      unverifiedWorkspaceCount,
    },
  };
}
