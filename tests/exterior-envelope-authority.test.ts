import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankProject } from '../src/engine/samplePlans';
import {
  createProjectDocument,
  readProjectDocument,
  serializeProjectDocument,
  workspaceFloorplan,
  type ProjectDocument,
} from '../src/engine/projectDocument';
import {
  addWorkspace,
  applyProjectDrawingAssignments,
  canReportProjectEstimate,
  removeWorkspace,
  replaceElevationState,
  replaceExteriorEnvelopeAuthority,
  selectWorkspace,
  updateWorkspaceView,
} from '../src/engine/workspaceController';
import {
  buildRecommendedAuthorityPolicy,
  validateExteriorEnvelopeAuthority,
  type ExteriorEnvelopeAuthorityPolicy,
} from '../src/engine/models/exteriorEnvelopeAuthority';
import { measureFloor } from '../src/engine/measurements/floor/measureFloor';
import { reconcileProjectExteriorEnvelope } from '../src/engine/measurements/exteriorEnvelopeAuthority';
import {
  DEFAULT_ELEVATION_OPENING_DEDUCTIONS,
  FULL_ENVELOPE_ELEVATION_DEFAULTS,
  type ElevationAssemblyRecord,
  type ElevationEntity,
  type ElevationLinearEntity,
  type ElevationOpeningEntity,
  type ElevationSurfaceEntity,
} from '../src/engine/measurements/elevationModel';
import type { ExteriorEnvelopeSpec, FloorplanState, UnderlayImage } from '../src/types';

