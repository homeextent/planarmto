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
  replaceTakeoffReporting,
  updateWorkspaceView,
} from '../src/engine/workspaceController';
import { buildProjectTakeoffReport } from '../src/engine/reporting/projectTakeoffEngine';
import { evaluateTakeoffMaterialPricing } from '../src/engine/reporting/materialPricing';
import {
  C2_MASTER_CATALOGUE_STORAGE_KEY,
  loadMasterMaterialCatalogue,
  saveMasterMaterialCatalogue,
  validateMasterMaterialCatalogue,
} from '../src/engine/reporting/masterCatalogueStorage';
import {
  exportMaterialCatalogueCsv,
  previewMaterialCatalogueCsvImport,
} from '../src/engine/reporting/materialCsvExchange';
import { STANDARD_MATERIAL_CATALOGUE_VARIANTS } from '../src/engine/reporting/standardMaterialCatalog';
import {
  buildTakeoffExportFilename,
  buildTakeoffExportTitle,
  generateTakeoffCsv,
} from '../src/utils/takeoffCsvExport';

function makeWallAndCeilingDrywallDoc() {
  const blank = createBlankProject();
  let doc = createProjectDocument(blank, 'floor-1');
  const floor = workspaceFloorplan(doc, 'floor-1');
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
      name: 'Living Room',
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
  doc = updateWorkspaceView(doc, 'floor-1', { ...floor, nodes, walls, rooms });
  return doc;
}

test('C.2B splits Wall Drywall (4x8 / 32 SF) and Ceiling Drywall (4x10 / 40 SF) rules with independent Schema v3 confirmation', () => {
  let doc = makeWallAndCeilingDrywallDoc();

  const defaultReport = buildProjectTakeoffReport(doc, { scopeMode: 'project' });
  const wallDrywall = defaultReport.rows.find((r) => r.catalogueKey === 'finishes.wall_drywall')!;
  const ceilingDrywall = defaultReport.rows.find((r) => r.catalogueKey === 'finishes.ceiling_drywall')!;

  assert.ok(wallDrywall, 'Expected wall drywall row');
  assert.ok(ceilingDrywall, 'Expected ceiling drywall row');
  assert.equal(wallDrywall.finalPurchaseUnit, "sheets (4'×8')");
  assert.equal(wallDrywall.conversionConfidence, 'default_preset_assumed');
  assert.equal(ceilingDrywall.finalPurchaseUnit, "sheets (4'×10')");
  assert.equal(ceilingDrywall.conversionConfidence, 'default_preset_assumed');
  // 200 SF ceiling * 1.10 = 220 SF -> ceil(220 / 40) = 6 sheets of 4x10
  assert.equal(ceilingDrywall.finalPurchaseQuantity, 6);

  // Confirm ceiling drywall 4x12 (48 SF) independently of wall drywall
  doc = replaceTakeoffReporting(doc, {
    purchasing: {
      stockPresets: {
        drywallSheetAreaSf: 32,
        ceilingDrywallSheetAreaSf: 48,
        confirmedPresets: { ceilingDrywallSheetAreaSf: true },
      },
    },
  });
  const roundTripped = deserializeProjectDocument(serializeProjectDocument(doc));
  const updatedReport = buildProjectTakeoffReport(roundTripped, { scopeMode: 'project' });
  const wall2 = updatedReport.rows.find((r) => r.catalogueKey === 'finishes.wall_drywall')!;
  const ceil2 = updatedReport.rows.find((r) => r.catalogueKey === 'finishes.ceiling_drywall')!;

  assert.equal(wall2.conversionConfidence, 'default_preset_assumed');
  assert.equal(ceil2.conversionConfidence, 'confirmed_product_spec');
  assert.equal(ceil2.finalPurchaseUnit, "sheets (4'×12')");
  // ceil(220 / 48) = 5 sheets of 4x12
  assert.equal(ceil2.finalPurchaseQuantity, 5);

  // Reject invalid ceilingDrywallSheetAreaSf in Schema v3 validation
  assert.throws(() =>
    replaceTakeoffReporting(doc, {
      purchasing: {
        stockPresets: {
          // @ts-expect-error testing invalid sheet size validation
          ceilingDrywallSheetAreaSf: 36,
        },
      },
    })
  );
});

