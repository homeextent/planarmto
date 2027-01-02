import test from 'node:test';
import assert from 'node:assert/strict';

import { createBlankProject } from '../src/engine/samplePlans';
import { convertPolygonToCenterlineNodes, detectRoomFaces } from '../src/engine/cadMath';
import {
  createProjectDocument,
  deserializeProjectDocument,
  replaceWorkspaceGeometry,
  serializeProjectDocument,
  workspaceFloorplan,
} from '../src/engine/projectDocument';
import {
  replaceTakeoffReporting,
  updateWorkspaceView,
} from '../src/engine/workspaceController';
import { resolveMaterialCatalogueDefinition } from '../src/engine/reporting/materialCatalogue';
import { buildProjectTakeoffReport } from '../src/engine/reporting/projectTakeoffEngine';
import { evaluateTakeoffMaterialPricing } from '../src/engine/reporting/materialPricing';
import {
  C2_MASTER_CATALOGUE_STORAGE_KEY,
  loadMasterMaterialCatalogue,
  saveMasterMaterialCatalogue,
  validateMasterMaterialCatalogue,
} from '../src/engine/reporting/masterCatalogueStorage';
import {
  buildCanonicalMasterCsvRows,
  exportMaterialCatalogueCsv,
  parseCsvRecords,
  previewMaterialCatalogueCsvImport,
} from '../src/engine/reporting/materialCsvExchange';
import {
  resolveStandardCatalogueVariantForRow,
  STANDARD_MATERIAL_CATALOGUE_VARIANTS,
} from '../src/engine/reporting/standardMaterialCatalog';
import {
  buildTakeoffExportFilename,
  buildTakeoffExportTitle,
  generateTakeoffCsv,
} from '../src/utils/takeoffCsvExport';
import {
  buildAppliedPricingSnapshots,
  countStalePricedProjectItems,
} from '../src/components/reporting/retailSyncHelpers';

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

