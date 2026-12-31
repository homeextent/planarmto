import test from 'node:test';
import assert from 'node:assert/strict';

import {
  measureSite,
  siteLineLength,
  validateSiteTopology,
} from '../src/engine/measurements/site/siteMeasurements';
import {
  formatSiteDepthDisplay,
  formatSiteQuantity,
  groupSiteTakeoff,
} from '../src/engine/measurements/site/siteTakeoff';
import {
  DEFAULT_SITE_DRAFT_OPTIONS,
  buildPolylineRibbonPolygon,
  commitSiteCount,
  commitSiteDeck,
  commitSiteLinear,
  commitSitePolyline,
  commitSiteRegion,
  commitSiteTrench,
  deleteSiteSelection,
  getDeckChildEdges,
  markOpenDeckEdgesAsRailing,
  moveSiteLineEndpoint,
  moveSiteLineVertex,
  moveSiteRegionVertex,
  setSiteDeckEdgePurpose,
  siteRegionDepthUsesShallowUnits,
  translateSiteEntities,
  updateSiteEntities,
} from '../src/engine/measurements/site/siteController';
import {
  createSiteGeometryProvider,
  isSiteDeckEdgeTool,
  isSiteDrawingTool,
  isSiteLinearTool,
  isSitePointTool,
  resolveSitePrimitive,
} from '../src/components/site/siteCanvasAdapter';
import {
  getSiteLinePoints,
  validateSpecialistEntities,
  type SiteEntity,
} from '../src/engine/measurements/measurementTypes';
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
  assert.equal(resolveSitePrimitive('site_trench', 'rectangle')?.primitive, 'polyline');
  assert.equal(resolveSitePrimitive('site_trench', 'rectangle')?.chained, false);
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

