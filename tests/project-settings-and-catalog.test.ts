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
