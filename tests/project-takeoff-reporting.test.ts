import test from 'node:test';
import assert from 'node:assert/strict';

import { createBlankProject } from '../src/engine/samplePlans';
import {
  createProjectDocument,
  deserializeProjectDocument,
  serializeProjectDocument,
  workspaceFloorplan,
} from '../src/engine/projectDocument';
import {
  addWorkspace,
  canReportProjectEstimate,
  canReportProjectTakeoff,
  replaceExteriorEnvelopeAuthority,
  replaceSpecialistEntities,
  replaceTakeoffReporting,
  selectWorkspace,
  setScopeAssignment,
  updateWorkspaceView,
} from '../src/engine/workspaceController';
import {
  buildMaterialVariantKey,
  resolveMaterialCatalogueDefinition,
} from '../src/engine/reporting/materialCatalogue';
import { computeRowPurchasingConversion } from '../src/engine/reporting/purchasingConversions';
import { buildProjectTakeoffReport } from '../src/engine/reporting/projectTakeoffEngine';
import { generateTakeoffCsv } from '../src/utils/takeoffCsvExport';
import type { RoofEntity } from '../src/engine/measurements/measurementTypes';

function makeRectangularFloorDoc() {
  const blank = createBlankProject();
  let doc = createProjectDocument(blank, 'floor-1');
  const floor = workspaceFloorplan(doc, 'floor-1');
  // 20' x 10' closed exterior wall box (perimeter 60 LF, 8' tall)
  const nodes = [
    { id: 'n1', x: 0, y: 0 },
    { id: 'n2', x: 20, y: 0 },
    { id: 'n3', x: 20, y: 10 },
    { id: 'n4', x: 0, y: 10 },
  ];
  const wallBase = {
    height: 8,
    thickness: 0.5,
    wallType: 'exterior_2x6' as const,
    exteriorEnvelope: {
      sheathing: 'osb_7_16' as const,
      wrb: 'separate_housewrap' as const,
      cladding: 'vinyl_siding' as const,
    },
  };
  const walls = [
    { id: 'w1', startNodeId: 'n1', endNodeId: 'n2', ...wallBase },
    { id: 'w2', startNodeId: 'n2', endNodeId: 'n3', ...wallBase },
    { id: 'w3', startNodeId: 'n3', endNodeId: 'n4', ...wallBase },
    { id: 'w4', startNodeId: 'n4', endNodeId: 'n1', ...wallBase },
  ];
  const rooms = [
    {
      id: 'r1',
      name: 'Main Room',
      nodeIds: ['n1', 'n2', 'n3', 'n4'],
      wallIds: ['w1', 'w2', 'w3', 'w4'],
      points: [
        { x: 0, y: 0 },
        { x: 20, y: 0 },
        { x: 20, y: 10 },
        { x: 0, y: 10 },
      ],
      centroid: { x: 10, y: 5 },
      area: 200,
      perimeter: 60,
      ceilingHeight: 8,
      floorFinish: 'hardwood' as const,
    },
  ];
  doc = updateWorkspaceView(doc, 'floor-1', {
    ...floor,
    nodes,
    walls,
    rooms,
  });
  return doc;
}