function approx(actual: number, expected: number, eps = 1e-4, msg?: string) {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${msg ? msg + ': ' : ''}expected ${expected}, got ${actual}`
  );
}

function makeFloorBoxState(
  opts?: {
    widthFt?: number;
    heightFt?: number;
    wallHeightFt?: number;
    envelope?: ExteriorEnvelopeSpec;
    includeWindow?: boolean;
  }
): FloorplanState {
  const base = createBlankProject();
  const w = opts?.widthFt ?? 20;
  const d = opts?.heightFt ?? 10;
  const h = opts?.wallHeightFt ?? 9;
  const env: ExteriorEnvelopeSpec = opts?.envelope ?? {
    sheathing: 'osb_7_16',
    wrb: 'separate_housewrap',
    cladding: 'vinyl_siding',
  };
  const nodes = [
    { id: 'n1', x: 0, y: 0 },
    { id: 'n2', x: w, y: 0 },
    { id: 'n3', x: w, y: d },
    { id: 'n4', x: 0, y: d },
  ];
  const walls = [
    { id: 'w1', startNodeId: 'n1', endNodeId: 'n2', height: h, thickness: 0.5, wallType: 'exterior_2x6' as const, exteriorEnvelope: env },
    { id: 'w2', startNodeId: 'n2', endNodeId: 'n3', height: h, thickness: 0.5, wallType: 'exterior_2x6' as const, exteriorEnvelope: env },
    { id: 'w3', startNodeId: 'n3', endNodeId: 'n4', height: h, thickness: 0.5, wallType: 'exterior_2x6' as const, exteriorEnvelope: env },
    { id: 'w4', startNodeId: 'n4', endNodeId: 'n1', height: h, thickness: 0.5, wallType: 'exterior_2x6' as const, exteriorEnvelope: env },
  ];
  const apertures = opts?.includeWindow
    ? [
        {
          id: 'ap1',
          wallId: 'w1',
          type: 'window_standard' as const,
          offset: 5,
          width: 4,
          height: 4,
          sillHeight: 3,
          exteriorTrimType: 'vinyl_brickmold' as const,
        },
      ]
    : [];
  return {
    ...base,
    nodes,
    walls,
    apertures,
    rooms: [
      {
        id: 'room-1',
        name: 'Main Space',
        nodeIds: ['n1', 'n2', 'n3', 'n4'],
        wallIds: ['w1', 'w2', 'w3', 'w4'],
        points: [
          { x: 0, y: 0 },
          { x: w, y: 0 },
          { x: w, y: d },
          { x: 0, y: d },
        ],
        centroid: { x: w / 2, y: d / 2 },
        floorFinish: 'hardwood' as const,
        area: w * d,
        perimeter: 2 * (w + d),
        ceilingHeight: h,
      },
    ],
    floorPlatform: {
      system: '2x10_spf',
      subfloor: 'osb_34_tg',
      joistSpacingInches: 16,
    },
  };
}

function createFloorProject(
  id: string,
  opts?: Parameters<typeof makeFloorBoxState>[0]
): ProjectDocument {
  const blank = createProjectDocument(createBlankProject(), id);
  return updateWorkspaceView(blank, blank.activeWorkspaceId, makeFloorBoxState(opts));
}

function makeUnderlay(status: 'verified' | 'preset_unverified' | 'uncalibrated'): UnderlayImage {
  return {
    src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    worldX: 0,
    worldY: 0,
    feetPerPixel: 0.05,
    opacity: 0.6,
    isVisible: true,
    isLocked: false,
    calibration:
      status === 'verified'
        ? { status: 'verified', method: 'two_point', verifiedAt: 1733500000000 }
        : status === 'preset_unverified'
        ? {
            status: 'preset_unverified',
            method: 'preset',
            presetId: 'imp_1_4',
            scaleLabel: '1/4" = 1\'-0"',
            worldFeetPerPaperInch: 4,
          }
        : { status: 'uncalibrated', method: 'none' },
  };
}

function makeElevationSurface(
  id: string,
  assemblyId: string,
  widthFt: number,
  heightFt: number,
  cladding: 'vinyl_siding' | 'brick_veneer' = 'vinyl_siding'
): ElevationSurfaceEntity {
  const poly = [
    { x: 0, y: 0 },
    { x: widthFt, y: 0 },
    { x: widthFt, y: heightFt },
    { x: 0, y: heightFt },
  ];
  return {
    kind: 'elevationSurface',
    id,
    physicalId: `phys_${id}`,
    assemblyId,
    polygon: poly,
    regions: [
      {
        id: `${id}_reg`,
        physicalId: `phys_${id}_reg`,
        polygon: poly,
        cladding,
      },
    ],
    divisions: [],
  };
}

test('EXT-AUTH-R1-A: Single-source Automatic resolution & multi-workspace family aggregation (Floor-only & Cladding-Only Elevation)', () => {
  // Two Floor workspaces (Level 1 + Level 2) -> both aggregate automatically
  let doc = createFloorProject('proj-1', { widthFt: 20, heightFt: 10, wallHeightFt: 9 });
  doc = addWorkspace(doc, 'ws-floor-2', 'Level 2', 'floor');
  doc = updateWorkspaceView(doc, 'ws-floor-2', makeFloorBoxState({ widthFt: 10, heightFt: 10, wallHeightFt: 9 }));

  const floorOnly = reconcileProjectExteriorEnvelope(doc);
  assert.equal(canReportProjectEstimate(doc), false);
  assert.equal(floorOnly.hasFloorWorkspaces, true);
  assert.equal(floorOnly.hasElevationWorkspaces, false);
  assert.equal(floorOnly.layers.cladding.selectedSource, 'floor');
  assert.equal(floorOnly.layers.cladding.policyOrigin, 'automatic');
  assert.equal(floorOnly.layers.cladding.eligibility, 'eligible');
  assert.ok(floorOnly.layers.cladding.measuredSubtotal > 0);
  assert.equal(floorOnly.layers.cladding.authoritativeTotal, floorOnly.layers.cladding.measuredSubtotal);
  // Both Floor workspaces contributed to the aggregated cladding contributions
  const claddingWsIds = new Set(
    floorOnly.layers.cladding.contributions
      .filter((c) => c.state === 'measured_valid')
      .map((c) => c.workspaceId)
  );
  assert.equal(claddingWsIds.size, 2);

  // Add an Elevation workspace in default Cladding Only mode (zero sheathing/WRB emitted by Elevation)
  doc = addWorkspace(doc, 'ws-elev-1', 'Front & Back Elevations', 'elevation');
  const asm: ElevationAssemblyRecord[] = [{ id: 'asm-1', name: 'Elevation 1' }];
  const ents: ElevationEntity[] = [makeElevationSurface('surf-1', 'asm-1', 40, 10)];
  doc = replaceElevationState(doc, 'ws-elev-1', asm, ents);

  const mixed = reconcileProjectExteriorEnvelope(doc);
  // Cladding has relevant Floor + relevant Elevation without saved policy -> Dual-Source Conflict (no automatic selection!)
  assert.equal(mixed.layers.cladding.selectedSource, 'unresolved_conflict');
  assert.equal(mixed.layers.cladding.policyOrigin, 'unset');
  assert.equal(mixed.layers.cladding.eligibility, 'ineligible');
  assert.equal(mixed.layers.cladding.authoritativeTotal, null);
  assert.equal(mixed.hasBlockingConflicts, true);

  // Sheathing & WRB remain Automatic -> Floor because Cladding-Only Elevation emits no relevant sheathing/WRB
  assert.equal(mixed.layers.sheathing.selectedSource, 'floor');
  assert.equal(mixed.layers.sheathing.policyOrigin, 'automatic');
  assert.equal(mixed.layers.sheathing.eligibility, 'eligible');
  assert.equal(mixed.layers.wrb.selectedSource, 'floor');
  assert.equal(mixed.layers.wrb.policyOrigin, 'automatic');
  assert.equal(mixed.layers.wrb.eligibility, 'eligible');
});

test('EXT-AUTH-R1-A: Automatic authority accounts for unresolved/scale-unverified Elevation (never silently auto-selects Floor) & separates measuredSubtotal vs authoritativeTotal', () => {
  let doc = createFloorProject('proj-scale', { widthFt: 20, heightFt: 10 });
  doc = addWorkspace(doc, 'ws-elev-1', 'North Elevation', 'elevation');
  const elevWs1State = { ...createBlankProject(), underlay: makeUnderlay('preset_unverified') };
  doc = updateWorkspaceView(doc, 'ws-elev-1', elevWs1State);
  doc = replaceElevationState(
    doc,
    'ws-elev-1',
    [{ id: 'asm-n', name: 'North' }],
    [makeElevationSurface('surf-n', 'asm-n', 30, 10)] // 300 SF unverified
  );

  // 1. Valid Floor + unverified-scale Elevation -> MUST be Dual-Source Conflict (not Automatic Floor!)
  const beforePolicy = reconcileProjectExteriorEnvelope(doc);
  assert.equal(beforePolicy.layers.cladding.hasRelevantFloor, true);
  assert.equal(beforePolicy.layers.cladding.hasRelevantElevation, true);
  assert.equal(beforePolicy.layers.cladding.selectedSource, 'unresolved_conflict');
  assert.equal(beforePolicy.layers.cladding.authoritativeTotal, null);
  // Local Elevation subtotal is still preserved for comparison
  approx(beforePolicy.layers.cladding.elevationMeasuredSubtotal, 300);

  // 2. Confirm Elevation authority + add a second verified Elevation workspace (400 SF) + confirm Complete coverage
  doc = addWorkspace(doc, 'ws-elev-2', 'South Elevation', 'elevation');
  doc = updateWorkspaceView(doc, 'ws-elev-2', { ...createBlankProject(), underlay: makeUnderlay('verified') });
  doc = replaceElevationState(
    doc,
    'ws-elev-2',
    [{ id: 'asm-s', name: 'South' }],
    [makeElevationSurface('surf-s', 'asm-s', 40, 10)] // 400 SF verified
  );

  const policy: ExteriorEnvelopeAuthorityPolicy = {
    mode: 'explicit',
    layers: { cladding: { source: 'elevation' } },
  };
  doc = replaceExteriorEnvelopeAuthority(doc, policy);

  // Workspace 2 (400 SF verified) is measured_valid; Workspace 1 (300 SF unverified) is unresolved_or_invalid (scale_unverified)
  // -> Partially Unresolved: measuredSubtotal === 400, authoritativeTotal === null!
  const partial = reconcileProjectExteriorEnvelope(doc);
  assert.equal(partial.layers.cladding.selectedSource, 'elevation');
  assert.equal(partial.layers.cladding.policyOrigin, 'confirmed');
  assert.equal(partial.layers.cladding.eligibility, 'partially_unresolved');
  approx(partial.layers.cladding.measuredSubtotal, 400);
  assert.equal(partial.layers.cladding.authoritativeTotal, null);
  approx(partial.layers.cladding.elevationMeasuredSubtotal, 700);
  assert.ok(partial.layers.cladding.issues.some((i) => i.code === 'scale_unverified' && i.severity === 'unresolved'));

  // 3. Verify Workspace 1's scale -> both Elevation workspaces aggregate (700 SF) & authoritativeTotal === 700 immediately!
  doc = selectWorkspace(doc, 'ws-elev-1');
  doc = updateWorkspaceView(doc, 'ws-elev-1', { ...createBlankProject(), underlay: makeUnderlay('verified') });
  const eligible = reconcileProjectExteriorEnvelope(doc);
  assert.equal(eligible.elevationWorkspaceCount, 2);
  assert.equal(eligible.layers.cladding.eligibility, 'eligible');
  approx(eligible.layers.cladding.measuredSubtotal, 700);
  approx(eligible.layers.cladding.authoritativeTotal!, 700);
});

test('EXT-AUTH-R1-A: Recommended split policy persists cleanly across workspace changes & pre-measured Floor cache matches standalone reconciliation', () => {
  let doc = createFloorProject('proj-rec');
  doc = addWorkspace(doc, 'ws-elev-1', 'Elevation 1', 'elevation');
  doc = replaceElevationState(
    doc,
    'ws-elev-1',
    [{ id: 'asm-1', name: 'Elevation 1' }],
    [makeElevationSurface('surf-1', 'asm-1', 20, 10)]
  );
  doc = replaceExteriorEnvelopeAuthority(doc, buildRecommendedAuthorityPolicy('Default split'));

  const standalone = reconcileProjectExteriorEnvelope(doc);
  assert.equal(standalone.elevationWorkspaceCount, 1);
  assert.equal(standalone.layers.cladding.selectedSource, 'elevation');
  assert.equal(standalone.layers.cladding.eligibility, 'eligible');
  approx(standalone.layers.cladding.authoritativeTotal!, 200);
  assert.equal(standalone.layers.sheathing.selectedSource, 'floor');
  assert.equal(standalone.layers.sheathing.eligibility, 'eligible');

  // Pre-measured Floor cache produces identical results without re-running measureFloor
  const floorByWorkspaceId = new Map(
    doc.workspaces
      .filter((w) => w.type === 'floor')
      .map((w) => [w.id, measureFloor(w.id, workspaceFloorplan(doc, w.id))] as const)
  );
  const cached = reconcileProjectExteriorEnvelope(doc, { floorByWorkspaceId });
  assert.deepEqual(cached, standalone);

  // Adding, removing, or reassigning Elevation drawings preserves saved layer authority
  doc = addWorkspace(doc, 'ws-elev-2', 'Elevation 2', 'elevation');
  doc = removeWorkspace(doc, 'ws-elev-2');
  const batch = applyProjectDrawingAssignments(doc, [
    {
      mode: 'existing',
      workspaceId: 'ws-elev-1',
      replacementApproved: true,
      underlay: makeUnderlay('verified'),
    },
  ]);
  assert.equal(batch.document.exteriorEnvelopeAuthority?.layers.cladding?.source, 'elevation');
  assert.equal(batch.document.exteriorEnvelopeAuthority?.layers.sheathing?.source, 'floor');
  assert.equal(batch.document.exteriorEnvelopeAuthority?.note, 'Default split');
});

test('EXT-AUTH-R1-A: Conservative project-level integrated-WRB specification conflict & strict openingTrim vs Elevation-exclusive linear routing', () => {
  // Floor has integrated WRB sheathing + exterior window trim
  let doc = createFloorProject('proj-wrb', {
    envelope: {
      sheathing: 'integrated_wrb_sheathing',
      wrb: 'integrated',
      cladding: 'vinyl_siding',
    },
    includeWindow: true,
  });
  doc = addWorkspace(doc, 'ws-elev-1', 'Elevations', 'elevation');

  const asm: ElevationAssemblyRecord[] = [
    { id: 'asm-1', name: 'Elevation 1', defaultEnvelope: { ...FULL_ENVELOPE_ELEVATION_DEFAULTS } },
  ];
  const surf = makeElevationSurface('surf-1', 'asm-1', 20, 10);
  const opening: ElevationOpeningEntity = {
    kind: 'elevationOpening',
    id: 'op-1',
    physicalId: 'phys-op-1',
    assemblyId: 'asm-1',
    hostSurfaceId: 'surf-1',
    openingType: 'window',
    polygon: [
      { x: 2, y: 2 },
      { x: 6, y: 2 },
      { x: 6, y: 6 },
      { x: 2, y: 6 },
    ],
    deductions: { ...DEFAULT_ELEVATION_OPENING_DEDUCTIONS },
    exteriorTrim: { applicability: 'included', profile: 'perimeter', material: '1x4 PVC' },
  };
  const exclusiveTrimBand: ElevationLinearEntity = {
    kind: 'elevationLinear',
    id: 'lin-band',
    physicalId: 'phys-lin-band',
    assemblyId: 'asm-1',
    hostSurfaceId: 'surf-1',
    category: 'trim_band',
    points: [
      { x: 0, y: 5 },
      { x: 20, y: 5 },
    ],
    material: '1x6 SmartSide',
  };
  doc = replaceElevationState(doc, 'ws-elev-1', asm, [surf, opening, exclusiveTrimBand]);

  // Set Sheathing -> Floor (Integrated WRB), WRB -> Elevation (Separate Housewrap!), OpeningTrim -> Floor, Cladding -> Elevation
  doc = replaceExteriorEnvelopeAuthority(doc, {
    mode: 'explicit',
    layers: {
      sheathing: { source: 'floor' },
      wrb: { source: 'elevation' },
      cladding: { source: 'elevation' },
      openingTrim: { source: 'floor' },
    },
  });

  const ledger = reconcileProjectExteriorEnvelope(doc);

  // 1. Integrated-WRB specification conflict blocks WRB authoritativeTotal
  assert.equal(ledger.layers.wrb.eligibility, 'ineligible');
  assert.equal(ledger.layers.wrb.authoritativeTotal, null);
  assert.ok(
    ledger.issues.some((i) => i.code === 'integrated_wrb_spec_conflict' && i.severity === 'conflict')
  );

  // 2. OpeningTrim is governed strictly by Floor; Elevation opt-in opening trim (16 LF) is superseded
  //    AND must NEVER appear in elevationExclusiveLinear!
  assert.equal(ledger.layers.openingTrim.selectedSource, 'floor');
  assert.equal(ledger.layers.openingTrim.eligibility, 'eligible');
  assert.ok(ledger.layers.openingTrim.authoritativeTotal! > 0);
  // Elevation-exclusive linear contains ONLY the 20 LF trim_band, NOT the 16 LF opening_trim!
  assert.equal(ledger.elevationExclusiveLinear.eligibility, 'eligible');
  approx(ledger.elevationExclusiveLinear.measuredSubtotal, 20);
  approx(ledger.elevationExclusiveLinear.authoritativeTotal!, 20);
  assert.ok(
    ledger.elevationExclusiveLinear.contributions.every(
      (c) => !c.code.includes('opening_trim')
    )
  );
});

test('EXT-AUTH-R1-A: Schema v3 persistence round-trip & strict validation rejects invalid authority policies', () => {
  let doc: ProjectDocument = createFloorProject('proj-persist');
  doc = replaceExteriorEnvelopeAuthority(doc, {
    mode: 'explicit',
    layers: {
      cladding: { source: 'elevation' },
      sheathing: { source: 'floor' },
      wrb: { source: 'excluded', exclusionReason: 'Existing housewrap retained' },
    },
    note: 'Owner-confirmed strategy',
  });

  const serialized = serializeProjectDocument(doc);
  const reloaded = readProjectDocument(JSON.parse(serialized));
  assert.deepEqual(reloaded.exteriorEnvelopeAuthority, doc.exteriorEnvelopeAuthority);

  // Gracefully tolerates legacy elevationCoverage property from prior v2.16.3 saves
  assert.doesNotThrow(() =>
    validateExteriorEnvelopeAuthority({
      mode: 'explicit',
      layers: { cladding: { source: 'elevation' } },
      elevationCoverage: 'partial_unresolved',
    })
  );

  // Invalid: excluded without reason
  assert.throws(() =>
    validateExteriorEnvelopeAuthority({
      mode: 'explicit',
      layers: { cladding: { source: 'excluded', exclusionReason: '   ' } },
    })
  );
  // Invalid: unsupported layer key
  assert.throws(() =>
    validateExteriorEnvelopeAuthority({
      mode: 'explicit',
      layers: { roofing: { source: 'floor' } },
    })
  );
});
