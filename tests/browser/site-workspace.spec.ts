import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { ProjectDocument } from '../../src/engine/projectDocument';
import type { SiteEntity } from '../../src/engine/measurements/measurementTypes';

async function siteSnapshot(page: Page): Promise<ProjectDocument> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTitle('Save Project JSON', { exact: true }).click(),
  ]);
  const path = await download.path();
  if (!path) throw new Error('Missing JSON download');
  return JSON.parse(await readFile(path, 'utf8'));
}

const siteOf = (doc: ProjectDocument) =>
  doc.workspaces.find((w) => w.type === 'site')!.measurements as SiteEntity[];

async function dragOnCanvas(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number }
) {
  const box = await page.locator('canvas').first().boundingBox();
  if (!box) throw new Error('Missing canvas bounding box');
  await page.mouse.move(box.x + from.x, box.y + from.y);
  await page.mouse.down();
  await page.mouse.move(box.x + to.x, box.y + to.y, { steps: 6 });
  await page.mouse.up();
}

async function addSiteWorkspace(page: Page, name = 'Main Site') {
  await page.getByRole('button', { name: '+ Add workspace', exact: true }).click();
  await page.getByLabel('Workspace type').selectOption('site');
  await page.getByLabel('New workspace name').fill(name);
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByRole('complementary', { name: 'Site tool palette' })).toBeVisible();
}

