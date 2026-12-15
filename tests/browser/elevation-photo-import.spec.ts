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

/** Generates a genuine, valid 400x300 RGB PNG buffer with a rectangular facade pattern. */
function makeSyntheticPngBuffer(width = 400, height = 300): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 3 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 3;
      const inDoor = x >= 100 && x < 300 && y >= 100 && y < 240;
      raw[idx] = inDoor ? 220 : 180;
      raw[idx + 1] = inDoor ? 225 : 200;
      raw[idx + 2] = inDoor ? 235 : 220;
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

test.describe('ELEV-PHOTO-R1-B Exterior Elevation Site Photo Import & Rectification', () => {
  test('active-Elevation single-photo 4-point deskew, UTM-R1 verify, Inspector & C.2 provenance disclosure', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('canvas');

    // Create and switch to an Exterior Elevation workspace
    await page.getByRole('button', { name: '+ Add workspace' }).click();
    await page.getByLabel('Workspace type').selectOption('elevation');
    await page.getByLabel('New workspace name').fill('Front Elevation');
    await page.getByRole('button', { name: 'Create' }).click();

    // Upload a single site photo into the active Elevation workspace -> opens Perspective Rectification modal
    await page.getByLabel('Import Drawing / Photo').setInputFiles({
      name: 'front-facade.png',
      mimeType: 'image/png',
      buffer: makeSyntheticPngBuffer(),
    });

    const rectifyDialog = page.getByRole('dialog', {
      name: 'Perspective Rectification & Photo Calibration',
    });
    await expect(rectifyDialog).toBeVisible();
    await expect(rectifyDialog.getByLabel('Corner pin TL')).toBeVisible();
    await expect(rectifyDialog.getByLabel('Corner pin BR')).toBeVisible();

    // Exercise custom inch reference dimensions (28" x 50" window) + live parsed readout
    await rectifyDialog.getByLabel('Reference dimension unit').selectOption('in');
    await rectifyDialog.getByLabel('Reference rectangle width').fill('28');
    await rectifyDialog.getByLabel('Reference rectangle height').fill('50');
    await expect(rectifyDialog.getByTestId('reference-dimension-readout')).toContainText("2'-4\" × 4'-2\"");

    // Exercise stage zoom toggle (1x -> 2x -> Reset view)
    const zoom2x = rectifyDialog.getByRole('button', { name: '2×' });
    await zoom2x.click();
    await expect(zoom2x).toHaveAttribute('aria-pressed', 'true');
    await rectifyDialog.getByRole('button', { name: 'Reset view' }).click();
    await expect(rectifyDialog.getByRole('button', { name: '1×' })).toHaveAttribute('aria-pressed', 'true');

    // Switch to Live Rectified Preview & toggle Crop to Facade, then Apply
    await rectifyDialog.getByRole('button', { name: 'Preview Rectified' }).click();
    await expect(rectifyDialog.getByAltText('Rectified elevation preview')).toBeVisible();
    await rectifyDialog.getByLabel(/Crop to Facade/).check();
    await rectifyDialog.getByRole('button', { name: 'Apply Rectified Photo' }).click();
    await expect(rectifyDialog).toBeHidden();

    // Elevation Inspector shows Site Photo Underlay provenance & Proposed (Unverified) scale
    const inspector = page.getByRole('complementary', { name: 'Elevation workspace inspector' });
    const provenance = inspector.getByTestId('elevation-photo-provenance');
    await expect(provenance).toBeVisible();
    await expect(provenance.getByText('Site Photo Underlay')).toBeVisible();
    await expect(provenance.getByText('Rectified', { exact: true })).toBeVisible();
    await expect(provenance.getByText('front-facade.png')).toBeVisible();

    // Verify Scale via UTM-R1 Tape Measure -> promotes from preset_unverified to Verified
    await inspector.getByRole('button', { name: 'Verify Scale' }).click();
    const canvas = page.locator('canvas').first();
    const box = await canvas.boundingBox();
    expect(box).toBeTruthy();
    await page.mouse.click(box!.x + box!.width * 0.35, box!.y + box!.height * 0.5);
    await page.mouse.click(box!.x + box!.width * 0.55, box!.y + box!.height * 0.5);

    const reviewRegion = page.getByRole('region', { name: 'Underlay scale calibration review' });
    await expect(reviewRegion).toBeVisible();
    await reviewRegion.getByLabel('Known drawing distance').fill("16' 0\"");
    await reviewRegion.getByRole('button', { name: 'Apply Scale' }).click();
    await expect(reviewRegion).toBeHidden();
    await expect(inspector.getByText('Verified (Tape Measure)')).toBeVisible();

    // Trace a quick cladding surface and verify C.2 Takeoff Report shows Site Photo Underlay Provenance
    const elevToolbar = page.getByRole('complementary', { name: 'Elevation tool palette' });
    await elevToolbar.getByRole('button', { name: 'Trace Surface (Rect)' }).click();
    await page.mouse.click(box!.x + 140, box!.y + 140);
    await page.mouse.click(box!.x + 320, box!.y + 260);

    await page.getByRole('button', { name: /Takeoff Report/i }).click();
    const disclosure = page.getByTestId('takeoff-photo-provenance-disclosure');
    await expect(disclosure).toBeVisible();
    await expect(disclosure).toContainText('Front Elevation');
  });

  test('active-Elevation Skip Deskew flat bypass and actionable HEIC rejection', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('canvas');

    // Create Elevation workspace
    await page.getByRole('button', { name: '+ Add workspace' }).click();
    await page.getByLabel('Workspace type').selectOption('elevation');
    await page.getByLabel('New workspace name').fill('Rear Elevation');
    await page.getByRole('button', { name: 'Create' }).click();

    // 1. Selecting an iPhone HEIC photo surfaces actionable guidance without crashing
    await page.getByLabel('Import Drawing / Photo').setInputFiles({
      name: 'IMG_4021.HEIC',
      mimeType: 'image/heic',
      buffer: Buffer.from('fake-heic-payload'),
    });
    await expect(page.getByRole('alert')).toContainText(/HEIC\/HEIF/i);

    // 2. Upload valid PNG and toggle Skip Deskew -> lands as Flat / Uncalibrated
    await page.getByLabel('Import Drawing / Photo').setInputFiles({
      name: 'rear-flat.png',
      mimeType: 'image/png',
      buffer: makeSyntheticPngBuffer(),
    });
    const rectifyDialog = page.getByRole('dialog', {
      name: 'Perspective Rectification & Photo Calibration',
    });
    await expect(rectifyDialog).toBeVisible();
    await rectifyDialog.getByLabel(/Skip Deskew/).check();
    await rectifyDialog.getByRole('button', { name: 'Confirm Flat Photo' }).click();
    await expect(rectifyDialog).toBeHidden();

    const inspector = page.getByRole('complementary', { name: 'Elevation workspace inspector' });
    const provenance = inspector.getByTestId('elevation-photo-provenance');
    await expect(provenance).toBeVisible();
    await expect(provenance.getByText('Flat', { exact: true })).toBeVisible();
    await expect(inspector.getByText('Uncalibrated', { exact: true })).toBeVisible();
  });

  test('multi-photo batch import restricts targets to Elevation workspaces, smart-defaults directional presets, and commits atomically', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('canvas');

    // Upload 2 site photos at once -> opens unified vertical-row ProjectDrawingImportModal
    await page.getByLabel('Import Drawing / Photo').setInputFiles([
      { name: 'front.png', mimeType: 'image/png', buffer: makeSyntheticPngBuffer() },
      { name: 'rear.png', mimeType: 'image/png', buffer: makeSyntheticPngBuffer() },
    ]);

    const dialog = page.getByRole('dialog', { name: 'Project Drawing Import & Workspace Assignment' });
    await expect(dialog).toBeVisible();

    // Verify Workspace type for Photo 1 ONLY offers Skip photo & Elevation (no Floor/Roof/Foundation/Site)
    const photo1Type = dialog.getByLabel('Workspace type for Photo 1');
    await expect(photo1Type).toBeVisible();
    const photo1Options = await photo1Type.locator('option').allTextContents();
    expect(photo1Options).toEqual(['Skip photo', 'Elevation']);

    // Assign Photo 1 -> smart auto-defaults to Front Elevation
    await photo1Type.selectOption('elevation');
    await expect(dialog.getByLabel('Workspace name for Photo 1').locator('option:checked')).toContainText('Front Elevation');

    // Open inline Deskew / Crop… modal on Photo 1 and apply rectification
    await dialog.getByTestId('import-photo-row-1').getByRole('button', { name: 'Deskew / Crop…' }).click();
    const rectifyDialog = page.getByRole('dialog', {
      name: 'Perspective Rectification & Photo Calibration',
    });
    await expect(rectifyDialog).toBeVisible();
    await rectifyDialog.getByRole('button', { name: 'Apply Rectified Photo' }).click();
    await expect(rectifyDialog).toBeHidden();
    await expect(dialog.getByTestId('import-photo-row-1').getByText('Rectified · Proposed Scale')).toBeVisible();

    // Assign Photo 2 -> smart auto-defaults to Rear Elevation (leave Flat)
    await dialog.getByLabel('Workspace type for Photo 2').selectOption('elevation');
    await expect(dialog.getByLabel('Workspace name for Photo 2').locator('option:checked')).toContainText('Rear Elevation');

    // Review Assignments (2) shows both photos; untouched blank Floor: Level 1 will be pruned so no false Floor+Elevation authority conflict appears
    await dialog.getByRole('button', { name: /Review Assignments \(2\)/ }).click();
    await expect(dialog.getByLabel('Exterior Envelope Authority setup')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Import 2 Sheets' }).click();
    await expect(dialog).toBeHidden({ timeout: 25000 });

    // Both directional Elevation workspaces exist in WorkspaceBar and untouched Floor: Level 1 was pruned
    const wsGroup = page.getByRole('group', { name: 'Select workspace' });
    await expect(wsGroup.getByRole('button', { name: /Elevation: Front Elevation/ })).toBeVisible();
    await expect(wsGroup.getByRole('button', { name: /Elevation: Rear Elevation/ })).toBeVisible();
    await expect(wsGroup.getByRole('button', { name: /Floor: Level 1/ })).toHaveCount(0);
  });
});
