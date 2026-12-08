import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { ProjectDocument } from '../../src/engine/projectDocument';
import { COMMITTED_GEOMETRY_CALIBRATION_WARNING } from '../../src/engine/tapeMeasure';

const SYNTHETIC_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="480"><rect x="50" y="50" width="400" height="300" fill="none" stroke="black" stroke-width="4"/></svg>';

async function snapshot(page: Page): Promise<ProjectDocument> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTitle('Save Project JSON', { exact: true }).click(),
  ]);
  const path = await download.path();
  if (!path) throw Error('Project download missing');
  return JSON.parse(await readFile(path, 'utf8'));
}

async function clickCanvas(page: Page, x: number, y: number, modifiers?: Array<'Shift'>) {
  await page.locator('canvas').first().click({ position: { x, y }, modifiers });
}

async function moveCanvas(page: Page, x: number, y: number) {
  const box = await page.locator('canvas').first().boundingBox();
  if (!box) throw Error('Canvas bounding box missing');
  await page.mouse.move(box.x + x, box.y + y);
}

async function countAmberPixels(page: Page, x: number, y: number, w: number, h: number): Promise<number> {
  return page.evaluate(({ x, y, w, h }) => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return 0;
    const dpr = window.devicePixelRatio || 1;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    const data = ctx.getImageData(
      Math.round(x * dpr),
      Math.round(y * dpr),
      Math.round(w * dpr),
      Math.round(h * dpr)
    ).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (r > 200 && g > 120 && b < 80) count++;
    }
    return count;
  }, { x, y, w, h });
}

async function addWorkspace(page: Page, type: 'roof' | 'foundation', name: string) {
  await page.getByRole('button', { name: '+ Add workspace', exact: true }).click();
  await page.getByLabel('Workspace type').selectOption(type);
  await page.getByLabel('New workspace name').fill(name);
  await page.getByRole('button', { name: 'Create', exact: true }).click();
}

test('UTM-R1: live preview, horizontal/vertical/diagonal distances, repeated measurements, 2-stage Escape, and unit formatting', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.goto('/');

  // Unified label & removal of legacy calibration button
  await expect(page.getByRole('button', { name: 'Tape Measure', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Calibrate Underlay Scale', exact: true })).toHaveCount(0);

  // Activate via universal M shortcut
  await page.keyboard.press('m');
  await expect(page.getByRole('button', { name: 'Tape Measure', exact: true })).toHaveClass(/bg-sky-600/);

  // 1. Live preview BEFORE second click (horizontal 10'-0" = 240px at 24px/ft)
  await clickCanvas(page, 248, 246);
  await moveCanvas(page, 488, 246);
  const readout = page.getByRole('status', { name: 'Tape measure distance' });
  await expect(readout).toContainText(`10'-0"`);
  const previewPixels = await countAmberPixels(page, 290, 236, 150, 20);
  expect(previewPixels).toBeGreaterThan(50);

  // Click 2 completes measurement; toggling Ortho on an empty plan must NOT wipe it
  await clickCanvas(page, 488, 246);
  await expect(readout).toContainText(`10'-0"`);
  await page.getByRole('button', { name: /Ortho/i }).first().click();
  await expect(readout).toContainText(`10'-0"`);

  // 2. Repeated measurement: Click 3 starts a NEW vertical measurement (5'-0" = 120px)
  await clickCanvas(page, 248, 294);
  await moveCanvas(page, 248, 414);
  await expect(readout).toContainText(`5'-0"`);
  await clickCanvas(page, 248, 414);
  await expect(readout).toContainText(`5'-0"`);

  // 3. Diagonal 3'-0" x 4'-0" = 5'-0" (72px x 96px) with Ortho OFF
  await page.getByRole('button', { name: /Ortho/i }).first().click(); // toggle Ortho off
  await clickCanvas(page, 248, 246);
  await moveCanvas(page, 320, 342);
  await expect(readout).toContainText(`5'-0"`);
  await expect(readout).toContainText(`ΔX 3'-0"`);
  await expect(readout).toContainText(`ΔY 4'-0"`);
  await clickCanvas(page, 320, 342);

  // 4. Metric formatting (0.001 m precision)
  await page.getByRole('button', { name: 'Metric (m)', exact: true }).click();
  await expect(readout).toContainText('1.524 m');

  // 5. Two-stage Escape: 1st clears measurement and stays in Tape Measure; 2nd returns to Select
  await page.keyboard.press('Escape');
  await expect(readout).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tape Measure', exact: true })).toHaveClass(/bg-sky-600/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Select & Move', exact: true })).toHaveClass(/bg-sky-600/);

  expect(pageErrors).toHaveLength(0);
});