test('SITE-C1D-B: Optional Sloped Trench (trapezoidal prism, Swap, missing end depth -> unquantified) & Site Linear Structures (Retaining Walls, Fencing, Curbs, Drainage)', () => {
  let entities: SiteEntity[] = [];

  // 1. Sloped Sanitary/Storm trench: 27' long x 3' wide x (4' -> 6' avg 5') = 405 CF / 27 = 15 CY + 27 LF
  const slopedRes = commitSiteTrench(
    entities,
    { x: 0, y: 0 },
    { x: 27, y: 0 },
    {
      ...DEFAULT_SITE_DRAFT_OPTIONS,
      trenchPreset: 'sanitary_storm',
      trenchWidthFt: 3,
      trenchDepthMode: 'sloped',
      trenchStartDepthFt: 4,
      trenchEndDepthFt: 6,
    },
    nextId
  );
  entities = slopedRes.entities;
  const slopedId = slopedRes.selectedIds[0];

  // Missing endDepthFt -> unquantified (never 0)
  const missingEnd = updateSiteEntities(entities, [slopedId], (e) =>
    e.kind === 'siteLine' ? { ...e, endDepthFt: null } : e
  );
  const missingMeasured = measureSite('ws-site', missingEnd);
  const missingVol = missingMeasured.rows.find((r) => r.code === 'site.trench.sanitary_storm.cy');
  assert.equal(missingVol?.status, 'unquantified');
  const presentLen = missingMeasured.rows.find((r) => r.code === 'site.trench.sanitary_storm.lf');
  assert.equal(presentLen?.status, 'measured');

  // Swapping Start <-> End depths preserves exact trapezoidal volume
  const swapped = updateSiteEntities(entities, [slopedId], (e) =>
    e.kind === 'siteLine' ? { ...e, startDepthFt: e.endDepthFt, endDepthFt: e.startDepthFt } : e
  );
  const swappedVol = measureSite('ws-site', swapped).rows.find(
    (r) => r.code === 'site.trench.sanitary_storm.cy' && r.status === 'measured'
  );
  assert.ok(swappedVol && swappedVol.status === 'measured' && Math.abs(swappedVol.quantity - 15) < 1e-9);

  // 2. Retaining Wall (Interlock Block): 30' x 4' = 120 SF purchasable + 30 LF informational reference
  const rwRes = commitSiteLinear(
    entities,
    'site_retaining_wall',
    { x: 0, y: 10 },
    { x: 30, y: 10 },
    { ...DEFAULT_SITE_DRAFT_OPTIONS, retainingWallPreset: 'interlock_block_retaining_wall', retainingWallHeightFt: 4 },
    nextId
  );
  entities = rwRes.entities;
  const rwId = rwRes.selectedIds[0];

  // Missing retaining wall height -> unquantified SF (never 0), LF informational remains measured
  const rwNoHeight = updateSiteEntities(entities, [rwId], (e) =>
    e.kind === 'siteLine' ? { ...e, heightFt: null } : e
  );
  const rwNoHeightMeasured = measureSite('ws-site', rwNoHeight);
  assert.equal(
    rwNoHeightMeasured.rows.find((r) => r.code === 'site.retaining_wall.interlock_block.sf')?.status,
    'unquantified'
  );
  assert.equal(
    rwNoHeightMeasured.rows.find((r) => r.code === 'site.retaining_wall.interlock_block.lf')?.status,
    'measured'
  );

  // 3. Fencing: Wood Privacy 50' @ 6' height + Chain-Link 40' with omitted height (still measures LF!)
  entities = commitSiteLinear(
    entities,
    'site_fence',
    { x: 0, y: 20 },
    { x: 50, y: 20 },
    { ...DEFAULT_SITE_DRAFT_OPTIONS, fencePreset: 'wood_privacy', fenceHeightFt: 6 },
    nextId
  ).entities;
  entities = commitSiteLinear(
    entities,
    'site_fence',
    { x: 0, y: 25 },
    { x: 40, y: 25 },
    { ...DEFAULT_SITE_DRAFT_OPTIONS, fencePreset: 'chain_link', fenceHeightFt: null },
    nextId
  ).entities;

  // 4. Curbs & Edging: Concrete Curb 35' + Landscape Edging 25'
  entities = commitSiteLinear(
    entities,
    'site_curb',
    { x: 0, y: 30 },
    { x: 35, y: 30 },
    { ...DEFAULT_SITE_DRAFT_OPTIONS, curbPreset: 'poured_concrete_curb' },
    nextId
  ).entities;
  entities = commitSiteLinear(
    entities,
    'site_curb',
    { x: 0, y: 35 },
    { x: 25, y: 35 },
    { ...DEFAULT_SITE_DRAFT_OPTIONS, curbPreset: 'landscape_interlock_edging' },
    nextId
  ).entities;

  // 5. Site Drainage & Swales: French Drain 60' + Solid Storm 45' + Graded Swale 80'
  entities = commitSiteLinear(
    entities,
    'site_drainage',
    { x: 0, y: 40 },
    { x: 60, y: 40 },
    { ...DEFAULT_SITE_DRAFT_OPTIONS, drainagePreset: 'french_drain_perforated' },
    nextId
  ).entities;
  entities = commitSiteLinear(
    entities,
    'site_drainage',
    { x: 0, y: 45 },
    { x: 45, y: 45 },
    { ...DEFAULT_SITE_DRAFT_OPTIONS, drainagePreset: 'solid_storm_downspout' },
    nextId
  ).entities;
  entities = commitSiteLinear(
    entities,
    'site_drainage',
    { x: 0, y: 50 },
    { x: 80, y: 50 },
    { ...DEFAULT_SITE_DRAFT_OPTIONS, drainagePreset: 'graded_drainage_swale' },
    nextId
  ).entities;

  // 6. Site Point Features (`siteCount`): Catch Basin (2), Post (6), Bollard (3)
  entities = commitSiteCount(
    entities,
    { x: 10, y: 55 },
    { ...DEFAULT_SITE_DRAFT_OPTIONS, countPurpose: 'catchBasin', countQuantity: 2 },
    nextId
  ).entities;
  const postCommit = commitSiteCount(
    entities,
    { x: 20, y: 55 },
    { ...DEFAULT_SITE_DRAFT_OPTIONS, countPurpose: 'post', countQuantity: 6 },
    nextId
  );
  entities = postCommit.entities;
  entities = commitSiteCount(
    entities,
    { x: 30, y: 55 },
    { ...DEFAULT_SITE_DRAFT_OPTIONS, countPurpose: 'bollard', countQuantity: 3 },
    nextId
  ).entities;

  // Rigid translation on a siteCount point updates coordinates cleanly
  const movedPost = translateSiteEntities(entities, postCommit.selectedIds, 5, -5);
  assert.equal(movedPost.ok, true);
  if (movedPost.ok) {
    const movedEnt = movedPost.entities.find((e) => e.id === postCommit.selectedIds[0]);
    assert.ok(movedEnt && movedEnt.kind === 'siteCount' && movedEnt.point.x === 25 && movedEnt.point.y === 50);
  }

  // Verify C.2 report consolidation, zero unmapped::, zero foundation drainage collision, zero double-pricing
  let doc = createProjectDocument(createBlankProject(), 'ws-floor');
  doc = addWorkspace(doc, 'ws-site', 'Main Site', 'site');
  doc = replaceSpecialistEntities(doc, 'ws-site', entities);
  const roundTripped = deserializeProjectDocument(serializeProjectDocument(doc));
  const report = buildProjectTakeoffReport(roundTripped);

  assert.ok(
    report.rows.every((r) => r.isMapped && !r.materialVariantKey.startsWith('unmapped::')),
    'All Phase 2 Site rows must map canonically with zero unmapped:: entries'
  );
  // Site drainage MUST route to site_manual, never foundation_concrete!
  const frenchDrainRow = report.rows.find((r) => r.specification === 'French Drain / Perforated Pipe');
  assert.ok(frenchDrainRow, 'Expected French Drain / Perforated Pipe row');
  assert.equal(frenchDrainRow.tradePackageId, 'site_manual');
  assert.equal(frenchDrainRow.catalogueKey, 'site.drainage.pipe');
  const swaleRow = report.rows.find((r) => r.specification === 'Graded Drainage Swale');
  assert.ok(swaleRow && swaleRow.wasteConversionPolicy === 'discrete_count_no_default_waste');

  // Retaining wall LF routes strictly to informationalRows, SF is purchasable
  const rwInfo = report.informationalRows.find((r) =>
    r.specialistCodes.includes('site.retaining_wall.interlock_block.lf')
  );
  assert.ok(rwInfo && Math.abs(rwInfo.quantity - 30) < 1e-9);
  assert.ok(
    !report.rows.some((r) =>
      r.sourceProvenance.some((p) => p.specialistCode === 'site.retaining_wall.interlock_block.lf')
    ),
    'Retaining wall LF must never appear in purchasable rows'
  );
  const rwSfRow = report.rows.find(
    (r) => r.specification === 'Interlock / Segmental Block Retaining Wall (Face Area)'
  );
  assert.ok(rwSfRow && Math.abs(rwSfRow.measuredSubtotal - 120) < 1e-9);

  // Fence height flows into purchasingAttributes without breaking Tier 2 pricing!
  const woodFenceRow = report.rows.find((r) => r.specification === 'Wood Privacy Fence');
  assert.ok(woodFenceRow && woodFenceRow.purchasingAttributes === 'Height: 6 ft');
  const chainFenceRow = report.rows.find((r) => r.specification === 'Chain-Link Fence');
  assert.ok(chainFenceRow && chainFenceRow.purchasingAttributes === 'Standard');

  // Point counts measured cleanly
  assert.equal(report.rows.find((r) => r.specification === 'Catch Basin / Yard Drain')?.measuredSubtotal, 2);
  assert.equal(report.rows.find((r) => r.specification === 'Fence / Gate / Site Post')?.measuredSubtotal, 6);
  assert.equal(report.rows.find((r) => r.specification === 'Bollard')?.measuredSubtotal, 3);

  // Tier 2 retail pricing resolves 100% of Phase 2 rows against the 157-key Master Catalogue
  const pricingEntries: Record<string, { materialRate: number; unit: any; source: 'master_profile' }> = {};
  for (const v of STANDARD_MATERIAL_CATALOGUE_VARIANTS) {
    pricingEntries[v.materialVariantKey] = { materialRate: 25, unit: v.unit, source: 'master_profile' };
  }
  const pricing = evaluateTakeoffMaterialPricing(report.rows, { currency: 'CAD', entries: pricingEntries });
  assert.equal(pricing.completeness, 'complete');
  assert.equal(pricing.unpricedRowCount, 0);
  assert.equal(pricing.unitMismatchRowCount, 0);

  // Adapter checks for Phase 2 tools
  assert.equal(isSiteLinearTool('site_retaining_wall'), true);
  assert.equal(isSiteLinearTool('site_fence'), true);
  assert.equal(isSiteLinearTool('site_curb'), true);
  assert.equal(isSiteLinearTool('site_drainage'), true);
  assert.equal(isSitePointTool('site_count'), true);
  assert.equal(isSiteDeckEdgeTool('site_deck_edge'), true);
  assert.equal(resolveSitePrimitive('site_deck', 'rectangle')?.primitive, 'rectangle');
  assert.equal(resolveSitePrimitive('site_fence', 'rectangle')?.primitive, 'polyline');
  assert.equal(resolveSitePrimitive('site_fence', 'rectangle')?.chained, false);
});

