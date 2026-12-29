import test from 'node:test';
import assert from 'node:assert/strict';

import {
  measureSite,
  validateSiteTopology,
} from '../src/engine/measurements/site/siteMeasurements';
import {
  formatSiteDepthDisplay,
  formatSiteQuantity,
  groupSiteTakeoff,
} from '../src/engine/measurements/site/siteTakeoff';
import {
  DEFAULT_SITE_DRAFT_OPTIONS,
  commitSiteRegion,
  commitSiteTrench,
  deleteSiteSelection,
  moveSiteLineEndpoint,
  moveSiteRegionVertex,
  siteRegionDepthUsesShallowUnits,
  translateSiteEntities,
  updateSiteEntities,
} from '../src/engine/measurements/site/siteController';
import {
  createSiteGeometryProvider,
  isSiteDrawingTool,
  resolveSitePrimitive,
} from '../src/components/site/siteCanvasAdapter';
import type { SiteEntity } from '../src/engine/measurements/measurementTypes';
import { createBlankProject } from '../src/engine/samplePlans';
import {
  createProjectDocument,
  deserializeProjectDocument,
  serializeProjectDocument,
} from '../src/engine/projectDocument';
import {
  addWorkspace,
  replaceSpecialistEntities,
  setScopeAssignment,
} from '../src/engine/workspaceController';
import { reconcileHistorySelection } from '../src/engine/historySelection';
import { buildProjectTakeoffReport } from '../src/engine/reporting/projectTakeoffEngine';
import { evaluateTakeoffMaterialPricing } from '../src/engine/reporting/materialPricing';
import { STANDARD_MATERIAL_CATALOGUE_VARIANTS } from '../src/engine/reporting/standardMaterialCatalog';
import { generateTakeoffCsv } from '../src/utils/takeoffCsvExport';

let seq = 0;
const nextId = () => `site_${++seq}`;

const rect = (x: number, y: number, w: number, h: number) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

test('SITE-C1D-A: Area Excavation (Bulk & Topsoil Strip), Trench Excavation (CY + LF), Backfill & Fill presets measure accurately', () => {
  let entities: SiteEntity[] = [];

  // 1. Bulk excavation: 30' x 20' x 6' deep = 3600 CF / 27 = 133.3333 CY
  entities = commitSiteRegion(
    entities,
    'site_excavation',
    rect(0, 0, 30, 20),
    { ...DEFAULT_SITE_DRAFT_OPTIONS, excavationPreset: 'bulk_basement', excavationBulkDepthFt: 6 },
    nextId
  ).entities;

  // 2. Topsoil strip: 40' x 25' (1000 SF) x 6" (0.5') = 500 CF / 27 CY + 1000 SF reference
  entities = commitSiteRegion(
    entities,
    'site_excavation',
    rect(40, 0, 40, 25),
    { ...DEFAULT_SITE_DRAFT_OPTIONS, excavationPreset: 'topsoil_strip', excavationTopsoilStripDepthFt: 0.5 },
    nextId
  ).entities;

  // 3. Utility Water trench: 45' long x 3' wide x 4' deep = 540 CF / 27 = 20 CY + 45 LF
  entities = commitSiteTrench(
    entities,
    { x: 0, y: 30 },
    { x: 45, y: 30 },
    { ...DEFAULT_SITE_DRAFT_OPTIONS, trenchPreset: 'water', trenchWidthFt: 3, trenchDepthFt: 4 },
    nextId
  ).entities;

  // 4. Native backfill + Granular 'A' fill: 10' x 9' x 3' = 270 CF / 27 = 10 CY each
  entities = commitSiteRegion(
    entities,
    'site_fill',
    rect(0, 40, 10, 9),
    { ...DEFAULT_SITE_DRAFT_OPTIONS, fillPreset: 'native_backfill', fillDepthFt: 3 },
    nextId
  ).entities;
  entities = commitSiteRegion(
    entities,
    'site_fill',
    rect(15, 40, 10, 9),
    { ...DEFAULT_SITE_DRAFT_OPTIONS, fillPreset: 'granular_a', fillDepthFt: 3 },
    nextId
  ).entities;

  const measured = measureSite('ws-site', entities);
  assert.equal(measured.warnings.length, 0);

  const qtyOf = (code: string) => {
    const r = measured.rows.find((row) => row.code === code && row.status === 'measured');
    assert.ok(r && r.status === 'measured', `Expected measured row for ${code}`);
    return r.quantity;
  };

  assert.ok(Math.abs(qtyOf('site.excavation.bulk.cy') - 3600 / 27) < 1e-9);
  assert.ok(Math.abs(qtyOf('site.excavation.topsoil_strip.cy') - 500 / 27) < 1e-9);
  assert.ok(Math.abs(qtyOf('site.excavation.topsoil_strip.sf') - 1000) < 1e-9);
  assert.ok(Math.abs(qtyOf('site.trench.water.lf') - 45) < 1e-9);
  assert.ok(Math.abs(qtyOf('site.trench.water.cy') - 20) < 1e-9);
  assert.ok(Math.abs(qtyOf('site.fill.native_backfill.cy') - 10) < 1e-9);
  assert.ok(Math.abs(qtyOf('site.fill.granular_a.cy') - 10) < 1e-9);
});

