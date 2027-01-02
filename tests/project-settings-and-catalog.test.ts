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
  setScopeAssignment,
  updateWorkspaceView,
} from '../src/engine/workspaceController';
import {
  STANDARD_MATERIAL_CATALOGUE_VARIANTS,
  findStandardCatalogueVariant,
} from '../src/engine/reporting/standardMaterialCatalog';
import {
  buildAutoSeededPricingSnapshotFromMaster,
  loadMasterMaterialCatalogue,
  saveMasterMaterialCatalogue,
} from '../src/engine/reporting/masterCatalogueStorage';
import { buildProjectTakeoffReport } from '../src/engine/reporting/projectTakeoffEngine';
import { resolveMaterialCatalogueDefinition } from '../src/engine/reporting/materialCatalogue';
import {
  exportMaterialCatalogueCsv,
  previewMaterialCatalogueCsvImport,
} from '../src/engine/reporting/materialCsvExchange';
import { generateTakeoffCsv } from '../src/utils/takeoffCsvExport';

test('C.2C pre-seeded standard material catalogue covers all 10 specialist trade packages with unique variant keys', () => {
  assert.ok(STANDARD_MATERIAL_CATALOGUE_VARIANTS.length >= 60);

  const seenKeys = new Set<string>();
  const trades = new Set<string>();
  for (const v of STANDARD_MATERIAL_CATALOGUE_VARIANTS) {
    assert.ok(!seenKeys.has(v.materialVariantKey), `Duplicate standard variant key: ${v.materialVariantKey}`);
    seenKeys.add(v.materialVariantKey);
    assert.notEqual(v.tradePackageLabel, 'Saved Catalogue Variants');
    trades.add(v.tradePackageId);
  }

  for (const expectedTrade of [
    'lumber_framing',
    'exterior_envelope',
    'roofing',
    'foundation_concrete',
    'insulation_thermal',
    'drywall_finishes',
    'windows_doors',
    'electrical',
    'plumbing',
    'hvac_mechanical',
  ]) {
    assert.ok(trades.has(expectedTrade), `Expected pre-seeded variants for ${expectedTrade}`);
  }

  // Verify lookup by variant key
  const first = STANDARD_MATERIAL_CATALOGUE_VARIANTS[0];
  assert.equal(findStandardCatalogueVariant(first.materialVariantKey)?.specification, first.specification);
});

test('C.2C Master Catalogue autoSeedNewProjects toggle & snapshot isolation', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  const sampleVariant = STANDARD_MATERIAL_CATALOGUE_VARIANTS[0];
  saveMasterMaterialCatalogue(
    {
      [sampleVariant.materialVariantKey]: {
        materialRate: 2.15,
        unit: sampleVariant.unit,
        source: 'manual_override',
      },
    },
    mockStorage,
    '2026-12-07T14:00:00Z',
    true
  );

  // Enabled -> new blank project receives a detached copy
  const seeded = buildAutoSeededPricingSnapshotFromMaster(mockStorage);
  assert.ok(seeded);
  assert.equal(seeded.entries[sampleVariant.materialVariantKey].materialRate, 2.15);

  // Mutating Master afterward must NOT mutate the detached project snapshot
  saveMasterMaterialCatalogue(
    {
      [sampleVariant.materialVariantKey]: {
        materialRate: 3.5,
        unit: sampleVariant.unit,
        source: 'manual_override',
      },
    },
    mockStorage,
    '2026-12-07T15:00:00Z',
    true
  );
  assert.equal(seeded.entries[sampleVariant.materialVariantKey].materialRate, 2.15);

  // Disabled -> returns undefined
  saveMasterMaterialCatalogue(loadMasterMaterialCatalogue(mockStorage).entries, mockStorage, '2026-12-07T15:05:00Z', false);
  assert.equal(buildAutoSeededPricingSnapshotFromMaster(mockStorage), undefined);
});