test('C.2B materialPricing enforces unit compatibility, zero silent $0, stale indicator, and withheld blocking', () => {
  const doc = makeWallAndCeilingDrywallDoc();
  const report = buildProjectTakeoffReport(doc, { scopeMode: 'project' });
  const wallDrywall = report.rows.find((r) => r.catalogueKey === 'finishes.wall_drywall')!;
  const ceilingDrywall = report.rows.find((r) => r.catalogueKey === 'finishes.ceiling_drywall')!;
  const plates = report.rows.find((r) => r.catalogueKey === 'lumber.wall_plates')!;

  const nowMs = Date.parse('2026-12-07T12:00:00Z');
  const staleDate = '2026-10-01T12:00:00Z'; // > 30 days old

  // Synthetic withheld copy to verify withheld quantities never enter pricing
  const withheldRow = {
    ...plates,
    materialVariantKey: 'synthetic::withheld',
    authoritativeQuantity: null,
    adjustedQuantity: null,
    pricingQuantity: null,
    finalPurchaseQuantity: null,
    status: 'withheld_unverified_scale' as const,
  };

  const pricing = evaluateTakeoffMaterialPricing(
    [wallDrywall, ceilingDrywall, plates, withheldRow],
    {
      currency: 'CAD',
      entries: {
        // Compatible SF rate (stale)
        [wallDrywall.materialVariantKey]: {
          materialRate: 0.75,
          unit: 'SF',
          source: 'manual_override',
          updatedAt: staleDate,
        },
        // Incompatible LF rate on SF ceiling drywall -> unit_mismatch!
        [ceilingDrywall.materialVariantKey]: {
          materialRate: 1.5,
          unit: 'LF',
          source: 'manual_override',
        },
        // plates left unpriced -> unpriced (never $0)
        // withheldRow has a rate, but quantity is withheld -> withheld_unresolved!
        [withheldRow.materialVariantKey]: {
          materialRate: 2.0,
          unit: 'LF',
          source: 'manual_override',
        },
      },
    },
    { nowMs }
  );

  assert.equal(pricing.completeness, 'partial');
  assert.equal(pricing.pricedRowCount, 1);
  assert.equal(pricing.unpricedRowCount, 1);
  assert.equal(pricing.unitMismatchRowCount, 1);
  assert.equal(pricing.withheldRowCount, 1);
  assert.equal(pricing.staleRowCount, 1);

  const wallRes = pricing.byVariantKey[wallDrywall.materialVariantKey];
  assert.equal(wallRes.pricingStatus, 'priced');
  assert.equal(wallRes.isStale, true);
  assert.ok(
    Math.abs((wallRes.estimatedMaterialValue ?? 0) - (wallDrywall.pricingQuantity ?? 0) * 0.75) < 1e-9
  );
  assert.equal(pricing.byVariantKey[ceilingDrywall.materialVariantKey].pricingStatus, 'unit_mismatch');
  assert.equal(pricing.byVariantKey[ceilingDrywall.materialVariantKey].estimatedMaterialValue, null);
  assert.equal(pricing.byVariantKey[plates.materialVariantKey].pricingStatus, 'unpriced');
  assert.equal(pricing.byVariantKey[plates.materialVariantKey].estimatedMaterialValue, null);
  assert.equal(pricing.byVariantKey[withheldRow.materialVariantKey].pricingStatus, 'withheld_unresolved');
  assert.equal(pricing.byVariantKey[withheldRow.materialVariantKey].estimatedMaterialValue, null);
});

test('C.2B browser-local Master Catalogue validates, persists, and stays isolated from saved project snapshots', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  const saved = saveMasterMaterialCatalogue(
    {
      'finishes.wall_drywall::1/2" standard drywall::standard::interior wall drywall::SF': {
        materialRate: 0.8,
        unit: 'SF',
        source: 'manual_override',
      },
    },
    mockStorage,
    '2026-12-07T12:00:00Z'
  );
  assert.equal(saved.schemaVersion, 1);
  assert.equal(
    saved.entries['finishes.wall_drywall::1/2" standard drywall::standard::interior wall drywall::SF']
      .source,
    'master_profile'
  );

  const loaded = loadMasterMaterialCatalogue(mockStorage);
  assert.equal(
    loaded.entries['finishes.wall_drywall::1/2" standard drywall::standard::interior wall drywall::SF']
      .materialRate,
    0.8
  );

  // Corrupt storage falls back safely to empty catalogue
  mem.set(C2_MASTER_CATALOGUE_STORAGE_KEY, '{"schemaVersion":99}');
  assert.throws(() => validateMasterMaterialCatalogue({ schemaVersion: 99 }));
  assert.deepEqual(loadMasterMaterialCatalogue(mockStorage).entries, {});
});