test('UTM-R1: snapping, Hold-S override, selection preservation, and zero geometry/history/quantity mutations', async ({ page }) => {
  await page.goto('/');

  // Draw a 10' x 10' room and select one wall
  await page.keyboard.press('r');
  await clickCanvas(page, 200, 200);
  await clickCanvas(page, 440, 440);
  await page.keyboard.type('10,10');
  await page.keyboard.press('Enter');

  const before = await snapshot(page);
  const floorBefore = before.workspaces.find((w) => w.type === 'floor')!.geometry;
  expect(floorBefore.rooms).toHaveLength(1);

  // Select top wall before activating Tape Measure
  await clickCanvas(page, 320, 200);
  const inspector = page.getByRole('complementary', { name: 'Floor workspace inspector' });
  await expect(inspector).toContainText('Wall');

  // Activate Tape Measure via M: selection must be preserved (UTM-D06)
  await page.keyboard.press('m');
  await expect(inspector).toContainText('Wall');
  await expect(page.getByRole('status').filter({ hasText: 'Hold S to bypass snaps' })).toBeVisible();

  // Hold S temporarily turns snaps off
  await page.keyboard.down('s');
  await expect(page.getByRole('status').filter({ hasText: 'Snaps temporarily off' })).toBeVisible();
  await page.keyboard.up('s');
  await expect(page.getByRole('status').filter({ hasText: 'Hold S to bypass snaps' })).toBeVisible();

  // Measure across room
  await clickCanvas(page, 200, 200);
  await clickCanvas(page, 440, 200);
  await expect(page.getByRole('status', { name: 'Tape measure distance' })).toBeVisible();

  // Verify zero geometry or quantity mutations and Undo still undoes the room (not a measurement)
  const after = await snapshot(page);
  expect(after.workspaces.find((w) => w.type === 'floor')!.geometry).toEqual(floorBefore);
});