test('SITE-C1D-A: direct-commit earthworks, trenches, hardscape (+ sub-base), landscape (+ topsoil), rigid drag, direct vertex/endpoint handles & C.2 Takeoff Report', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await addSiteWorkspace(page, 'Site Phase 1');

  const canvas = page.locator('canvas').first();
  const palette = page.getByRole('complementary', { name: 'Site tool palette' });
  const inspector = page.getByRole('complementary', { name: 'Site inspector' });

  // 1. Idle Dimensions input must be hidden in Select & Move (Option A1 HUD hygiene)
  await expect(page.getByLabel('Dimensions', { exact: true })).toHaveCount(0);

  // 2. Direct-commit Area Excavation (Bulk / Basement) rectangle; Dimensions appears mid-draft & hides on commit
  await palette.getByRole('button', { name: 'Area Excavation', exact: true }).click();
  await expect(page.getByLabel('Site tool options')).toBeVisible();
  await canvas.click({ position: { x: 180, y: 140 } });
  await expect(page.getByLabel('Dimensions', { exact: true })).toBeVisible();
  await canvas.click({ position: { x: 380, y: 260 } });
  await expect(page.getByLabel('Dimensions', { exact: true })).toHaveCount(0);

  const excCard = inspector.locator('details[aria-label="Site earthworks card"]');
  await expect(excCard).toBeVisible();
  // Collapsed by default (UWS-GUI-14)
  await expect(excCard).not.toHaveAttribute('open', '');

  // Record original coordinates of Area Excavation
  const afterExcEntities = siteOf(await siteSnapshot(page));
  expect(afterExcEntities.length).toBe(1);
  const exc0 = afterExcEntities[0];
  expect(exc0.kind).toBe('siteRegion');
  const origExcPt0 = exc0.kind === 'siteRegion' ? { ...exc0.polygon[0] } : { x: 0, y: 0 };

  // 3. Escape mid-drag cancels rigid Select & Move without mutating coordinates
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Missing canvas bounding box');
  await page.mouse.move(box.x + 280, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 340, box.y + 240, { steps: 5 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  const afterEscExc = siteOf(await siteSnapshot(page))[0];
  expect(afterEscExc.kind === 'siteRegion' && afterEscExc.polygon[0]).toEqual(origExcPt0);

  // 4. Rigid Select & Move drag + single Ctrl+Z / Ctrl+Y (UX-HIST-01 retains selection)
  await dragOnCanvas(page, { x: 280, y: 200 }, { x: 352, y: 224 });
  const movedExc = siteOf(await siteSnapshot(page))[0];
  expect(movedExc.kind).toBe('siteRegion');
  if (movedExc.kind === 'siteRegion') {
    expect(Math.hypot(movedExc.polygon[0].x - origExcPt0.x, movedExc.polygon[0].y - origExcPt0.y)).toBeGreaterThan(1.5);
  }
  await page.keyboard.press('Control+z');
  const undoneExc = siteOf(await siteSnapshot(page))[0];
  expect(undoneExc.kind === 'siteRegion' && undoneExc.polygon[0].x).toBeCloseTo(origExcPt0.x, 5);
  await page.keyboard.press('Control+y');
  await expect(excCard).toBeVisible(); // UX-HIST-01 retained selection after Redo

  // 5. Direct corner-vertex handle drag on selected Site polygon (no separate Edit vertex mode!)
  // Top-left corner moved by ~(+72, +24) from (180, 140) -> ~(252, 164)
  const beforeVertexArea = movedExc.kind === 'siteRegion'
    ? Math.abs(movedExc.polygon[1].x - movedExc.polygon[0].x) * Math.abs(movedExc.polygon[2].y - movedExc.polygon[0].y)
    : 0;
  await dragOnCanvas(page, { x: 252, y: 164 }, { x: 210, y: 164 });
  const reshapedExc = siteOf(await siteSnapshot(page))[0];
  expect(reshapedExc.kind).toBe('siteRegion');
  if (reshapedExc.kind === 'siteRegion' && movedExc.kind === 'siteRegion') {
    expect(reshapedExc.polygon[0].x).toBeLessThan(movedExc.polygon[0].x - 1);
    expect(beforeVertexArea).toBeGreaterThan(0);
  }
  // Single Ctrl+Z reverts vertex handle drag cleanly
  await page.keyboard.press('Control+z');

  // 6. Direct-commit Trench Excavation (2-point polyline finished via Enter) + direct vertex handle drag
  await palette.getByRole('button', { name: 'Trench Excavation', exact: true }).click();
  await canvas.click({ position: { x: 160, y: 360 } });
  await canvas.click({ position: { x: 360, y: 360 } });
  await page.keyboard.press('Enter');

  const afterTrench = siteOf(await siteSnapshot(page)).find((e) => e.kind === 'siteLine')!;
  expect(afterTrench && afterTrench.kind === 'siteLine').toBe(true);
  const origTrenchLen = afterTrench.kind === 'siteLine'
    ? Math.hypot(afterTrench.end.x - afterTrench.start.x, afterTrench.end.y - afterTrench.start.y)
    : 0;

  // Drag right endpoint handle at (360, 360) further right to (440, 360)
  await dragOnCanvas(page, { x: 360, y: 360 }, { x: 440, y: 360 });
  const extendedTrench = siteOf(await siteSnapshot(page)).find((e) => e.kind === 'siteLine')!;
  if (extendedTrench.kind === 'siteLine') {
    const newLen = Math.hypot(
      extendedTrench.end.x - extendedTrench.start.x,
      extendedTrench.end.y - extendedTrench.start.y
    );
    expect(newLen).toBeGreaterThan(origTrenchLen + 2);
  }

  // 7. Hardscape (Gravel Driveway with shallow section depth in inches + opt-in derived Sub-Base Granular)
  await palette.getByRole('button', { name: 'HARDSCAPE & PAVING', exact: true }).click();
  await palette.getByRole('button', { name: 'Rectangular Hardscape / Paving', exact: true }).click();
  await page.getByLabel('Default hardscape preset').selectOption('gravel_driveway');
  await expect(page.getByText('Gravel Depth (in)')).toBeVisible();
  await page.getByLabel('Default include sub-base granular').check();
  await expect(page.getByText('Sub-Base Depth (in)')).toBeVisible();
  await canvas.click({ position: { x: 460, y: 140 } });
  await canvas.click({ position: { x: 640, y: 260 } });

  // 8. Grading / Landscape with opt-in derived Topsoil (in inches)
  await palette.getByRole('button', { name: 'GRADING & LANDSCAPE', exact: true }).click();
  await palette.getByRole('button', { name: 'Rectangular Grading / Landscape', exact: true }).click();
  await page.getByLabel('Default include derived topsoil').check();
  await expect(page.getByText('Topsoil Depth (in)')).toBeVisible();
  await canvas.click({ position: { x: 460, y: 300 } });
  await canvas.click({ position: { x: 640, y: 420 } });

  // 9. Verify Quantities tab shows all Site domains cleanly with zero Unquantified badges
  await inspector.getByRole('tab', { name: 'Quantities', exact: true }).click();
  const qPanel = inspector.getByLabel('Site quantities panel');
  await expect(qPanel).toContainText('site.excavation.bulk.cy');
  await expect(qPanel).toContainText('site.trench.general.cy');
  await expect(qPanel).toContainText('site.trench.general.lf');
  await expect(qPanel).toContainText('site.hardscape.gravel.cy');
  await expect(qPanel).toContainText('site.subbase.granular_a.cy');
  await expect(qPanel).toContainText('site.landscape.lawn.sf');
  await expect(qPanel).toContainText('site.landscape.topsoil.cy');
  await expect(qPanel.getByText('Unquantified (')).toHaveCount(0);

  // 10. Verify C.2 Takeoff Report renders Site & Manual rows cleanly
  await page.getByRole('button', { name: /Takeoff Report/i }).click();
  await expect(page.getByText('Bulk / Basement Excavation').first()).toBeVisible();
  await expect(page.getByText('Gravel Driveway Aggregate').first()).toBeVisible();
  await expect(page.getByText("Granular 'A' Base Aggregate").first()).toBeVisible();
  await expect(page.getByText('Screened Topsoil').first()).toBeVisible();

  expect(errors).toEqual([]);
});

test('SITE-C1D-B: Sloped trench (+ Swap), Retaining Wall, Fencing, Site Drainage, Point Features (place + rigid drag), Deck (+ synced perimeter edge classification, vertex reshape, Undo/Redo) & C.2 Takeoff Report', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await addSiteWorkspace(page, 'Site Phase 2');

  const canvas = page.locator('canvas').first();
  const palette = page.getByRole('complementary', { name: 'Site tool palette' });
  const inspector = page.getByRole('complementary', { name: 'Site inspector' });

  // 1. Sloped Trench: place trench (2-point polyline finished via Enter), toggle Sloped (Start -> End), edit depths & click Swap
  await palette.getByRole('button', { name: 'Trench Excavation', exact: true }).click();
  await canvas.click({ position: { x: 140, y: 120 } });
  await canvas.click({ position: { x: 320, y: 120 } });
  await page.keyboard.press('Enter');

  const earthCard = inspector.locator('details[aria-label="Site earthworks card"]');
  await expect(earthCard).toBeVisible();
  await earthCard.locator('summary').click();
  await earthCard.getByRole('button', { name: 'Sloped (Start → End)', exact: true }).click();
  await earthCard.getByLabel('Trench start depth').fill('3');
  await earthCard.getByLabel('Trench end depth').fill('6');
  await earthCard.getByRole('button', { name: 'Swap trench start and end depths', exact: true }).click();

  const afterSwap = siteOf(await siteSnapshot(page)).find((e) => e.kind === 'siteLine' && e.purpose === 'trench')!;
  expect(afterSwap.kind === 'siteLine' && afterSwap.depthMode).toBe('sloped');
  expect(afterSwap.kind === 'siteLine' && afterSwap.startDepthFt).toBeCloseTo(6, 5);
  expect(afterSwap.kind === 'siteLine' && afterSwap.endDepthFt).toBeCloseTo(3, 5);

  // 2. Site Linear Structures: Retaining Wall + Fencing + Site Drainage (committed via Enter)
  await palette.getByRole('button', { name: 'SITE STRUCTURES & DRAINAGE', exact: true }).click();
  await palette.getByRole('button', { name: 'Retaining Wall', exact: true }).click();
  await canvas.click({ position: { x: 140, y: 180 } });
  await canvas.click({ position: { x: 320, y: 180 } });
  await page.keyboard.press('Enter');

  await palette.getByRole('button', { name: 'Fencing', exact: true }).click();
  await canvas.click({ position: { x: 140, y: 230 } });
  await canvas.click({ position: { x: 320, y: 230 } });
  await page.keyboard.press('Enter');

  await palette.getByRole('button', { name: 'Site Drainage & Swale', exact: true }).click();
  await canvas.click({ position: { x: 140, y: 280 } });
  await canvas.click({ position: { x: 320, y: 280 } });
  await page.keyboard.press('Enter');

  // 3. Site Point Features (`siteCount`): Catch Basin single-click placement + rigid drag
  await palette.getByRole('button', { name: 'SITE FEATURES & POINTS', exact: true }).click();
  await palette.getByRole('button', { name: 'Catch Basin / Yard Drain', exact: true }).click();
  // Idle Dimensions HUD must stay hidden in single-click point placement
  await expect(page.getByLabel('Dimensions', { exact: true })).toHaveCount(0);
  await canvas.click({ position: { x: 200, y: 340 } });
  await page.keyboard.press('Escape');

  const ptBefore = siteOf(await siteSnapshot(page)).find((e) => e.kind === 'siteCount')!;
  expect(ptBefore && ptBefore.kind === 'siteCount' && ptBefore.purpose).toBe('catchBasin');
  const origPtX = ptBefore.kind === 'siteCount' ? ptBefore.point.x : 0;
  await dragOnCanvas(page, { x: 200, y: 340 }, { x: 270, y: 340 });
  const ptAfter = siteOf(await siteSnapshot(page)).find((e) => e.kind === 'siteCount')!;
  expect(ptAfter.kind === 'siteCount' && ptAfter.point.x).toBeGreaterThan(origPtX + 1.5);

  // 4. Site Deck + Synchronized Perimeter Edges (default 'open', classify Ledger + Set Open -> Railing, vertex reshape & Undo/Redo)
  await palette.getByRole('button', { name: 'DECKS & RAILINGS', exact: true }).click();
  await palette.getByRole('button', { name: 'Rectangular Deck', exact: true }).click();
  await canvas.click({ position: { x: 420, y: 140 } });
  await canvas.click({ position: { x: 600, y: 260 } });

  const deckCard = inspector.locator('details[aria-label="Site deck card"]');
  await expect(deckCard).toBeVisible();
  await expect(deckCard).not.toHaveAttribute('open', '');
  await deckCard.locator('summary').click();

  // Classify Edge 1 as Ledger, then 1-click Set Open -> Railing
  const edge1Group = deckCard.getByRole('group', { name: 'Deck edge 1 classification' });
  await edge1Group.getByRole('button', { name: 'Ledger', exact: true }).click();
  await deckCard.getByRole('button', { name: 'Set Open → Railing', exact: true }).click();

  // Verify 1 Ledger + 3 Railing child edges synced with parent Deck
  const afterDeckClassify = siteOf(await siteSnapshot(page));
  const deckRegion = afterDeckClassify.find((e) => e.kind === 'siteRegion' && e.purpose === 'deck')!;
  const deckEdges = afterDeckClassify.filter((e) => e.kind === 'siteLine' && e.parentId === deckRegion.id);
  expect(deckEdges.length).toBe(4);
  expect(deckEdges.filter((e) => e.purpose === 'ledger').length).toBe(1);
  expect(deckEdges.filter((e) => e.purpose === 'railing').length).toBe(3);

  // Direct corner-vertex drag on top-left corner of Deck (420, 140) -> (380, 140) keeps child edges synced & preserves classifications
  const origLedgerEdge = deckEdges.find((e) => e.purpose === 'ledger')!;
  const origLedgerLen = origLedgerEdge.kind === 'siteLine'
    ? Math.hypot(origLedgerEdge.end.x - origLedgerEdge.start.x, origLedgerEdge.end.y - origLedgerEdge.start.y)
    : 0;
  await dragOnCanvas(page, { x: 420, y: 140 }, { x: 380, y: 140 });
  const afterReshape = siteOf(await siteSnapshot(page));
  const reshapedLedger = afterReshape.find((e) => e.id === origLedgerEdge.id)!;
  expect(reshapedLedger.kind === 'siteLine' && reshapedLedger.purpose).toBe('ledger');
  if (reshapedLedger.kind === 'siteLine') {
    const newLedgerLen = Math.hypot(
      reshapedLedger.end.x - reshapedLedger.start.x,
      reshapedLedger.end.y - reshapedLedger.start.y
    );
    expect(newLedgerLen).toBeGreaterThan(origLedgerLen + 1);
  }

  // Single Ctrl+Z reverts vertex reshape cleanly while retaining Deck selection (UX-HIST-01)
  await page.keyboard.press('Control+z');
  await expect(deckCard).toBeVisible();

  // 5. Verify Quantities tab shows all Phase 2 codes cleanly with zero Unquantified badges
  await inspector.getByRole('tab', { name: 'Quantities', exact: true }).click();
  const qPanel = inspector.getByLabel('Site quantities panel');
  await expect(qPanel).toContainText('site.retaining_wall.concrete.sf');
  await expect(qPanel).toContainText('site.fence.wood_privacy.lf');
  await expect(qPanel).toContainText('site.drainage.french_drain.lf');
  await expect(qPanel).toContainText('site.count.catch_basin.ea');
  await expect(qPanel).toContainText('site.deck.pressure_treated.sf');
  await expect(qPanel).toContainText('site.deck.ledger.lf');
  await expect(qPanel).toContainText('site.deck.railing.lf');
  await expect(qPanel.getByText('Unquantified (')).toHaveCount(0);

  // 6. Verify C.2 Takeoff Report renders all Phase 2 rows cleanly
  await page.getByRole('button', { name: /Takeoff Report/i }).click();
  await expect(page.getByText('Concrete Retaining Wall (Face Area)').first()).toBeVisible();
  await expect(page.getByText('Wood Privacy Fence').first()).toBeVisible();
  await expect(page.getByText('French Drain / Perforated Pipe').first()).toBeVisible();
  await expect(page.getByText('Catch Basin / Yard Drain').first()).toBeVisible();
  await expect(page.getByText('Pressure-Treated Wood Deck').first()).toBeVisible();
  await expect(page.getByText('Deck Guardrail / Railing').first()).toBeVisible();

  expect(errors).toEqual([]);
});

