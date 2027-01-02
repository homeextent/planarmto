import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_SITE_DECK_FRAMING,
  SITE_DECK_DEFAULT_HEIGHT_ABOVE_GROUND_FT,
  SITE_DECK_GUARDRAIL_THRESHOLD_FT,
  computeDeckFramingGeometry,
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
  updateSiteDeckFraming,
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
  replaceTakeoffReporting,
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
      (r) => r.code === 'site.trench.general.lf' && r.status === 'measured'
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
    72
  );
  assert.equal(STANDARD_MATERIAL_CATALOGUE_VARIANTS.length, 218);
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

test('Priority 1 Deck & Porch Structural Framing: opt-in ledger-attached & rotated decks, freestanding overrides, Sonotube CY, Foundation helical pier coordination, unquantified guards & C.2/TIG CSV', () => {
  // 1. Surface-only deck (includeFraming omitted or false) emits exact legacy surface + child edges only
  const commit = commitSiteDeck(
    [],
    rect(0, 0, 20, 12),
    { ...DEFAULT_SITE_DRAFT_OPTIONS, deckPreset: 'pressure_treated_wood' },
    nextId
  );
  let entities = commit.entities;
  const deckId = commit.selectedIds[0];
  const edges = getDeckChildEdges(entities, deckId);
  entities = setSiteDeckEdgePurpose(entities, edges[0].id, 'ledger'); // 20' top ledger
  entities = markOpenDeckEdgesAsRailing(entities, [deckId]); // 12 + 20 + 12 = 44' railing

  const surfaceOnlyMeasured = measureSite('ws-site', entities);
  assert.ok(
    !surfaceOnlyMeasured.rows.some(
      (r) => r.code.startsWith('site.deck.framing.') || r.code.startsWith('site.deck.pier.')
    ),
    'Surface-only deck must emit zero framing or pier rows'
  );

  // Explicit includeFraming: false also emits zero framing or pier rows
  const optedOutEntities = updateSiteEntities(entities, [deckId], (e) =>
    e.kind === 'siteRegion' && e.purpose === 'deck'
      ? {
          ...e,
          site: {
            version: 1,
            preset: 'pressure_treated_wood',
            ...e.site,
            deckFraming: { ...DEFAULT_SITE_DECK_FRAMING, includeFraming: false },
          },
        }
      : e
  );
  assert.ok(
    !measureSite('ws-site', optedOutEntities).rows.some(
      (r) => r.code.startsWith('site.deck.framing.') || r.code.startsWith('site.deck.pier.')
    )
  );

  // 2. Enable opt-in Structural Framing + Concrete Sonotube Piers (10" dia x 4' deep) on 20' x 12' ledger deck
  const framedEntities = updateSiteEntities(entities, [deckId], (e) =>
    e.kind === 'siteRegion' && e.purpose === 'deck'
      ? {
          ...e,
          site: {
            version: 1,
            preset: 'pressure_treated_wood',
            ...e.site,
            deckFraming: {
              ...DEFAULT_SITE_DECK_FRAMING,
              includeFraming: true,
              joistSize: '2x10_pt',
              joistSpacingInches: 16,
              joistOrientation: 'auto',
              beamSpec: '2ply_2x10_pt',
              beamPlacement: 'drop',
              beamLineCount: 1,
              postSize: '6x6_pt',
              postHeightFt: 4,
              postCountMode: 'spacing',
              postSpacingFt: 8,
              footingMode: 'concrete_sonotube',
              pierDiameterIn: 10,
              pierDepthFt: 4,
            },
          },
        }
      : e
  );

  const framedMeasured = measureSite('ws-site', framedEntities);
  assert.equal(framedMeasured.warnings.length, 0);
  const measuredQty = (code: string) => {
    const r = framedMeasured.rows.find((row) => row.code === code && row.status === 'measured');
    assert.ok(r && r.status === 'measured', `Expected measured row for ${code}`);
    return r.quantity;
  };

  // Joists: ceil(20 / (16/12)) + 1 = 16 EA (12' commercial stock), informational LF = 16 * 12 = 192 LF
  assert.equal(measuredQty('site.deck.framing.joists.2x10_pt.ea'), 16);
  assert.ok(Math.abs(measuredQty('site.deck.framing.joists.2x10_pt.lf') - 192) < 1e-9);
  // Rim / Band Joist: 64 LF perimeter - 20 LF ledger = 44 LF
  assert.ok(Math.abs(measuredQty('site.deck.framing.rim_joist.2x10_pt.lf') - 44) < 1e-9);
  // Ledger remains single authoritative row from child siteLine (never duplicated!)
  const ledgerRows = framedMeasured.rows.filter((r) => r.code === 'site.deck.ledger.lf');
  assert.equal(ledgerRows.length, 1);
  assert.ok(ledgerRows[0].status === 'measured' && Math.abs(ledgerRows[0].quantity - 20) < 1e-9);
  // Beam: 1 line x 20' x 2 plies = 40 LF
  assert.ok(Math.abs(measuredQty('site.deck.framing.beam.2ply_2x10_pt.lf') - 40) < 1e-9);
  // Posts: 1 line x (ceil(20 / 8) + 1) = 4 EA
  assert.equal(measuredQty('site.deck.framing.post.6x6_pt.ea'), 4);
  // Sonotube piers: 4 EA + exact cylinder volume 4 * pi * (10/24)^2 * 4 / 27 CY
  assert.equal(measuredQty('site.deck.pier.sonotube.ea'), 4);
  const expectedPierCy = (4 * Math.PI * (10 / 24) * (10 / 24) * 4) / 27;
  assert.ok(Math.abs(measuredQty('site.deck.pier.concrete.cy') - expectedPierCy) < 1e-9);

  // Verify dynamic specs & purchasingAttributes in groupSiteTakeoff
  const grouped = groupSiteTakeoff(framedMeasured.rows, framedEntities);
  assert.ok(grouped.some((r) => r.specification === `2x10 PT Deck Joists · 12' Stock @ 16" O.C.`));
  assert.ok(grouped.some((r) => r.specification === `6x6 PT Deck Support Post · 4'-0" H`));
  assert.ok(grouped.some((r) => r.specification === `Concrete Sonotube Deck Pier Form · 10" Ø × 4'-0" D`));
  assert.ok(
    grouped.some(
      (r) => r.code === 'site.deck.framing.beam.2ply_2x10_pt.lf' && r.purchasingAttributes === 'Drop Beam'
    )
  );
  assert.ok(
    grouped.some((r) => r.code === 'site.deck.ledger.lf' && r.purchasingAttributes === '2x10 PT')
  );

  // 3. Reclassifying Ledger edge back to Open immediately adds 20' back to Rim/Band (44 -> 64 LF)
  const freestandingEntities = setSiteDeckEdgePurpose(framedEntities, edges[0].id, 'open');
  const freestandingRim = measureSite('ws-site', freestandingEntities).rows.find(
    (r) => r.code === 'site.deck.framing.rim_joist.2x10_pt.lf' && r.status === 'measured'
  );
  assert.ok(freestandingRim && freestandingRim.status === 'measured' && Math.abs(freestandingRim.quantity - 64) < 1e-9);

  // Freestanding explicit x_axis orientation (20' span, 12' run -> 10 joist runs @ 16" O.C.):
  // Manual override to 2 beam lines of 3-Ply 2x10 Flush Beam (2 * 12 * 3 = 72 LF), explicit 6 posts.
  // Because 2 beam lines freestanding = 1 bay of 20' (> 16' commercial stock cap & > 13.0' OBC max),
  // the commercial stock safety net splits each run into 2 pieces (20 EA of 10' Stock flush) and emits OBC advisory.
  const customFreestanding = updateSiteEntities(freestandingEntities, [deckId], (e) =>
    e.kind === 'siteRegion' && e.purpose === 'deck'
      ? {
          ...e,
          site: {
            ...e.site!,
            deckFraming: {
              ...e.site!.deckFraming!,
              joistOrientation: 'x_axis',
              beamSpec: '3ply_2x10_pt',
              beamPlacement: 'flush',
              beamLineCount: 2,
              beamLineCountAuto: false,
              postCountMode: 'explicit',
              postCountOverride: 6,
              footingMode: 'none',
            },
          },
        }
      : e
  );
  const customMeasured = measureSite('ws-site', customFreestanding);
  const customJoist = customMeasured.rows.find((r) => r.code === 'site.deck.framing.joists.2x10_pt.ea');
  assert.equal(customJoist?.status === 'measured' ? customJoist.quantity : 0, 20);
  const customDeckEnt = customFreestanding.find((e) => e.id === deckId && e.kind === 'siteRegion') as Extract<
    SiteEntity,
    { kind: 'siteRegion' }
  >;
  const customCalc = computeDeckFramingGeometry(customDeckEnt, customFreestanding);
  assert.equal(customCalc.stockLengthFt, 10);
  assert.ok(customCalc.obcAdvisory && /exceeds OBC max 13\.0'/.test(customCalc.obcAdvisory));
  const customBeam = customMeasured.rows.find((r) => r.code === 'site.deck.framing.beam.3ply_2x10_pt.lf');
  assert.ok(customBeam && customBeam.status === 'measured' && Math.abs(customBeam.quantity - 72) < 1e-9);
  const customPosts = customMeasured.rows.find((r) => r.code === 'site.deck.framing.post.6x6_pt.ea');
  assert.equal(customPosts?.status === 'measured' ? customPosts.quantity : 0, 6);
  assert.ok(!customMeasured.rows.some((r) => r.code.startsWith('site.deck.pier.')));

  // 4. Rotated 45° ledger-attached 20' x 12' deck preserves exact span = 12', run = 20' perpendicular to ledger
  const cos45 = Math.SQRT1_2;
  const sin45 = Math.SQRT1_2;
  const rotPoly = rect(0, 0, 20, 12).map((p) => ({
    x: p.x * cos45 - p.y * sin45,
    y: p.x * sin45 + p.y * cos45,
  }));
  const rotCommit = commitSiteDeck([], rotPoly, DEFAULT_SITE_DRAFT_OPTIONS, nextId);
  const rotDeckId = rotCommit.selectedIds[0];
  const rotEdges = getDeckChildEdges(rotCommit.entities, rotDeckId);
  const rotWithLedger = setSiteDeckEdgePurpose(rotCommit.entities, rotEdges[0].id, 'ledger');
  const rotDeck = rotWithLedger.find((e) => e.id === rotDeckId && e.kind === 'siteRegion') as Extract<
    SiteEntity,
    { kind: 'siteRegion' }
  >;
  const rotCalc = computeDeckFramingGeometry(rotDeck, rotWithLedger, DEFAULT_SITE_DECK_FRAMING);
  assert.ok(Math.abs(rotCalc.spanDepthFt - 12) < 1e-6);
  assert.ok(Math.abs(rotCalc.runWidthFt - 20) < 1e-6);
  assert.equal(rotCalc.joistCount, 16);
  assert.equal(rotCalc.stockLengthFt, 12);

  // 5. Missing inputs emit status: 'unquantified' (never 0)
  const missingInputsEntities = updateSiteEntities(framedEntities, [deckId], (e) =>
    e.kind === 'siteRegion' && e.purpose === 'deck'
      ? {
          ...e,
          site: {
            ...e.site!,
            deckFraming: {
              ...e.site!.deckFraming!,
              postHeightFt: null,
              pierDiameterIn: null,
            },
          },
        }
      : e
  );
  const missingMeasured = measureSite('ws-site', missingInputsEntities);
  assert.equal(
    missingMeasured.rows.find((r) => r.code === 'site.deck.framing.post.6x6_pt.ea')?.status,
    'unquantified'
  );
  assert.equal(
    missingMeasured.rows.find((r) => r.code === 'site.deck.pier.sonotube.ea')?.status,
    'unquantified'
  );
  assert.equal(
    missingMeasured.rows.find((r) => r.code === 'site.deck.pier.concrete.cy')?.status,
    'unquantified'
  );

  // 6. Parent deck exclusion suppresses all framing & pier rows atomically
  const excludedFramed = updateSiteEntities(framedEntities, [deckId], (e) => ({
    ...e,
    scopeApplicability: { status: 'excluded', reason: 'Deck deferred by owner' },
  }));
  assert.equal(measureSite('ws-site', excludedFramed).rows.length, 0);

  // 7. Coordinate with Foundation Helical Piers emits zero Site pier rows so Foundation foundationPier is never double-counted
  const helicalCoordinated = updateSiteEntities(framedEntities, [deckId], (e) =>
    e.kind === 'siteRegion' && e.purpose === 'deck'
      ? {
          ...e,
          site: {
            ...e.site!,
            deckFraming: {
              ...e.site!.deckFraming!,
              footingMode: 'foundation_helical',
            },
          },
        }
      : e
  );
  assert.ok(!measureSite('ws-site', helicalCoordinated).rows.some((r) => r.code.startsWith('site.deck.pier.')));

  let coordDoc = createProjectDocument(createBlankProject(), 'ws-floor');
  coordDoc = addWorkspace(coordDoc, 'ws-fnd', 'Foundation', 'foundation');
  coordDoc = replaceSpecialistEntities(coordDoc, 'ws-fnd', [
    {
      id: 'fp_1',
      physicalId: 'fp_1',
      assemblyId: 'fp_1',
      source: { reference: 'Deck Helical Piers' },
      kind: 'foundationPier',
      purpose: 'helicalPier',
      point: { x: 5, y: 5 },
      count: 4,
      scopeApplicability: { status: 'included' },
      foundation: { version: 1, material: 'helical pier deck' },
    },
  ]);
  coordDoc = addWorkspace(coordDoc, 'ws-site', 'Site Plan', 'site');
  coordDoc = replaceSpecialistEntities(coordDoc, 'ws-site', helicalCoordinated);
  const coordReport = buildProjectTakeoffReport(coordDoc);
  const helicalRows = coordReport.rows.filter((r) => r.catalogueKey === 'foundation.helical_pier');
  assert.equal(helicalRows.length, 1);
  assert.equal(helicalRows[0].measuredSubtotal, 4);
  assert.ok(!coordReport.rows.some((r) => r.catalogueKey.startsWith('site.deck.pier.')));

  // 8. Full C.2 Takeoff + Tier 2 Retail Pricing (100% priced, 0 unmapped) + 20-column TIG CSV with Sonotube framing
  let doc = createProjectDocument(createBlankProject(), 'ws-floor');
  doc = addWorkspace(doc, 'ws-site', 'Main Site', 'site');
  doc = replaceSpecialistEntities(doc, 'ws-site', framedEntities);
  const roundTripped = deserializeProjectDocument(serializeProjectDocument(doc));
  const report = buildProjectTakeoffReport(roundTripped);

  assert.ok(
    report.rows.every((r) => r.isMapped && !r.materialVariantKey.startsWith('unmapped::')),
    'All deck framing & pier rows must map canonically with zero unmapped:: entries'
  );
  // Joist LF routes strictly to informationalRows (no double-pricing against EA pieces)
  assert.ok(
    report.informationalRows.some((r) =>
      r.specialistCodes.includes('site.deck.framing.joists.2x10_pt.lf')
    )
  );
  assert.ok(
    !report.rows.some((r) =>
      r.sourceProvenance.some((p) => p.specialistCode === 'site.deck.framing.joists.2x10_pt.lf')
    )
  );

  const pricingEntries: Record<string, { materialRate: number; unit: any; source: 'master_profile' }> = {};
  for (const v of STANDARD_MATERIAL_CATALOGUE_VARIANTS) {
    pricingEntries[v.materialVariantKey] = { materialRate: 35, unit: v.unit, source: 'master_profile' };
  }
  const pricing = evaluateTakeoffMaterialPricing(report.rows, { currency: 'CAD', entries: pricingEntries });
  assert.equal(pricing.completeness, 'complete');
  assert.equal(pricing.unpricedRowCount, 0);
  assert.equal(pricing.unitMismatchRowCount, 0);

  const csv = generateTakeoffCsv({
    report,
    exportRows: report.rows,
    totalVisibleRowCount: report.rows.length,
    includePricing: true,
    pricingSummary: pricing,
    exportDateIso: '2027-01-01T10:00:00Z',
  });
  const csvHeader = csv.split('\n').find((line) => line.startsWith('Trade Package,Origin,'));
  assert.ok(csvHeader && csvHeader.split(',').length === 20);
});

test('Deck Height Above Ground: 16" default, Post Height auto-sync/override/reset, legacy PR #86 preservation & one-shot >= 24" Option B guardrail auto-flip', () => {
  assert.ok(Math.abs(SITE_DECK_DEFAULT_HEIGHT_ABOVE_GROUND_FT - 16 / 12) < 1e-12);
  assert.equal(SITE_DECK_GUARDRAIL_THRESHOLD_FT, 2);

  // 1. Newly traced surface-only deck omits deckFraming completely
  const commit = commitSiteDeck(
    [],
    rect(0, 0, 20, 12),
    { ...DEFAULT_SITE_DRAFT_OPTIONS, deckPreset: 'pressure_treated_wood' },
    nextId
  );
  let entities = commit.entities;
  const deckId = commit.selectedIds[0];
  const initialDeck = entities.find((e) => e.id === deckId)!;
  assert.equal(initialDeck.site?.deckFraming, undefined);

  // Classify Edge 1 as Ledger; Edges 2..4 remain Open
  const initialEdges = getDeckChildEdges(entities, deckId);
  entities = setSiteDeckEdgePurpose(entities, initialEdges[0].id, 'ledger');

  // 2. Newly enabling Structural Framing initializes 16" height, synced post height, 6x6 PT default, and does NOT flip open edges
  const enabledRes = updateSiteDeckFraming(entities, [deckId], { includeFraming: true });
  assert.equal(enabledRes.guardrailFlippedCount, 0);
  entities = enabledRes.entities;
  const enabledDeck = entities.find((e) => e.id === deckId)!;
  assert.ok(Math.abs((enabledDeck.site?.deckFraming?.heightAboveGroundFt ?? 0) - 16 / 12) < 1e-12);
  assert.ok(Math.abs((enabledDeck.site?.deckFraming?.postHeightFt ?? 0) - 16 / 12) < 1e-12);
  assert.equal(enabledDeck.site?.deckFraming?.postHeightAuto, true);
  assert.equal(enabledDeck.site?.deckFraming?.postSize, '6x6_pt');
  assert.equal(enabledDeck.site?.deckFraming?.guardrailAutoApplied, undefined);
  assert.equal(getDeckChildEdges(entities, deckId).filter((e) => e.purpose === 'open').length, 3);

  // Measured post spec reflects 1'-4" H at default 16" height
  const defaultMeasured = measureSite('ws-site', entities);
  const defaultGrouped = groupSiteTakeoff(defaultMeasured.rows, entities);
  assert.ok(defaultGrouped.some((r) => r.specification === `6x6 PT Deck Support Post · 1'-4" H`));

  // 3. Raising height to 1.75' (< 24") tracks Post Height without triggering guardrail flip
  const lowRes = updateSiteDeckFraming(entities, [deckId], { heightAboveGroundFt: 1.75 });
  assert.equal(lowRes.guardrailFlippedCount, 0);
  entities = lowRes.entities;
  assert.equal(entities.find((e) => e.id === deckId)?.site?.deckFraming?.postHeightFt, 1.75);
  assert.equal(getDeckChildEdges(entities, deckId).filter((e) => e.purpose === 'open').length, 3);

  // 4. Clearing Height Above Ground while auto-synced clears Post Height -> unquantified (never silent 0)
  const clearedRes = updateSiteDeckFraming(entities, [deckId], { heightAboveGroundFt: null });
  assert.equal(clearedRes.guardrailFlippedCount, 0);
  entities = clearedRes.entities;
  assert.equal(entities.find((e) => e.id === deckId)?.site?.deckFraming?.postHeightFt, null);
  assert.equal(
    measureSite('ws-site', entities).rows.find((r) => r.code === 'site.deck.framing.post.6x6_pt.ea')?.status,
    'unquantified'
  );

  // 5. Crossing >= 24" (2.0 ft) from cleared/below flips Open edges -> Railing ONCE in the same atomic transaction,
  //    never touches Ledger, syncs Post Height, and never auto-infers Post Size
  const crossRes = updateSiteDeckFraming(entities, [deckId], { heightAboveGroundFt: 2 });
  assert.equal(crossRes.guardrailFlippedCount, 3);
  entities = crossRes.entities;
  const crossedDeck = entities.find((e) => e.id === deckId)!;
  assert.equal(crossedDeck.site?.deckFraming?.postHeightFt, 2);
  assert.equal(crossedDeck.site?.deckFraming?.postSize, '6x6_pt');
  assert.equal(crossedDeck.site?.deckFraming?.guardrailAutoApplied, true);
  const crossedEdges = getDeckChildEdges(entities, deckId);
  assert.equal(crossedEdges[0].purpose, 'ledger');
  assert.equal(crossedEdges[1].purpose, 'railing');
  assert.equal(crossedEdges[2].purpose, 'railing');
  assert.equal(crossedEdges[3].purpose, 'railing');

  // 6. Manual edit of Edge 2 back to 'open' is permanently respected across height edits (including Backspace clear -> re-enter)
  entities = setSiteDeckEdgePurpose(entities, crossedEdges[1].id, 'open');
  const raiseRes = updateSiteDeckFraming(entities, [deckId], { heightAboveGroundFt: 3.5 });
  assert.equal(raiseRes.guardrailFlippedCount, 0);
  entities = raiseRes.entities;
  assert.equal(getDeckChildEdges(entities, deckId)[1].purpose, 'open');

  const clearAfterFlip = updateSiteDeckFraming(entities, [deckId], { heightAboveGroundFt: null });
  assert.equal(clearAfterFlip.guardrailFlippedCount, 0);
  const reEnterAfterFlip = updateSiteDeckFraming(clearAfterFlip.entities, [deckId], { heightAboveGroundFt: 4 });
  assert.equal(reEnterAfterFlip.guardrailFlippedCount, 0);
  entities = reEnterAfterFlip.entities;
  assert.equal(getDeckChildEdges(entities, deckId)[1].purpose, 'open');
  assert.equal(entities.find((e) => e.id === deckId)?.site?.deckFraming?.postHeightFt, 4);

  // 7. Manual Post Height override disables postHeightAuto and survives height changes; 1-click reset restores sync
  const manualOverrideRes = updateSiteDeckFraming(entities, [deckId], { postHeightFt: 5.5 });
  assert.equal(manualOverrideRes.guardrailFlippedCount, 0);
  entities = manualOverrideRes.entities;
  assert.equal(entities.find((e) => e.id === deckId)?.site?.deckFraming?.postHeightAuto, false);
  assert.equal(entities.find((e) => e.id === deckId)?.site?.deckFraming?.postHeightFt, 5.5);

  const heightWhileManualRes = updateSiteDeckFraming(entities, [deckId], { heightAboveGroundFt: 6 });
  assert.equal(heightWhileManualRes.guardrailFlippedCount, 0);
  entities = heightWhileManualRes.entities;
  assert.equal(entities.find((e) => e.id === deckId)?.site?.deckFraming?.postHeightFt, 5.5);
  assert.equal(entities.find((e) => e.id === deckId)?.site?.deckFraming?.postHeightAuto, false);

  const resetAutoRes = updateSiteDeckFraming(entities, [deckId], { postHeightAuto: true });
  entities = resetAutoRes.entities;
  assert.equal(entities.find((e) => e.id === deckId)?.site?.deckFraming?.postHeightAuto, true);
  assert.equal(entities.find((e) => e.id === deckId)?.site?.deckFraming?.postHeightFt, 6);

  // 8. Explicit 4x4 PT selection remains respected regardless of height
  const explicitPostSizeRes = updateSiteDeckFraming(entities, [deckId], { postSize: '4x4_pt' });
  entities = explicitPostSizeRes.entities;
  const after4x4HeightRes = updateSiteDeckFraming(entities, [deckId], { heightAboveGroundFt: 8 });
  entities = after4x4HeightRes.entities;
  assert.equal(entities.find((e) => e.id === deckId)?.site?.deckFraming?.postSize, '4x4_pt');
  assert.equal(entities.find((e) => e.id === deckId)?.site?.deckFraming?.postHeightFt, 8);

  // 9. Legacy PR #86 deck (postHeightAuto === undefined, heightAboveGroundFt === undefined, postHeightFt: 4)
  //    never overwrites manual postHeightFt when heightAboveGroundFt is later set
  const legacyCommit = commitSiteDeck([], rect(30, 0, 16, 10), DEFAULT_SITE_DRAFT_OPTIONS, nextId);
  const legacyDeckId = legacyCommit.selectedIds[0];
  let legacyEntities = updateSiteEntities(legacyCommit.entities, [legacyDeckId], (e) =>
    e.kind === 'siteRegion' && e.purpose === 'deck'
      ? {
          ...e,
          site: {
            version: 1,
            preset: 'pressure_treated_wood',
            deckFraming: {
              includeFraming: true,
              joistSize: '2x10_pt',
              joistSpacingInches: 16,
              joistOrientation: 'auto',
              beamSpec: '2ply_2x10_pt',
              beamPlacement: 'drop',
              beamLineCount: 1,
              postSize: '6x6_pt',
              postHeightFt: 4,
              postCountMode: 'spacing',
              postSpacingFt: 8,
              postCountOverride: null,
              footingMode: 'none',
              pierDiameterIn: 10,
              pierDepthFt: 4,
            },
          },
        }
      : e
  );
  const legacyEdges = getDeckChildEdges(legacyEntities, legacyDeckId);
  legacyEntities = setSiteDeckEdgePurpose(legacyEntities, legacyEdges[0].id, 'ledger');
  const legacyHeightRes = updateSiteDeckFraming(legacyEntities, [legacyDeckId], { heightAboveGroundFt: 3 });
  assert.equal(legacyHeightRes.guardrailFlippedCount, 3);
  const legacyAfter = legacyHeightRes.entities.find((e) => e.id === legacyDeckId)!;
  assert.equal(legacyAfter.site?.deckFraming?.postHeightFt, 4);
  assert.equal(legacyAfter.site?.deckFraming?.postHeightAuto, undefined);
  assert.equal(legacyAfter.site?.deckFraming?.guardrailAutoApplied, true);
});

test('Shared Utility Trench & Service Lines: General Utility Trench default, zero double-excavation, multi-service LF, Unspecified unquantified guard, scope propagation, drag/reshape & C.2/TIG CSV', () => {
  // 1. New trenches default to General Utility Trench with all services unchecked (sharedServices omitted)
  assert.equal(DEFAULT_SITE_DRAFT_OPTIONS.trenchPreset, 'general');
  const defaultCommit = commitSiteTrench(
    [],
    { x: 0, y: 0 },
    { x: 40, y: 0 },
    DEFAULT_SITE_DRAFT_OPTIONS,
    nextId
  );
  const defaultTrench = defaultCommit.entities[0];
  assert.equal(defaultTrench.kind, 'siteLine');
  assert.equal(defaultTrench.site?.preset, 'general');
  assert.equal(defaultTrench.site?.sharedServices, undefined);

  const defaultMeasured = measureSite('ws-site', defaultCommit.entities);
  assert.equal(defaultMeasured.rows.filter((r) => r.code === 'site.trench.general.cy').length, 1);
  assert.equal(defaultMeasured.rows.filter((r) => r.code === 'site.trench.general.lf').length, 1);
  assert.equal(defaultMeasured.rows.filter((r) => r.code.startsWith('site.utility.')).length, 0);

  // 2. Multi-bend sloped shared utility trench (30' + 20' = 50 LF, W 3', D 4' -> 6', avg 5' -> 250/9 CY)
  //    with all 5 services enabled including simultaneous 4" PVC SDR-35 Sanitary + 4" PVC SDR-35 Storm
  const sharedCommit = commitSitePolyline(
    [],
    'site_trench',
    [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 20 },
    ],
    {
      ...DEFAULT_SITE_DRAFT_OPTIONS,
      trenchPreset: 'general',
      trenchWidthFt: 3,
      trenchDepthMode: 'sloped',
      trenchStartDepthFt: 4,
      trenchEndDepthFt: 6,
    },
    nextId
  );
  const sharedId = sharedCommit.selectedIds[0];
  let entities = updateSiteEntities(sharedCommit.entities, [sharedId], (e) =>
    e.kind === 'siteLine' && e.purpose === 'trench'
      ? {
          ...e,
          site: {
            version: 1,
            preset: 'general',
            sharedServices: {
              water: { enabled: true, material: 'copper_type_k_1' },
              sanitary: { enabled: true, material: 'pvc_sdr35_4' },
              storm: { enabled: true, material: 'pvc_sdr35_4' },
              hydro: { enabled: true, material: 'pvc_conduit_2_sch40' },
              gas: { enabled: true, material: 'pe_gas_1' },
            },
          },
        }
      : e
  );

  // Add a second single-service trench (20 LF) to verify 'Trench Service' vs 'Shared Trench' badges
  const singleCommit = commitSiteTrench(
    entities,
    { x: 0, y: 40 },
    { x: 20, y: 40 },
    { ...DEFAULT_SITE_DRAFT_OPTIONS, trenchPreset: 'water', trenchWidthFt: 2, trenchDepthFt: 4 },
    nextId
  );
  const singleId = singleCommit.selectedIds[0];
  entities = updateSiteEntities(singleCommit.entities, [singleId], (e) =>
    e.kind === 'siteLine' && e.purpose === 'trench'
      ? {
          ...e,
          site: {
            version: 1,
            preset: 'water',
            sharedServices: {
              water: { enabled: true, material: 'pex_a_1' },
            },
          },
        }
      : e
  );

  const measured = measureSite('ws-site', entities);
  // Zero double-excavation: exactly 1 CY & 1 LF trench row for the 5-service shared trench
  const sharedRows = measured.rows.filter((r) => r.elementId === sharedId);
  assert.equal(sharedRows.filter((r) => r.code === 'site.trench.general.cy').length, 1);
  assert.equal(sharedRows.filter((r) => r.code === 'site.trench.general.lf').length, 1);
  const sharedVol = sharedRows.find((r) => r.code === 'site.trench.general.cy')!;
  assert.equal(sharedVol.status, 'measured');
  if (sharedVol.status === 'measured') {
    assert.ok(Math.abs(sharedVol.quantity - (50 * 3 * 5) / 27) < 1e-9);
  }

  // Exactly 5 service pipe/conduit LF rows (no fabricated fittings/elbows)
  const sharedServiceRows = sharedRows.filter((r) => r.code.startsWith('site.utility.'));
  assert.equal(sharedServiceRows.length, 5);
  assert.deepEqual(
    sharedServiceRows.map((r) => r.code),
    [
      'site.utility.water.copper_type_k_1.lf',
      'site.utility.sanitary.pvc_sdr35_4.lf',
      'site.utility.storm.pvc_sdr35_4.lf',
      'site.utility.hydro.pvc_conduit_2_sch40.lf',
      'site.utility.gas.pe_gas_1.lf',
    ]
  );
  for (const r of sharedServiceRows) {
    assert.equal(r.unit, 'LF');
    assert.equal(r.status, 'measured');
    if (r.status === 'measured') {
      assert.ok(Math.abs(r.quantity - 50) < 1e-9);
    }
  }

  // Grouped site takeoff routes utility runs under 'Utility Service Lines' with proper origin badges
  const grouped = groupSiteTakeoff(measured.rows, entities);
  const copperGrp = grouped.find((g) => g.code === 'site.utility.water.copper_type_k_1.lf')!;
  const pexGrp = grouped.find((g) => g.code === 'site.utility.water.pex_a_1.lf')!;
  assert.equal(copperGrp.category, 'Utility Service Lines');
  assert.equal(copperGrp.serviceOriginBadge, 'Shared Trench');
  assert.equal(pexGrp.category, 'Utility Service Lines');
  assert.equal(pexGrp.serviceOriginBadge, 'Trench Service');

  // 3. Enabled service with material: null emits explicit unquantified (never 0 LF or $0.00)
  const withUnspecified = updateSiteEntities(entities, [sharedId], (e) =>
    e.kind === 'siteLine' && e.purpose === 'trench'
      ? {
          ...e,
          widthFt: null,
          site: {
            version: 1,
            preset: 'general',
            sharedServices: {
              ...e.site?.sharedServices,
              gas: { enabled: true, material: null },
            },
          },
        }
      : e
  );
  const unspecMeasured = measureSite('ws-site', withUnspecified);
  const missingWidthVol = unspecMeasured.rows.find(
    (r) => r.elementId === sharedId && r.code === 'site.trench.general.cy'
  )!;
  assert.equal(missingWidthVol.status, 'unquantified');
  // Selected services remain measured LF even when trench width is missing
  const waterStillMeasured = unspecMeasured.rows.find(
    (r) => r.elementId === sharedId && r.code === 'site.utility.water.copper_type_k_1.lf'
  )!;
  assert.equal(waterStillMeasured.status, 'measured');
  const unspecGas = unspecMeasured.rows.find(
    (r) => r.elementId === sharedId && r.code === 'site.utility.gas.unspecified.lf'
  )!;
  assert.equal(unspecGas.status, 'unquantified');

  let unspecDoc = createProjectDocument(createBlankProject(), 'ws-floor');
  unspecDoc = addWorkspace(unspecDoc, 'ws-site', 'Main Site', 'site');
  unspecDoc = replaceSpecialistEntities(unspecDoc, 'ws-site', withUnspecified);
  const unspecReport = buildProjectTakeoffReport(unspecDoc);
  assert.ok(
    unspecReport.issues.some((i) => i.code === 'site.utility.gas.unspecified.lf' && i.tradePackageId === 'site_manual'),
    'Unspecified service material must surface as an unresolved C.2 issue under site_manual'
  );
  assert.equal(
    unspecReport.rows.some((r) => r.sourceProvenance.some((p) => p.specialistCode === 'site.utility.gas.unspecified.lf')),
    false,
    'Unspecified service material must never emit a 0 LF or $0.00 row in C.2'
  );

  // 4. Scope excluded omits excavation + all service runs; pending marks all unquantified
  const excludedEntities = updateSiteEntities(entities, [sharedId], (e) => ({
    ...e,
    scopeApplicability: { status: 'excluded', reason: 'By utility provider' },
  }));
  assert.equal(measureSite('ws-site', excludedEntities).rows.filter((r) => r.elementId === sharedId).length, 0);

  const pendingEntities = updateSiteEntities(entities, [sharedId], (e) => ({
    ...e,
    scopeApplicability: { status: 'pending', reason: 'Awaiting civil drawing' },
  }));
  const pendingSharedRows = measureSite('ws-site', pendingEntities).rows.filter(
    (r) => r.elementId === sharedId
  );
  assert.equal(pendingSharedRows.length, 7);
  assert.ok(pendingSharedRows.every((r) => r.status === 'unquantified'));

  // 5. Reshaping trench endpoint updates excavation CY and all 5 service LF runs in lockstep
  const reshaped = moveSiteLineVertex(entities, sharedId, 2, { x: 30, y: 30 }); // 30' + 30' = 60 LF
  assert.equal(reshaped.ok, true);
  if (reshaped.ok) {
    const reshapedMeasured = measureSite('ws-site', reshaped.entities);
    const reshapedRows = reshapedMeasured.rows.filter((r) => r.elementId === sharedId);
    const vol = reshapedRows.find((r) => r.code === 'site.trench.general.cy')!;
    assert.ok(vol.status === 'measured' && Math.abs(vol.quantity - (60 * 3 * 5) / 27) < 1e-9);
    for (const r of reshapedRows.filter((x) => x.code.startsWith('site.utility.'))) {
      assert.ok(r.status === 'measured' && Math.abs(r.quantity - 60) < 1e-9);
    }

    // Rigid drag preserves exact lengths & volume
    const translated = translateSiteEntities(reshaped.entities, [sharedId], 5, -5);
    assert.equal(translated.ok, true);
    if (translated.ok) {
      const movedVol = measureSite('ws-site', translated.entities).rows.find(
        (r) => r.elementId === sharedId && r.code === 'site.trench.general.cy'
      )!;
      assert.ok(movedVol.status === 'measured' && Math.abs(movedVol.quantity - (60 * 3 * 5) / 27) < 1e-9);
    }
  }

  // 6. Schema v3 round-trip + C.2 consolidation + Shared Trench badge + 213-key pricing + 20-column TIG CSV
  let doc = createProjectDocument(createBlankProject(), 'ws-floor');
  doc = addWorkspace(doc, 'ws-site', 'Main Site', 'site');
  doc = replaceSpecialistEntities(doc, 'ws-site', entities);
  const restored = deserializeProjectDocument(serializeProjectDocument(doc));
  const report = buildProjectTakeoffReport(restored);
  assert.ok(report.rows.every((r) => r.isMapped && !r.materialVariantKey.startsWith('unmapped::')));
  const c2Copper = report.rows.find((r) => r.specification === '1" Type K Soft Copper Water Service Pipe')!;
  const c2Pex = report.rows.find((r) => r.specification === '1" PEX-A Municipal Water Service Pipe')!;
  assert.ok(c2Copper && c2Copper.tradePackageId === 'site_manual');
  assert.equal(c2Copper.serviceOriginBadge, 'Shared Trench');
  assert.ok(Math.abs(c2Copper.measuredSubtotal - 50) < 1e-9);
  assert.ok(c2Pex && c2Pex.serviceOriginBadge === 'Trench Service');
  assert.ok(Math.abs(c2Pex.measuredSubtotal - 20) < 1e-9);

  const pricingEntries: Record<string, { materialRate: number; unit: any; source: 'master_profile' }> = {};
  for (const v of STANDARD_MATERIAL_CATALOGUE_VARIANTS) {
    pricingEntries[v.materialVariantKey] = { materialRate: 18.5, unit: v.unit, source: 'master_profile' };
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
    exportDateIso: '2027-01-01T12:00:00Z',
  });
  const csvHeader = csv.split('\n').find((line) => line.startsWith('Trade Package,Origin,'));
  assert.ok(csvHeader && csvHeader.split(',').length === 20);
});