test('C.2C additive Client Name & Jobsite Address persist in Schema v3 and flow into Takeoff CSV alongside Scope Exclusions', () => {
  const blank = createBlankProject();
  let doc = createProjectDocument(blank, 'floor-1');
  const floor = workspaceFloorplan(doc, 'floor-1');
  doc = updateWorkspaceView(doc, 'floor-1', {
    ...floor,
    settings: {
      ...floor.settings,
      companyBranding: {
        companyName: 'Summit Custom Homes',
        estimatorName: 'J. Callen',
        projectNumber: '2026-042',
        clientName: 'Smith Residence',
        jobsiteAddress: '42 Maple Crescent, Barrie ON',
      },
    },
  });
  doc = setScopeAssignment(doc, 'site', {
    status: 'excluded',
    reason: 'Driveway and grading by others',
  });

  const roundTripped = deserializeProjectDocument(serializeProjectDocument(doc));
  assert.equal(roundTripped.settings.companyBranding?.clientName, 'Smith Residence');
  assert.equal(
    roundTripped.settings.companyBranding?.jobsiteAddress,
    '42 Maple Crescent, Barrie ON'
  );

  const report = buildProjectTakeoffReport(roundTripped, { scopeMode: 'project' });
  assert.ok(
    report.exclusions.some(
      (e) => e.source === 'scope_assignment' && e.reason === 'Driveway and grading by others'
    )
  );

  const csv = generateTakeoffCsv({
    report,
    exportRows: report.rows,
    totalVisibleRowCount: report.rows.length,
    includePricing: false,
    branding: roundTripped.settings.companyBranding,
    exportDateIso: '2026-12-07T15:00:00Z',
  });
  assert.ok(csv.includes('Client Name,Smith Residence'));
  assert.ok(csv.includes('Jobsite Address,"42 Maple Crescent, Barrie ON"'));
  assert.ok(csv.includes('Driveway and grading by others'));
});

test('QA-B2-02: Vinyl Horizontal vs Board & Batten siding and Single-Hung/Double-Hung/Awning windows round-trip in Schema v3 and route distinctly in C.2 Takeoff & Master Catalogue', () => {
  const lapVariant = STANDARD_MATERIAL_CATALOGUE_VARIANTS.find(
    (v) => v.specification === 'Vinyl Horizontal / Lap Siding'
  );
  const bbVariant = STANDARD_MATERIAL_CATALOGUE_VARIANTS.find(
    (v) => v.specification === 'Vinyl Board & Batten / Vertical Siding'
  );
  assert.ok(lapVariant, 'Expected Vinyl Horizontal / Lap Siding in pre-seeded catalogue');
  assert.ok(bbVariant, 'Expected Vinyl Board & Batten / Vertical Siding in pre-seeded catalogue');
  assert.notEqual(lapVariant.materialVariantKey, bbVariant.materialVariantKey);

  for (const expectedWin of ['Single-Hung Window', 'Double-Hung Window', 'Awning Window']) {
    assert.ok(
      STANDARD_MATERIAL_CATALOGUE_VARIANTS.some((v) => v.specification === expectedWin),
      `Expected ${expectedWin} in pre-seeded catalogue`
    );
  }

  const blank = createBlankProject();
  let doc = createProjectDocument(blank, 'floor-1');
  const baseFloor = {
    ...workspaceFloorplan(doc, 'floor-1'),
    nodes: [
      { id: 'n1', x: 0, y: 0 },
      { id: 'n2', x: 20, y: 0 },
      { id: 'n3', x: 20, y: 15 },
      { id: 'n4', x: 0, y: 15 },
    ],
    walls: [
      { id: 'w1', startNodeId: 'n1', endNodeId: 'n2', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, exteriorEnvelope: { sheathing: 'osb_7_16' as const, wrb: 'separate_housewrap' as const, cladding: 'vinyl_siding' as const } },
      { id: 'w2', startNodeId: 'n2', endNodeId: 'n3', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, exteriorEnvelope: { sheathing: 'osb_7_16' as const, wrb: 'separate_housewrap' as const, cladding: 'vinyl_board_batten' as const } },
      { id: 'w3', startNodeId: 'n3', endNodeId: 'n4', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, exteriorEnvelope: { sheathing: 'osb_7_16' as const, wrb: 'separate_housewrap' as const, cladding: 'vinyl_siding' as const } },
      { id: 'w4', startNodeId: 'n4', endNodeId: 'n1', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const, exteriorEnvelope: { sheathing: 'osb_7_16' as const, wrb: 'separate_housewrap' as const, cladding: 'vinyl_board_batten' as const } },
    ],
    apertures: [
      { id: 'a1', wallId: 'w1', offset: 2, width: 3, height: 4, sillHeight: 3, type: 'window_standard' as const, windowStyle: 'single_hung' as const },
      { id: 'a2', wallId: 'w1', offset: 8, width: 3, height: 4, sillHeight: 3, type: 'window_standard' as const, windowStyle: 'double_hung' as const },
      { id: 'a3', wallId: 'w1', offset: 14, width: 3, height: 2, sillHeight: 5, type: 'window_standard' as const, windowStyle: 'awning' as const },
    ],
  };

  doc = updateWorkspaceView(doc, 'floor-1', baseFloor);
  const roundTripped = deserializeProjectDocument(serializeProjectDocument(doc));
  const report = buildProjectTakeoffReport(roundTripped, { scopeMode: 'project' });

  const extCladdingRows = report.rows.filter((r) => r.catalogueKey === 'envelope.exterior_cladding');
  const claddingSpecs = extCladdingRows.map((r) => r.specification).sort();
  assert.deepEqual(claddingSpecs, [
    'Vinyl Board & Batten / Vertical Siding',
    'Vinyl Horizontal / Lap Siding',
  ]);

  const windowRows = report.rows.filter((r) => r.catalogueKey === 'openings.windows_count');
  const windowSpecs = windowRows.map((r) => r.specification).sort();
  assert.deepEqual(windowSpecs, [
    '36" × 24" Awning Window',
    '36" × 48" Double-Hung Window',
    '36" × 48" Single-Hung Window',
  ]);
});