test('RETAIL-SYNC-R1: 218-row Ontario retail CSV (213 preserved + 5 Floor Beam/Truss variants, 10 HD priced + 208 blank-guarded, quoted 3/4" keys, roof ::SF/SQ, YYYY-MM-DD) imports with 0 mismatches and 0 $0 coercions', () => {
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

  assert.equal(STANDARD_MATERIAL_CATALOGUE_VARIANTS.length, 218);
  assert.equal(preview.counts.newEntries, 10);
  assert.equal(preview.counts.skipped, 208);
  assert.equal(preview.counts.unitMismatches, 0);
  assert.equal(preview.counts.preservedManualOverrides, 0);
  assert.equal(Object.keys(preview.applicableEntries).length, 10);

  // Tier 2 resolver maps all 15 utility service SKUs cleanly and rejects .unspecified.lf (never silent $0)
  const tier2Copper = resolveStandardCatalogueVariantForRow({
    materialVariantKey: 'synthetic::copper-test',
    catalogueKey: 'site.utility.water',
    specification: '1" Type K Soft Copper Water Service Pipe',
    pricingBasisUnit: 'LF',
    sourceProvenance: [{ specialistCode: 'site.utility.water.copper_type_k_1.lf' }],
  });
  assert.equal(tier2Copper?.specialistCode, 'site.utility.water.copper_type_k_1.lf');
  const tier2Unspec = resolveStandardCatalogueVariantForRow({
    materialVariantKey: 'synthetic::unspec-test',
    catalogueKey: 'site.utility.gas',
    specification: 'Gas Service Line (Material Unspecified)',
    pricingBasisUnit: 'LF',
    sourceProvenance: [{ specialistCode: 'site.utility.gas.unspecified.lf' }],
  });
  assert.equal(tier2Unspec, undefined);

  // Backward-compatible 114-row retail feed CSV still imports cleanly with 0 mismatches
  const legacy114Csv = exportMaterialCatalogueCsv(
    STANDARD_MATERIAL_CATALOGUE_VARIANTS.slice(0, 114).map((v) => {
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
  const legacyPreview = previewMaterialCatalogueCsvImport(
    legacy114Csv,
    {},
    expectedUnits,
    '2026-12-13T12:00:00Z',
    { preserveManualOverrides: true }
  );
  assert.equal(legacyPreview.counts.newEntries, 10);
  assert.equal(legacyPreview.counts.skipped, 104);
  assert.equal(legacyPreview.counts.unitMismatches, 0);

  // Confirm quoted 3/4" OSB key parsed verbatim with YYYY-MM-DD date and zero $0 coercions
  const osbKey = 'lumber.subfloor_sheathing::3/4" t&g osb subfloor::standard::floor subfloor decking::SF';
  assert.equal(preview.applicableEntries[osbKey]?.materialRate, 0.98);
  assert.equal(preview.applicableEntries[osbKey]?.supplierName, 'Home Depot Canada');
  assert.equal(preview.applicableEntries[osbKey]?.supplierSku, '1000427607');
  assert.equal(preview.applicableEntries[osbKey]?.updatedAt, '2026-12-13');
  assert.equal(preview.applicableEntries[roofKey], undefined, 'Blank roof rate must stay unpriced, never $0');
});

test('RETAIL-SYNC-R1: 4-wall Floor C.1E box prices all 15 drafted rows automatically from 114 canonical keys while Tier 1 overrides take precedence', () => {
  const blank = createBlankProject();
  let doc = createProjectDocument(blank, 'floor-1');
  const floor = workspaceFloorplan(doc, 'floor-1');
  doc = updateWorkspaceView(doc, 'floor-1', {
    ...floor,
    nodes: [
      { id: 'n1', x: 0, y: 0 },
      { id: 'n2', x: 24, y: 0 },
      { id: 'n3', x: 24, y: 20 },
      { id: 'n4', x: 0, y: 20 },
    ],
    walls: [
      { id: 'w1', startNodeId: 'n1', endNodeId: 'n2', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16 },
      { id: 'w2', startNodeId: 'n2', endNodeId: 'n3', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16 },
      { id: 'w3', startNodeId: 'n3', endNodeId: 'n4', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16 },
      { id: 'w4', startNodeId: 'n4', endNodeId: 'n1', thickness: 6.5 / 12, height: 9, wallType: 'exterior_2x6', customStudSpacing: 16 },
    ],
    rooms: [
      {
        id: 'r1',
        name: 'Main',
        nodeIds: ['n1', 'n2', 'n3', 'n4'],
        wallIds: ['w1', 'w2', 'w3', 'w4'],
        points: [
          { x: 0, y: 0 },
          { x: 24, y: 0 },
          { x: 24, y: 20 },
          { x: 0, y: 20 },
        ],
        centroid: { x: 12, y: 10 },
        area: 480,
        perimeter: 88,
        ceilingHeight: 9,
        floorFinish: 'hardwood',
      },
    ],
  });

  const report = buildProjectTakeoffReport(doc, { scopeMode: 'project' });
  assert.equal(report.rows.length, 15, 'Expected 15 drafted rows on a standard 4-wall Floor C.1E box');

  // Populate snapshot strictly with the 114 canonical STANDARD_MATERIAL_CATALOGUE_VARIANTS keys
  const canonicalEntries: Record<string, { materialRate: number; unit: (typeof STANDARD_MATERIAL_CATALOGUE_VARIANTS)[number]['unit']; source: 'csv_import'; updatedAt: string }> = {};
  for (let i = 0; i < STANDARD_MATERIAL_CATALOGUE_VARIANTS.length; i++) {
    const v = STANDARD_MATERIAL_CATALOGUE_VARIANTS[i];
    canonicalEntries[v.materialVariantKey] = {
      materialRate: Number((2 + (i % 10) * 0.5).toFixed(2)),
      unit: v.unit,
      source: 'csv_import',
      updatedAt: '2026-12-13',
    };
  }

  const priced = evaluateTakeoffMaterialPricing(report.rows, {
    currency: 'CAD',
    entries: canonicalEntries,
  });

  assert.equal(priced.completeness, 'complete');
  assert.equal(priced.pricedRowCount, 15);
  assert.equal(priced.unpricedRowCount, 0);
  assert.equal(priced.unitMismatchRowCount, 0);
  assert.ok(priced.estimatedMaterialTotal > 0);

  // Verify Tier 1 exact row-level override takes precedence over Tier 2 canonical rate for that row only
  const wallDrywallRow = report.rows.find((r) => r.catalogueKey === 'finishes.wall_drywall')!;
  const osbSubfloorRow = report.rows.find((r) => r.catalogueKey === 'lumber.subfloor_sheathing')!;
  assert.ok(priced.byVariantKey[wallDrywallRow.materialVariantKey]?.resolvedFromVariantKey);

  const overridden = evaluateTakeoffMaterialPricing(report.rows, {
    currency: 'CAD',
    entries: {
      ...canonicalEntries,
      [wallDrywallRow.materialVariantKey]: {
        materialRate: 9.99,
        unit: 'SF',
        source: 'manual_override',
        updatedAt: '2026-12-13',
      },
    },
  });
  assert.equal(overridden.byVariantKey[wallDrywallRow.materialVariantKey]?.materialRate, 9.99);
  assert.equal(overridden.byVariantKey[wallDrywallRow.materialVariantKey]?.resolvedFromVariantKey, undefined);
  assert.equal(
    overridden.byVariantKey[osbSubfloorRow.materialVariantKey]?.materialRate,
    priced.byVariantKey[osbSubfloorRow.materialVariantKey]?.materialRate
  );

  // Verify strict pricingBasisUnit guard still blocks mismatched canonical units
  const canonicalDrywallKey = priced.byVariantKey[wallDrywallRow.materialVariantKey]!.resolvedFromVariantKey!;
  const unitMismatchCheck = evaluateTakeoffMaterialPricing([wallDrywallRow], {
    currency: 'CAD',
    entries: {
      [canonicalDrywallKey]: {
        materialRate: 1.25,
        unit: 'LF',
        source: 'csv_import',
      },
    },
  });
  assert.equal(unitMismatchCheck.unitMismatchRowCount, 1);
  assert.equal(unitMismatchCheck.byVariantKey[wallDrywallRow.materialVariantKey]?.pricingStatus, 'unit_mismatch');
});

test('RETAIL-SYNC-R1: resolveStandardCatalogueVariantForRow deterministically resolves parameterized openings, MEP, roof, and foundation rows and leaves unseeded specs unpriced', () => {
  const cases: Array<{
    row: Parameters<typeof resolveStandardCatalogueVariantForRow>[0];
    expectedSpec: string | undefined;
  }> = [
    {
      row: {
        materialVariantKey: 'openings.windows_count::36" × 48" single-hung window::standard::windows::EA',
        catalogueKey: 'openings.windows_count',
        specification: '36" × 48" Single-Hung Window',
        pricingBasisUnit: 'EA',
        sourceProvenance: [{ specialistCode: 'floor.opening.window.count' }],
      },
      expectedSpec: 'Single-Hung Window',
    },
    {
      row: {
        materialVariantKey: 'openings.doors::bifold double · 48" × 80"::standard::doors & cased openings::EA',
        catalogueKey: 'openings.doors',
        specification: 'Bifold Double · 48" × 80"',
        pricingBasisUnit: 'EA',
        sourceProvenance: [{ specialistCode: 'floor.opening.door.count' }],
      },
      expectedSpec: 'Bifold Double Closet Door',
    },
    {
      row: {
        materialVariantKey: 'mep.electrical_fixtures::100a subpanel::standard::electrical::EA',
        catalogueKey: 'mep.electrical_fixtures',
        specification: '100A Subpanel',
        pricingBasisUnit: 'EA',
        sourceProvenance: [{ specialistCode: 'floor.mep.electrical.panel.count' }],
      },
      expectedSpec: '100A Subpanel',
    },
    {
      row: {
        materialVariantKey: 'mep.plumbing_fixtures::water heater / boiler (50 gal tank)::standard::plumbing::EA',
        catalogueKey: 'mep.plumbing_fixtures',
        specification: 'Water Heater / Boiler (50 Gal Tank)',
        pricingBasisUnit: 'EA',
        sourceProvenance: [{ specialistCode: 'floor.mep.plumbing.water_heater.count' }],
      },
      expectedSpec: 'Water Heater / Boiler (50 Gal Tank)',
    },
    {
      row: {
        materialVariantKey: 'roof.covering_sloped::sloped roof covering (net)::standard::net sloped roof covering::SF',
        catalogueKey: 'roof.covering_sloped',
        specification: 'Sloped Roof Covering (Net)',
        pricingBasisUnit: 'SQ',
        sourceProvenance: [{ specialistCode: 'roof.covering' }],
      },
      expectedSpec: 'Sloped Roof Covering (Net)',
    },
    {
      row: {
        materialVariantKey: 'foundation.concrete.wall::poured concrete::standard::foundation wall concrete::CY',
        catalogueKey: 'foundation.concrete.wall',
        specification: 'poured concrete',
        pricingBasisUnit: 'CY',
        sourceProvenance: [{ specialistCode: 'foundation.wall.concrete' }],
      },
      expectedSpec: 'Poured Concrete — Foundation Walls',
    },
    {
      row: {
        materialVariantKey: 'foundation.concrete.footing::poured concrete::standard::foundation footing concrete::CY',
        catalogueKey: 'foundation.concrete.footing',
        specification: 'poured concrete',
        pricingBasisUnit: 'CY',
        sourceProvenance: [{ specialistCode: 'foundation.footing.strip.concrete' }],
      },
      expectedSpec: 'Poured Concrete — Strip Footings',
    },
    {
      row: {
        materialVariantKey: 'foundation.concrete.footing::poured concrete::standard::foundation footing concrete::CY',
        catalogueKey: 'foundation.concrete.footing',
        specification: 'poured concrete',
        pricingBasisUnit: 'CY',
        sourceProvenance: [{ specialistCode: 'foundation.footing.pad.concrete' }],
      },
      expectedSpec: 'Poured Concrete — Strip Footings',
    },
    {
      row: {
        materialVariantKey: 'foundation.concrete.slab::poured concrete::standard::foundation slab concrete::CY',
        catalogueKey: 'foundation.concrete.slab',
        specification: 'poured concrete',
        pricingBasisUnit: 'CY',
        sourceProvenance: [{ specialistCode: 'foundation.slab.concrete' }],
      },
      expectedSpec: 'Poured Concrete — Interior Slab',
    },
    {
      // Unseeded custom header (2x6) must remain undefined/unpriced, never guessed as 2x8
      row: {
        materialVariantKey: 'lumber.opening_headers::2x6 spf header lumber (2-ply)::standard::structural opening headers::LF',
        catalogueKey: 'lumber.opening_headers',
        specification: '2x6 SPF Header Lumber (2-Ply)',
        pricingBasisUnit: 'LF',
        sourceProvenance: [{ specialistCode: 'floor.structural.header.2x6.lf' }],
      },
      expectedSpec: undefined,
    },
  ];

  for (const c of cases) {
    const resolved = resolveStandardCatalogueVariantForRow(c.row);
    assert.equal(resolved?.specification, c.expectedSpec, `Mismatch for ${c.row.specification}`);
  }
});

test('FND-BLK-PIER-R1: CMU cmu_blocks 4-stage conversion (1.125 blocks/SF, Option A pricingQuantity), Tier 2 pricing, unseeded custom CMU guard & TIG 20-column CSV', async () => {
  const { addWorkspace, replaceSpecialistEntities } = await import('../src/engine/workspaceController');
  const {
    DEFAULT_FOUNDATION_DRAFT_OPTIONS,
    commitFoundationPier,
    commitFoundationWalls,
    polygonToWallSegments,
    updateFoundationWalls,
  } = await import('../src/engine/measurements/foundation/foundationGraphController');

  let seq = 0;
  const nextId = () => `cat_fnd_${++seq}`;

  const cmuOpts = {
    ...DEFAULT_FOUNDATION_DRAFT_OPTIONS,
    wallMaterial: 'concrete block',
    wallWidthFt: 12 / 12,
    wallHeightFt: 8,
    wallReference: 'exterior' as const,
    includeStripFooting: true,
    stripFootingWidthFt: 2,
    stripFootingDepthFt: 1,
  };
  const segs = polygonToWallSegments(
    [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 10 },
      { x: 0, y: 10 },
    ],
    cmuOpts.wallWidthFt,
    'exterior'
  );
  let { entities, selectedIds: wallIds } = commitFoundationWalls([], segs, cmuOpts, nextId);
  entities = updateFoundationWalls(entities, [wallIds[0]], {
    wallOpenings: [{ id: nextId(), offsetFt: 4, widthFt: 3, sillFt: 3, heightFt: 4 }],
  });
  entities = commitFoundationPier(
    entities,
    { x: 5, y: 5 },
    { pierMaterial: 'helical pier standard', pierCount: 4 },
    nextId
  ).entities;
  entities = commitFoundationPier(
    entities,
    { x: 15, y: 5 },
    { pierMaterial: 'helical pier heavy', pierCount: 2 },
    nextId
  ).entities;

  let doc = createProjectDocument(createBlankProject(), 'floor-1');
  doc = addWorkspace(doc, 'fdn-1', 'CMU & Pier Foundation', 'foundation');
  doc = replaceSpecialistEntities(doc, 'fdn-1', entities);

  const report = buildProjectTakeoffReport(doc, { scopeMode: 'project' });
  const cmuRow = report.rows.find((r) => r.catalogueKey === 'foundation.masonry.cmu_wall')!;
  const stripRow = report.rows.find((r) => r.catalogueKey === 'foundation.concrete.footing')!;
  const pierRows = report.rows.filter((r) => r.catalogueKey === 'foundation.helical_pier');

  assert.ok(cmuRow, 'Expected CMU wall row');
  assert.ok(stripRow, 'Expected poured concrete strip footing row');
  assert.equal(
    report.rows.filter((r) => r.catalogueKey === 'foundation.concrete.wall').length,
    0,
    'CMU wall must emit zero poured wall concrete CY'
  );
  assert.equal(pierRows.length, 2);

  // Stage 1..4 verification (Option A): 436 SF net -> 5% waste -> 457.80 SF -> 515.025 exact blocks -> 516 purchase blocks
  assert.equal(cmuRow.tradePackageId, 'foundation_concrete');
  assert.equal(cmuRow.measurementUnit, 'SF');
  assert.ok(Math.abs(cmuRow.measuredSubtotal - 436) < 1e-6);
  assert.equal(cmuRow.wastePercent, 5);
  assert.ok(Math.abs((cmuRow.adjustedQuantity ?? 0) - 457.8) < 1e-6);
  assert.equal(cmuRow.pricingBasisUnit, 'EA');
  assert.ok(Math.abs((cmuRow.pricingQuantity ?? 0) - 515.025) < 1e-6);
  assert.equal(cmuRow.finalPurchaseQuantity, 516);
  assert.equal(cmuRow.finalPurchaseUnit, 'blocks (16"×8")');

  // Tier 2 canonical pricing from STANDARD_MATERIAL_CATALOGUE_VARIANTS
  const cmu12Variant = STANDARD_MATERIAL_CATALOGUE_VARIANTS.find(
    (v) => v.specialistCode === 'foundation.wall.cmu.12in.sf'
  )!;
  const stdPierVariant = STANDARD_MATERIAL_CATALOGUE_VARIANTS.find(
    (v) => v.specialistCode === 'foundation.pier.helical.standard.ea'
  )!;
  const heavyPierVariant = STANDARD_MATERIAL_CATALOGUE_VARIANTS.find(
    (v) => v.specialistCode === 'foundation.pier.helical.heavy.ea'
  )!;
  const stripVariant = STANDARD_MATERIAL_CATALOGUE_VARIANTS.find(
    (v) => v.specialistCode === 'foundation.footing.strip.concrete'
  )!;

  const pricing = evaluateTakeoffMaterialPricing(report.rows, {
    currency: 'CAD',
    entries: {
      [cmu12Variant.materialVariantKey]: { materialRate: 4.5, unit: 'EA', source: 'csv_import' },
      [stdPierVariant.materialVariantKey]: { materialRate: 280, unit: 'EA', source: 'csv_import' },
      [heavyPierVariant.materialVariantKey]: { materialRate: 420, unit: 'EA', source: 'csv_import' },
      [stripVariant.materialVariantKey]: { materialRate: 245, unit: 'CY', source: 'csv_import' },
    },
  });

  assert.equal(pricing.completeness, 'complete');
  assert.equal(pricing.pricedRowCount, 4);
  assert.equal(pricing.unpricedRowCount, 0);
  assert.ok(
    Math.abs((pricing.byVariantKey[cmuRow.materialVariantKey].estimatedMaterialValue ?? 0) - 515.025 * 4.5) < 1e-6
  );

  // Unseeded custom CMU width stays undefined (never guessed across nominal widths)
  const customCmuResolved = resolveStandardCatalogueVariantForRow({
    materialVariantKey: 'foundation.masonry.cmu_wall::concrete block (cmu) · 6.00 in::t=0.5000ft::foundation concrete block (cmu) wall::SF',
    catalogueKey: 'foundation.masonry.cmu_wall',
    specification: 'Concrete block (CMU) · 6.00 in',
    pricingBasisUnit: 'EA',
    sourceProvenance: [{ specialistCode: 'foundation.wall.cmu.custom.sf' }],
  });
  assert.equal(customCmuResolved, undefined);

  // Protected TIG Estimating CSV Handoff Contract: exact 20 priced columns preserved
  const csv = generateTakeoffCsv({
    report,
    exportRows: report.rows,
    totalVisibleRowCount: report.rows.length,
    includePricing: true,
    pricingSummary: pricing,
    exportDateIso: '2026-12-29T12:00:00Z',
  });
  const headerLine = csv.split('\n').find((line) => line.startsWith('Trade Package,Origin,'));
  assert.ok(headerLine, 'Expected Section 2 main material schedule header');
  assert.equal(headerLine.split(',').length, 20);
  assert.ok(csv.includes('blocks (16""×8"")') || csv.includes('blocks (16"×8")'));
});

test('RETAIL-SYNC-R1 UX polish: 1-step Apply & Save helper preserves manual overrides, merges Master Catalogue safely, and omits blank cells', () => {
  const osbKey = 'lumber.subfloor_sheathing::3/4" t&g osb subfloor::standard::floor subfloor decking::SF';
  const studKey = 'lumber.wall_studs::2x6 spf wall studs::standard::wall framing studs::EA';
  const roofKey = 'roof.covering_sloped::sloped roof covering (net)::standard::net sloped roof covering::SF';
  const existingMasterOnlyKey = 'lumber.wall_plates::2x6 spf wall plates::standard::wall framing top & bottom plates::LF';

  const existingProjectEntries = {
    [osbKey]: {
      materialRate: 1.55,
      unit: 'SF' as const,
      source: 'manual_override' as const,
      updatedAt: '2026-12-20T12:00:00Z',
    },
  };
  const existingMasterEntries = {
    [existingMasterOnlyKey]: {
      materialRate: 0.89,
      unit: 'LF' as const,
      source: 'master_profile' as const,
      updatedAt: '2026-12-10T12:00:00Z',
    },
  };

  const incomingCsv = [
    'Material Variant Key,Catalogue Key,Trade Package,Material & Specification,Unit,Material Rate (CAD),Supplier,SKU,Updated Date',
    `"${osbKey.replace(/"/g, '""')}",lumber.subfloor_sheathing,Lumber & Framing,"3/4"" T&G OSB Subfloor",SF,0.98,Home Depot Canada,1000427607,2026-12-30`,
    `${studKey},lumber.wall_studs,Lumber & Framing,2x6 SPF Wall Studs,EA,7.11,Home Depot Canada,1000112113,2026-12-30`,
    `${roofKey},roof.covering_sloped,Roofing,Sloped Roof Covering (Net),SQ,,,,`,
  ].join('\n');

  const preview = previewMaterialCatalogueCsvImport(
    incomingCsv,
    existingProjectEntries,
    { [osbKey]: 'SF', [studKey]: 'EA', [roofKey]: 'SQ' },
    '2026-12-30T15:00:00Z',
    { preserveManualOverrides: true }
  );
  assert.equal(preview.counts.preservedManualOverrides, 1);
  assert.equal(preview.counts.newEntries, 1);
  assert.equal(preview.counts.skipped, 1);

  const applied = buildAppliedPricingSnapshots({
    existingProjectEntries,
    applicableEntries: preview.applicableEntries,
    sourceLabel: 'Published Retail Feed',
    nowIso: '2026-12-30T15:00:00Z',
    existingMasterEntries,
  });

  assert.equal(applied.appliedCount, 1);
  assert.equal(applied.projectSnapshot.currency, 'CAD');
  assert.equal(applied.projectSnapshot.lastImportSource, 'Published Retail Feed');
  assert.equal(applied.projectSnapshot.lastImportedAt, '2026-12-30T15:00:00Z');
  // Manual override protected, new retail rate applied, blank trade-quoted cell omitted (never $0)
  assert.equal(applied.projectSnapshot.entries[osbKey]?.materialRate, 1.55);
  assert.equal(applied.projectSnapshot.entries[osbKey]?.source, 'manual_override');
  assert.equal(applied.projectSnapshot.entries[studKey]?.materialRate, 7.11);
  assert.equal(applied.projectSnapshot.entries[roofKey], undefined);
  // Master Catalogue merge retains unrelated Master entries while adding synced & project entries
  assert.equal(applied.mergedMasterEntries[existingMasterOnlyKey]?.materialRate, 0.89);
  assert.equal(applied.mergedMasterEntries[studKey]?.materialRate, 7.11);
  assert.equal(applied.mergedMasterEntries[osbKey]?.materialRate, 1.55);
  assert.equal(applied.mergedMasterEntries[roofKey], undefined);
});

test('RETAIL-SYNC-R1 UX polish: 30-day freshness helper gates on retailFeedConfigured and detects Tier 2 stale rates', () => {
  const doc = makeWallAndCeilingDrywallDoc();
  const report = buildProjectTakeoffReport(doc, { scopeMode: 'project' });
  const studVariant = STANDARD_MATERIAL_CATALOGUE_VARIANTS.find(
    (v) => v.materialVariantKey === 'lumber.wall_studs::2x6 spf wall studs::standard::wall framing studs::EA'
  )!;
  const nowMs = Date.parse('2026-12-31T12:00:00Z');

  const staleSnapshot = {
    currency: 'CAD' as const,
    entries: {
      [studVariant.materialVariantKey]: {
        materialRate: 7.11,
        unit: 'EA' as const,
        source: 'csv_import' as const,
        updatedAt: '2026-11-15', // 46 days old (> 30d)
      },
    },
  };
  const freshSnapshot = {
    currency: 'CAD' as const,
    entries: {
      [studVariant.materialVariantKey]: {
        materialRate: 7.25,
        unit: 'EA' as const,
        source: 'csv_import' as const,
        updatedAt: '2026-12-20', // 11 days old (<= 30d)
      },
    },
  };

  // Hidden when retail feed is not configured
  assert.equal(countStalePricedProjectItems(report.rows, staleSnapshot, false, nowMs), 0);
  // Surfaced when retail feed is configured and at least one priced project item is >30 days old
  assert.ok(countStalePricedProjectItems(report.rows, staleSnapshot, true, nowMs) >= 1);
  // Cleared once rates are within 30 days
  assert.equal(countStalePricedProjectItems(report.rows, freshSnapshot, true, nowMs), 0);
});

test('WETROOM-R1 C.2 reporting & catalogue: waterproofing collision fix, all 21 appended variants resolve via Tier 2 with 0 unmapped rows, and 20-column TIG CSV contract intact', () => {
  // 1. Waterproofing collision fix verification
  const fndWp = resolveMaterialCatalogueDefinition('foundation.waterproofing.membrane', 'SF', false);
  assert.equal(fndWp.tradePackageId, 'foundation_concrete');
  assert.equal(fndWp.catalogueKey, 'foundation.waterproofing');

  const kerdiWp = resolveMaterialCatalogueDefinition('floor.wetroom.waterproofing.kerdi.sf', 'SF', false);
  assert.equal(kerdiWp.tradePackageId, 'drywall_finishes');
  assert.equal(kerdiWp.catalogueKey, 'finishes.shower_waterproofing');

  const liquidWp = resolveMaterialCatalogueDefinition('floor.wetroom.waterproofing.liquid.sf', 'SF', false);
  assert.equal(liquidWp.tradePackageId, 'drywall_finishes');
  assert.equal(liquidWp.catalogueKey, 'finishes.shower_waterproofing');

  // 2. Build a Floor workspace exercising every wet-room / tile / custom shower variant
  const state = createBlankProject();
  state.nodes = [
    { id: 'n1', x: 0, y: 0 }, { id: 'n2', x: 12, y: 0 }, { id: 'n3', x: 12, y: 10 }, { id: 'n4', x: 0, y: 10 },
    { id: 'n5', x: 20, y: 0 }, { id: 'n6', x: 20, y: 10 },
  ];
  state.walls = [
    { id: 'w1', startNodeId: 'n1', endNodeId: 'n2', thickness: 0.5, height: 9, wallType: 'exterior_2x6' },
    { id: 'w2', startNodeId: 'n2', endNodeId: 'n3', thickness: 0.375, height: 9, wallType: 'interior_2x4' },
    { id: 'w3', startNodeId: 'n3', endNodeId: 'n4', thickness: 0.5, height: 9, wallType: 'exterior_2x6' },
    { id: 'w4', startNodeId: 'n4', endNodeId: 'n1', thickness: 0.5, height: 9, wallType: 'exterior_2x6' },
    { id: 'w5', startNodeId: 'n2', endNodeId: 'n5', thickness: 0.5, height: 9, wallType: 'exterior_2x6' },
    { id: 'w6', startNodeId: 'n5', endNodeId: 'n6', thickness: 0.5, height: 9, wallType: 'exterior_2x6' },
    { id: 'w7', startNodeId: 'n6', endNodeId: 'n3', thickness: 0.5, height: 9, wallType: 'exterior_2x6' },
  ];
  state.rooms = [
    {
      id: 'rm_ensuite',
      name: 'Primary Ensuite',
      nodeIds: ['n1', 'n2', 'n3', 'n4'],
      wallIds: ['w1', 'w2', 'w3', 'w4'],
      points: [{ x: 0, y: 0 }, { x: 12, y: 0 }, { x: 12, y: 10 }, { x: 0, y: 10 }],
      area: 120,
      perimeter: 44,
      centroid: { x: 6, y: 5 },
      floorFinish: 'porcelain_tile',
      tileUnderlaymentMode: 'ditra_heat',
      heatedFloorCoveragePct: 80,
      heatedFloorDedicated240v: true,
      ceilingHeight: 9,
    },
    {
      id: 'rm_guest_bath',
      name: 'Guest Bath',
      nodeIds: ['n2', 'n5', 'n6', 'n3'],
      wallIds: ['w5', 'w6', 'w7', 'w2'],
      points: [{ x: 12, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 10 }, { x: 12, y: 10 }],
      area: 80,
      perimeter: 36,
      centroid: { x: 16, y: 5 },
      floorFinish: 'porcelain_tile',
      tileUnderlaymentMode: 'ditra_uncoupling',
      ceilingHeight: 9,
    },
  ];
  state.stamps = [
    {
      id: 'sh_1',
      type: 'plumbing_shower',
      x: 4,
      y: 4,
      parentType: 'room',
      parentId: 'rm_ensuite',
      showerMode: 'custom_tiled',
      showerWidth: 5,
      showerDepth: 3,
      showerWallCount: 3,
      showerTileHeight: 8,
      showerTileCeiling: true,
      showerPanType: 'custom_tiled',
      showerDrainType: 'kerdi_square',
      showerCurbType: 'curbed',
      showerWaterproofing: 'kerdi_sheet',
      showerIncludeTileEdge: true,
      showerGlassType: 'door_inline',
      showerGlassHeight: 6.5,
      showerNicheCount: 1,
      showerCornerShelfCount: 2,
      showerBenchType: 'built_in_kerdi',
    },
    {
      id: 'sh_2',
      type: 'plumbing_shower',
      x: 8,
      y: 4,
      parentType: 'room',
      parentId: 'rm_ensuite',
      showerMode: 'custom_tiled',
      showerWidth: 4,
      showerDepth: 3,
      showerWallCount: 2,
      showerTileHeight: 8,
      showerPanType: 'custom_tiled',
      showerDrainType: 'kerdi_line',
      showerCurbType: 'barrier_free',
      showerWaterproofing: 'liquid_applied',
      showerGlassType: 'corner_90',
      showerGlassHeight: 7,
      showerBenchType: 'folding_teak',
    },
    {
      id: 'sh_3',
      type: 'plumbing_shower',
      x: 16,
      y: 5,
      parentType: 'room',
      parentId: 'rm_guest_bath',
      showerMode: 'custom_tiled',
      showerWidth: 5,
      showerDepth: 3,
      showerPanType: 'prefab_pan',
      showerWaterproofing: 'kerdi_sheet',
      showerGlassType: 'fixed_panel',
      showerGlassHeight: 6.5,
    },
  ];

  const doc = replaceWorkspaceGeometry(createProjectDocument(createBlankProject(), 'ws-wetroom'), 'ws-wetroom', state);
  const report = buildProjectTakeoffReport(doc, { scopeMode: 'project' });
  assert.ok(report.rows.length > 0);
  assert.ok(
    report.rows.every((r) => r.isMapped && !r.materialVariantKey.startsWith('unmapped::')),
    'All wet-room & shower takeoff rows must be mapped with zero unmapped:: keys'
  );

  // Price all 184 canonical variants and verify 100% completeness (including height-suffixed glass specs via Tier 2)
  const entries: Record<string, { materialRate: number; unit: any; source: 'csv_import' }> = {};
  for (const v of STANDARD_MATERIAL_CATALOGUE_VARIANTS) {
    entries[v.materialVariantKey] = { materialRate: 25, unit: v.unit, source: 'csv_import' };
  }
  const pricing = evaluateTakeoffMaterialPricing(report.rows, { currency: 'CAD', entries });
  assert.equal(pricing.completeness, 'complete');
  assert.equal(pricing.unpricedRowCount, 0);

  // Verify 20-column TIG CSV contract intact
  const csv = generateTakeoffCsv({
    report,
    exportRows: report.rows,
    totalVisibleRowCount: report.rows.length,
    includePricing: true,
    pricingSummary: pricing,
    exportDateIso: '2026-12-31T12:00:00Z',
  });
  const header = csv.split('\n').find((line) => line.startsWith('Trade Package,Origin,'));
  assert.ok(header && header.split(',').length === 20, '20-column TIG CSV header must remain intact');
});

test('Dimensional joist commercial stock cap (16\' / 20\') & Floor opt-in platform beam preserve all 218 canonical keys, Tier 2 pricing completeness, Schema v3 validation, and 20-column TIG CSV', () => {
  assert.equal(STANDARD_MATERIAL_CATALOGUE_VARIANTS.length, 218);

  const blank = createBlankProject();
  let doc = createProjectDocument(blank, 'floor-1');
  const floor = workspaceFloorplan(doc, 'floor-1');
  const wallT = 6.5 / 12;
  const extPoly = [
    { x: 0, y: 0 },
    { x: 40, y: 0 },
    { x: 40, y: 32 + 4 / 12 },
    { x: 0, y: 32 + 4 / 12 },
  ];
  const clPts = convertPolygonToCenterlineNodes(extPoly, wallT, 'exterior_face');
  const nodes = clPts.map((p, i) => ({ id: `j${i + 1}`, x: p.x, y: p.y }));
  const walls = [
    { id: 'jw1', startNodeId: 'j1', endNodeId: 'j2', thickness: wallT, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const },
    { id: 'jw2', startNodeId: 'j2', endNodeId: 'j3', thickness: wallT, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const },
    { id: 'jw3', startNodeId: 'j3', endNodeId: 'j4', thickness: wallT, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const },
    { id: 'jw4', startNodeId: 'j4', endNodeId: 'j1', thickness: wallT, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const },
  ];
  const rooms = detectRoomFaces(nodes, walls, [], 9).map((r) => ({ ...r, name: 'Great Room', floorFinish: 'hardwood' as const }));
  doc = updateWorkspaceView(doc, 'floor-1', {
    ...floor,
    nodes,
    walls,
    rooms,
    floorPlatform: {
      system: '2x10_spf',
      subfloor: 'osb_34_tg',
      joistSpacingInches: 16,
      rimBoard: true,
      bearingBeamSpec: '3ply_2x10_spf',
      bearingBeamPlacement: 'drop',
    },
  });

  // Valid maxDimensionalJoistStockFt (16 or 20) round-trips through Schema v3; invalid (18) is rejected
  doc = replaceTakeoffReporting(doc, {
    purchasing: {
      stockPresets: {
        maxDimensionalJoistStockFt: 20,
        confirmedPresets: { maxDimensionalJoistStockFt: true },
      },
    },
  });
  const roundTripped = deserializeProjectDocument(serializeProjectDocument(doc));
  assert.equal(
    roundTripped.takeoffReporting?.purchasing?.stockPresets?.maxDimensionalJoistStockFt,
    20
  );
  assert.throws(() =>
    replaceTakeoffReporting(doc, {
      purchasing: {
        stockPresets: {
          // @ts-expect-error testing invalid dimensional joist max stock length
          maxDimensionalJoistStockFt: 18,
        },
      },
    })
  );

  const report = buildProjectTakeoffReport(roundTripped, { scopeMode: 'project' });
  assert.ok(report.rows.every((r) => r.isMapped && !r.materialVariantKey.startsWith('unmapped::')));
  const joistRow = report.rows.find((r) => r.catalogueKey === 'lumber.floor_joists_count')!;
  const beamRow = report.rows.find((r) => r.catalogueKey === 'lumber.structural_beams')!;
  assert.ok(joistRow && beamRow);
  assert.equal(joistRow.specification, '2x10 SPF · 12\' Stock @ 16" O.C.');
  assert.equal(joistRow.measuredSubtotal, 93);
  assert.ok(Math.abs(beamRow.measuredSubtotal - 240) < 1e-6);

  const canonicalEntries: Record<string, { materialRate: number; unit: any; source: 'csv_import' }> = {};
  for (const v of STANDARD_MATERIAL_CATALOGUE_VARIANTS) {
    canonicalEntries[v.materialVariantKey] = { materialRate: 15, unit: v.unit, source: 'csv_import' };
  }
  const pricing = evaluateTakeoffMaterialPricing(report.rows, { currency: 'CAD', entries: canonicalEntries });
  assert.equal(pricing.completeness, 'complete');
  assert.equal(pricing.unpricedRowCount, 0);
  assert.equal(pricing.unitMismatchRowCount, 0);
  assert.equal(
    pricing.byVariantKey[beamRow.materialVariantKey]?.resolvedFromVariantKey,
    STANDARD_MATERIAL_CATALOGUE_VARIANTS[213].materialVariantKey,
    '3-Ply 2x10 SPF platform beam must resolve to 2x10 SPF Structural Beam (index 213), not LVL'
  );

  const csv = generateTakeoffCsv({
    report,
    exportRows: report.rows,
    totalVisibleRowCount: report.rows.length,
    includePricing: true,
    pricingSummary: pricing,
    exportDateIso: '2027-01-02T10:00:00Z',
  });
  const csvHeader = csv.split('\n').find((line) => line.startsWith('Trade Package,Origin,'));
  assert.ok(csvHeader && csvHeader.split(',').length === 20);
});

test('Floor structural beam variants (indices 213..216) & Engineered Floor Trusses (index 217): Tier 2/Tier 1 routing, unspecified guard, 0% W8 steel waste + trade-override isolation, and 20-column TIG CSV', () => {
  // 1. Deterministic Tier 2 routing for every Floor beam spec (platform + stamp), LVL ply sharing, unspecified guard, and floor_truss vs i_joist
  const routingCases: Array<{
    row: Parameters<typeof resolveStandardCatalogueVariantForRow>[0];
    expectedIndex: number | undefined;
  }> = [
    {
      row: {
        materialVariantKey: 'lumber.structural_beams::2x10 spf platform support beam (3-ply) · drop::standard::structural beams::LF',
        catalogueKey: 'lumber.structural_beams',
        specification: '2x10 SPF Platform Support Beam (3-Ply) · Drop',
        pricingBasisUnit: 'LF',
        sourceProvenance: [{ specialistCode: 'floor.structural.beam.2x10.lf' }],
      },
      expectedIndex: 213,
    },
    {
      row: {
        materialVariantKey: 'lumber.structural_beams::2x12 spf structural beam (3-ply)::standard::structural beams::LF',
        catalogueKey: 'lumber.structural_beams',
        specification: '2x12 SPF Structural Beam (3-Ply)',
        pricingBasisUnit: 'LF',
        sourceProvenance: [{ specialistCode: 'floor.structural.beam.2x12.lf' }],
      },
      expectedIndex: 214,
    },
    {
      row: {
        materialVariantKey: 'lumber.structural_beams::w8 steel i-beam platform support · flush::standard::structural beams::LF',
        catalogueKey: 'lumber.structural_beams',
        specification: 'W8 Steel I-Beam Platform Support · Flush',
        pricingBasisUnit: 'LF',
        sourceProvenance: [{ specialistCode: 'floor.structural.beam.steel_w8.lf' }],
      },
      expectedIndex: 215,
    },
    {
      row: {
        materialVariantKey: 'lumber.structural_beams::w8 steel i-beam::standard::structural beams::LF',
        catalogueKey: 'lumber.structural_beams',
        specification: 'W8 Steel I-Beam',
        pricingBasisUnit: 'LF',
        sourceProvenance: [{ specialistCode: 'floor.structural.beam.steel_w8.lf' }],
      },
      expectedIndex: 215,
    },
    {
      row: {
        materialVariantKey: 'lumber.structural_beams::glulam platform support beam · drop::standard::structural beams::LF',
        catalogueKey: 'lumber.structural_beams',
        specification: 'Glulam Platform Support Beam · Drop',
        pricingBasisUnit: 'LF',
        sourceProvenance: [{ specialistCode: 'floor.structural.beam.glulam.lf' }],
      },
      expectedIndex: 216,
    },
    {
      row: {
        materialVariantKey: 'lumber.structural_beams::1-3/4" lvl structural beam (2-ply)::standard::structural beams::LF',
        catalogueKey: 'lumber.structural_beams',
        specification: '1-3/4" LVL Structural Beam (2-Ply)',
        pricingBasisUnit: 'LF',
        sourceProvenance: [{ specialistCode: 'floor.structural.beam.lvl.lf' }],
      },
      expectedIndex: 13,
    },
    {
      row: {
        materialVariantKey: 'lumber.structural_beams::1-3/4" lvl platform support beam (3-ply) · drop::standard::structural beams::LF',
        catalogueKey: 'lumber.structural_beams',
        specification: '1-3/4" LVL Platform Support Beam (3-Ply) · Drop',
        pricingBasisUnit: 'LF',
        sourceProvenance: [{ specialistCode: 'floor.structural.beam.lvl.lf' }],
      },
      expectedIndex: 13,
    },
    {
      // Unspecified beam stamp must never silently fall back to LVL
      row: {
        materialVariantKey: 'lumber.structural_beams::structural beam run (spec unspecified)::standard::structural beams::LF',
        catalogueKey: 'lumber.structural_beams',
        specification: 'Structural Beam Run (Spec Unspecified)',
        pricingBasisUnit: 'LF',
        sourceProvenance: [{ specialistCode: 'floor.structural.beam.unspecified.lf' }],
      },
      expectedIndex: undefined,
    },
    {
      // Deterministic LF Tier 2 routing for floor_truss confirmed & unspecified depth + i_joist
      row: {
        materialVariantKey: 'lumber.floor_joists_truss::16" floor truss @ 16" o.c.::standard::engineered floor trusses (linear)::LF',
        catalogueKey: 'lumber.floor_joists_truss',
        specification: '16" Floor Truss @ 16" O.C.',
        pricingBasisUnit: 'LF',
        sourceProvenance: [{ specialistCode: 'floor.platform.joists.floor_truss.lf' }],
      },
      expectedIndex: 217,
    },
    {
      row: {
        materialVariantKey: 'lumber.floor_joists_truss::floor truss (depth unspecified) @ 16" o.c.::standard::engineered floor trusses (linear)::LF',
        catalogueKey: 'lumber.floor_joists_truss',
        specification: 'Floor Truss (Depth Unspecified) @ 16" O.C.',
        pricingBasisUnit: 'LF',
        sourceProvenance: [{ specialistCode: 'floor.platform.joists.floor_truss.lf' }],
      },
      expectedIndex: 217,
    },
    {
      row: {
        materialVariantKey: 'lumber.floor_joists_i_joist::11-7/8" engineered i-joist @ 16" o.c.::standard::engineered floor i-joists (linear)::LF',
        catalogueKey: 'lumber.floor_joists_i_joist',
        specification: '11-7/8" Engineered I-Joist @ 16" O.C.',
        pricingBasisUnit: 'LF',
        sourceProvenance: [{ specialistCode: 'floor.platform.joists.i_joist.lf' }],
      },
      expectedIndex: 4,
    },
  ];

  for (const tc of routingCases) {
    const resolved = resolveStandardCatalogueVariantForRow(tc.row);
    const expected =
      tc.expectedIndex === undefined
        ? undefined
        : STANDARD_MATERIAL_CATALOGUE_VARIANTS[tc.expectedIndex];
    assert.equal(
      resolved?.materialVariantKey,
      expected?.materialVariantKey,
      `Unexpected Tier 2 mapping for ${tc.row.specification}`
    );
  }

  // 2. End-to-end Floor workspace with floor_truss platform + all standalone beam stamps (2x10, 2x12, 2-Ply LVL, 3-Ply LVL, W8 Steel, Glulam)
  const blank = createBlankProject();
  let doc = createProjectDocument(blank, 'floor-1');
  const floor = workspaceFloorplan(doc, 'floor-1');
  const wallT = 6.5 / 12;
  const extPoly = [
    { x: 0, y: 0 },
    { x: 24, y: 0 },
    { x: 24, y: 20 },
    { x: 0, y: 20 },
  ];
  const clPts = convertPolygonToCenterlineNodes(extPoly, wallT, 'exterior_face');
  const nodes = clPts.map((p, i) => ({ id: `bt${i + 1}`, x: p.x, y: p.y }));
  const walls = [
    { id: 'btw1', startNodeId: 'bt1', endNodeId: 'bt2', thickness: wallT, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const },
    { id: 'btw2', startNodeId: 'bt2', endNodeId: 'bt3', thickness: wallT, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const },
    { id: 'btw3', startNodeId: 'bt3', endNodeId: 'bt4', thickness: wallT, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const },
    { id: 'btw4', startNodeId: 'bt4', endNodeId: 'bt1', thickness: wallT, height: 9, wallType: 'exterior_2x6' as const, customStudSpacing: 16 as const },
  ];
  const rooms = detectRoomFaces(nodes, walls, [], 9).map((r) => ({ ...r, name: 'Main Level', floorFinish: 'hardwood' as const }));
  const beamStamps = [
    { id: 'bs-2x10', type: 'beam_segment' as const, x: 4, y: 4, parentType: 'canvas' as const, length: 10, beamSpec: '3ply_2x10' as const },
    { id: 'bs-2x12', type: 'beam_segment' as const, x: 4, y: 6, parentType: 'canvas' as const, length: 10, beamSpec: '3ply_2x12' as const },
    { id: 'bs-lvl2', type: 'beam_segment' as const, x: 4, y: 8, parentType: 'canvas' as const, length: 10, beamSpec: '2ply_lvl' as const },
    { id: 'bs-lvl3', type: 'beam_segment' as const, x: 4, y: 10, parentType: 'canvas' as const, length: 10, beamSpec: '3ply_lvl' as const },
    { id: 'bs-steel', type: 'beam_segment' as const, x: 4, y: 12, parentType: 'canvas' as const, length: 12, beamSpec: 'steel_w8' as const },
    { id: 'bs-glulam', type: 'beam_segment' as const, x: 4, y: 14, parentType: 'canvas' as const, length: 10, beamSpec: 'glulam' as const },
  ];
  doc = updateWorkspaceView(doc, 'floor-1', {
    ...floor,
    nodes,
    walls,
    rooms,
    stamps: beamStamps,
    floorPlatform: {
      system: 'floor_truss',
      framingDepthInches: 16,
      subfloor: 'osb_34_tg',
      joistSpacingInches: 16,
      rimBoard: true,
    },
  });

  const baseReport = buildProjectTakeoffReport(doc, { scopeMode: 'project' });
  const steelRow = baseReport.rows.find((r) => r.specification === 'W8 Steel I-Beam')!;
  const glulamRow = baseReport.rows.find((r) => r.specification === 'Glulam Structural Beam')!;
  const b2x10Row = baseReport.rows.find((r) => r.specification === '2x10 SPF Structural Beam (3-Ply)')!;
  const b2x12Row = baseReport.rows.find((r) => r.specification === '2x12 SPF Structural Beam (3-Ply)')!;
  const lvl2Row = baseReport.rows.find((r) => r.specification === '1-3/4" LVL Structural Beam (2-Ply)')!;
  const lvl3Row = baseReport.rows.find((r) => r.specification === '1-3/4" LVL Structural Beam (3-Ply)')!;
  const trussRow = baseReport.rows.find((r) => r.catalogueKey === 'lumber.floor_joists_truss')!;
  const trussRunInfo = baseReport.informationalRows.find((r) =>
    r.specialistCodes.includes('floor.platform.joists.engineered.count')
  )!;
  assert.ok(steelRow && glulamRow && b2x10Row && b2x12Row && lvl2Row && lvl3Row && trussRow && trussRunInfo);

  // Floor Trusses emit primary LF with 0% default waste (discrete_count_no_default_waste) and informational EA run count
  assert.equal(trussRow.measurementUnit, 'LF');
  assert.equal(trussRow.pricingBasisUnit, 'LF');
  assert.equal(trussRow.wasteConversionPolicy, 'discrete_count_no_default_waste');
  assert.equal(trussRow.suggestedWastePercent, 0);
  assert.equal(trussRow.wastePercent, 0);
  assert.equal(trussRow.wasteSource, 'none');
  assert.equal(trussRow.adjustedQuantity, trussRow.authoritativeQuantity);
  assert.equal(trussRunInfo.unit, 'EA');
  assert.equal(trussRunInfo.quantity, 19); // ceil(24 / (16/12)) + 1 = 19 runs

  // W8 Steel defaults to 0% waste (discrete_count_no_default_waste) while lumber/engineered wood beams default to 5%
  assert.equal(steelRow.tradePackageId, 'lumber_framing');
  assert.equal(steelRow.catalogueKey, 'lumber.structural_beams');
  assert.equal(steelRow.wasteConversionPolicy, 'discrete_count_no_default_waste');
  assert.equal(steelRow.suggestedWastePercent, 0);
  assert.equal(steelRow.wastePercent, 0);
  assert.equal(steelRow.wasteSource, 'none');
  assert.equal(steelRow.adjustedQuantity, steelRow.authoritativeQuantity);
  assert.equal(steelRow.finalPurchaseUnit, 'LF');
  assert.equal(steelRow.conversionFormula, 'Adjusted quantity (LF)');
  assert.equal(glulamRow.wastePercent, 5);
  assert.equal(b2x10Row.wastePercent, 5);

  // Applying a Lumber & Framing trade-level waste override (10%) does NOT inflate W8 Steel I-Beam or Floor Trusses,
  // while an explicit per-row override still applies cleanly with no pre-counted warning.
  const withTradeWaste = replaceTakeoffReporting(doc, {
    purchasing: {
      tradeWasteOverrides: { lumber_framing: 10 },
    },
  });
  const tradeReport = buildProjectTakeoffReport(withTradeWaste, { scopeMode: 'project' });
  const steelAfterTrade = tradeReport.rows.find((r) => r.materialVariantKey === steelRow.materialVariantKey)!;
  const trussAfterTrade = tradeReport.rows.find((r) => r.materialVariantKey === trussRow.materialVariantKey)!;
  const glulamAfterTrade = tradeReport.rows.find((r) => r.materialVariantKey === glulamRow.materialVariantKey)!;
  assert.equal(steelAfterTrade.wastePercent, 0);
  assert.equal(steelAfterTrade.wasteSource, 'none');
  assert.equal(trussAfterTrade.wastePercent, 0);
  assert.equal(trussAfterTrade.wasteSource, 'none');
  assert.equal(glulamAfterTrade.wastePercent, 10);
  assert.equal(glulamAfterTrade.wasteSource, 'trade_override');

  const withRowOverride = replaceTakeoffReporting(doc, {
    purchasing: {
      tradeWasteOverrides: { lumber_framing: 10 },
      rowWasteOverrides: {
        [steelRow.materialVariantKey]: 3,
        [trussRow.materialVariantKey]: 2,
      },
    },
  });
  const rowOverrideReport = buildProjectTakeoffReport(withRowOverride, { scopeMode: 'project' });
  const steelAfterRow = rowOverrideReport.rows.find((r) => r.materialVariantKey === steelRow.materialVariantKey)!;
  const trussAfterRow = rowOverrideReport.rows.find((r) => r.materialVariantKey === trussRow.materialVariantKey)!;
  assert.equal(steelAfterRow.wastePercent, 3);
  assert.equal(steelAfterRow.wasteSource, 'row_override');
  assert.equal(steelAfterRow.overrideOnPreCountedWarning, false);
  assert.equal(trussAfterRow.wastePercent, 2);
  assert.equal(trussAfterRow.wasteSource, 'row_override');
  assert.equal(trussAfterRow.overrideOnPreCountedWarning, false);

  // Distinct per-material rates verify each beam & floor_truss resolves to its own canonical variant (never LVL fallback)
  const distinctRates: Record<string, { materialRate: number; unit: (typeof STANDARD_MATERIAL_CATALOGUE_VARIANTS)[number]['unit']; source: 'csv_import' }> = {};
  for (const v of STANDARD_MATERIAL_CATALOGUE_VARIANTS) {
    distinctRates[v.materialVariantKey] = { materialRate: 10, unit: v.unit, source: 'csv_import' };
  }
  distinctRates[STANDARD_MATERIAL_CATALOGUE_VARIANTS[4].materialVariantKey].materialRate = 6.75; // I-Joist LF
  distinctRates[STANDARD_MATERIAL_CATALOGUE_VARIANTS[13].materialVariantKey].materialRate = 18; // LVL
  distinctRates[STANDARD_MATERIAL_CATALOGUE_VARIANTS[213].materialVariantKey].materialRate = 4.5; // 2x10
  distinctRates[STANDARD_MATERIAL_CATALOGUE_VARIANTS[214].materialVariantKey].materialRate = 6.25; // 2x12
  distinctRates[STANDARD_MATERIAL_CATALOGUE_VARIANTS[215].materialVariantKey].materialRate = 95; // W8 Steel
  distinctRates[STANDARD_MATERIAL_CATALOGUE_VARIANTS[216].materialVariantKey].materialRate = 42; // Glulam
  distinctRates[STANDARD_MATERIAL_CATALOGUE_VARIANTS[217].materialVariantKey].materialRate = 8.5; // Floor Trusses LF

  const pricing = evaluateTakeoffMaterialPricing(baseReport.rows, { currency: 'CAD', entries: distinctRates });
  assert.equal(pricing.completeness, 'complete');
  assert.equal(pricing.unpricedRowCount, 0);
  assert.equal(pricing.byVariantKey[b2x10Row.materialVariantKey]?.materialRate, 4.5);
  assert.equal(pricing.byVariantKey[b2x12Row.materialVariantKey]?.materialRate, 6.25);
  assert.equal(pricing.byVariantKey[lvl2Row.materialVariantKey]?.materialRate, 18);
  assert.equal(pricing.byVariantKey[lvl3Row.materialVariantKey]?.materialRate, 18);
  assert.equal(pricing.byVariantKey[steelRow.materialVariantKey]?.materialRate, 95);
  assert.equal(pricing.byVariantKey[steelRow.materialVariantKey]?.estimatedMaterialValue, 12 * 95); // 0% waste
  assert.equal(pricing.byVariantKey[glulamRow.materialVariantKey]?.materialRate, 42);
  assert.equal(pricing.byVariantKey[trussRow.materialVariantKey]?.materialRate, 8.5);
  assert.ok(
    Math.abs(
      (pricing.byVariantKey[trussRow.materialVariantKey]?.estimatedMaterialValue ?? 0) - 380 * 8.5
    ) < 1e-6
  ); // 19 runs * 20' = 380 LF @ 0% waste
  assert.equal(
    pricing.byVariantKey[trussRow.materialVariantKey]?.resolvedFromVariantKey,
    STANDARD_MATERIAL_CATALOGUE_VARIANTS[217].materialVariantKey
  );

  // 3. Engineered I-Joist end-to-end: primary LF with 5% default waste (inherits trade override), index 4 Tier 2 pricing,
  //    and optional engineered layout / confirmed piece schedule strictly in informationalRows (zero double-counting).
  const iJoistDoc = updateWorkspaceView(doc, 'floor-1', {
    ...workspaceFloorplan(doc, 'floor-1'),
    floorPlatform: {
      system: 'i_joist',
      framingDepthInches: 11.875,
      subfloor: 'osb_34_tg',
      joistSpacingInches: 16,
      rimBoard: true,
      engineeredMemberLengthFt: 20,
      engineeredConfirmedPieceCount: 20,
    },
  });
  const iJoistReport = buildProjectTakeoffReport(iJoistDoc, { scopeMode: 'project' });
  const iJoistRow = iJoistReport.rows.find((r) => r.catalogueKey === 'lumber.floor_joists_i_joist')!;
  assert.ok(iJoistRow);
  assert.equal(iJoistRow.measurementUnit, 'LF');
  assert.equal(iJoistRow.pricingBasisUnit, 'LF');
  assert.equal(iJoistRow.wasteConversionPolicy, 'waste_applicable');
  assert.equal(iJoistRow.suggestedWastePercent, 5);
  assert.equal(iJoistRow.wastePercent, 5);
  assert.equal(iJoistRow.wasteSource, 'suggested_default');
  assert.ok(Math.abs((iJoistRow.adjustedQuantity ?? 0) - 380 * 1.05) < 1e-6);
  // Trade-wide override applies to I-Joist (waste_applicable)
  const iJoistTradeReport = buildProjectTakeoffReport(
    replaceTakeoffReporting(iJoistDoc, { purchasing: { tradeWasteOverrides: { lumber_framing: 10 } } }),
    { scopeMode: 'project' }
  );
  assert.equal(
    iJoistTradeReport.rows.find((r) => r.catalogueKey === 'lumber.floor_joists_i_joist')?.wastePercent,
    10
  );
  // Informational rows contain geometric runs (19 EA) + confirmed schedule (20 EA), zero EA rows in report.rows
  assert.equal(
    iJoistReport.rows.some((r) => r.catalogueKey === 'lumber.floor_joists_engineered_count'),
    false
  );
  assert.equal(
    iJoistReport.informationalRows.find((r) =>
      r.specialistCodes.includes('floor.platform.joists.engineered.count')
    )?.quantity,
    19
  );
  const confirmedScheduleInfo = iJoistReport.informationalRows.find((r) =>
    r.specialistCodes.includes('floor.platform.joists.engineered.confirmed.count')
  );
  assert.ok(confirmedScheduleInfo);
  assert.equal(confirmedScheduleInfo.quantity, 20);
  assert.match(confirmedScheduleInfo.note, /Confirmed shop-drawing schedule: 20 EA/);

  const iJoistPricing = evaluateTakeoffMaterialPricing(iJoistReport.rows, {
    currency: 'CAD',
    entries: distinctRates,
  });
  assert.equal(iJoistPricing.byVariantKey[iJoistRow.materialVariantKey]?.materialRate, 6.75);
  assert.equal(
    iJoistPricing.byVariantKey[iJoistRow.materialVariantKey]?.resolvedFromVariantKey,
    STANDARD_MATERIAL_CATALOGUE_VARIANTS[4].materialVariantKey
  );
  assert.ok(
    Math.abs(
      (iJoistPricing.byVariantKey[iJoistRow.materialVariantKey]?.estimatedMaterialValue ?? 0) -
        380 * 1.05 * 6.75
    ) < 1e-6
  );

  // 4. Clean 218-row Canonical Master CSV export (excludes runtime drafted project rows even with an open Floor project)
  const masterOnlyKey = STANDARD_MATERIAL_CATALOGUE_VARIANTS[217].materialVariantKey;
  const projectOverrideCanonicalKey = STANDARD_MATERIAL_CATALOGUE_VARIANTS[4].materialVariantKey;
  const runtimeDraftedProjectKey = iJoistRow.materialVariantKey; // runtime project-specific key (resolves via Tier 2)
  const masterCsvRows = buildCanonicalMasterCsvRows(
    {
      [projectOverrideCanonicalKey]: {
        materialRate: 7.25,
        unit: 'LF',
        source: 'manual_override',
        supplierName: 'Project Lumber Co',
        supplierSku: 'IJ-11875',
        updatedAt: '2027-01-02',
      },
      [runtimeDraftedProjectKey]: {
        materialRate: 9.99,
        unit: 'LF',
        source: 'manual_override',
      },
    },
    {
      [projectOverrideCanonicalKey]: {
        materialRate: 6.75,
        unit: 'LF',
        source: 'csv_import',
        supplierName: 'Ontario Retail',
      },
      [masterOnlyKey]: {
        materialRate: 8.5,
        unit: 'LF',
        source: 'csv_import',
        supplierName: 'Ontario Truss Co',
        supplierSku: 'FT-16',
        updatedAt: '2027-01-01',
      },
    }
  );
  assert.equal(masterCsvRows.length, 218);
  assert.equal(
    masterCsvRows.some((r) => r.materialVariantKey === runtimeDraftedProjectKey),
    false,
    'Runtime drafted project variant key must never pollute the 218-row canonical Master CSV'
  );
  // Active project canonical rate wins over Master; Master-only rate preserved for other rows
  assert.equal(masterCsvRows[4].entry?.materialRate, 7.25);
  assert.equal(masterCsvRows[4].entry?.supplierSku, 'IJ-11875');
  assert.equal(masterCsvRows[217].entry?.materialRate, 8.5);
  assert.equal(masterCsvRows[217].entry?.supplierSku, 'FT-16');

  const masterCsvText = exportMaterialCatalogueCsv(masterCsvRows);
  const parsedMasterCsv = parseCsvRecords(masterCsvText);
  assert.equal(parsedMasterCsv.length, 219); // 1 header + 218 canonical rows
  const expectedUnits: Record<string, (typeof STANDARD_MATERIAL_CATALOGUE_VARIANTS)[number]['unit']> = {};
  for (const v of STANDARD_MATERIAL_CATALOGUE_VARIANTS) expectedUnits[v.materialVariantKey] = v.unit;
  const masterReimport = previewMaterialCatalogueCsvImport(masterCsvText, {}, expectedUnits);
  assert.equal(masterReimport.counts.newEntries, 2);
  assert.equal(masterReimport.counts.skipped, 216);
  assert.equal(masterReimport.counts.unitMismatches, 0);

  // 20-column TIG Estimating CSV remains strictly intact
  const tigCsv = generateTakeoffCsv({
    report: baseReport,
    exportRows: baseReport.rows,
    totalVisibleRowCount: baseReport.rows.length,
    includePricing: true,
    pricingSummary: pricing,
    exportDateIso: '2027-01-02T11:00:00Z',
  });
  const tigHeader = tigCsv.split('\n').find((line) => line.startsWith('Trade Package,Origin,'));
  assert.ok(tigHeader && tigHeader.split(',').length === 20);
});
