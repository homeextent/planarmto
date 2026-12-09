import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { ProjectDocument } from '../../src/engine/projectDocument';

// Minimal valid 200x200 PNG? Even simpler: 1x1 valid PNG (stretched/visible at worldX/Y via feetPerPixel)
// Using a small valid 100x100 PNG or 1x1 PNG with Zoom to Fit so it covers the center of the canvas.
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';

async function projectSnapshot(page: Page): Promise<ProjectDocument> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTitle('Save Project JSON', { exact: true }).click(),
  ]);
  const path = await download.path();
  if (!path) throw new Error('Expected downloaded JSON snapshot');
  return JSON.parse(await readFile(path, 'utf8')) as ProjectDocument;
}

async function dragOnCanvas(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number }
) {
  const box = await page.locator('canvas').first().boundingBox();
  if (!box) throw new Error('Expected canvas bounding box');
  await page.mouse.move(box.x + from.x, box.y + from.y);
  await page.mouse.down();
  await page.mouse.move(box.x + to.x, box.y + to.y, { steps: 6 });
  await page.mouse.up();
}

async function addWorkspace(page: Page, type: 'elevation' | 'roof' | 'foundation', name: string) {
  await page.getByRole('button', { name: '+ Add workspace', exact: true }).click();
  await page.getByLabel('Workspace type').selectOption(type);
  await page.getByLabel('New workspace name').fill(name);
  await page.getByRole('button', { name: 'Create', exact: true }).click();
}