test('C.2C + SITE-C1D-A/B + FND-BLK-PIER-R1 + WETROOM-R1 + Site Deck Framing + Shared Utility Trench + Floor Beam/Truss standard catalogue alignment: 218 mapped rows (213 preserved + 5 Floor Beam/Truss variants), zero unmapped entries, and full CSV round-trip', () => {
  assert.equal(STANDARD_MATERIAL_CATALOGUE_VARIANTS.length, 218);

  const floorBeamTrussVariants = STANDARD_MATERIAL_CATALOGUE_VARIANTS.slice(213);
  const utilityServiceVariants = STANDARD_MATERIAL_CATALOGUE_VARIANTS.slice(198, 213);
  const deckFramingVariants = STANDARD_MATERIAL_CATALOGUE_VARIANTS.slice(184, 198);
  const wetroomVariants = STANDARD_MATERIAL_CATALOGUE_VARIANTS.slice(163, 184);
  const fndCmuPierVariants = STANDARD_MATERIAL_CATALOGUE_VARIANTS.slice(157, 163);
  const coreVariants = STANDARD_MATERIAL_CATALOGUE_VARIANTS.slice(0, 114);
  const siteVariants = STANDARD_MATERIAL_CATALOGUE_VARIANTS.slice(114, 157);
  assert.equal(coreVariants.length, 114);
  assert.equal(siteVariants.length, 43);
  assert.equal(fndCmuPierVariants.length, 6);
  assert.equal(wetroomVariants.length, 21);
  assert.equal(deckFramingVariants.length, 14);
  assert.equal(utilityServiceVariants.length, 15);
  assert.equal(floorBeamTrussVariants.length, 5);

  assert.deepEqual(
    floorBeamTrussVariants.map((v) => v.materialVariantKey),
    [
      'lumber.structural_beams::2x10 spf structural beam::standard::structural beams::LF',
      'lumber.structural_beams::2x12 spf structural beam::standard::structural beams::LF',
      'lumber.structural_beams::w8 steel i-beam::standard::structural beams::LF',
      'lumber.structural_beams::glulam structural beam::standard::structural beams::LF',
      'lumber.floor_joists_truss::engineered floor trusses::standard::engineered floor trusses (linear)::LF',
    ]
  );
  assert.equal(
    STANDARD_MATERIAL_CATALOGUE_VARIANTS[4].materialVariantKey,
    'lumber.floor_joists_i_joist::engineered i-joists::standard::engineered floor i-joists (linear)::LF'
  );
  assert.equal(STANDARD_MATERIAL_CATALOGUE_VARIANTS[4].unit, 'LF');
  assert.equal(STANDARD_MATERIAL_CATALOGUE_VARIANTS[217].unit, 'LF');
  for (const v of floorBeamTrussVariants) {
    assert.equal(v.tradePackageId, 'lumber_framing');
  }

  // Confirm indices 0..197 general trench excavation & run keys remain untouched
  assert.equal(STANDARD_MATERIAL_CATALOGUE_VARIANTS[122].specialistCode, 'site.trench.general.cy');
  assert.equal(STANDARD_MATERIAL_CATALOGUE_VARIANTS[122].specification, 'General Trench Excavation');
  assert.equal(STANDARD_MATERIAL_CATALOGUE_VARIANTS[123].specialistCode, 'site.trench.general.lf');
  assert.equal(STANDARD_MATERIAL_CATALOGUE_VARIANTS[123].specification, 'General Trench Run');

  for (const v of utilityServiceVariants) {
    assert.equal(v.tradePackageId, 'site_manual');
    assert.equal(v.unit, 'LF');
    assert.ok(
      v.catalogueKey.startsWith('site.utility.'),
      `Expected site.utility.* catalogueKey for shared utility seed: ${v.catalogueKey}`
    );
  }

  for (const v of deckFramingVariants) {
    assert.equal(v.tradePackageId, 'site_manual');
    assert.ok(
      v.catalogueKey.startsWith('site.deck.'),
      `Expected site.deck.* catalogueKey for deck framing/pier seed: ${v.catalogueKey}`
    );
  }

  for (const v of STANDARD_MATERIAL_CATALOGUE_VARIANTS) {
    assert.ok(
      !v.catalogueKey.startsWith('unmapped::'),
      `Unexpected unmapped catalogueKey in standard seed: ${v.catalogueKey}`
    );
  }
  for (const v of coreVariants) {
    assert.notEqual(
      v.tradePackageId,
      'site_manual',
      `Unexpected site_manual trade package for non-Site standard seed: ${v.specification}`
    );
  }
  for (const v of fndCmuPierVariants) {
    assert.equal(v.tradePackageId, 'foundation_concrete');
    assert.equal(v.unit, 'EA');
  }
  for (const v of siteVariants) {
    assert.equal(v.tradePackageId, 'site_manual');
    assert.ok(v.catalogueKey.startsWith('site.'), `Expected site.* catalogueKey: ${v.catalogueKey}`);
  }

  // Acoustic insulation maps canonically to insulation.interior_acoustic under insulation_thermal
  const acoustic = STANDARD_MATERIAL_CATALOGUE_VARIANTS.find(
    (v) => v.specification === 'R-14 Interior Sound Attenuation Batts'
  );
  assert.ok(acoustic);
  assert.equal(acoustic.catalogueKey, 'insulation.interior_acoustic');
  assert.equal(acoustic.tradePackageId, 'insulation_thermal');
  assert.equal(acoustic.specialistCode, 'floor.wall.insulation.acoustic.sf');

  // Defensive matcher check for legacy `.acoustic_insulation.` code shape
  const defensiveAcoustic = resolveMaterialCatalogueDefinition(
    'floor.wall.acoustic_insulation.sound_batt.sf',
    'SF',
    false
  );
  assert.equal(defensiveAcoustic.isMapped, true);
  assert.equal(defensiveAcoustic.catalogueKey, 'insulation.interior_acoustic');
  assert.equal(defensiveAcoustic.tradePackageId, 'insulation_thermal');

  // Stair Risers preserved as-is in EA
  const stairs = STANDARD_MATERIAL_CATALOGUE_VARIANTS.find(
    (v) => v.specification === 'Stair Risers'
  );
  assert.ok(stairs);
  assert.equal(stairs.unit, 'EA');
  assert.equal(stairs.specialistCode, 'floor.stairs.risers.count');

  // Newly added Floor C.1E variants present with expected units & trade packages
  const expectedNewSpecs: Array<{ spec: string; trade: string; unit: string }> = [
    { spec: 'Closed-Cell Spray Foam (R-22)', trade: 'insulation_thermal', unit: 'SF' },
    { spec: 'Closed-Cell Spray Foam Floor (R-31)', trade: 'insulation_thermal', unit: 'SF' },
    { spec: 'Brickmold + Subsill', trade: 'exterior_envelope', unit: 'LF' },
    { spec: 'Bifold Single Closet Door', trade: 'windows_doors', unit: 'EA' },
    { spec: 'Bifold Double Closet Door', trade: 'windows_doors', unit: 'EA' },
    { spec: 'Cased Opening (Trim & Jamb)', trade: 'windows_doors', unit: 'EA' },
    { spec: '100A Main Panel', trade: 'electrical', unit: 'EA' },
    { spec: '400A Main Panel', trade: 'electrical', unit: 'EA' },
    { spec: '60A Subpanel', trade: 'electrical', unit: 'EA' },
    { spec: '100A Subpanel', trade: 'electrical', unit: 'EA' },
    { spec: '125A Subpanel', trade: 'electrical', unit: 'EA' },
    { spec: '3-Way Switch ($3W)', trade: 'electrical', unit: 'EA' },
    { spec: 'Exterior Coach Light', trade: 'electrical', unit: 'EA' },
    { spec: 'Soffit / Eaves Recessed Light', trade: 'electrical', unit: 'EA' },
    { spec: 'Ceiling Fan', trade: 'electrical', unit: 'EA' },
    { spec: 'Spot Exhaust Fan', trade: 'electrical', unit: 'EA' },
    { spec: 'Range Hood Vent', trade: 'electrical', unit: 'EA' },
    { spec: 'Water Heater / Boiler (40 Gal Tank)', trade: 'plumbing', unit: 'EA' },
    { spec: 'Water Heater / Boiler (50 Gal Tank)', trade: 'plumbing', unit: 'EA' },
    { spec: 'Water Heater / Boiler (Hybrid Heat Pump)', trade: 'plumbing', unit: 'EA' },
  ];

  for (const exp of expectedNewSpecs) {
    const found = STANDARD_MATERIAL_CATALOGUE_VARIANTS.find((v) => v.specification === exp.spec);
    assert.ok(found, `Expected standard variant: ${exp.spec}`);
    assert.equal(found.tradePackageId, exp.trade);
    assert.equal(found.unit, exp.unit);
  }

  // Full 114-row CSV export -> preview import round-trip (including roof.covering_sloped ::SF / Unit SQ)
  const csv = exportMaterialCatalogueCsv(
    STANDARD_MATERIAL_CATALOGUE_VARIANTS.map((v, idx) => ({
      materialVariantKey: v.materialVariantKey,
      catalogueKey: v.catalogueKey,
      tradePackageLabel: v.tradePackageLabel,
      specification: v.specification,
      unit: v.unit,
      entry: {
        materialRate: Number((10 + idx * 0.25).toFixed(2)),
        unit: v.unit,
        source: 'csv_import',
        updatedAt: '2026-12-10',
        supplierName: 'Retail Sync',
        supplierSku: `SKU-${idx + 1}`,
      },
    }))
  );

  const expectedUnits: Record<string, (typeof STANDARD_MATERIAL_CATALOGUE_VARIANTS)[number]['unit']> = {};
  for (const v of STANDARD_MATERIAL_CATALOGUE_VARIANTS) {
    expectedUnits[v.materialVariantKey] = v.unit;
  }

  const preview = previewMaterialCatalogueCsvImport(csv, {}, expectedUnits, '2026-12-10T12:00:00Z');
  assert.equal(preview.counts.newEntries, 218);
  assert.equal(preview.counts.unitMismatches, 0);
  assert.equal(preview.counts.skipped, 0);
  assert.equal(Object.keys(preview.applicableEntries).length, 218);
});