test('C.2A Schema v3 persistence, validation & reporting gates', () => {
  const blank = createBlankProject();
  const doc = createProjectDocument(blank, 'floor-1');

  // Legacy financial estimator gate remains false; C.2 takeoff gate is true
  assert.equal(canReportProjectEstimate(doc), false);
  assert.equal(canReportProjectTakeoff(doc), true);

  // Valid takeoffReporting round-trips cleanly
  const updated = replaceTakeoffReporting(doc, {
    purchasing: {
      tradeWasteOverrides: { lumber_framing: 12 },
      stockPresets: {
        plateStockLengthFt: 16,
        drywallSheetAreaSf: 40,
        concreteOrderIncrementCy: 0.25,
        enablePlateStockSnapping: true,
        confirmedPresets: { plateStockLengthFt: true },
      },
    },
    manualItems: [
      {
        id: 'man-site-1',
        tradePackageId: 'site_manual',
        domain: 'site',
        specification: '3/4" Clear Gravel Driveway Base',
        quantity: 14.5,
        unit: 'CY',
        sourceReference: 'Site Plan A-01',
        note: 'Confirmed with civil note',
      },
      {
        id: 'man-site-2',
        tradePackageId: 'site_manual',
        domain: 'site',
        specification: 'Rear Patio Pavers',
        quantity: 250,
        unit: 'SF',
        sourceReference: 'Landscape Note L-1',
        excluded: true,
        exclusionReason: 'Owner supplying separately',
      },
    ],
  });

  const roundTripped = deserializeProjectDocument(serializeProjectDocument(updated));
  assert.equal(roundTripped.takeoffReporting?.manualItems?.length, 2);
  assert.equal(roundTripped.takeoffReporting?.purchasing?.stockPresets?.drywallSheetAreaSf, 40);
  assert.equal(roundTripped.takeoffReporting?.purchasing?.stockPresets?.confirmedPresets?.plateStockLengthFt, true);

  // Validation rejects invalid manual items and unsupported rate sources
  assert.throws(() =>
    replaceTakeoffReporting(doc, {
      manualItems: [
        {
          id: 'bad-zero',
          tradePackageId: 'site_manual',
          domain: 'site',
          specification: 'Zero Qty Item',
          quantity: 0,
          unit: 'EA',
          sourceReference: 'Note 1',
        },
      ],
    })
  );

  assert.throws(() =>
    replaceTakeoffReporting(doc, {
      manualItems: [
        {
          id: 'bad-excl',
          tradePackageId: 'site_manual',
          domain: 'site',
          specification: 'Excluded No Reason',
          quantity: 5,
          unit: 'EA',
          sourceReference: 'Note 2',
          excluded: true,
        },
      ],
    })
  );

  assert.throws(() =>
    replaceTakeoffReporting(doc, {
      pricingSnapshot: {
        currency: 'CAD',
        entries: {
          'k1': {
            materialRate: 2.5,
            unit: 'SF',
            // @ts-expect-error testing runtime rejection of removed supplier_sync source
            source: 'supplier_sync',
          },
        },
      },
    })
  );
});

test('C.2A materialCatalogue identity separation & unmapped code protection', () => {
  const wallSheathing = resolveMaterialCatalogueDefinition('floor.wall.sheathing.osb_7_16.sf', 'SF');
  const rimSheathing = resolveMaterialCatalogueDefinition('floor.platform.rim_envelope.sheathing.sf', 'SF');
  assert.equal(wallSheathing.catalogueKey, rimSheathing.catalogueKey);
  assert.equal(wallSheathing.tradePackageId, 'exterior_envelope');

  const k1 = buildMaterialVariantKey({
    catalogueKey: wallSheathing.catalogueKey,
    specification: '7/16" OSB Sheathing',
    purchasingAttributesKey: 'Standard',
    constructionUse: wallSheathing.constructionUse,
    unit: 'SF',
  });
  const k2 = buildMaterialVariantKey({
    catalogueKey: rimSheathing.catalogueKey,
    specification: '7/16" OSB Sheathing',
    purchasingAttributesKey: 'Standard',
    constructionUse: rimSheathing.constructionUse,
    unit: 'SF',
  });
  assert.equal(k1, k2, 'Equivalent material specs from different source codes share one materialVariantKey');

  const unknown = resolveMaterialCatalogueDefinition('custom.experimental.widget', 'SF');
  assert.equal(unknown.isMapped, false);
  assert.equal(unknown.catalogueKey, 'unmapped::custom.experimental.widget');
  assert.equal(unknown.wasteConversionPolicy, 'conversion_undefined');
  assert.equal(unknown.suggestedWastePercent, 0);
});