test('C.2B Canonical Material CSV export & pre-apply import diff rejects blank cells and unit mismatches', () => {
  const keyA = 'finishes.wall_drywall::1/2" drywall::standard::interior wall drywall::SF';
  const keyB = 'finishes.ceiling_drywall::1/2" ceiling::standard::interior ceiling drywall::SF';
  const keyC = 'lumber.wall_plates::2x6 plates::standard::plates::LF';

  const csv = exportMaterialCatalogueCsv([
    {
      materialVariantKey: keyA,
      catalogueKey: 'finishes.wall_drywall',
      tradePackageLabel: 'Drywall & Interior Finishes',
      specification: '1/2" Drywall',
      unit: 'SF',
      entry: { materialRate: 0.72, unit: 'SF', source: 'manual_override', supplierName: 'Supplier A' },
    },
    {
      materialVariantKey: keyB,
      catalogueKey: 'finishes.ceiling_drywall',
      tradePackageLabel: 'Drywall & Interior Finishes',
      specification: '1/2" Ceiling Drywall',
      unit: 'SF',
      // Unpriced -> exports blank rate cell
    },
  ]);

  // Append a unit-mismatch row for keyC (SF instead of expected LF)
  const modifiedCsv =
    csv.replace('0.72', '0.85') +
    `\n"${keyC}","lumber.wall_plates","Lumber & Framing","2x6 Plates","SF","2.40","","",""`;

  const preview = previewMaterialCatalogueCsvImport(
    modifiedCsv,
    {
      [keyA]: { materialRate: 0.72, unit: 'SF', source: 'manual_override' },
    },
    {
      [keyA]: 'SF',
      [keyB]: 'SF',
      [keyC]: 'LF',
    }
  );

  assert.equal(preview.counts.updated, 1);
  assert.equal(preview.counts.skipped, 1, 'Blank rate cell must be skipped, never coerced to $0');
  assert.equal(preview.counts.unitMismatches, 1);
  assert.equal(preview.applicableEntries[keyA].materialRate, 0.85);
  assert.equal(preview.applicableEntries[keyB], undefined);
  assert.equal(preview.applicableEntries[keyC], undefined);
});

test('C.2B Trade-Scoped & Row-Selection-Scoped Takeoff CSV export includes Filtered Selection disclosure and scoped totals', () => {
  let doc = makeWallAndCeilingDrywallDoc();
  const full = buildProjectTakeoffReport(doc, {
    scopeMode: 'project',
    tradePackageIds: ['drywall_finishes'],
  });
  const wallDrywall = full.rows.find((r) => r.catalogueKey === 'finishes.wall_drywall')!;
  const ceilingDrywall = full.rows.find((r) => r.catalogueKey === 'finishes.ceiling_drywall')!;
  const subset = [wallDrywall, ceilingDrywall];

  const pricing = evaluateTakeoffMaterialPricing(subset, {
    currency: 'CAD',
    entries: {
      [wallDrywall.materialVariantKey]: { materialRate: 0.75, unit: 'SF', source: 'manual_override' },
      [ceilingDrywall.materialVariantKey]: { materialRate: 0.85, unit: 'SF', source: 'manual_override' },
    },
  });

  assert.equal(
    buildTakeoffExportTitle(full),
    'Material Takeoff — Drywall & Interior Finishes Package'
  );
  assert.ok(
    buildTakeoffExportFilename(full, 'csv', '2026-12-07T12:00:00Z').includes(
      'Drywall_Interior_Finishes_Takeoff_2026-12-07.csv'
    )
  );

  const csvText = generateTakeoffCsv({
    report: full,
    exportRows: subset,
    totalVisibleRowCount: full.rows.length,
    includePricing: true,
    pricingSummary: pricing,
    exportDateIso: '2026-12-07T12:00:00Z',
  });

  assert.ok(
    csvText.includes(`Filtered Selection (2 of ${full.rows.length} items)`),
    'Subset CSV export must include explicit Filtered Selection disclosure'
  );
  assert.ok(csvText.includes('Estimated Material Value Total (CAD)'));
  assert.ok(csvText.includes(pricing.estimatedMaterialTotal.toFixed(2)));
});