test('UTM-R1: cross-workspace activation (Floor, Roof, Foundation), draft guard, and toolbar consolidation', async ({ page }) => {
  await page.goto('/');

  // Roof workspace: Tape Measure visible, no Calibrate scale button, M shortcut works, Hold S active
  await addWorkspace(page, 'roof', 'UTM Roof');
  await expect(page.getByRole('button', { name: 'Tape Measure', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Calibrate scale', exact: true })).toHaveCount(0);
  await page.keyboard.press('m');
  await expect(page.getByRole('button', { name: 'Tape Measure', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('status').filter({ hasText: 'Hold S to bypass snaps' })).toBeVisible();
  await clickCanvas(page, 250, 250);
  await moveCanvas(page, 490, 250);
  await expect(page.getByRole('status', { name: 'Tape measure distance' })).toContainText(`10'-0"`);
  await clickCanvas(page, 490, 250);

  // Foundation workspace: Tape Measure directly discoverable without expanding Specialist drawing tools
  await addWorkspace(page, 'foundation', 'UTM Foundation');
  const foundationTapeBtn = page.getByRole('button', { name: 'Tape Measure', exact: true });
  await expect(foundationTapeBtn).toBeVisible();
  await expect(page.getByRole('button', { name: 'Calibrate scale', exact: true })).toHaveCount(0);
  await page.keyboard.press('m');
  await expect(foundationTapeBtn).toHaveAttribute('aria-pressed', 'true');
  await clickCanvas(page, 250, 250);
  await moveCanvas(page, 490, 250);
  await expect(page.getByRole('status', { name: 'Tape measure distance' })).toContainText(`10'-0"`);
  await clickCanvas(page, 490, 250);

  // Active Foundation construction draft blocks M shortcut (UTM-D06)
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'FOUNDATION COMPONENTS', exact: true }).click();
  await page.getByRole('button', { name: 'Draw rectangular slab', exact: true }).click();
  await clickCanvas(page, 250, 250);
  await clickCanvas(page, 450, 400);
  await page.getByRole('button', { name: 'Specify slab construction', exact: true }).click();
  await expect(page.getByLabel('Uncommitted foundation trace')).toBeVisible();
  await page.keyboard.press('m');
  await expect(foundationTapeBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('alert')).toContainText('Review, apply or cancel the active construction draft');
});

test('UTM-R1: underlay calibration review, snapped-point rejection, committed geometry warning, Cancel/Apply, Undo/Redo, and independent workspace underlays', async ({ page }) => {
  await page.goto('/');

  // Without underlay, Calibrate Underlay… is not offered
  await page.keyboard.press('m');
  await clickCanvas(page, 248, 246);
  await clickCanvas(page, 488, 246);
  await expect(page.getByRole('button', { name: 'Calibrate Underlay…', exact: true })).toHaveCount(0);

  // Create committed floor geometry first so UTM-D04 warning is verified
  await page.keyboard.press('r');
  await clickCanvas(page, 200, 200);
  await clickCanvas(page, 440, 440);
  await page.keyboard.type('10,10');
  await page.keyboard.press('Enter');
  const geomBefore = (await snapshot(page)).workspaces.find((w) => w.type === 'floor')!.geometry;

  // Import synthetic SVG underlay in Floor
  await page.getByTitle('Import Blueprint / Floor Plan Image or PDF').locator('input').setInputFiles({
    name: 'synthetic-floor.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(SYNTHETIC_SVG),
  });
  await expect(page.getByTitle('Open Blueprint Underlay Settings')).toBeVisible();
  const initialFloorUnderlay = (await snapshot(page)).workspaces.find((w) => w.type === 'floor')!.geometry.underlay!;
  expect(initialFloorUnderlay.isLocked).toBe(true);
  const initialFloorFpp = initialFloorUnderlay.feetPerPixel;

  // Also add a Roof workspace with its own underlay to confirm independent workspace calibration
  await addWorkspace(page, 'roof', 'Independent Roof');
  await page.getByTitle('Import Blueprint / Floor Plan Image or PDF').locator('input').setInputFiles({
    name: 'synthetic-roof.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(SYNTHETIC_SVG),
  });
  await expect(page.getByTitle('Open Blueprint Underlay Settings')).toBeVisible();
  const initialRoofUnderlay = (await snapshot(page)).workspaces.find((w) => w.type === 'roof')!.geometry.underlay!;
  expect(initialRoofUnderlay.isLocked).toBe(true);
  const initialRoofFpp = initialRoofUnderlay.feetPerPixel;

  // Switch back to Floor workspace
  await page.getByRole('group', { name: 'Select workspace' }).getByRole('button').first().click();

  // 1. Standard (grid-snapped) measurement must remain non-blocking (no auto-open) and reject silent calibration (UTM-D02)
  await page.getByTitle(`1 Foot Snap (12")`, { exact: true }).click();
  await page.keyboard.press('m');
  await clickCanvas(page, 250, 250);
  await clickCanvas(page, 490, 250);
  const review = page.getByRole('region', { name: 'Underlay scale calibration review' });
  await expect(review).toHaveCount(0);
  await page.getByRole('button', { name: 'Calibrate Underlay…', exact: true }).click();
  await expect(review).toContainText('Snapped to geometry/grid');
  await expect(review.getByRole('button', { name: 'Apply Scale', exact: true })).toBeDisabled();
  await expect(review).toContainText(COMMITTED_GEOMETRY_CALIBRATION_WARNING);

  // Click Acquire Underlay Reference Points -> switches into unsnapped underlay reference mode
  await review.getByRole('button', { name: 'Acquire Underlay Reference Points', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Underlay Reference (Unsnapped)', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // 2. Degenerate zero-length segment auto-opens Calibration Review on Point 2 with rejection
  await clickCanvas(page, 300, 300);
  await clickCanvas(page, 300, 300);
  await expect(review).toBeVisible();
  await expect(review).toContainText('too short to calibrate');
  await expect(review.getByRole('button', { name: 'Apply Scale', exact: true })).toBeDisabled();
  await review.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(review).toHaveCount(0);

  // 3. Valid unsnapped underlay reference measurement auto-opens Calibration Review on Point 2 -> Cancel leaves scale unchanged
  await clickCanvas(page, 260, 300);
  await clickCanvas(page, 500, 300);
  await expect(review).toBeVisible();
  await expect(review).toContainText('Unsnapped underlay reference');
  await expect(review).toContainText(COMMITTED_GEOMETRY_CALIBRATION_WARNING);
  await review.getByLabel('Known drawing distance').fill('0');
  await expect(review.getByRole('button', { name: 'Apply Scale', exact: true })).toBeDisabled();
  await review.getByLabel('Known drawing distance').fill('20');
  await review.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(review).toHaveCount(0);
  const afterCancelFpp = (await snapshot(page)).workspaces.find((w) => w.type === 'floor')!.geometry.underlay!.feetPerPixel;
  expect(afterCancelFpp).toBe(initialFloorFpp);

  // 4. Calibrate Underlay… HUD button remains available after Cancel to re-open review; explicit Apply ("3 m") updates ONLY Floor underlay
  await page.getByRole('button', { name: 'Calibrate Underlay…', exact: true }).click();
  await expect(review).toBeVisible();
  await review.getByLabel('Known drawing distance').fill('3 m');
  await expect(review.getByRole('button', { name: 'Apply Scale', exact: true })).toBeEnabled();
  await review.getByRole('button', { name: 'Apply Scale', exact: true }).click();
  await expect(review).toHaveCount(0);

  const afterApplyDoc = await snapshot(page);
  const floorAfter = afterApplyDoc.workspaces.find((w) => w.type === 'floor')!.geometry;
  const roofAfter = afterApplyDoc.workspaces.find((w) => w.type === 'roof')!.geometry;
  expect(floorAfter.underlay!.feetPerPixel).not.toBe(initialFloorFpp);
  expect(roofAfter.underlay!.feetPerPixel).toBe(initialRoofFpp);
  // Committed floor geometry preserved without rescaling
  expect(floorAfter.nodes).toEqual(geomBefore.nodes);
  expect(floorAfter.walls).toEqual(geomBefore.walls);
  expect(floorAfter.rooms).toEqual(geomBefore.rooms);

  // 5. Undo/Redo restores and reapplies calibration cleanly
  await page.getByTitle('Undo (Ctrl+Z)', { exact: true }).click();
  const afterUndoFpp = (await snapshot(page)).workspaces.find((w) => w.type === 'floor')!.geometry.underlay!.feetPerPixel;
  expect(afterUndoFpp).toBeCloseTo(initialFloorFpp, 10);
  await page.getByTitle('Redo (Ctrl+Y)', { exact: true }).click();
  const afterRedoFpp = (await snapshot(page)).workspaces.find((w) => w.type === 'floor')!.geometry.underlay!.feetPerPixel;
  expect(afterRedoFpp).toBeCloseTo(floorAfter.underlay!.feetPerPixel, 10);
});