test('SITE-C1D-A: Hardscape (Asphalt, Concrete + opt-in CY, Pavers, Gravel CY + informational SF, Derived Sub-Base) & Landscape (+ Derived Topsoil)', () => {
  let entities: SiteEntity[] = [];

  // 1. Asphalt driveway 20' x 30' (600 SF) + Derived Granular 'A' Sub-Base @ 6" (0.5') -> 300/27 CY
  entities = commitSiteRegion(
    entities,
    'site_hardscape',
    rect(0, 0, 20, 30),
    {
      ...DEFAULT_SITE_DRAFT_OPTIONS,
      hardscapePreset: 'asphalt_driveway',
      hardscapeIncludeSubBase: true,
      hardscapeSubBaseMaterial: 'granular_a',
      hardscapeSubBaseDepthFt: 6 / 12,
    },
    nextId
  ).entities;

  // 2. Concrete walkway 3' x 36' (108 SF) + opt-in concrete volume @ 4" (1/3 ft) -> 36/27 CY
  entities = commitSiteRegion(
    entities,
    'site_hardscape',
    rect(25, 0, 3, 36),
    {
      ...DEFAULT_SITE_DRAFT_OPTIONS,
      hardscapePreset: 'concrete_driveway_walkway',
      hardscapeIncludeConcreteVolume: true,
      hardscapeConcreteThicknessFt: 4 / 12,
      hardscapeIncludeSubBase: false,
    },
    nextId
  ).entities;

  // 3. Gravel driveway 18' x 30' (540 SF informational ref) @ 6" (0.5') -> 270/27 = 10 CY purchasable
  entities = commitSiteRegion(
    entities,
    'site_hardscape',
    rect(35, 0, 18, 30),
    {
      ...DEFAULT_SITE_DRAFT_OPTIONS,
      hardscapePreset: 'gravel_driveway',
      hardscapeGravelDepthFt: 6 / 12,
      hardscapeIncludeSubBase: true,
      hardscapeSubBaseMaterial: 'granular_b',
      hardscapeSubBaseDepthFt: 6 / 12,
    },
    nextId
  ).entities;

  // 4. Sod lawn 30' x 27' (810 SF) + Derived Topsoil @ 4" (1/3 ft) -> 270/27 = 10 CY
  entities = commitSiteRegion(
    entities,
    'site_landscape',
    rect(0, 40, 30, 27),
    {
      ...DEFAULT_SITE_DRAFT_OPTIONS,
      landscapePreset: 'sod_seeded_lawn',
      landscapeIncludeTopsoil: true,
      landscapeTopsoilDepthFt: 4 / 12,
    },
    nextId
  ).entities;

  // 5. Standalone Fill Granular 'A' (5 CY) + Topsoil (5 CY) to verify C.2 consolidation across sources
  entities = commitSiteRegion(
    entities,
    'site_fill',
    rect(40, 40, 15, 9),
    { ...DEFAULT_SITE_DRAFT_OPTIONS, fillPreset: 'granular_a', fillDepthFt: 1 },
    nextId
  ).entities;
  entities = commitSiteRegion(
    entities,
    'site_fill',
    rect(60, 40, 15, 9),
    { ...DEFAULT_SITE_DRAFT_OPTIONS, fillPreset: 'topsoil', fillDepthFt: 1 },
    nextId
  ).entities;

  let doc = createProjectDocument(createBlankProject(), 'ws-floor');
  doc = addWorkspace(doc, 'ws-site', 'Main Site', 'site');
  doc = replaceSpecialistEntities(doc, 'ws-site', entities);

  // Schema v3 round-trip persistence
  const roundTripped = deserializeProjectDocument(serializeProjectDocument(doc));
  assert.equal(roundTripped.workspaces.find((w) => w.id === 'ws-site')?.measurements.length, entities.length);

  // Consolidated C.2 report checks
  const report = buildProjectTakeoffReport(roundTripped);
  assert.ok(
    report.rows.every((r) => r.isMapped && !r.materialVariantKey.startsWith('unmapped::')),
    'All Site rows must map canonically with zero unmapped:: entries'
  );

  // Gravel Driveway SF must be routed to informationalRows (prevents double-pricing against CY)
  const gravelInfo = report.informationalRows.find((r) =>
    r.specialistCodes.includes('site.hardscape.gravel.sf')
  );
  assert.ok(gravelInfo, 'site.hardscape.gravel.sf must route to informationalRows');
  assert.ok(Math.abs(gravelInfo.quantity - 540) < 1e-9);
  assert.ok(
    !report.rows.some((r) => r.sourceProvenance.some((p) => p.specialistCode === 'site.hardscape.gravel.sf')),
    'site.hardscape.gravel.sf must never appear in purchasable rows'
  );

  // Gravel Driveway CY is purchasable
  const gravelCyRow = report.rows.find((r) => r.specification === 'Gravel Driveway Aggregate');
  assert.ok(gravelCyRow && gravelCyRow.measurementUnit === 'CY');
  assert.ok(Math.abs(gravelCyRow.measuredSubtotal - 10) < 1e-9);

  // Granular 'A' consolidates standalone Fill (5 CY) + Asphalt Sub-Base (300/27 CY) with both provenances
  const granARow = report.rows.find((r) => r.specification === "Granular 'A' Base Aggregate");
  assert.ok(granARow);
  assert.ok(Math.abs(granARow.measuredSubtotal - (5 + 300 / 27)) < 1e-9);
  const granACodes = new Set(granARow.sourceProvenance.map((p) => p.specialistCode));
  assert.ok(granACodes.has('site.fill.granular_a.cy'));
  assert.ok(granACodes.has('site.subbase.granular_a.cy'));

  // Topsoil consolidates standalone Fill (5 CY) + Landscape Derived Topsoil (10 CY) = 15 CY
  const topsoilRow = report.rows.find((r) => r.specification === 'Screened Topsoil');
  assert.ok(topsoilRow);
  assert.ok(Math.abs(topsoilRow.measuredSubtotal - 15) < 1e-9);

  // Tier 2 retail pricing resolves cleanly against standard catalogue keys
  const pricingEntries: Record<string, { materialRate: number; unit: any; source: 'master_profile' }> = {};
  for (const v of STANDARD_MATERIAL_CATALOGUE_VARIANTS) {
    pricingEntries[v.materialVariantKey] = { materialRate: 50, unit: v.unit, source: 'master_profile' };
  }
  const pricing = evaluateTakeoffMaterialPricing(report.rows, { currency: 'CAD', entries: pricingEntries });
  assert.equal(pricing.completeness, 'complete');
  assert.equal(pricing.unpricedRowCount, 0);
  assert.equal(pricing.unitMismatchRowCount, 0);

  // Downstream TIG Estimating 20-column CSV Handoff Contract stays strictly intact
  const csv = generateTakeoffCsv({
    report,
    exportRows: report.rows,
    totalVisibleRowCount: report.rows.length,
    includePricing: true,
    pricingSummary: pricing,
    exportDateIso: '2026-12-29T12:00:00Z',
  });
  const headerLine = csv.split('\n').find((line) => line.startsWith('Trade Package,Origin,'));
  assert.ok(headerLine, 'Missing TIG Section 2 header row');
  assert.equal(headerLine.split(',').length, 20, 'TIG Section 2 priced schedule must preserve exact 20 columns');
});