test('SITE-C1D-B: Site Decks & Synchronized Perimeter Edges (default open, classification, atomic move/vertex-reshape/delete/exclusion & child detachment guards)', () => {
  // Commit 20' x 12' Pressure-Treated Wood Deck -> 240 SF + 4 auto-generated 'open' child edges
  const commit = commitSiteDeck(
    [],
    rect(0, 0, 20, 12),
    { ...DEFAULT_SITE_DRAFT_OPTIONS, deckPreset: 'pressure_treated_wood' },
    nextId
  );
  let entities = commit.entities;
  const deckId = commit.selectedIds[0];
  const initialEdges = getDeckChildEdges(entities, deckId);
  assert.equal(initialEdges.length, 4);
  assert.ok(initialEdges.every((e) => e.purpose === 'open' && e.parentId === deckId));

  // Default 'open' edges emit zero ledger/railing material rows (no silent assumptions!)
  const initialMeasured = measureSite('ws-site', entities);
  assert.equal(initialMeasured.rows.length, 1);
  assert.equal(initialMeasured.rows[0].code, 'site.deck.pressure_treated.sf');
  assert.equal(initialMeasured.rows[0].status === 'measured' ? initialMeasured.rows[0].quantity : 0, 240);

  // Classify Edge 1 (top, 20') as Ledger, then 1-click Mark Remaining Open -> Railing (12 + 20 + 12 = 44 LF)
  entities = setSiteDeckEdgePurpose(entities, initialEdges[0].id, 'ledger');
  entities = markOpenDeckEdgesAsRailing(entities, [deckId]);
  const classifiedEdges = getDeckChildEdges(entities, deckId);
  assert.equal(classifiedEdges[0].purpose, 'ledger');
  assert.equal(classifiedEdges[1].purpose, 'railing');
  assert.equal(classifiedEdges[2].purpose, 'railing');
  assert.equal(classifiedEdges[3].purpose, 'railing');

  const measuredAfterClassify = measureSite('ws-site', entities);
  const ledgerQty = measuredAfterClassify.rows.find((r) => r.code === 'site.deck.ledger.lf');
  const railingTotal = measuredAfterClassify.rows
    .filter((r) => r.code === 'site.deck.railing.lf' && r.status === 'measured')
    .reduce((sum, r) => sum + (r.status === 'measured' ? r.quantity : 0), 0);
  assert.ok(ledgerQty && ledgerQty.status === 'measured' && Math.abs(ledgerQty.quantity - 20) < 1e-9);
  assert.ok(Math.abs(railingTotal - 44) < 1e-9);

  // Rigid translation on Deck atomically translates all 4 child edges
  const movedDeck = translateSiteEntities(entities, [deckId], 10, 5);
  assert.equal(movedDeck.ok, true);
  if (movedDeck.ok) {
    assert.equal(movedDeck.movedIds.size, 5); // 1 deck + 4 child edges
    const movedEdges = getDeckChildEdges(movedDeck.entities, deckId);
    assert.deepEqual(movedEdges[0].start, { x: 10, y: 5 });
    assert.deepEqual(movedEdges[0].end, { x: 30, y: 5 });
    assert.equal(movedEdges[0].purpose, 'ledger');
    entities = movedDeck.entities;
  }

  // Standalone drag or endpoint drag on a child deck edge MUST be rejected!
  const standaloneMove = translateSiteEntities(entities, [initialEdges[0].id], 5, 0);
  assert.equal(standaloneMove.ok, false);
  const standaloneEndpoint = moveSiteLineEndpoint(entities, initialEdges[0].id, 'end', { x: 50, y: 5 });
  assert.equal(standaloneEndpoint.ok, false);

  // Corner-vertex drag on Deck (move vertex 1 from (30, 5) -> (36, 5)) atomically recomputes incident edges & preserves purposes
  const reshaped = moveSiteRegionVertex(entities, deckId, 1, { x: 36, y: 5 });
  assert.equal(reshaped.ok, true);
  if (reshaped.ok) {
    const reshapedEdges = getDeckChildEdges(reshaped.entities, deckId);
    assert.equal(reshapedEdges[0].purpose, 'ledger');
    assert.equal(reshapedEdges[1].purpose, 'railing');
    // Top ledger edge grew from 20' -> 26'
    const newLedgerLen = Math.hypot(
      reshapedEdges[0].end.x - reshapedEdges[0].start.x,
      reshapedEdges[0].end.y - reshapedEdges[0].start.y
    );
    assert.ok(Math.abs(newLedgerLen - 26) < 1e-6);
    // Right edge (36,5) -> (30,17) = hypot(6, 12)
    const newRightLen = Math.hypot(
      reshapedEdges[1].end.x - reshapedEdges[1].start.x,
      reshapedEdges[1].end.y - reshapedEdges[1].start.y
    );
    assert.ok(Math.abs(newRightLen - Math.hypot(6, 12)) < 1e-6);
    entities = reshaped.entities;
  }

  // Excluding parent Deck suppresses all child Ledger/Railing rows cleanly
  const excludedDeckEntities = updateSiteEntities(entities, [deckId], (e) => ({
    ...e,
    scopeApplicability: { status: 'excluded', reason: 'Deck deferred to phase 2' },
  }));
  assert.equal(measureSite('ws-site', excludedDeckEntities).rows.length, 0);

  // Standalone deletion of a child edge is blocked; deleting parent Deck cascades atomically to all 4 child edges
  const blockedChildDelete = deleteSiteSelection(entities, [initialEdges[0].id]);
  assert.equal(blockedChildDelete.length, 5);
  const cascadedDelete = deleteSiteSelection(entities, [deckId]);
  assert.equal(cascadedDelete.length, 0);

  // C.2 Takeoff + 20-column TIG CSV verification with Deck + Ledger + Railing
  let doc = createProjectDocument(createBlankProject(), 'ws-floor');
  doc = addWorkspace(doc, 'ws-site', 'Main Site', 'site');
  doc = replaceSpecialistEntities(doc, 'ws-site', entities);
  const report = buildProjectTakeoffReport(doc);
  assert.ok(report.rows.some((r) => r.specification === 'Pressure-Treated Wood Deck'));
  assert.ok(report.rows.some((r) => r.specification === 'Deck Ledger (House Attachment)'));
  assert.ok(report.rows.some((r) => r.specification === 'Deck Guardrail / Railing'));
  const pricingEntries: Record<string, { materialRate: number; unit: any; source: 'master_profile' }> = {};
  for (const v of STANDARD_MATERIAL_CATALOGUE_VARIANTS) {
    pricingEntries[v.materialVariantKey] = { materialRate: 30, unit: v.unit, source: 'master_profile' };
  }
  const pricing = evaluateTakeoffMaterialPricing(report.rows, { currency: 'CAD', entries: pricingEntries });
  assert.equal(pricing.completeness, 'complete');
  const csv = generateTakeoffCsv({
    report,
    exportRows: report.rows,
    totalVisibleRowCount: report.rows.length,
    includePricing: true,
    pricingSummary: pricing,
    exportDateIso: '2026-12-29T16:30:00Z',
  });
  const headerLine = csv.split('\n').find((line) => line.startsWith('Trade Package,Origin,'));
  assert.ok(headerLine && headerLine.split(',').length === 20);
});

