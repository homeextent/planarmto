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