test('Site Deck OBC Auto Beam Lines & Commercial Stock Cap: 27.21\' 2x10_pt deck ledger vs freestanding, Drop (+1.0\') vs Flush (0\') lap, manual override + Reset to Auto, 16\'/20\' cap & C.2/TIG CSV', () => {
  // 20' width (along X) x 27.21' depth (along Y) deck
  const commit = commitSiteDeck(
    [],
    rect(0, 0, 20, 27.21),
    { ...DEFAULT_SITE_DRAFT_OPTIONS, deckPreset: 'pressure_treated_wood' },
    nextId
  );
  let entities = commit.entities;
  const deckId = commit.selectedIds[0];
  const edges = getDeckChildEdges(entities, deckId);
  // Classify top 20' edge (Edge 1) as Ledger -> joists run along Y (spanDepthFt = 27.21', runWidthFt = 20')
  entities = setSiteDeckEdgePurpose(entities, edges[0].id, 'ledger');

  // 1. Newly enabling framing initializes beamLineCountAuto: true -> 3 auto beam lines (requiredBays = ceil(27.21 / 13.0) = 3)
  entities = updateSiteDeckFraming(entities, [deckId], {
    includeFraming: true,
    joistSize: '2x10_pt',
    joistSpacingInches: 16,
    beamSpec: '2ply_2x10_pt',
    beamPlacement: 'drop',
    postHeightFt: 3,
    postSpacingFt: 8,
  }).entities;

  const deckEnt = () =>
    entities.find((e) => e.id === deckId && e.kind === 'siteRegion') as Extract<
      SiteEntity,
      { kind: 'siteRegion' }
    >;

  const ledgerDropCalc = computeDeckFramingGeometry(deckEnt(), entities);
  assert.equal(ledgerDropCalc.hasLedger, true);
  assert.equal(ledgerDropCalc.requiredBays, 3);
  assert.equal(ledgerDropCalc.autoBeamLineCount, 3);
  assert.equal(ledgerDropCalc.effectiveBeamLines, 3);
  assert.equal(ledgerDropCalc.bays, 3);
  assert.ok(Math.abs(ledgerDropCalc.baySpanFt - 27.21 / 3) < 1e-6); // 9.07'
  // Drop beam (+1.0' lap): 9.07 + 1.0 = 10.07' -> 12' Stock; 16 runs x 3 bays = 48 EA
  assert.equal(ledgerDropCalc.stockLengthFt, 12);
  assert.equal(ledgerDropCalc.joistCount, 48);
  assert.ok(Math.abs(ledgerDropCalc.totalJoistLf - 16 * 27.21) < 1e-6);
  assert.ok(Math.abs(ledgerDropCalc.beamPlyLf - 3 * 20 * 2) < 1e-6); // 120 LF
  assert.equal(ledgerDropCalc.postCount, 12); // 3 beam lines x 4 posts/beam
  assert.equal(ledgerDropCalc.obcAdvisory, null);

  const groupedDrop = groupSiteTakeoff(measureSite('ws-site', entities).rows, entities);
  assert.ok(groupedDrop.some((r) => r.specification === `2x10 PT Deck Joists · 12' Stock @ 16" O.C.`));

  // 2. Switch to Flush Beam (0' lap): 9.07' -> 10' Stock (48 EA)
  entities = updateSiteDeckFraming(entities, [deckId], { beamPlacement: 'flush' }).entities;
  const ledgerFlushCalc = computeDeckFramingGeometry(deckEnt(), entities);
  assert.equal(ledgerFlushCalc.stockLengthFt, 10);
  assert.equal(ledgerFlushCalc.joistCount, 48);

  // 3. Reclassify Ledger -> Open (Freestanding, explicit y_axis so span stays 27.21'):
  //    autoBeamLineCount = requiredBays + 1 = 4 beam lines (3 bays, 4 x 20 x 2 = 160 LF beam, 16 posts)
  entities = setSiteDeckEdgePurpose(entities, edges[0].id, 'open');
  entities = updateSiteDeckFraming(entities, [deckId], {
    joistOrientation: 'y_axis',
    beamPlacement: 'drop',
  }).entities;
  const freeDropCalc = computeDeckFramingGeometry(deckEnt(), entities);
  assert.equal(freeDropCalc.hasLedger, false);
  assert.equal(freeDropCalc.autoBeamLineCount, 4);
  assert.equal(freeDropCalc.effectiveBeamLines, 4);
  assert.equal(freeDropCalc.bays, 3);
  assert.equal(freeDropCalc.stockLengthFt, 12);
  assert.equal(freeDropCalc.joistCount, 48);
  assert.ok(Math.abs(freeDropCalc.beamPlyLf - 4 * 20 * 2) < 1e-6); // 160 LF
  assert.equal(freeDropCalc.postCount, 16);
  assert.equal(freeDropCalc.obcAdvisory, null);

  // 4. Manual override to 2 beam lines freestanding (1 bay of 27.21' > 13.0' OBC max & > 16'/20' stock cap):
  //    sets beamLineCountAuto: false, triggers non-blocking OBC advisory, and enforces 16' & 20' safety net
  entities = updateSiteDeckFraming(entities, [deckId], { beamLineCount: 2 }).entities;
  assert.equal(deckEnt().site?.deckFraming?.beamLineCountAuto, false);
  const manual16 = computeDeckFramingGeometry(deckEnt(), entities, undefined, {
    maxDimensionalJoistStockFt: 16,
  });
  assert.equal(manual16.effectiveBeamLines, 2);
  assert.equal(manual16.bays, 1);
  assert.equal(manual16.piecesPerRun, 2); // ceil(27.21 / 16) = 2 -> 13.605 + 1.0 = 14.605 -> 16' stock
  assert.equal(manual16.stockLengthFt, 16);
  assert.ok(manual16.obcAdvisory && /exceeds OBC max 13\.0'/.test(manual16.obcAdvisory));

  const manual20 = computeDeckFramingGeometry(deckEnt(), entities, undefined, {
    maxDimensionalJoistStockFt: 20,
  });
  assert.equal(manual20.piecesPerRun, 2); // ceil(27.21 / 20) = 2 -> 13.605 + 1.0 = 14.605 -> 16' stock (<= 20')
  assert.ok(manual20.stockLengthFt <= 20);

  // 5. Reset to Auto restores 4 beam lines freestanding and clears advisory
  entities = updateSiteDeckFraming(entities, [deckId], { beamLineCountAuto: true }).entities;
  assert.equal(deckEnt().site?.deckFraming?.beamLineCountAuto, true);
  assert.equal(deckEnt().site?.deckFraming?.beamLineCount, 4);
  const resetCalc = computeDeckFramingGeometry(deckEnt(), entities);
  assert.equal(resetCalc.effectiveBeamLines, 4);
  assert.equal(resetCalc.obcAdvisory, null);

  // 6. Schema v3 round-trip with maxDimensionalJoistStockFt: 20 + C.2 Tier 2 pricing + 20-column TIG CSV
  let doc = createProjectDocument(createBlankProject(), 'ws-floor');
  doc = addWorkspace(doc, 'ws-site', 'Long Deck Site', 'site');
  doc = replaceSpecialistEntities(doc, 'ws-site', entities);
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
  const report = buildProjectTakeoffReport(roundTripped);
  assert.ok(report.rows.every((r) => r.isMapped && !r.materialVariantKey.startsWith('unmapped::')));
  const joistRow = report.rows.find((r) => r.catalogueKey === 'site.deck.framing.joists_count')!;
  assert.equal(joistRow.measuredSubtotal, 48);
  assert.equal(joistRow.specification, `2x10 PT Deck Joists · 12' Stock @ 16" O.C.`);

  const pricingEntries: Record<string, { materialRate: number; unit: any; source: 'master_profile' }> = {};
  for (const v of STANDARD_MATERIAL_CATALOGUE_VARIANTS) {
    pricingEntries[v.materialVariantKey] = { materialRate: 28, unit: v.unit, source: 'master_profile' };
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
    exportDateIso: '2027-01-02T10:00:00Z',
  });
  const csvHeader2 = csv.split('\n').find((line) => line.startsWith('Trade Package,Origin,'));
  assert.ok(csvHeader2 && csvHeader2.split(',').length === 20);
});