test('C.2A purchasing conversions: 16ft plate snapping, assumed vs confirmed presets, joist protection, withheld blocking', () => {
  // 142 LF plates + 10% suggested waste = 156.2 LF -> ceil(156.2 / 16) = 10 sticks (160 LF ordered)
  const assumed = computeRowPurchasingConversion({
    materialVariantKey: 'lumber.wall_plates::2x6::standard::plates::LF',
    tradePackageId: 'lumber_framing',
    measurementUnit: 'LF',
    authoritativeQuantity: 142,
    wasteConversionPolicy: 'waste_applicable',
    suggestedWastePercent: 10,
    conversionKind: 'plate_sticks',
  });
  assert.equal(assumed.wastePercent, 10);
  assert.equal(assumed.wasteSource, 'suggested_default');
  assert.ok(Math.abs((assumed.adjustedQuantity ?? 0) - 156.2) < 1e-9);
  assert.equal(assumed.finalPurchaseQuantity, 10);
  assert.equal(assumed.finalPurchaseUnit, "sticks (16')");
  assert.equal(assumed.conversionConfidence, 'default_preset_assumed');

  // Selecting 12' preset without explicit confirmation still stays default_preset_assumed
  const unconfirmed12 = computeRowPurchasingConversion({
    materialVariantKey: 'lumber.wall_plates::2x6::standard::plates::LF',
    tradePackageId: 'lumber_framing',
    measurementUnit: 'LF',
    authoritativeQuantity: 142,
    wasteConversionPolicy: 'waste_applicable',
    suggestedWastePercent: 10,
    conversionKind: 'plate_sticks',
    purchasingConfig: {
      stockPresets: { plateStockLengthFt: 12 },
    },
  });
  assert.equal(unconfirmed12.finalPurchaseQuantity, Math.ceil(156.2 / 12));
  assert.equal(unconfirmed12.conversionConfidence, 'default_preset_assumed');

  // Explicit confirmation promotes to confirmed_product_spec
  const confirmed16 = computeRowPurchasingConversion({
    materialVariantKey: 'lumber.wall_plates::2x6::standard::plates::LF',
    tradePackageId: 'lumber_framing',
    measurementUnit: 'LF',
    authoritativeQuantity: 142,
    wasteConversionPolicy: 'waste_applicable',
    suggestedWastePercent: 10,
    conversionKind: 'plate_sticks',
    purchasingConfig: {
      stockPresets: { plateStockLengthFt: 16, confirmedPresets: { plateStockLengthFt: true } },
    },
  });
  assert.equal(confirmed16.conversionConfidence, 'confirmed_product_spec');

  // Pre-counted Floor joists (waste_already_included): 0% waste default, no double conversion; explicit override flags warning
  const joistsDefault = computeRowPurchasingConversion({
    materialVariantKey: 'lumber.floor_joists_count::2x10::standard::joists::EA',
    tradePackageId: 'lumber_framing',
    measurementUnit: 'EA',
    authoritativeQuantity: 24,
    wasteConversionPolicy: 'waste_already_included',
    suggestedWastePercent: 0,
    conversionKind: 'none',
  });
  assert.equal(joistsDefault.wastePercent, 0);
  assert.equal(joistsDefault.finalPurchaseQuantity, 24);
  assert.equal(joistsDefault.overrideOnPreCountedWarning, false);

  const joistsOverride = computeRowPurchasingConversion({
    materialVariantKey: 'lumber.floor_joists_count::2x10::standard::joists::EA',
    tradePackageId: 'lumber_framing',
    measurementUnit: 'EA',
    authoritativeQuantity: 24,
    wasteConversionPolicy: 'waste_already_included',
    suggestedWastePercent: 0,
    conversionKind: 'none',
    purchasingConfig: {
      rowWasteOverrides: { 'lumber.floor_joists_count::2x10::standard::joists::EA': 10 },
    },
  });
  assert.equal(joistsOverride.overrideOnPreCountedWarning, true);
  assert.equal(joistsOverride.finalPurchaseQuantity, 27);

  // Withheld quantity NEVER enters purchasing conversion
  const withheld = computeRowPurchasingConversion({
    materialVariantKey: 'envelope.exterior_cladding::vinyl::standard::cladding::SF',
    tradePackageId: 'exterior_envelope',
    measurementUnit: 'SF',
    authoritativeQuantity: null,
    wasteConversionPolicy: 'waste_applicable',
    suggestedWastePercent: 10,
    conversionKind: 'siding_squares',
  });
  assert.equal(withheld.adjustedQuantity, null);
  assert.equal(withheld.finalPurchaseQuantity, null);
  assert.equal(withheld.pricingQuantity, null);
});