test('RETAIL-SYNC-R1: preserveManualOverrides protects manual_override entries while updating csv_import/master_profile and adding new entries', () => {
  const keyManual = 'lumber.subfloor_sheathing::3/4" t&g osb subfloor::standard::floor subfloor decking::SF';
  const keyCsv = 'lumber.wall_studs::2x6 spf wall studs::standard::wall framing studs::EA';
  const keyMaster = 'lumber.wall_studs::2x4 spf wall studs::standard::wall framing studs::EA';
  const keyNew = 'lumber.wall_plates::2x6 spf wall plates::standard::wall framing top & bottom plates::LF';

  const incomingCsv = [
    'Material Variant Key,Catalogue Key,Trade Package,Material & Specification,Unit,Material Rate (CAD),Supplier,SKU,Updated Date',
    `"lumber.subfloor_sheathing::3/4"" t&g osb subfloor::standard::floor subfloor decking::SF",lumber.subfloor_sheathing,Lumber & Framing,"3/4"" T&G OSB Subfloor",SF,0.98,Home Depot Canada,1000427607,2026-12-13`,
    `${keyCsv},lumber.wall_studs,Lumber & Framing,2x6 SPF Wall Studs,EA,7.11,Home Depot Canada,1000112113,2026-12-13`,
    `${keyMaster},lumber.wall_studs,Lumber & Framing,2x4 SPF Wall Studs,EA,3.93,Home Depot Canada,1000112105,2026-12-13`,
    `${keyNew},lumber.wall_plates,Lumber & Framing,2x6 SPF Wall Plates,LF,0.89,Home Depot Canada,1000117995,2026-12-13`,
  ].join('\n');

  const existing = {
    [keyManual]: { materialRate: 1.45, unit: 'SF' as const, source: 'manual_override' as const },
    [keyCsv]: { materialRate: 6.5, unit: 'EA' as const, source: 'csv_import' as const },
    [keyMaster]: { materialRate: 3.5, unit: 'EA' as const, source: 'master_profile' as const },
  };
  const expectedUnits = {
    [keyManual]: 'SF' as const,
    [keyCsv]: 'EA' as const,
    [keyMaster]: 'EA' as const,
    [keyNew]: 'LF' as const,
  };

  // With preserveManualOverrides: true -> manual_override is protected, csv_import & master_profile update, new adds
  const protectedPreview = previewMaterialCatalogueCsvImport(
    incomingCsv,
    existing,
    expectedUnits,
    '2026-12-13T12:00:00Z',
    { preserveManualOverrides: true }
  );
  assert.equal(protectedPreview.counts.preservedManualOverrides, 1);
  assert.equal(protectedPreview.counts.updated, 2);
  assert.equal(protectedPreview.counts.newEntries, 1);
  assert.equal(protectedPreview.counts.unitMismatches, 0);
  assert.equal(protectedPreview.counts.skipped, 0);
  assert.equal(protectedPreview.applicableEntries[keyManual], undefined);
  assert.equal(protectedPreview.applicableEntries[keyCsv]?.materialRate, 7.11);
  assert.equal(protectedPreview.applicableEntries[keyMaster]?.materialRate, 3.93);
  assert.equal(protectedPreview.applicableEntries[keyNew]?.materialRate, 0.89);

  // With preserveManualOverrides: false -> manual_override is updated
  const overwritePreview = previewMaterialCatalogueCsvImport(
    incomingCsv,
    existing,
    expectedUnits,
    '2026-12-13T12:00:00Z',
    { preserveManualOverrides: false }
  );
  assert.equal(overwritePreview.counts.preservedManualOverrides, 0);
  assert.equal(overwritePreview.counts.updated, 3);
  assert.equal(overwritePreview.counts.newEntries, 1);
  assert.equal(overwritePreview.applicableEntries[keyManual]?.materialRate, 0.98);
});

