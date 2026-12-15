import { test, expect } from '@playwright/test';
import { deflateSync } from 'node:zlib';

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function makeSyntheticPngBuffer(width = 320, height = 240): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 3 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 3;
      raw[idx] = 190;
      raw[idx + 1] = 205;
      raw[idx + 2] = 220;
    }
  }
  const idat = deflateSync(raw);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

test.describe('START-UX-R1 — Start Project Quick-Start Card, Starter Pruning & Header 3-Zone Layout', () => {
  test('shows non-blocking Quick-Start card on blank load, auto-dismisses on tool selection, and replaces Level 1 on Create Workspace', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('canvas');

    const card = page.getByTestId('start-project-card');
    await expect(card).toBeVisible();

    // Selecting a drafting tool auto-dismisses the card without blocking canvas interaction
    await page.getByRole('button', { name: 'Wall Pen (Continuous)', exact: true }).click();
    await expect(card).toHaveCount(0);

    // Clicking New Project resets and restores the Quick-Start card
    await page.getByTitle('Start New Project', { exact: true }).click();
    await expect(card).toBeVisible();

    // Create Workspace -> Foundation replaces untouched blank Level 1 in-place
    await card.getByTestId('start-card-create-workspace').click();
    await card.getByRole('button', { name: 'Foundation', exact: true }).click();
    await expect(card.getByLabel('Starting workspace name')).toHaveValue('Main Foundation');
    await card.getByRole('button', { name: 'Start Workspace', exact: true }).click();

    await expect(card).toHaveCount(0);
    const wsGroup = page.getByRole('group', { name: 'Select workspace' });
    await expect(wsGroup.getByRole('button', { name: /Foundation: Main Foundation/ })).toBeVisible();
    await expect(wsGroup.getByRole('button', { name: /Floor: Level 1/ })).toHaveCount(0);
  });

  test('importing a single site photo from the Quick-Start card opens ProjectDrawingImportModal, skips false Floor+Elevation authority, and prunes Level 1', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('canvas');

    const card = page.getByTestId('start-project-card');
    await expect(card).toBeVisible();

    await card.getByTestId('start-card-import').locator('input[type="file"]').setInputFiles({
      name: 'front-elevation.png',
      mimeType: 'image/png',
      buffer: makeSyntheticPngBuffer(),
    });

    const dialog = page.getByRole('dialog', { name: 'Project Drawing Import & Workspace Assignment' });
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Workspace type for Photo 1').selectOption('elevation');
    await dialog.getByRole('button', { name: /Review Assignments \(1\)/ }).click();

    // Untouched Level 1 will be pruned, so no Floor + Elevation authority setup should appear
    await expect(dialog.getByLabel('Exterior Envelope Authority setup')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Import 1 Sheet' }).click();
    await expect(dialog).toBeHidden({ timeout: 25000 });

    const wsGroup = page.getByRole('group', { name: 'Select workspace' });
    await expect(wsGroup.getByRole('button', { name: /Elevation: Front Elevation/ })).toBeVisible();
    await expect(wsGroup.getByRole('button', { name: /Floor: Level 1/ })).toHaveCount(0);
  });

  test('top HeaderBar aligns into 3 zones with updated terminology and zero horizontal overflow at 1280x720', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.waitForSelector('canvas');

    const header = page.locator('header').first();
    await expect(header).toBeVisible();

    // Updated terminology is visible while preserving protected title attribute
    const importLabel = header.getByLabel('Import Drawing / Photo');
    await expect(importLabel).toBeAttached();
    await expect(header.locator('[title="Import Blueprint / Floor Plan Image or PDF"]')).toBeVisible();

    // Spatial 3-zone order: New Project/Save (left) < Drafting/Takeoff Report (center) < Projects (right)
    const saveBox = await header.getByTitle('Quick Save (Ctrl+S)').boundingBox();
    const modeBox = await header.getByTestId('mode-switch-drafting').boundingBox();
    const projectsBox = await header.getByRole('button', { name: 'Projects', exact: true }).boundingBox();
    expect(saveBox).not.toBeNull();
    expect(modeBox).not.toBeNull();
    expect(projectsBox).not.toBeNull();
    expect(saveBox!.x + saveBox!.width).toBeLessThan(modeBox!.x);
    expect(modeBox!.x + modeBox!.width).toBeLessThan(projectsBox!.x);

    // No horizontal overflow in header at 1280px
    const overflow = await header.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('centers StartProjectCard over the canvas and restores it when cancelling Saved Projects or Drawing Import', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.waitForSelector('canvas');

    const card = page.getByTestId('start-project-card');
    await expect(card).toBeVisible();
    await expect(card).toContainText('Step 1');

    // Centered horizontally and vertically over the canvas
    const canvasBox = await page.locator('canvas').first().boundingBox();
    const cardBox = await card.boundingBox();
    expect(canvasBox).not.toBeNull();
    expect(cardBox).not.toBeNull();
    const canvasCenterX = canvasBox!.x + canvasBox!.width / 2;
    const canvasCenterY = canvasBox!.y + canvasBox!.height / 2;
    const cardCenterX = cardBox!.x + cardBox!.width / 2;
    const cardCenterY = cardBox!.y + cardBox!.height / 2;
    expect(Math.abs(cardCenterX - canvasCenterX)).toBeLessThanOrEqual(4);
    expect(Math.abs(cardCenterY - canvasCenterY)).toBeLessThanOrEqual(4);

    // Opening Open Saved Project hides StartProjectCard; closing without loading restores it
    await card.getByTestId('start-card-open-saved').click();
    const dirHeading = page.getByRole('heading', { name: /Project Directory Manager/ });
    await expect(dirHeading).toBeVisible();
    await expect(card).toHaveCount(0);
    await dirHeading.locator('xpath=ancestor::div[contains(@class,"border-b")]').locator('button').last().click();
    await expect(dirHeading).toHaveCount(0);
    await expect(card).toBeVisible();

    // Triggering Import Drawings / Photos hides StartProjectCard; cancelling import modal restores it
    await card.getByTestId('start-card-import').locator('input[type="file"]').setInputFiles({
      name: 'cancel-check.png',
      mimeType: 'image/png',
      buffer: makeSyntheticPngBuffer(),
    });
    const importDialog = page.getByRole('dialog', { name: 'Project Drawing Import & Workspace Assignment' });
    await expect(importDialog).toBeVisible();
    await expect(card).toHaveCount(0);
    await importDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(importDialog).toHaveCount(0);
    await expect(card).toBeVisible();
  });
});