test('C.2A decouples waste from legacy settings.wasteFactorPercentage & enforces non-reclaiming EXT-AUTH-R1-A workspace filtering', () => {
  let doc = makeRectangularFloorDoc();

  // Crank legacy estimator wasteFactorPercentage to 42% — C.2 must ignore it completely!
  const floorState = workspaceFloorplan(doc, 'floor-1');
  doc = updateWorkspaceView(doc, 'floor-1', {
    ...floorState,
    settings: { ...floorState.settings, wasteFactorPercentage: 42 },
  });

  // Add an Elevation workspace with a 10x10 (100 SF) Vinyl Siding surface
  doc = addWorkspace(doc, 'elev-1', 'Front Elevation', 'elevation');
  doc = {
    ...doc,
    workspaces: doc.workspaces.map((w) =>
      w.id === 'elev-1'
        ? {
            ...w,
            elevationAssemblies: [
              {
                id: 'ea-1',
                name: 'Front Facade',
                defaultEnvelope: {
                  sheathing: 'none',
                  wrb: 'none',
                  cladding: 'vinyl_siding',
                },
              },
            ],
            elevationEntities: [
              {
                id: 'surf-1',
                physicalId: 'phys-surf-1',
                kind: 'elevationSurface',
                assemblyId: 'ea-1',
                label: 'Main Wall',
                polygon: [
                  { x: 0, y: 0 },
                  { x: 10, y: 0 },
                  { x: 10, y: 10 },
                  { x: 0, y: 10 },
                ],
                divisions: [],
                regions: [
                  {
                    id: 'reg-1',
                    physicalId: 'phys-reg-1',
                    label: 'Region 1',
                    cladding: 'vinyl_siding' as const,
                    polygon: [
                      { x: 0, y: 0 },
                      { x: 10, y: 0 },
                      { x: 10, y: 10 },
                      { x: 0, y: 10 },
                    ],
                  },
                ],
              },
            ],
          }
        : w
    ),
  };

  // Assign cladding strictly to Elevation, sheathing & wrb to Floor
  doc = replaceExteriorEnvelopeAuthority(doc, {
    mode: 'explicit',
    layers: {
      cladding: { source: 'elevation' },
      sheathing: { source: 'floor' },
      wrb: { source: 'floor' },
      openingTrim: { source: 'floor' },
    },
  });

  // Full project report: cladding comes ONLY from Elevation (100 SF), not Floor (480 SF)
  const fullReport = buildProjectTakeoffReport(doc, { scopeMode: 'project' });
  const claddingRows = fullReport.rows.filter((r) => r.catalogueKey === 'envelope.exterior_cladding');
  assert.equal(claddingRows.length, 1);
  assert.ok(Math.abs(claddingRows[0].measuredSubtotal - 100) < 1e-6);
  assert.equal(claddingRows[0].wastePercent, 10, 'Uses C.2 10% suggested waste, NOT legacy 42%');

  // CRITICAL: Filtering to Single Workspace = floor-1 must NOT reclaim Floor's superseded cladding!
  const floorOnlyReport = buildProjectTakeoffReport(doc, {
    scopeMode: 'workspace',
    workspaceIds: ['floor-1'],
  });
  const floorOnlyCladding = floorOnlyReport.rows.filter(
    (r) => r.catalogueKey === 'envelope.exterior_cladding'
  );
  assert.equal(
    floorOnlyCladding.length,
    0,
    'Filtered Floor workspace must never reclaim cladding assigned to Elevation by EXT-AUTH-R1-A'
  );
  // Floor sheathing IS still present on floor-only report
  const floorOnlySheathing = floorOnlyReport.rows.filter(
    (r) => r.catalogueKey === 'envelope.exterior_sheathing'
  );
  assert.equal(floorOnlySheathing.length, 1);
  assert.equal(floorOnlySheathing[0].status, 'authoritative');
});