test('SITE-POLY-R1: Continuous open polylines (multi-bend sloped trench, Swap, closed-loop fence, Deck 2-point lock, ribbon geometry, multi-vertex editing & C.2/TIG CSV)', () => {
  let entities: SiteEntity[] = [];

  // 1. Sloped 3-point L-shaped trench: (0,0) -> (18,0) -> (18,9) = 27' total x 3' W x (4'->6' avg 5') = 15.00 CY + 27.00 LF
  const slopedCommit = commitSitePolyline(
    entities,
    'site_trench',
    [
      { x: 0, y: 0 },
      { x: 18, y: 0 },
      { x: 18, y: 9 },
    ],
    {
      ...DEFAULT_SITE_DRAFT_OPTIONS,
      trenchPreset: 'sanitary_storm',
      trenchWidthFt: 3,
      trenchDepthMode: 'sloped',
      trenchStartDepthFt: 4,
      trenchEndDepthFt: 6,
    },
    nextId
  );
  entities = slopedCommit.entities;
  const slopedId = slopedCommit.selectedIds[0];
  const slopedEnt = entities.find((e) => e.id === slopedId)!;
  assert.equal(slopedEnt.kind, 'siteLine');
  if (slopedEnt.kind === 'siteLine') {
    assert.equal(getSiteLinePoints(slopedEnt).length, 3);
    assert.deepEqual(slopedEnt.start, { x: 0, y: 0 });
    assert.deepEqual(slopedEnt.end, { x: 18, y: 9 });
    assert.ok(Math.abs(siteLineLength(slopedEnt) - 27) < 1e-9);
  }

  // Verify single continuous trapezoidal prism volume & Swap invariance
  const initialSlopedRows = measureSite('ws-site', entities).rows;
  assert.equal(initialSlopedRows.filter((r) => r.code === 'site.trench.sanitary_storm.cy').length, 1);
  assert.equal(initialSlopedRows.filter((r) => r.code === 'site.trench.sanitary_storm.lf').length, 1);
  const volRow = initialSlopedRows.find((r) => r.code === 'site.trench.sanitary_storm.cy')!;
  const lenRow = initialSlopedRows.find((r) => r.code === 'site.trench.sanitary_storm.lf')!;
  assert.ok(volRow.status === 'measured' && Math.abs(volRow.quantity - 15) < 1e-9);
  assert.ok(lenRow.status === 'measured' && Math.abs(lenRow.quantity - 27) < 1e-9);

  const swapped = updateSiteEntities(entities, [slopedId], (e) =>
    e.kind === 'siteLine' ? { ...e, startDepthFt: e.endDepthFt, endDepthFt: e.startDepthFt } : e
  );
  const swappedVol = measureSite('ws-site', swapped).rows.find(
    (r) => r.code === 'site.trench.sanitary_storm.cy'
  )!;
  assert.ok(swappedVol.status === 'measured' && Math.abs(swappedVol.quantity - 15) < 1e-9);

  // 2. All other standalone linear tools with multi-bend polylines + 4-sided closed-loop yard fence
  entities = commitSitePolyline(
    entities,
    'site_retaining_wall',
    [
      { x: 0, y: 20 },
      { x: 20, y: 20 },
      { x: 20, y: 30 },
    ],
    { ...DEFAULT_SITE_DRAFT_OPTIONS, retainingWallPreset: 'concrete_retaining_wall', retainingWallHeightFt: 4 },
    nextId
  ).entities; // 30 LF -> 120 SF face area

  const loopFenceCommit = commitSitePolyline(
    entities,
    'site_fence',
    [
      { x: 40, y: 0 },
      { x: 80, y: 0 },
      { x: 80, y: 30 },
      { x: 40, y: 30 },
      { x: 40, y: 0 },
    ],
    { ...DEFAULT_SITE_DRAFT_OPTIONS, fencePreset: 'wood_privacy', fenceHeightFt: 6 },
    nextId
  ); // 140 LF closed loop where points[0] === points[4]
  entities = loopFenceCommit.entities;

  entities = commitSitePolyline(
    entities,
    'site_curb',
    [
      { x: 0, y: 40 },
      { x: 15, y: 40 },
      { x: 25, y: 40 },
      { x: 25, y: 50 },
    ],
    { ...DEFAULT_SITE_DRAFT_OPTIONS, curbPreset: 'poured_concrete_curb' },
    nextId
  ).entities; // 35 LF (includes collinear 180° point)

  entities = commitSitePolyline(
    entities,
    'site_drainage',
    [
      { x: 0, y: 60 },
      { x: 12, y: 60 },
      { x: 12, y: 75 },
      { x: 30, y: 75 },
    ],
    { ...DEFAULT_SITE_DRAFT_OPTIONS, drainagePreset: 'french_drain_perforated' },
    nextId
  ).entities; // 45 LF (4 vertices, 3 segments)
  const drainId = entities[entities.length - 1].id;

  const measuredAll = measureSite('ws-site', entities);
  const qtyOf = (code: string) => {
    const r = measuredAll.rows.find((row) => row.code === code && row.status === 'measured');
    assert.ok(r && r.status === 'measured', `Expected measured ${code}`);
    return r.quantity;
  };
  assert.ok(Math.abs(qtyOf('site.retaining_wall.concrete.sf') - 120) < 1e-9);
  assert.ok(Math.abs(qtyOf('site.retaining_wall.concrete.lf') - 30) < 1e-9);
  assert.ok(Math.abs(qtyOf('site.fence.wood_privacy.lf') - 140) < 1e-9);
  assert.ok(Math.abs(qtyOf('site.curb.concrete.lf') - 35) < 1e-9);
  assert.ok(Math.abs(qtyOf('site.drainage.french_drain.lf') - 45) < 1e-9);

  // 3. Schema v3 validation guards (Deck child edges strictly 2-point; endpoint sync & zero-length checks)
  const deckCommit = commitSiteDeck(
    [],
    rect(0, 0, 12, 10),
    DEFAULT_SITE_DRAFT_OPTIONS,
    nextId
  );
  const deckEdge = getDeckChildEdges(deckCommit.entities, deckCommit.selectedIds[0])[0];
  assert.throws(
    () =>
      validateSpecialistEntities('site', [
        deckCommit.entities[0],
        {
          ...deckEdge,
          points: [deckEdge.start, { x: 6, y: 1 }, deckEdge.end],
        },
      ]),
    /site line/
  );
  assert.throws(
    () =>
      validateSpecialistEntities('site', [
        {
          ...(slopedEnt as Extract<SiteEntity, { kind: 'siteLine' }>),
          start: { x: 5, y: 5 }, // mismatched start vs points[0]
        },
      ]),
    /site line/
  );
  assert.throws(
    () =>
      validateSpecialistEntities('site', [
        {
          ...(slopedEnt as Extract<SiteEntity, { kind: 'siteLine' }>),
          points: [
            { x: 0, y: 0 },
            { x: 0, y: 0 }, // zero-length consecutive segment
            { x: 18, y: 9 },
          ],
        },
      ]),
    /site line/
  );
  assert.throws(
    () =>
      validateSpecialistEntities('site', [
        {
          ...(slopedEnt as Extract<SiteEntity, { kind: 'siteLine' }>),
          points: [{ x: 0, y: 0 }], // < 2 points
        },
      ]),
    /site line/
  );

  // 4. Ribbon geometry edge cases: 90° bend, 180° collinear intermediate point, closed loop & hairpin fallback
  const lRibbon = buildPolylineRibbonPolygon(
    [
      { x: 0, y: 0 },
      { x: 18, y: 0 },
      { x: 18, y: 9 },
    ],
    3
  );
  assert.ok(lRibbon && lRibbon.length === 6, '3-point 90° bend should produce a clean 6-vertex mitered ribbon');
  const collinearRibbon = buildPolylineRibbonPolygon(
    [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
    ],
    3
  );
  assert.ok(collinearRibbon && collinearRibbon.length === 6, 'Collinear 180° intermediate vertex should offset cleanly');
  const closedLoopRibbon = buildPolylineRibbonPolygon(
    [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 20 },
      { x: 0, y: 20 },
      { x: 0, y: 0 },
    ],
    3
  );
  assert.equal(closedLoopRibbon, null, 'Closed-loop trench delegates to single-pass round-join Canvas stroke');
  const hairpinRibbon = buildPolylineRibbonPolygon(
    [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 2, y: 1 },
    ],
    3
  );
  assert.equal(hairpinRibbon, null, 'Sharp hairpin delegates to single-pass round-join Canvas stroke');

  // 5. Multi-vertex Layer 2a handle drag (intermediate bend, start/end sync, degenerate guard, self-snap exclusion)
  const movedBend = moveSiteLineVertex(entities, slopedId, 1, { x: 24, y: 0 });
  assert.equal(movedBend.ok, true);
  if (movedBend.ok) {
    const updated = movedBend.entities.find((e) => e.id === slopedId)!;
    assert.equal(updated.kind, 'siteLine');
    if (updated.kind === 'siteLine') {
      // (0,0)->(24,0) = 24, (24,0)->(18,9) = hypot(-6, 9)
      const expectedLen = 24 + Math.hypot(-6, 9);
      assert.ok(Math.abs(siteLineLength(updated) - expectedLen) < 1e-6);
      assert.deepEqual(updated.start, { x: 0, y: 0 });
      assert.deepEqual(updated.end, { x: 18, y: 9 });
    }
  }
  const movedStart = moveSiteLineVertex(entities, slopedId, 0, { x: -6, y: 0 });
  assert.equal(movedStart.ok, true);
  if (movedStart.ok) {
    const updated = movedStart.entities.find((e) => e.id === slopedId)!;
    assert.ok(updated.kind === 'siteLine' && updated.start.x === -6 && updated.points?.[0].x === -6);
  }
  const collapsedAdj = moveSiteLineVertex(entities, slopedId, 1, { x: 0, y: 0 });
  assert.equal(collapsedAdj.ok, false, 'Collapsing an adjacent polyline segment must be rejected');

  // Geometry provider excludes dragged bend vertex AND both incident segments, retaining non-incident segments
  const drainProvider = createSiteGeometryProvider(entities, [], { entityId: drainId, vertexIndex: 1 });
  assert.ok(!drainProvider.getVertices().some((v) => v.id === `${drainId}:v:1`));
  assert.ok(drainProvider.getVertices().some((v) => v.id === `${drainId}:v:0`));
  assert.ok(drainProvider.getVertices().some((v) => v.id === `${drainId}:v:3`));
  // Segment [2]->[3] of drainId is non-incident to vertex 1 and stays snappable
  assert.ok(
    drainProvider
      .getSegments()
      .some(([a, b]) => a.x === 12 && a.y === 75 && b.x === 30 && b.y === 75)
  );

  // 6. Rigid Layer 2b translation shifts start, end & all points[] atomically preserving exact math
  const translated = translateSiteEntities(entities, [slopedId, loopFenceCommit.selectedIds[0]], 10, -5);
  assert.equal(translated.ok, true);
  if (translated.ok) {
    const movedTrench = translated.entities.find((e) => e.id === slopedId)!;
    assert.ok(
      movedTrench.kind === 'siteLine' &&
        movedTrench.start.x === 10 &&
        movedTrench.start.y === -5 &&
        movedTrench.points?.[1].x === 28 &&
        movedTrench.points?.[1].y === -5 &&
        movedTrench.end.x === 28 &&
        movedTrench.end.y === 4
    );
    const afterQty = measureSite('ws-site', translated.entities).rows.find(
      (r) => r.code === 'site.trench.sanitary_storm.cy' && r.status === 'measured'
    )!;
    assert.ok(afterQty.status === 'measured' && Math.abs(afterQty.quantity - 15) < 1e-9);
  }

  // 7. Schema v3 round-trip persistence + C.2 consolidation + 157-key Tier 2 pricing + 20-column TIG CSV
  let doc = createProjectDocument(createBlankProject(), 'ws-floor');
  doc = addWorkspace(doc, 'ws-site', 'Main Site', 'site');
  doc = replaceSpecialistEntities(doc, 'ws-site', entities);
  const roundTripped = deserializeProjectDocument(serializeProjectDocument(doc));
  const persistedSloped = (roundTripped.workspaces.find((w) => w.id === 'ws-site')!.measurements as SiteEntity[]).find(
    (e) => e.id === slopedId
  );
  assert.ok(persistedSloped && persistedSloped.kind === 'siteLine' && persistedSloped.points?.length === 3);

  const report = buildProjectTakeoffReport(roundTripped);
  assert.ok(report.rows.every((r) => r.isMapped && !r.materialVariantKey.startsWith('unmapped::')));
  assert.equal(
    STANDARD_MATERIAL_CATALOGUE_VARIANTS.filter((v) => v.specialistCode.startsWith('site.')).length,
    43
  );
  assert.equal(STANDARD_MATERIAL_CATALOGUE_VARIANTS.length, 184);
  const pricingEntries: Record<string, { materialRate: number; unit: any; source: 'master_profile' }> = {};
  for (const v of STANDARD_MATERIAL_CATALOGUE_VARIANTS) {
    pricingEntries[v.materialVariantKey] = { materialRate: 40, unit: v.unit, source: 'master_profile' };
  }
  const pricing = evaluateTakeoffMaterialPricing(report.rows, { currency: 'CAD', entries: pricingEntries });
  assert.equal(pricing.completeness, 'complete');
  assert.equal(pricing.unpricedRowCount, 0);
  const csv = generateTakeoffCsv({
    report,
    exportRows: report.rows,
    totalVisibleRowCount: report.rows.length,
    includePricing: true,
    pricingSummary: pricing,
    exportDateIso: '2026-12-29T18:00:00Z',
  });
  const csvHeader = csv.split('\n').find((line) => line.startsWith('Trade Package,Origin,'));
  assert.ok(csvHeader && csvHeader.split(',').length === 20);
});
