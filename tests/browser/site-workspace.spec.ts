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

  // 6. Direct-commit Trench Excavation + direct endpoint handle drag
  await palette.getByRole('button', { name: 'Trench Excavation', exact: true }).click();
  await canvas.click({ position: { x: 160, y: 360 } });
  await canvas.click({ position: { x: 360, y: 360 } });
  await page.keyboard.press('Escape');
  await palette.getByRole('button', { name: 'Select & Move', exact: true }).click();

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
  await expect(qPanel).toContainText('site.trench.water.cy');
  await expect(qPanel).toContainText('site.trench.water.lf');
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