async function verifyRotatedMultilineNoteOverGeometry(
  page: Page,
  workspaceType: 'floor' | 'elevation' | 'roof' | 'foundation'
) {
  const canvas = page.locator('canvas').first();

  // Draw Layer 2 domain geometry underneath (220..580, 180..440)
  if (workspaceType === 'floor') {
    await page.getByRole('button', { name: '4-Wall Room Box', exact: true }).click();
    await canvas.click({ position: { x: 220, y: 180 } });
    await canvas.click({ position: { x: 580, y: 440 } });
  } else if (workspaceType === 'elevation') {
    await page.getByRole('button', { name: 'Trace Surface (Rect)', exact: true }).click();
    await canvas.click({ position: { x: 220, y: 180 } });
    await canvas.click({ position: { x: 580, y: 440 } });
  } else if (workspaceType === 'roof') {
    await page.getByRole('button', { name: 'Rectangular roof plane', exact: true }).click();
    await canvas.click({ position: { x: 220, y: 180 } });
    await canvas.click({ position: { x: 580, y: 440 } });
  } else {
    await page.getByText('Specialist drawing tools', { exact: true }).click();
    await page.getByRole('button', { name: 'Slab', exact: true }).click();
    await canvas.click({ position: { x: 220, y: 180 } });
    await canvas.click({ position: { x: 580, y: 440 } });
  }

  // Activate Text Label / Note via universal [T] shortcut
  await page.keyboard.press('t');
  await expect(page.getByRole('button', { name: 'Text Label / Note', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // Place note directly on top of the Layer 2 geometry
  await canvas.click({ position: { x: 300, y: 240 } });
  const dialog = page.getByRole('dialog', { name: 'Text annotation properties' });
  await expect(dialog).toBeVisible();

  // Enter long multiline wrapped text and rotate 45 degrees
  await dialog
    .getByLabel('Note Text', { exact: true })
    .fill('Long framing callout note that wraps nicely across multiple lines inside the pill\nSecond paragraph line\nThird paragraph line');
  await dialog.getByRole('button', { name: 'Rotate text 45 degrees', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Rotate text 45 degrees', exact: true })).toContainText('45°');

  // Close popover & switch to Select & Move via universal [V] shortcut
  await dialog.getByRole('button', { name: 'Close text annotation properties', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.keyboard.press('v');
  await expect(page.getByRole('button', { name: 'Select & Move', exact: true })).toHaveAttribute('aria-pressed', 'true');

  const beforeMove = (await projectSnapshot(page)).workspaces.find((w) => w.type === workspaceType)!.geometry.annotations![0];

  // Click the middle/lower body of the rotated 45-degree wrapped pill (~50px away from anchor,
  // directly over Layer 2 workspace geometry) — Layer 1 must win over Layer 2.
  const hitPt = { x: 325, y: 290 };
  await canvas.click({ position: hitPt });
  await expect(dialog).toBeVisible();

  // Drag the rotated pill and confirm single-step Undo/Redo
  await dragOnCanvas(page, hitPt, { x: 425, y: 350 });
  const afterMove = (await projectSnapshot(page)).workspaces.find((w) => w.type === workspaceType)!.geometry.annotations![0];
  expect(Math.hypot(afterMove.x - beforeMove.x, afterMove.y - beforeMove.y)).toBeGreaterThan(2);

  await page.getByTitle('Undo (Ctrl+Z)', { exact: true }).click();
  const afterUndo = (await projectSnapshot(page)).workspaces.find((w) => w.type === workspaceType)!.geometry.annotations![0];
  expect(afterUndo.x).toBeCloseTo(beforeMove.x, 4);
  expect(afterUndo.y).toBeCloseTo(beforeMove.y, 4);

  await page.getByTitle('Redo (Ctrl+Y)', { exact: true }).click();
  const afterRedo = (await projectSnapshot(page)).workspaces.find((w) => w.type === workspaceType)!.geometry.annotations![0];
  expect(afterRedo.x).toBeCloseTo(afterMove.x, 4);
  expect(afterRedo.y).toBeCloseTo(afterMove.y, 4);
}

test('UWS-SEL-01: Layer 1 rotated multiline annotation hit-testing, drag, Undo/Redo & V/T shortcuts across all 4 workspaces', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');

  await verifyRotatedMultilineNoteOverGeometry(page, 'floor');

  await addWorkspace(page, 'elevation', 'Front Elevation');
  await verifyRotatedMultilineNoteOverGeometry(page, 'elevation');

  await addWorkspace(page, 'roof', 'Main Roof');
  await verifyRotatedMultilineNoteOverGeometry(page, 'roof');

  await addWorkspace(page, 'foundation', 'Main Foundation');
  await verifyRotatedMultilineNoteOverGeometry(page, 'foundation');

  expect(errors).toEqual([]);
});

test('UWS-SEL-01: Layer 3 unlocked Blueprint Underlay drag works on Roof and Foundation with Undo/Redo', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');

  for (const [type, name] of [
    ['roof', 'Underlay Roof'],
    ['foundation', 'Underlay Foundation'],
  ] as const) {
    await addWorkspace(page, type, name);
    await page.getByTitle('Import Blueprint / Floor Plan Image or PDF').locator('input').setInputFiles({
      name: `${type}-plan.png`,
      mimeType: 'image/png',
      buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
    });
    await expect(page.getByTitle('Open Blueprint Underlay Settings')).toBeVisible();
    await page.getByTitle('Zoom to Fit', { exact: true }).click();

    // Unlock underlay (newly imported blueprints default to locked per UWS-PRJ-11)
    await page.getByTitle('Open Blueprint Underlay Settings').click();
    await page.getByRole('button', { name: 'Locked', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Unlocked', exact: true })).toBeVisible();

    const before = (await projectSnapshot(page)).workspaces.find((w) => w.type === type)!.geometry.underlay!;
    const box = await page.locator('canvas').first().boundingBox();
    if (!box) throw new Error('Expected canvas bounding box');
    const center = { x: Math.round(box.width / 2), y: Math.round(box.height / 2) };

    await page.keyboard.press('v');
    await dragOnCanvas(page, center, { x: center.x + 80, y: center.y + 50 });

    const after = (await projectSnapshot(page)).workspaces.find((w) => w.type === type)!.geometry.underlay!;
    expect(Math.hypot(after.worldX - before.worldX, after.worldY - before.worldY)).toBeGreaterThan(0.05);

    await page.getByTitle('Undo (Ctrl+Z)', { exact: true }).click();
    const undone = (await projectSnapshot(page)).workspaces.find((w) => w.type === type)!.geometry.underlay!;
    expect(undone.worldX).toBeCloseTo(before.worldX, 4);
    expect(undone.worldY).toBeCloseTo(before.worldY, 4);
  }

  expect(errors).toEqual([]);
});

test('UWS-SEL-01: Foundation draftBlocksDrawing blocks [T] shortcut while keeping [V] and annotation select/move available', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await addWorkspace(page, 'foundation', 'Draft Guard Foundation');
  const canvas = page.locator('canvas').first();

  // Place a note before starting a construction draft
  await page.keyboard.press('t');
  await canvas.click({ position: { x: 260, y: 220 } });
  const dialog = page.getByRole('dialog', { name: 'Text annotation properties' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Close text annotation properties', exact: true }).click();

  // Start a standard slab draft so draftBlocksDrawing becomes active
  await page.getByRole('button', { name: 'FOUNDATION COMPONENTS', exact: true }).click();
  await page.getByRole('button', { name: 'Draw rectangular slab', exact: true }).click();
  await canvas.click({ position: { x: 350, y: 300 } });
  await canvas.click({ position: { x: 520, y: 420 } });
  await page.getByRole('button', { name: 'Specify slab construction', exact: true }).click();
  await expect(page.getByLabel('Uncommitted foundation trace')).toBeVisible();

  // [T] must be blocked during active construction draft
  await page.keyboard.press('t');
  await expect(page.getByRole('button', { name: 'Text Label / Note', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('alert')).toContainText('Review, apply or cancel the active construction draft');

  // [V] and Layer 1 annotation select/move must remain available
  await page.keyboard.press('v');
  await expect(page.getByRole('button', { name: 'Select & Move', exact: true })).toHaveAttribute('aria-pressed', 'true');

  const before = (await projectSnapshot(page)).workspaces.find((w) => w.type === 'foundation')!.geometry.annotations![0];
  await dragOnCanvas(page, { x: 280, y: 220 }, { x: 360, y: 260 });
  await expect(dialog).toBeVisible();

  const after = (await projectSnapshot(page)).workspaces.find((w) => w.type === 'foundation')!.geometry.annotations![0];
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(1);

  expect(errors).toEqual([]);
});