test('C.2A 4-level scoped completeness: unverified Elevation does not invalidate verified Roofing trade package', () => {
  let doc = makeRectangularFloorDoc();

  // Add Roof workspace with a valid 20'x10' flat roof plane (200 SF covering)
  doc = addWorkspace(doc, 'roof-1', 'Main Roof', 'roof');
  const roofEntities: RoofEntity[] = [
    {
      id: 'rp-1',
      physicalId: 'phys-rp-1',
      assemblyId: 'asm-roof-1',
      source: { reference: 'Roof Plan A-03' },
      kind: 'roofPlane',
      polygon: [
        { x: 0, y: 0 },
        { x: 20, y: 0 },
        { x: 20, y: 10 },
        { x: 0, y: 10 },
      ],
      pitchRise: 0,
      slopeDegrees: 0,
      elevationFt: 10,
    },
  ];
  doc = selectWorkspace(doc, 'roof-1');
  doc = replaceSpecialistEntities(doc, 'roof-1', roofEntities);
  doc = setScopeAssignment(doc, 'roof', { status: 'assigned', workspaceIds: ['roof-1'] });

  // Add Elevation workspace with UNVERIFIED underlay scale (UWS-PRJ-08)
  doc = addWorkspace(doc, 'elev-1', 'Unverified Elevation', 'elevation');
  doc = {
    ...doc,
    workspaces: doc.workspaces.map((w) =>
      w.id === 'elev-1'
        ? {
            ...w,
            geometry: {
              ...w.geometry,
              underlay: {
                src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
                worldX: 0,
                worldY: 0,
                feetPerPixel: 0.1,
                opacity: 0.5,
                isVisible: true,
                isLocked: true,
                calibration: {
                  status: 'preset_unverified',
                  method: 'preset',
                  worldFeetPerPaperInch: 4,
                  scaleLabel: '1/4" = 1\'-0"',
                },
              },
            },
            elevationAssemblies: [
              {
                id: 'ea-1',
                name: 'Front',
                defaultEnvelope: { sheathing: 'none', wrb: 'none', cladding: 'vinyl_siding' },
              },
            ],
            elevationEntities: [
              {
                id: 'surf-1',
                physicalId: 'phys-surf-1',
                kind: 'elevationSurface',
                assemblyId: 'ea-1',
                label: 'Wall',
                polygon: [
                  { x: 0, y: 0 },
                  { x: 10, y: 0 },
                  { x: 10, y: 10 },
                  { x: 0, y: 10 },
                ],
                divisions: [],
                regions: [
                  {
                    id: 'reg-1',
                    physicalId: 'phys-reg-1',
                    label: 'R1',
                    cladding: 'vinyl_siding' as const,
                    polygon: [
                      { x: 0, y: 0 },
                      { x: 10, y: 0 },
                      { x: 10, y: 10 },
                      { x: 0, y: 10 },
                    ],
                  },
                ],
              },
            ],
          }
        : w
    ),
  };

  doc = replaceExteriorEnvelopeAuthority(doc, {
    mode: 'explicit',
    layers: {
      cladding: { source: 'elevation' },
      sheathing: { source: 'floor' },
      wrb: { source: 'floor' },
      openingTrim: { source: 'floor' },
    },
  });

  // Add manual Site item + excluded Site item
  doc = replaceTakeoffReporting(doc, {
    manualItems: [
      {
        id: 'site-gravel',
        tradePackageId: 'site_manual',
        domain: 'site',
        specification: 'Driveway Granular A',
        quantity: 20,
        unit: 'CY',
        sourceReference: 'Site Plan A-01',
      },
      {
        id: 'site-fence',
        tradePackageId: 'site_manual',
        domain: 'site',
        specification: 'Cedar Privacy Fence',
        quantity: 120,
        unit: 'LF',
        sourceReference: 'Site Plan A-01',
        excluded: true,
        exclusionReason: 'Deferred to phase 2',
      },
    ],
  });

  const report = buildProjectTakeoffReport(doc, { scopeMode: 'project' });

  // Overall project is partial because Elevation scale is unverified
  assert.equal(report.completeness.status, 'partial');
  assert.equal(report.completeness.unverifiedWorkspaceCount, 1);

  // Roofing trade package is STILL completely authoritative!
  const roofingSummary = report.tradeSummaries.find((t) => t.tradePackageId === 'roofing')!;
  assert.equal(roofingSummary.status, 'complete');
  const roofCovering = report.rows.find((r) => r.catalogueKey === 'roof.covering_sloped')!;
  assert.equal(roofCovering.status, 'authoritative');
  assert.ok(Math.abs((roofCovering.authoritativeQuantity ?? 0) - 200) < 1e-6);
  assert.equal(roofCovering.pricingBasisUnit, 'SQ');
  assert.equal(roofCovering.finalPurchaseQuantity, 7); // 200 * 1.1 = 220 SF = 2.2 SQ -> ceil(2.2 * 3) = 7 bundles

  // Empty Electrical trade is explicitly 'not_quantified' (never 0 required)
  const elecSummary = report.tradeSummaries.find((t) => t.tradePackageId === 'electrical')!;
  assert.equal(elecSummary.status, 'not_quantified');
  assert.ok(elecSummary.scopeDisclosure && elecSummary.scopeDisclosure.length > 0);

  // Trade-filtered Roofing report is clean and complete
  const roofOnlyReport = buildProjectTakeoffReport(doc, {
    scopeMode: 'project',
    tradePackageIds: ['roofing'],
  });
  assert.ok(roofOnlyReport.rows.every((r) => r.tradePackageId === 'roofing'));
  assert.equal(roofOnlyReport.completeness.status, 'complete');

  // Manual Site item appears with provenance; excluded item is in exclusions only
  const manualRows = report.rows.filter((r) => r.origin === 'manual_sourced');
  assert.equal(manualRows.length, 1);
  assert.equal(manualRows[0].sourceProvenance[0].sourceReference, 'Site Plan A-01');
  assert.ok(
    report.exclusions.some((e) => e.source === 'manual_item' && e.reason === 'Deferred to phase 2')
  );
});