test('SITE-C1D-A: Missing inputs emit unquantified (never 0), UWS-PRJ-08 scale withholding & explicit scope exclusions', () => {
  // Missing excavation depth & missing trench width -> unquantified, never 0
  let entities = commitSiteRegion(
    [],
    'site_excavation',
    rect(0, 0, 20, 10),
    { ...DEFAULT_SITE_DRAFT_OPTIONS, excavationPreset: 'bulk_basement', excavationBulkDepthFt: null },
    nextId
  ).entities;
  entities = commitSiteTrench(
    entities,
    { x: 0, y: 20 },
    { x: 30, y: 20 },
    { ...DEFAULT_SITE_DRAFT_OPTIONS, trenchPreset: 'hydro_gas', trenchWidthFt: null, trenchDepthFt: 4 },
    nextId
  ).entities;

  const measured = measureSite('ws-site', entities);
  const excRow = measured.rows.find((r) => r.code === 'site.excavation.bulk.cy');
  assert.equal(excRow?.status, 'unquantified');
  const trenchLenRow = measured.rows.find((r) => r.code === 'site.trench.hydro_gas.lf');
  assert.equal(trenchLenRow?.status, 'measured');
  const trenchVolRow = measured.rows.find((r) => r.code === 'site.trench.hydro_gas.cy');
  assert.equal(trenchVolRow?.status, 'unquantified');

  // Scope exclusion hides Site rows and records reason in report.exclusions
  let doc = createProjectDocument(createBlankProject(), 'ws-floor');
  doc = addWorkspace(doc, 'ws-site', 'Site Plan', 'site');
  doc = replaceSpecialistEntities(doc, 'ws-site', entities);
  const excludedDoc = setScopeAssignment(doc, 'site', {
    status: 'excluded',
    reason: 'By civil subcontractor',
  });
  const exclReport = buildProjectTakeoffReport(excludedDoc);
  assert.equal(exclReport.rows.length, 0);
  assert.ok(exclReport.exclusions.some((e) => e.source === 'scope_assignment' && e.reason === 'By civil subcontractor'));
  assert.equal(
    exclReport.tradeSummaries.find((t) => t.tradePackageId === 'site_manual')?.status,
    'excluded'
  );
});