test('SITE-POLY-R1: Multi-bend sloped trench (Finish run, double-click, Enter), keyboard exact legs, bend handle drag + Ctrl+Z, rigid drag & Escape cancel', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await addSiteWorkspace(page, 'Site Polylines');

  const canvas = page.locator('canvas').first();
  const palette = page.getByRole('complementary', { name: 'Site tool palette' });
  const inspector = page.getByRole('complementary', { name: 'Site inspector' });
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Missing canvas bounding box');

  // 1. Multi-bend 3-vertex L-shaped sloped trench finished via HUD `Finish run` button
  await palette.getByRole('button', { name: 'Trench Excavation', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Finish run', exact: true })).toHaveCount(0);
  await canvas.click({ position: { x: 160, y: 140 } });
  await expect(page.getByRole('button', { name: 'Finish run', exact: true })).toHaveCount(0);
  await canvas.click({ position: { x: 320, y: 140 } });
  await expect(page.getByRole('button', { name: 'Finish run', exact: true })).toBeVisible();
  await canvas.click({ position: { x: 320, y: 260 } });
  await page.getByRole('button', { name: 'Finish run', exact: true }).click();

  // Auto-returns to Select & Move with the single 3-vertex trench selected
  const earthCard = inspector.locator('details[aria-label="Site earthworks card"]');
  await expect(earthCard).toBeVisible();
  await expect(earthCard).toContainText('2 seg');

  const snap1 = siteOf(await siteSnapshot(page));
  expect(snap1.length).toBe(1);
  const trench = snap1[0];
  expect(trench.kind).toBe('siteLine');
  if (trench.kind === 'siteLine') {
    expect(trench.points?.length).toBe(3);
    expect(trench.start).toEqual(trench.points?.[0]);
    expect(trench.end).toEqual(trench.points?.[2]);
  }

  // Toggle Sloped (Start -> End) + Swap across entire continuous run & check Geometry tab
  await earthCard.locator('summary').click();
  await earthCard.getByRole('button', { name: 'Sloped (Start → End)', exact: true }).click();
  await earthCard.getByLabel('Trench start depth').fill('4');
  await earthCard.getByLabel('Trench end depth').fill('6');
  await earthCard.getByRole('button', { name: 'Swap trench start and end depths', exact: true }).click();
  await inspector.getByRole('tab', { name: 'Geometry', exact: true }).click();
  await expect(inspector).toContainText('2 segments · 3 vertices');
  await expect(inspector).toContainText('6 ft → 4 ft');

  // 2. Direct Layer 2a intermediate bend handle drag at (320, 140) -> (392, 140) + single Ctrl+Z
  const origBendX = trench.kind === 'siteLine' && trench.points ? trench.points[1].x : 0;
  await dragOnCanvas(page, { x: 320, y: 140 }, { x: 392, y: 140 });
  const afterBendDrag = siteOf(await siteSnapshot(page))[0];
  expect(afterBendDrag.kind === 'siteLine' && afterBendDrag.points?.[1].x).toBeGreaterThan(origBendX + 1.5);
  await page.keyboard.press('Control+z');
  const afterBendUndo = siteOf(await siteSnapshot(page))[0];
  expect(afterBendUndo.kind === 'siteLine' && afterBendUndo.points?.[1].x).toBeCloseTo(origBendX, 5);

  // 3. Layer 2b rigid drag on the multi-bend trench shifts all 3 points rigidly
  const origStartX = afterBendUndo.kind === 'siteLine' ? afterBendUndo.start.x : 0;
  await dragOnCanvas(page, { x: 240, y: 140 }, { x: 288, y: 164 });
  const afterRigid = siteOf(await siteSnapshot(page))[0];
  if (afterRigid.kind === 'siteLine' && afterBendUndo.kind === 'siteLine' && afterRigid.points && afterBendUndo.points) {
    const dx = afterRigid.start.x - origStartX;
    expect(Math.abs(dx)).toBeGreaterThan(1);
    expect(afterRigid.points[1].x - afterBendUndo.points[1].x).toBeCloseTo(dx, 4);
    expect(afterRigid.points[2].x - afterBendUndo.points[2].x).toBeCloseTo(dx, 4);
  }

  // 4. Straight 2-point Retaining Wall committed cleanly via double-click (zero duplicate micro-vertex)
  await palette.getByRole('button', { name: 'SITE STRUCTURES & DRAINAGE', exact: true }).click();
  await palette.getByRole('button', { name: 'Retaining Wall', exact: true }).click();
  await canvas.click({ position: { x: 160, y: 340 } });
  await canvas.dblclick({ position: { x: 340, y: 340 } });
  const afterRw = siteOf(await siteSnapshot(page)).filter((e) => e.kind === 'siteLine' && e.purpose === 'retainingWall');
  expect(afterRw.length).toBe(1);
  expect(afterRw[0].kind === 'siteLine' && afterRw[0].points).toBeUndefined();

  // 5. Exact keyboard Length entry across bends (10' East + 8' South -> Enter commits single 18 LF fence)
  await palette.getByRole('button', { name: 'Fencing', exact: true }).click();
  await canvas.click({ position: { x: 200, y: 400 } });
  await page.mouse.move(box.x + 340, box.y + 400);
  await page.keyboard.type('10');
  await page.keyboard.press('Enter');
  await page.mouse.move(box.x + 440, box.y + 520);
  await page.keyboard.type('8');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');

  const fences = siteOf(await siteSnapshot(page)).filter((e) => e.kind === 'siteLine' && e.purpose === 'fence');
  expect(fences.length).toBe(1);
  if (fences[0].kind === 'siteLine') {
    expect(fences[0].points?.length).toBe(3);
    const pts = fences[0].points!;
    const totalLen =
      Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) +
      Math.hypot(pts[2].x - pts[1].x, pts[2].y - pts[1].y);
    expect(totalLen).toBeCloseTo(18, 3);
  }

  // 6. Escape mid-draft cancels in-progress polyline without mutating committed geometry or clearing selection
  await palette.getByRole('button', { name: 'Site Drainage & Swale', exact: true }).click();
  await canvas.click({ position: { x: 460, y: 340 } });
  await canvas.click({ position: { x: 560, y: 340 } });
  await expect(page.getByRole('button', { name: 'Finish run', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Finish run', exact: true })).toHaveCount(0);
  const afterCancel = siteOf(await siteSnapshot(page));
  expect(afterCancel.filter((e) => e.kind === 'siteLine' && e.purpose === 'drainage').length).toBe(0);

  // 7. Mixed linear multi-selection renders separate per-purpose Construction cards (never merges Retaining Wall + Curb + Drainage)
  await palette.getByRole('button', { name: 'Curb & Edging', exact: true }).click();
  await canvas.click({ position: { x: 460, y: 220 } });
  await canvas.click({ position: { x: 580, y: 220 } });
  await page.keyboard.press('Enter');

  await palette.getByRole('button', { name: 'Site Drainage & Swale', exact: true }).click();
  await canvas.click({ position: { x: 460, y: 280 } });
  await canvas.click({ position: { x: 580, y: 280 } });
  await page.keyboard.press('Enter');

  await inspector.getByRole('tab', { name: 'Construction', exact: true }).click();
  await canvas.click({ position: { x: 250, y: 340 } }); // Retaining Wall
  await canvas.click({ position: { x: 520, y: 220 }, modifiers: ['Shift'] }); // Curb
  await canvas.click({ position: { x: 520, y: 280 }, modifiers: ['Shift'] }); // Drainage

  const linearCards = inspector.locator('details[aria-label="Site linear structure card"]');
  await expect(linearCards).toHaveCount(3);
  await expect(linearCards.nth(0)).toContainText('Concrete Retaining Wall');
  await expect(linearCards.nth(0)).not.toContainText('Concrete Retaining Wall (3)');
  await expect(linearCards.nth(1)).toContainText('Poured Concrete Curb');
  await expect(linearCards.nth(2)).toContainText('French Drain / Perforated Pipe');

  // 8. C.2 Takeoff Report renders continuous-run totals cleanly
  await page.getByRole('button', { name: /Takeoff Report/i }).click();
  await expect(page.getByText('Wood Privacy Fence').first()).toBeVisible();
  await expect(page.getByText('Concrete Retaining Wall (Face Area)').first()).toBeVisible();

  expect(errors).toEqual([]);
});

test('Priority 1 Deck & Porch Structural Framing: opt-in SiteDeckCard controls, synced ledger/rim deduction, Sonotube piers, Foundation helical pier coordination, Undo/Redo & C.2 Takeoff Report', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await addSiteWorkspace(page, 'Site Deck Framing');

  const canvas = page.locator('canvas').first();
  const palette = page.getByRole('complementary', { name: 'Site tool palette' });
  const inspector = page.getByRole('complementary', { name: 'Site inspector' });

  // 1. Trace a Rectangular Deck
  await palette.getByRole('button', { name: 'DECKS & RAILINGS', exact: true }).click();
  await palette.getByRole('button', { name: 'Rectangular Deck', exact: true }).click();
  await canvas.click({ position: { x: 200, y: 140 } });
  await canvas.click({ position: { x: 440, y: 280 } });

  const deckCard = inspector.locator('details[aria-label="Site deck card"]');
  await expect(deckCard).toBeVisible();
  await deckCard.locator('summary').click();

  // Opt-in checkbox starts unchecked (existing surface-only default preserved)
  const includeFraming = deckCard.getByLabel('Include deck structural framing', { exact: true });
  await expect(includeFraming).not.toBeChecked();

  // Classify Edge 1 as Ledger and remaining edges as Railing
  const edge1Group = deckCard.getByRole('group', { name: 'Deck edge 1 classification' });
  await edge1Group.getByRole('button', { name: 'Ledger', exact: true }).click();
  await deckCard.getByRole('button', { name: 'Set Open → Railing', exact: true }).click();

  // 2. Enable Structural Framing and configure Joists, Beam, Posts & Concrete Sonotube Piers
  await includeFraming.check();
  await expect(deckCard.getByTestId('deck-framing-summary')).toBeVisible();

  await deckCard.getByLabel('Deck joist size', { exact: true }).selectOption('2x10_pt');
  await deckCard.getByLabel('Deck joist spacing', { exact: true }).selectOption('16');
  await deckCard.getByLabel('Deck beam specification', { exact: true }).selectOption('2ply_2x10_pt');
  await deckCard.getByLabel('Deck beam placement', { exact: true }).selectOption('drop');
  await deckCard.getByLabel('Deck post size', { exact: true }).selectOption('6x6_pt');
  await deckCard.getByLabel('Deck footing and pier mode', { exact: true }).selectOption('concrete_sonotube');
  await deckCard.getByLabel('Deck pier diameter', { exact: true }).selectOption('10');

  // Verify JSON snapshot persists additive SiteDeckFramingSpec cleanly
  const snap1 = siteOf(await siteSnapshot(page));
  const deck1 = snap1.find((e) => e.kind === 'siteRegion' && e.purpose === 'deck')!;
  expect(deck1.site?.deckFraming?.includeFraming).toBe(true);
  expect(deck1.site?.deckFraming?.footingMode).toBe('concrete_sonotube');
  expect(deck1.site?.deckFraming?.pierDiameterIn).toBe(10);

  // 3. Verify Quantities tab displays framing & Sonotube pier codes with zero Unquantified badges
  await inspector.getByRole('tab', { name: 'Quantities', exact: true }).click();
  const qPanel = inspector.getByLabel('Site quantities panel');
  await expect(qPanel).toContainText('Deck Structural Framing & Piers');
  await expect(qPanel).toContainText('site.deck.framing.joists.2x10_pt.ea');
  await expect(qPanel).toContainText('site.deck.framing.rim_joist.2x10_pt.lf');
  await expect(qPanel).toContainText('site.deck.framing.beam.2ply_2x10_pt.lf');
  await expect(qPanel).toContainText('site.deck.framing.post.6x6_pt.ea');
  await expect(qPanel).toContainText('site.deck.pier.sonotube.ea');
  await expect(qPanel).toContainText('site.deck.pier.concrete.cy');
  await expect(qPanel.getByText('Unquantified (')).toHaveCount(0);

  // 4. Verify C.2 Takeoff Report renders PT Deck Framing & Sonotube Piers cleanly
  await page.getByRole('button', { name: /Takeoff Report/i }).click();
  await expect(page.getByText(/2x10 PT Deck Joists/).first()).toBeVisible();
  await expect(page.getByText('2x10 PT Deck Rim / Band Joist').first()).toBeVisible();
  await expect(page.getByText('2-Ply 2x10 PT Deck Beam (Ply LF)').first()).toBeVisible();
  await expect(page.getByText(/6x6 PT Deck Support Post/).first()).toBeVisible();
  await expect(page.getByText(/Concrete Sonotube Deck Pier Form/).first()).toBeVisible();
  await expect(page.getByText('Poured Concrete — Deck Sonotube Piers').first()).toBeVisible();

  // 5. Return to Drafting, switch Footings to Coordinate with Foundation Helical Piers & verify zero Site pier rows
  await page.getByRole('button', { name: /Drafting/i }).click();
  await inspector.getByRole('tab', { name: 'Construction', exact: true }).click();
  await deckCard.locator('summary').click();
  await deckCard.getByLabel('Deck footing and pier mode', { exact: true }).selectOption('foundation_helical');
  await expect(deckCard).toContainText('Coordinated with Foundation workspace');

  await inspector.getByRole('tab', { name: 'Quantities', exact: true }).click();
  await expect(qPanel).toContainText('site.deck.framing.joists.2x10_pt.ea');
  await expect(qPanel).not.toContainText('site.deck.pier.sonotube.ea');
  await expect(qPanel).not.toContainText('site.deck.pier.concrete.cy');

  // Ctrl+Z restores Concrete Sonotube Piers cleanly
  await page.keyboard.press('Control+z');
  await expect(qPanel).toContainText('site.deck.pier.sonotube.ea');

  expect(errors).toEqual([]);
});

test('Deck Height Above Ground: 16" default, Post Height auto-sync/override/reset, one-shot >= 24" Option B guardrail auto-flip, atomic Undo & Geometry readout', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await addSiteWorkspace(page, 'Site Deck Height');

  const canvas = page.locator('canvas').first();
  const palette = page.getByRole('complementary', { name: 'Site tool palette' });
  const inspector = page.getByRole('complementary', { name: 'Site inspector' });

  // 1. Trace a Rectangular Deck and classify Edge 1 as Ledger (leaving Edges 2..4 Open)
  await palette.getByRole('button', { name: 'DECKS & RAILINGS', exact: true }).click();
  await palette.getByRole('button', { name: 'Rectangular Deck', exact: true }).click();
  await canvas.click({ position: { x: 200, y: 140 } });
  await canvas.click({ position: { x: 440, y: 280 } });

  const deckCard = inspector.locator('details[aria-label="Site deck card"]');
  await expect(deckCard).toBeVisible();
  await deckCard.locator('summary').click();

  const edge1Group = deckCard.getByRole('group', { name: 'Deck edge 1 classification' });
  await edge1Group.getByRole('button', { name: 'Ledger', exact: true }).click();

  // 2. Enable Structural Framing -> defaults to 16" (1.33 ft) Height Above Ground, Auto Post Height, 6x6 PT, open edges untouched
  await deckCard.getByLabel('Include deck structural framing', { exact: true }).check();
  const heightInput = deckCard.getByLabel('Deck height above ground', { exact: true });
  const postHeightInput = deckCard.getByLabel('Deck post height', { exact: true });
  await expect(heightInput).toHaveValue('1.33');
  await expect(postHeightInput).toHaveValue('1.33');
  await expect(deckCard.getByLabel('Deck post size', { exact: true })).toHaveValue('6x6_pt');
  await expect(deckCard.getByTitle('Auto-synced from deck height above ground')).toBeVisible();
  await expect(deckCard.getByTitle('Auto-calculated from OBC Part 9 deck joist span limits')).toBeVisible();
  await expect(deckCard.getByRole('status')).toHaveCount(0);

  const snapDefault = siteOf(await siteSnapshot(page));
  const deckDefault = snapDefault.find((e) => e.kind === 'siteRegion' && e.purpose === 'deck')!;
  const edgesDefault = snapDefault.filter((e) => e.kind === 'siteLine' && e.parentId === deckDefault.id);
  expect(edgesDefault.filter((e) => e.purpose === 'ledger').length).toBe(1);
  expect(edgesDefault.filter((e) => e.purpose === 'open').length).toBe(3);

  // 3. Raise Height Above Ground to 3 ft (>= 24") -> flips Open edges to Railing once, keeps Ledger, shows neutral status note, syncs Post Height
  await heightInput.fill('3');
  await expect(deckCard.getByRole('status')).toContainText(
    'Guardrail threshold reached — open edges updated to railing'
  );
  await expect(postHeightInput).toHaveValue('3');
  await expect(deckCard.getByLabel('Deck post size', { exact: true })).toHaveValue('6x6_pt');

  const snapFlipped = siteOf(await siteSnapshot(page));
  const edgesFlipped = snapFlipped.filter((e) => e.kind === 'siteLine' && e.parentId === deckDefault.id);
  expect(edgesFlipped.filter((e) => e.purpose === 'ledger').length).toBe(1);
  expect(edgesFlipped.filter((e) => e.purpose === 'railing').length).toBe(3);
  expect(edgesFlipped.filter((e) => e.purpose === 'open').length).toBe(0);

  // 4. Single Ctrl+Z atomically reverts BOTH height and auto-flipped edges back to Open
  await heightInput.blur();
  await page.keyboard.press('Control+z');
  const snapUndone = siteOf(await siteSnapshot(page));
  const deckUndone = snapUndone.find((e) => e.id === deckDefault.id)!;
  const edgesUndone = snapUndone.filter((e) => e.kind === 'siteLine' && e.parentId === deckDefault.id);
  expect(deckUndone.site?.deckFraming?.heightAboveGroundFt).toBeCloseTo(16 / 12, 4);
  expect(edgesUndone.filter((e) => e.purpose === 'open').length).toBe(3);

  // Re-enter 3 ft -> flips open edges again cleanly
  await heightInput.fill('3');
  await expect(deckCard.getByRole('status')).toContainText(
    'Guardrail threshold reached — open edges updated to railing'
  );
  await deckCard.getByRole('button', { name: 'Dismiss guardrail status note', exact: true }).click();
  await expect(deckCard.getByRole('status')).toHaveCount(0);

  // 5. Manually set Edge 2 back to Open, then raise height to 4 ft -> Edge 2 stays Open (never re-flips)
  const edge2Group = deckCard.getByRole('group', { name: 'Deck edge 2 classification' });
  await edge2Group.getByRole('button', { name: 'Open', exact: true }).click();
  await heightInput.fill('4');
  await expect(deckCard.getByRole('status')).toHaveCount(0);
  await expect(postHeightInput).toHaveValue('4');

  const snapAfterManualOpen = siteOf(await siteSnapshot(page));
  const edgesAfterManualOpen = snapAfterManualOpen.filter((e) => e.kind === 'siteLine' && e.parentId === deckDefault.id);
  expect(edgesAfterManualOpen.filter((e) => e.purpose === 'open').length).toBe(1);
  expect(edgesAfterManualOpen.filter((e) => e.purpose === 'railing').length).toBe(2);
  expect(edgesAfterManualOpen.filter((e) => e.purpose === 'ledger').length).toBe(1);

  // 6. Manual Post Height override shows Reset to auto, resists deck height changes, and 1-click Reset to auto re-syncs
  await postHeightInput.fill('4.5');
  const resetBtn = deckCard.getByRole('button', { name: 'Reset to auto', exact: true });
  await expect(resetBtn).toBeVisible();
  await heightInput.fill('5');
  await expect(postHeightInput).toHaveValue('4.5');
  await resetBtn.click();
  await expect(postHeightInput).toHaveValue('5');
  await expect(deckCard.getByTitle('Auto-synced from deck height above ground')).toBeVisible();

  // 7. Geometry tab surfaces Deck Height Above Grade readout
  await inspector.getByRole('tab', { name: 'Geometry', exact: true }).click();
  await expect(inspector).toContainText('Deck Height Above Grade');
  await expect(inspector).toContainText(`5'-0" (5 ft)`);

  expect(errors).toEqual([]);
});

test('Shared Utility Trench & Service Lines: General Utility Trench default, pre-selected material + Unspecified guard, toggle memory, zero double-excavation, Shared Trench badges in Quantities & C.2, endpoint reshape & Undo', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await addSiteWorkspace(page, 'Site Shared Utility');

  const canvas = page.locator('canvas').first();
  const palette = page.getByRole('complementary', { name: 'Site tool palette' });
  const inspector = page.getByRole('complementary', { name: 'Site inspector' });

  // 1. New trench defaults to General Utility Trench with all 5 service checkboxes unchecked
  await palette.getByRole('button', { name: 'Trench Excavation', exact: true }).click();
  await expect(page.getByLabel('Default trench preset', { exact: true })).toHaveValue('general');
  await canvas.click({ position: { x: 160, y: 200 } });
  await canvas.click({ position: { x: 360, y: 200 } });
  await page.keyboard.press('Enter');

  const earthCard = inspector.locator('details[aria-label="Site earthworks card"]');
  await expect(earthCard).toBeVisible();
  await expect(earthCard).toContainText('General Utility Trench');
  await earthCard.locator('summary').click();

  const waterCb = earthCard.getByLabel('Include Water Service', { exact: true });
  const sanitaryCb = earthCard.getByLabel('Include Sanitary Sewer', { exact: true });
  const stormCb = earthCard.getByLabel('Include Storm Sewer', { exact: true });
  const hydroCb = earthCard.getByLabel('Include Hydro / Electrical', { exact: true });
  const gasCb = earthCard.getByLabel('Include Gas Service', { exact: true });
  await expect(waterCb).not.toBeChecked();
  await expect(sanitaryCb).not.toBeChecked();
  await expect(stormCb).not.toBeChecked();
  await expect(hydroCb).not.toBeChecked();
  await expect(gasCb).not.toBeChecked();

  // 2. Check Water Service -> pre-selects default PEX-A; switch to Unspecified -> emits Unquantified (never 0 LF)
  await waterCb.check();
  const waterSelect = earthCard.getByLabel('Water pipe material', { exact: true });
  await expect(waterSelect).toHaveValue('pex_a_1');
  await waterSelect.selectOption('');
  await expect(earthCard).toContainText('Select material to quantify LF (not masked as 0)');

  await inspector.getByRole('tab', { name: 'Quantities', exact: true }).click();
  const qPanel = inspector.getByLabel('Site quantities panel');
  await expect(qPanel).toContainText('Utility Service Lines');
  await expect(qPanel).toContainText('site.utility.water.unspecified.lf');
  await expect(qPanel).toContainText('Unquantified (1)');

  // 3. Pick 1" Type K Soft Copper, toggle Water off & back on -> preserves copper selection; enable Sanitary, Storm, Hydro
  await inspector.getByRole('tab', { name: 'Construction', exact: true }).click();
  await earthCard.locator('summary').click();
  await waterSelect.selectOption('copper_type_k_1');
  await waterCb.uncheck();
  await waterCb.check();
  await expect(waterSelect).toHaveValue('copper_type_k_1');

  await sanitaryCb.check();
  const sanitarySelect = earthCard.getByLabel('Sanitary pipe material', { exact: true });
  await expect(sanitarySelect).toHaveValue('abs_dwv_4');
  await sanitarySelect.selectOption('pvc_sdr35_4');

  await stormCb.check();
  await expect(earthCard.getByLabel('Storm pipe material', { exact: true })).toHaveValue('pvc_sdr35_4');

  await hydroCb.check();
  await expect(earthCard.getByLabel('Hydro conduit / cable', { exact: true })).toHaveValue('pvc_conduit_2_sch40');

  await expect(earthCard).toContainText('Shared Trench (4)');

  // 4. Verify Quantities panel shows single CY excavation + 4 utility LF rows with Shared Trench badges & zero Unquantified
  await inspector.getByRole('tab', { name: 'Quantities', exact: true }).click();
  await expect(qPanel).toContainText('site.trench.general.cy');
  await expect(qPanel).toContainText('site.trench.general.lf');
  await expect(qPanel).toContainText('site.utility.water.copper_type_k_1.lf');
  await expect(qPanel).toContainText('site.utility.sanitary.pvc_sdr35_4.lf');
  await expect(qPanel).toContainText('site.utility.storm.pvc_sdr35_4.lf');
  await expect(qPanel).toContainText('site.utility.hydro.pvc_conduit_2_sch40.lf');
  await expect(qPanel.getByText('Shared Trench', { exact: true })).toHaveCount(4);
  await expect(qPanel.getByText('Unquantified (')).toHaveCount(0);

  // 5. Verify C.2 Takeoff Report renders single General Trench Excavation + all 4 badged utility service runs
  await page.getByRole('button', { name: /Takeoff Report/i }).click();
  await expect(page.getByText('General Trench Excavation').first()).toBeVisible();
  await expect(page.getByText('1" Type K Soft Copper Water Service Pipe').first()).toBeVisible();
  await expect(page.getByText('4" PVC SDR-35 Sanitary Sewer Pipe').first()).toBeVisible();
  await expect(page.getByText('4" PVC SDR-35 Storm Sewer Pipe').first()).toBeVisible();
  await expect(page.getByText('2" Rigid PVC Electrical Conduit (Sch 40)').first()).toBeVisible();
  await expect(page.getByText('Shared Trench', { exact: true }).first()).toBeVisible();

  // 6. Return to Drafting, verify Geometry readout, reshape endpoint handle, check JSON persistence & Ctrl+Z
  await page.getByRole('button', { name: /Drafting/i }).click();
  await inspector.getByRole('tab', { name: 'Geometry', exact: true }).click();
  await expect(inspector).toContainText('Shared Utility Services (4)');

  const beforeDrag = siteOf(await siteSnapshot(page)).find((e) => e.kind === 'siteLine' && e.purpose === 'trench')!;
  expect(beforeDrag.site?.sharedServices?.water?.material).toBe('copper_type_k_1');
  expect(beforeDrag.site?.sharedServices?.sanitary?.material).toBe('pvc_sdr35_4');
  expect(beforeDrag.site?.sharedServices?.storm?.material).toBe('pvc_sdr35_4');
  expect(beforeDrag.site?.sharedServices?.hydro?.material).toBe('pvc_conduit_2_sch40');
  const origLen =
    beforeDrag.kind === 'siteLine'
      ? Math.hypot(beforeDrag.end.x - beforeDrag.start.x, beforeDrag.end.y - beforeDrag.start.y)
      : 0;

  await dragOnCanvas(page, { x: 360, y: 200 }, { x: 440, y: 200 });
  const afterDrag = siteOf(await siteSnapshot(page)).find((e) => e.kind === 'siteLine' && e.purpose === 'trench')!;
  expect(afterDrag.kind === 'siteLine').toBe(true);
  if (afterDrag.kind === 'siteLine') {
    const nextLen = Math.hypot(afterDrag.end.x - afterDrag.start.x, afterDrag.end.y - afterDrag.start.y);
    expect(nextLen).toBeGreaterThan(origLen + 2);
    expect(afterDrag.site?.sharedServices?.water?.material).toBe('copper_type_k_1');
  }

  await page.keyboard.press('Control+z');
  const afterUndo = siteOf(await siteSnapshot(page)).find((e) => e.kind === 'siteLine' && e.purpose === 'trench')!;
  if (afterUndo.kind === 'siteLine') {
    const undoneLen = Math.hypot(afterUndo.end.x - afterUndo.start.x, afterUndo.end.y - afterUndo.start.y);
    expect(undoneLen).toBeCloseTo(origLen, 4);
  }

  expect(errors).toEqual([]);
});