test('C.2A routes window SF area and floor joist LF to Informational Equivalents so EA remains sole purchasable row', () => {
  let doc = makeRectangularFloorDoc();
  const floor = workspaceFloorplan(doc, 'floor-1');
  doc = updateWorkspaceView(doc, 'floor-1', {
    ...floor,
    apertures: [
      {
        id: 'win-1',
        wallId: 'w1',
        type: 'window_standard',
        offset: 0.5,
        width: 4,
        height: 4,
      },
    ],
    floorPlatform: {
      system: '2x10_spf',
      joistSpacingInches: 16,
      subfloor: 'osb_34_tg',
      framingDepthInches: 9.25,
    },
  });

  const report = buildProjectTakeoffReport(doc, { scopeMode: 'project' });

  // Windows: EA is the sole purchasable row; SF is routed to informationalRows
  const purchasableWindows = report.rows.filter(
    (r) => r.tradePackageId === 'windows_doors' && r.catalogueKey.includes('window')
  );
  assert.equal(purchasableWindows.length, 1);
  assert.equal(purchasableWindows[0].measurementUnit, 'EA');
  assert.equal(purchasableWindows[0].authoritativeQuantity, 1);
  assert.ok(
    report.informationalRows.some(
      (i) => i.tradePackageId === 'windows_doors' && i.unit === 'SF' && Math.abs(i.quantity - 16) < 1e-6
    ),
    'Window SF area must appear in informationalRows (non-additive)'
  );

  // Floor Joists: EA is the sole purchasable row; LF is routed to informationalRows
  const purchasableJoists = report.rows.filter((r) => r.catalogueKey.includes('floor_joists'));
  assert.equal(purchasableJoists.length, 1);
  assert.equal(purchasableJoists[0].measurementUnit, 'EA');
  assert.equal(purchasableJoists[0].wasteConversionPolicy, 'waste_already_included');
  assert.ok(
    report.informationalRows.some(
      (i) => i.tradePackageId === 'lumber_framing' && i.unit === 'LF' && i.quantity > 0
    ),
    'Floor joist LF must appear in informationalRows (non-additive)'
  );
});