test('RETAIL-SYNC-R1: 114-row real Ontario retail CSV sample structure (10 HD priced + 104 blank-guarded, quoted 3/4" keys, roof ::SF/SQ, YYYY-MM-DD) imports with 0 mismatches and 0 $0 coercions', () => {
  const hdSampleRates: Record<string, { rate: number; sku: string }> = {
    'lumber.subfloor_sheathing::3/4" t&g osb subfloor::standard::floor subfloor decking::SF': { rate: 0.98, sku: '1000427607' },
    'lumber.subfloor_sheathing::3/4" t&g plywood subfloor::standard::floor subfloor decking::SF': { rate: 1.92, sku: '1000404057' },
    'lumber.floor_joists_count::2x10 spf floor joists::standard::floor platform joists (pre-counted pieces)::EA': { rate: 31.98, sku: '1000100175' },
    'lumber.floor_joists_count::2x12 spf floor joists::standard::floor platform joists (pre-counted pieces)::EA': { rate: 50.23, sku: '1000100180' },
    'lumber.rim_joist_board::2x10 spf rim board::standard::floor platform rim joist framing::LF': { rate: 2.67, sku: '1000100175' },
    'lumber.wall_plates::2x6 spf wall plates::standard::wall framing top & bottom plates::LF': { rate: 0.89, sku: '1000117995' },
    'lumber.wall_plates::2x4 spf wall plates::standard::wall framing top & bottom plates::LF': { rate: 0.5, sku: '1000112108' },
    'lumber.wall_studs::2x6 spf wall studs::standard::wall framing studs::EA': { rate: 7.11, sku: '1000112113' },
    'lumber.wall_studs::2x4 spf wall studs::standard::wall framing studs::EA': { rate: 3.93, sku: '1000112105' },
    'lumber.opening_headers::2-ply 2x8 spf header::standard::structural opening headers::LF': { rate: 4.81, sku: '1000100168' },
  };

  const sampleCsv = exportMaterialCatalogueCsv(
    STANDARD_MATERIAL_CATALOGUE_VARIANTS.map((v) => {
      const hit = hdSampleRates[v.materialVariantKey];
      return {
        materialVariantKey: v.materialVariantKey,
        catalogueKey: v.catalogueKey,
        tradePackageLabel: v.tradePackageLabel,
        specification: v.specification,
        unit: v.unit,
        entry: hit
          ? {
              materialRate: hit.rate,
              unit: v.unit,
              source: 'csv_import',
              supplierName: 'Home Depot Canada',
              supplierSku: hit.sku,
              updatedAt: '2026-12-13',
            }
          : undefined,
      };
    })
  );

  const expectedUnits: Record<string, (typeof STANDARD_MATERIAL_CATALOGUE_VARIANTS)[number]['unit']> = {};
  for (const v of STANDARD_MATERIAL_CATALOGUE_VARIANTS) {
    expectedUnits[v.materialVariantKey] = v.unit;
  }

  // Verify roof.covering_sloped ::SF key retains SQ pricing basis unit in expectedUnits
  const roofKey = 'roof.covering_sloped::sloped roof covering (net)::standard::net sloped roof covering::SF';
  assert.equal(expectedUnits[roofKey], 'SQ');

  const preview = previewMaterialCatalogueCsvImport(
    sampleCsv,
    {},
    expectedUnits,
    '2026-12-13T12:00:00Z',
    { preserveManualOverrides: true }
  );

  assert.equal(preview.counts.newEntries, 10);
  assert.equal(preview.counts.skipped, 104);
  assert.equal(preview.counts.unitMismatches, 0);
  assert.equal(preview.counts.preservedManualOverrides, 0);
  assert.equal(Object.keys(preview.applicableEntries).length, 10);

  // Confirm quoted 3/4" OSB key parsed verbatim with YYYY-MM-DD date and zero $0 coercions
  const osbKey = 'lumber.subfloor_sheathing::3/4" t&g osb subfloor::standard::floor subfloor decking::SF';
  assert.equal(preview.applicableEntries[osbKey]?.materialRate, 0.98);
  assert.equal(preview.applicableEntries[osbKey]?.supplierName, 'Home Depot Canada');
  assert.equal(preview.applicableEntries[osbKey]?.supplierSku, '1000427607');
  assert.equal(preview.applicableEntries[osbKey]?.updatedAt, '2026-12-13');
  assert.equal(preview.applicableEntries[roofKey], undefined, 'Blank roof rate must stay unpriced, never $0');
});