test('SITE-C1D-A: Rigid translation, direct corner-vertex & trench-endpoint handle drag, self-intersection guard & UX-HIST-01', () => {
  let entities = commitSiteRegion(
    [],
    'site_hardscape',
    rect(0, 0, 20, 10),
    {
      ...DEFAULT_SITE_DRAFT_OPTIONS,
      hardscapePreset: 'asphalt_driveway',
      hardscapeIncludeSubBase: true,
      hardscapeSubBaseMaterial: 'granular_a',
      hardscapeSubBaseDepthFt: 0.5,
    },
    nextId
  ).entities;
  const regionId = entities[0].id;

  const trenchCommit = commitSiteTrench(
    entities,
    { x: 0, y: 20 },
    { x: 20, y: 20 },
    DEFAULT_SITE_DRAFT_OPTIONS,
    nextId
  );
  entities = trenchCommit.entities;
  const trenchId = trenchCommit.selectedIds[0];

  // Rigid multi-selection translation preserves exact quantities
  const beforeRows = measureSite('ws-site', entities).rows;
  const moved = translateSiteEntities(entities, [regionId, trenchId], 15, -5);
  assert.equal(moved.ok, true);
  if (moved.ok) {
    const afterRows = measureSite('ws-site', moved.entities).rows;
    assert.deepEqual(
      afterRows.map((r) => (r.status === 'measured' ? r.quantity : null)),
      beforeRows.map((r) => (r.status === 'measured' ? r.quantity : null))
    );
  }

  // Direct corner-vertex handle drag reshapes polygon and recomputes derived sub-base CY
  const reshaped = moveSiteRegionVertex(entities, regionId, 1, { x: 30, y: 0 });
  assert.equal(reshaped.ok, true);
  if (reshaped.ok) {
    const reshapedArea = measureSite('ws-site', reshaped.entities).rows.find(
      (r) => r.code === 'site.hardscape.asphalt.sf' && r.status === 'measured'
    );
    // Trapezoid: top 30', bottom 20', height 10' -> 250 SF
    assert.ok(reshapedArea && reshapedArea.status === 'measured' && Math.abs(reshapedArea.quantity - 250) < 1e-6);
  }

  // Self-intersecting vertex drag is cleanly rejected (bowtie)
  const bowtie = moveSiteRegionVertex(entities, regionId, 1, { x: 0, y: 15 });
  assert.equal(bowtie.ok, false);

  // Direct trench endpoint handle drag updates LF & CY
  const extended = moveSiteLineEndpoint(entities, trenchId, 'end', { x: 35, y: 20 });
  assert.equal(extended.ok, true);
  if (extended.ok) {
    const lenRow = measureSite('ws-site', extended.entities).rows.find(
      (r) => r.code === 'site.trench.water.lf' && r.status === 'measured'
    );
    assert.ok(lenRow && lenRow.status === 'measured' && Math.abs(lenRow.quantity - 35) < 1e-6);
  }

  // Collapsed zero-length trench endpoint drag is rejected
  const collapsed = moveSiteLineEndpoint(entities, trenchId, 'end', { x: 0, y: 20 });
  assert.equal(collapsed.ok, false);

  // UX-HIST-01: valid 'site' selection retained through Undo/Redo
  let doc = createProjectDocument(createBlankProject(), 'ws-floor');
  doc = addWorkspace(doc, 'ws-site', 'Main Site', 'site');
  doc = replaceSpecialistEntities(doc, 'ws-site', entities);
  const ws = doc.workspaces.find((w) => w.id === 'ws-site')!;
  const kept = reconcileHistorySelection({ type: 'site', id: regionId }, ws, ws);
  assert.deepEqual(kept, { type: 'site', id: regionId });
  const deletedEntities = deleteSiteSelection(entities, [regionId]);
  const wsAfterDelete = { ...ws, measurements: deletedEntities };
  const cleared = reconcileHistorySelection({ type: 'site', id: regionId }, wsAfterDelete, ws);
  assert.deepEqual(cleared, { type: 'none' });

  // Adapter + UWS-DRF-02 shallow vs deep section unit checks
  assert.equal(isSiteDrawingTool('site_excavation'), true);
  assert.equal(resolveSitePrimitive('site_hardscape', 'rectangle')?.constraint.isRectangleDiagonal, true);
  assert.equal(resolveSitePrimitive('site_trench', 'rectangle')?.chained, true);
  const provider = createSiteGeometryProvider(entities, [], { entityId: regionId, vertexIndex: 1 });
  assert.ok(!provider.getVertices().some((v) => v.id === `${regionId}:v:1`));

  assert.equal(siteRegionDepthUsesShallowUnits('excavation', 'topsoil_strip'), true);
  assert.equal(siteRegionDepthUsesShallowUnits('excavation', 'bulk_basement'), false);
  assert.equal(siteRegionDepthUsesShallowUnits('hardscape', 'gravel_driveway'), true);
  assert.equal(formatSiteDepthDisplay(0.5, true, false), '6"');
  assert.equal(formatSiteDepthDisplay(0.5, true, true), '152 mm');
  assert.equal(formatSiteDepthDisplay(4, false, false), '4 ft');
  assert.equal(formatSiteQuantity(27, 'CY', false), '27.00 CY');

  // Phase 2 entities remain structurally valid in Schema v3
  const phase2Entities: SiteEntity[] = [
    {
      id: 'f1',
      physicalId: 'f1',
      assemblyId: 'f1',
      source: { reference: 'Phase 2 Fence' },
      kind: 'siteLine',
      purpose: 'fence',
      start: { x: 0, y: 0 },
      end: { x: 20, y: 0 },
      heightFt: 6,
    },
    {
      id: 'c1',
      physicalId: 'c1',
      assemblyId: 'c1',
      source: { reference: 'Phase 2 Post' },
      kind: 'siteCount',
      purpose: 'post',
      point: { x: 5, y: 5 },
      count: 4,
    },
  ];
  validateSiteTopology(phase2Entities);
  const updated = updateSiteEntities(entities, [regionId], (e) => ({
    ...e,
    site: e.site ? { ...e.site, label: 'Main Driveway' } : e.site,
  }));
  assert.equal(updated[0].site?.label, 'Main Driveway');
  assert.ok(groupSiteTakeoff(measureSite('ws-site', updated).rows, updated).length > 0);
});