test('C.2A tradeWasteOverrides applies strictly to waste_applicable rows, preserves row overrides, and leaves EA/pre-counted joists at 0%', () => {
  let doc = makeRectangularFloorDoc();
  const floor = workspaceFloorplan(doc, 'floor-1');
  doc = updateWorkspaceView(doc, 'floor-1', {
    ...floor,
    floorPlatform: {
      system: '2x10_spf',
      joistSpacingInches: 16,
      subfloor: 'osb_34_tg',
      framingDepthInches: 9.25,
    },
  });

  // First build baseline report to discover exact wall-plates materialVariantKey
  const baseline = buildProjectTakeoffReport(doc, { scopeMode: 'project' });
  const plateRow = baseline.rows.find((r) => r.catalogueKey === 'lumber.wall_plates');
  assert.ok(plateRow, 'Expected wall plates row');

  // Apply 15% trade waste to lumber_framing + 20% row override on wall plates
  doc = replaceTakeoffReporting(doc, {
    purchasing: {
      tradeWasteOverrides: { lumber_framing: 15 },
      rowWasteOverrides: { [plateRow.materialVariantKey]: 20 },
    },
  });

  const report = buildProjectTakeoffReport(doc, { scopeMode: 'project' });
  const subfloor = report.rows.find((r) => r.catalogueKey === 'lumber.subfloor_sheathing')!;
  const plates = report.rows.find((r) => r.catalogueKey === 'lumber.wall_plates')!;
  const studs = report.rows.find((r) => r.catalogueKey === 'lumber.wall_studs')!;
  const joists = report.rows.find((r) => r.catalogueKey === 'lumber.floor_joists_count')!;

  assert.equal(subfloor.wastePercent, 15);
  assert.equal(subfloor.wasteSource, 'trade_override');
  assert.equal(plates.wastePercent, 20);
  assert.equal(plates.wasteSource, 'row_override');
  assert.equal(studs.wastePercent, 0);
  assert.equal(studs.wasteSource, 'none');
  assert.equal(joists.wastePercent, 0);
  assert.equal(joists.wasteSource, 'none');
});

