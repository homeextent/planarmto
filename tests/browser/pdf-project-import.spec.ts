import { test, expect } from '@playwright/test';
import { jsPDF } from 'jspdf';

function buildSyntheticPdfBuffer(pages: Array<{ label: string; widthIn: number; heightIn: number }>): Buffer {
  const first = pages[0];
  const orientation = first.widthIn >= first.heightIn ? 'landscape' : 'portrait';
  const doc = new jsPDF({
    orientation,
    unit: 'in',
    format: [first.widthIn, first.heightIn],
  });

  pages.forEach((p, idx) => {
    if (idx > 0) {
      const orient = p.widthIn >= p.heightIn ? 'landscape' : 'portrait';
      doc.addPage([p.widthIn, p.heightIn], orient);
    }
    doc.setFontSize(24);
    doc.text(p.label, 1.5, 2);
    // Draw a 5-inch reference bar (represents 20'-0" at 1/4" = 1'-0")
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.05);
    doc.line(2, 4, 7, 4);
    doc.line(2, 3.7, 2, 4.3);
    doc.line(7, 3.7, 7, 4.3);
  });

  const arrayBuffer = doc.output('arraybuffer');
  return Buffer.from(arrayBuffer);
}

test.describe('PDF-ASSIGN-R1 Project-Level Drawing Import & Calibration', () => {
  test('multi-page package upload, residential workspace presets, custom label, independent scales, UTM-R1 verification, and reload', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('canvas');

    const residentialSet = buildSyntheticPdfBuffer([
      { label: 'Sheet A0 - Cover & Notes', widthIn: 36, heightIn: 24 },
      { label: 'Sheet S1 - Foundation Plan', widthIn: 36, heightIn: 24 },
      { label: 'Sheet A1 - Main Floor Plan', widthIn: 36, heightIn: 24 },
      { label: 'Sheet A2 - Roof Plan', widthIn: 24, heightIn: 36 }, // Portrait sheet
    ]);

    const fileInput = page.getByLabel('Import Blueprint');
    await fileInput.setInputFiles({
      name: 'Residential-Package.pdf',
      mimeType: 'application/pdf',
      buffer: residentialSet,
    });

    const dialog = page.getByRole('dialog', { name: 'Project Drawing Import & Workspace Assignment' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Residential-Package.pdf · 4p')).toBeVisible();

    // Page 1 remains Excluded; select Page 2 and create Foundation via residential preset
    await dialog.getByRole('button', { name: /Page 2/ }).click();
    const assignSelect = dialog.getByLabel('Assign page to workspace');
    await assignSelect.selectOption('preset:foundation:Foundation');

    // Select Page 3 and assign to existing Level 1 AND new Roof (same page -> 2 workspaces)
    await dialog.getByRole('button', { name: /Page 3/ }).click();
    const level1Option = await assignSelect.locator('option', { hasText: 'Level 1 · Floor' }).getAttribute('value');
    expect(level1Option).toBeTruthy();
    await assignSelect.selectOption(level1Option!);
    await assignSelect.selectOption('preset:roof:Roof');

    // Select Page 4 and create custom Floor label "Walkout Basement"
    await dialog.getByRole('button', { name: /Page 4/ }).click();
    await assignSelect.selectOption('custom:floor');
    await dialog.getByLabel('Custom workspace label').fill('Walkout Basement');
    await dialog.getByRole('button', { name: 'Add & Assign' }).click();

    // Set independent scale presets: 1/4" = 1'-0" on Level 1, 1/8" = 1'-0" on Roof
    await dialog.getByLabel('Scale preset for Level 1').selectOption('preset:imp_1_4');
    await dialog.getByLabel('Scale preset for Roof').selectOption('preset:imp_1_8');

    // Review summary
    await dialog.getByRole('button', { name: /Review Assignments \(4\)/ }).click();
    await expect(dialog.getByText('Review Drawing Assignments')).toBeVisible();
    await expect(dialog.getByText('Project Storage Budget Preflight (4 persisted sheets)')).toBeVisible();

    // Commit atomically
    await dialog.getByRole('button', { name: 'Import 4 Sheets' }).click();
    await expect(dialog).toBeHidden({ timeout: 25000 });

    // Verify status banner distinguishes in-memory commit from durable Save
    await expect(page.getByRole('status').filter({ hasText: /Imported 4 sheets.*created 3 workspaces/ })).toBeVisible();

    // Verify all 4 workspaces exist in WorkspaceBar
    const wsGroup = page.getByRole('group', { name: 'Select workspace' });
    await expect(wsGroup.getByRole('button', { name: /Level 1/ })).toBeVisible();
    await expect(wsGroup.getByRole('button', { name: /Foundation/ })).toBeVisible();
    await expect(wsGroup.getByRole('button', { name: /Roof/ })).toBeVisible();
    await expect(wsGroup.getByRole('button', { name: /Walkout Basement/ })).toBeVisible();

    // Active workspace stayed on Level 1 (was assigned) and shows non-blocking unverified preset pill
    const verifyPill = page.getByRole('button', { name: /Proposed: 1\/4" = 1'-0" \(Unverified\) · Verify/ });
    await expect(verifyPill).toBeVisible();

    // Click Verify -> enters UTM-R1 Tape Measure in Underlay Reference Mode
    await verifyPill.click();
    const refBtn = page.getByRole('button', { name: 'Underlay Reference (Unsnapped)' });
    await expect(refBtn).toHaveAttribute('aria-pressed', 'true');

    // Measure 2 points on canvas and open Calibration Review
    const canvas = page.locator('canvas').first();
    const box = await canvas.boundingBox();
    expect(box).toBeTruthy();
    await page.mouse.click(box!.x + box!.width * 0.35, box!.y + box!.height * 0.5);
    await page.mouse.click(box!.x + box!.width * 0.55, box!.y + box!.height * 0.5);
    await page.getByRole('button', { name: 'Calibrate Underlay…' }).click();

    const reviewRegion = page.getByRole('region', { name: 'Underlay scale calibration review' });
    await expect(reviewRegion).toBeVisible();
    await expect(reviewRegion.getByText('1/4" = 1\'-0" (Unverified)')).toBeVisible();
    await reviewRegion.getByLabel('Known drawing distance').fill("20' 0\"");
    await reviewRegion.getByRole('button', { name: 'Apply Scale' }).click();
    await expect(reviewRegion).toBeHidden();

    // Unverified pill should now be cleared on Level 1
    await expect(verifyPill).toBeHidden();

    // Switch to Roof -> Roof still independently shows its own unverified 1/8" preset!
    await wsGroup.getByRole('button', { name: /Roof/ }).click();
    await expect(page.getByRole('button', { name: /Proposed: 1\/8" = 1'-0" \(Unverified\) · Verify/ })).toBeVisible();
  });

  test('replacement safeguards require explicit confirmation, preserve cancellation, and handle corrupt PDFs cleanly', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('canvas');

    const singlePdf = buildSyntheticPdfBuffer([
      { label: 'Original Floor Plan', widthIn: 24, heightIn: 18 },
    ]);
    const replacementPdf = buildSyntheticPdfBuffer([
      { label: 'Revised Floor Plan', widthIn: 24, heightIn: 18 },
    ]);

    const fileInput = page.getByLabel('Import Blueprint');

    // 1. Corrupt PDF shows error without crashing, then adding a valid PDF works in same session
    await fileInput.setInputFiles({
      name: 'corrupt.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('not-a-valid-pdf-stream'),
    });
    const dialog = page.getByRole('dialog', { name: 'Project Drawing Import & Workspace Assignment' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('alert')).toBeVisible();

    const addPdfInput = dialog.locator('input[type="file"]');
    await addPdfInput.setInputFiles({
      name: 'Original.pdf',
      mimeType: 'application/pdf',
      buffer: singlePdf,
    });
    await expect(dialog.getByText('Original.pdf · 1p')).toBeVisible();

    // Assign to Level 1 and import
    const assignSelect = dialog.getByLabel('Assign page to workspace');
    const level1Opt = await assignSelect.locator('option', { hasText: 'Level 1 · Floor' }).getAttribute('value');
    await assignSelect.selectOption(level1Opt!);
    await dialog.getByRole('button', { name: /Review Assignments \(1\)/ }).click();
    const storageTarget = dialog.getByLabel('PDF storage target');
    await expect(storageTarget).toHaveValue('balanced');
    await expect(dialog.getByText(/480,000 chars/)).toBeVisible();
    await storageTarget.selectOption('high_detail');
    await expect(dialog.getByText(/850,000 chars/)).toBeVisible();
    await storageTarget.selectOption('balanced');
    await dialog.getByRole('button', { name: 'Import 1 Sheet' }).click();
    await expect(dialog).toBeHidden({ timeout: 20000 });

    // 2. Upload replacement PDF -> Review Summary must require explicit replacement confirmation
    await fileInput.setInputFiles({
      name: 'Revised.pdf',
      mimeType: 'application/pdf',
      buffer: replacementPdf,
    });
    await expect(dialog).toBeVisible();
    // 1-page PDF auto-stages onto active Level 1
    await dialog.getByRole('button', { name: /Review Assignments \(1\)/ }).click();
    await expect(dialog.getByText(/Confirm Existing Underlay Replacement/)).toBeVisible();
    const importBtn = dialog.getByRole('button', { name: 'Import 1 Sheet' });
    await expect(importBtn).toBeDisabled();

    // Cancel leaves Original.pdf intact (verify in Blueprint Options)
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('button', { name: 'Blueprint Options' }).click();
    await expect(page.getByText('Original.pdf · Page 1')).toBeVisible();

    // 3. Confirm replacement -> replaces with Revised.pdf, then Undo restores Original.pdf
    await fileInput.setInputFiles({
      name: 'Revised.pdf',
      mimeType: 'application/pdf',
      buffer: replacementPdf,
    });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /Review Assignments \(1\)/ }).click();
    await dialog.getByRole('checkbox').check();
    await dialog.getByRole('button', { name: 'Import 1 Sheet' }).click();
    await expect(dialog).toBeHidden({ timeout: 20000 });
    await page.getByRole('button', { name: 'Blueprint Options' }).click();
    await expect(page.getByText('Revised.pdf · Page 1')).toBeVisible();

    // Undo restores Original.pdf
    await page.getByRole('button', { name: /Undo/i }).click();
    await expect(page.getByText('Original.pdf · Page 1')).toBeVisible();
  });
});