test('ELEV-PHOTO-R1 Takeoff CSV export carries site photo provenance metadata and Section 5 disclosure while preserving 15/20 schedule headers and byte-identical default output', () => {
  const doc = makeRectangularFloorDoc();
  const baseReport = buildProjectTakeoffReport(doc, { scopeMode: 'project' });
  const exportDateIso = '2026-12-28T12:00:00.000Z';

  // Ensure a clean report with zero issues for empty-Section-5 testing
  const reportWithoutIssues = { ...baseReport, issues: [] };

  const csvOmitted = generateTakeoffCsv({
    report: reportWithoutIssues,
    exportRows: reportWithoutIssues.rows,
    totalVisibleRowCount: reportWithoutIssues.rows.length,
    includePricing: false,
    exportDateIso,
  });
  const csvEmptyArray = generateTakeoffCsv({
    report: reportWithoutIssues,
    exportRows: reportWithoutIssues.rows,
    totalVisibleRowCount: reportWithoutIssues.rows.length,
    includePricing: false,
    exportDateIso,
    photoUnderlayWorkspaceNames: [],
  });

  // Omitted and empty array must be 100% byte-identical and contain no photo disclosure or Section 5
  assert.equal(csvEmptyArray, csvOmitted);
  assert.ok(!csvOmitted.includes('Site Photo Underlays'));
  assert.ok(!csvOmitted.includes('ELEV-PHOTO-R1'));
  assert.ok(!csvOmitted.includes('Unresolved Requirements, Scale Gates & Conflicts'));

  // With photo underlays on a report with no other issues (15-column unpriced mode)
  const photoNames = ['Front Elevation', 'Rear Elevation'];
  const csvWithPhotosUnpriced = generateTakeoffCsv({
    report: reportWithoutIssues,
    exportRows: reportWithoutIssues.rows,
    totalVisibleRowCount: reportWithoutIssues.rows.length,
    includePricing: false,
    exportDateIso,
    photoUnderlayWorkspaceNames: photoNames,
  });

  const unpricedLines = csvWithPhotosUnpriced.split('\n');
  assert.ok(
    unpricedLines.includes('Site Photo Underlays,Front Elevation; Rear Elevation'),
    'Section 1 must include Site Photo Underlays metadata row'
  );

  // Verify 15-column unpriced schedule header is completely intact
  const expected15Header =
    'Trade Package,Origin,Material Variant Key,Material & Specification,Construction Use,Purchasing Attributes,Provenance,1. Net Measured Qty,Measured Unit,2. Waste %,3. Adjusted Qty,4. Final Purchase Qty,Purchase Unit,Conversion Confidence,Status';
  assert.ok(
    unpricedLines.includes(expected15Header),
    '15-column unpriced schedule header must remain intact'
  );

  // Verify Section 5 is created and contains the ELEV-PHOTO-R1 informational row
  const section5TitleIdx = unpricedLines.indexOf('"Unresolved Requirements, Scale Gates & Conflicts"');
  assert.ok(section5TitleIdx > 0, 'Section 5 heading must be created when photo underlays are present');
  assert.equal(unpricedLines[section5TitleIdx + 1], 'Severity,Code,Workspace,Message');
  assert.equal(
    unpricedLines[section5TitleIdx + 2],
    'info,ELEV-PHOTO-R1,Front Elevation; Rear Elevation,Exterior elevation measurements derived from rectified site photo underlay(s); verify critical dimensions on site before ordering.'
  );

  // With photo underlays AND existing issues in 20-column priced mode
  const reportWithExistingIssue = {
    ...baseReport,
    issues: [
      {
        severity: 'unresolved' as const,
        code: 'TEST-UNRES-01',
        workspaceName: 'Main Floor',
        message: 'Sample pre-existing unresolved issue',
      },
    ],
  };
  const csvWithPhotosPriced = generateTakeoffCsv({
    report: reportWithExistingIssue,
    exportRows: reportWithExistingIssue.rows,
    totalVisibleRowCount: reportWithExistingIssue.rows.length,
    includePricing: true,
    exportDateIso,
    photoUnderlayWorkspaceNames: photoNames,
  });
  const pricedLines = csvWithPhotosPriced.split('\n');
  const expected20Header =
    `${expected15Header},Material Rate (CAD),Pricing Unit,Estimated Material Value (CAD),Pricing Status,Rate Source`;
  assert.ok(
    pricedLines.includes(expected20Header),
    '20-column priced schedule header must remain intact'
  );
  const pricedSection5Idx = pricedLines.indexOf('"Unresolved Requirements, Scale Gates & Conflicts"');
  assert.ok(pricedSection5Idx > 0);
  assert.equal(
    pricedLines[pricedSection5Idx + 2],
    'unresolved,TEST-UNRES-01,Main Floor,Sample pre-existing unresolved issue'
  );
  assert.equal(
    pricedLines[pricedSection5Idx + 3],
    'info,ELEV-PHOTO-R1,Front Elevation; Rear Elevation,Exterior elevation measurements derived from rectified site photo underlay(s); verify critical dimensions on site before ordering.'
  );
});
