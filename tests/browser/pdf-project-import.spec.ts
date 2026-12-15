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

    const fileInput = page.getByLabel('Import Drawing / Photo');
    await fileInput.setInputFiles({
      name: 'Residential-Package.pdf',
      mimeType: 'application/pdf',
      buffer: residentialSet,
    });

    const dialog = page.getByRole('dialog', { name: 'Project Drawing Import & Workspace Assignment' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Residential-Package.pdf · 4p')).toBeVisible();

    // Page 1 remains Skip page (unassigned; Workspace name dropdown hidden); verify lightbox preview works
    await expect(dialog.getByLabel('Workspace type for Page 1')).toHaveValue('skip');
    await expect(dialog.getByLabel('Workspace name for Page 1')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Preview Page 1 full size' }).click();
    const lightbox = page.getByRole('dialog', { name: 'Full-size preview of Page 1' });
    await expect(lightbox).toBeVisible();
    await lightbox.getByRole('button', { name: 'Close Preview' }).click();
    await expect(lightbox).toBeHidden();

    // Page 2: select Foundation -> smart auto-defaults to "Foundation" preset in 1 click
    await dialog.getByLabel('Workspace type for Page 2').selectOption('foundation');
    await expect(dialog.getByLabel('Workspace name for Page 2').locator('option:checked')).toContainText('Foundation');

    // Page 3: select Floor -> smart auto-defaults to existing "Level 1", then add Roof as a 2nd workspace
    await dialog.getByLabel('Workspace type for Page 3').selectOption('floor');
    const page3NameSelect = dialog.getByLabel('Workspace name for Page 3');
    await expect(page3NameSelect.locator('option:checked')).toContainText('Level 1');
    const level1Value = await page3NameSelect.inputValue();

    // Assign Page 3 to a second workspace (Roof -> smart auto-defaults to "Roof")
    await dialog.getByTestId('import-page-row-3').getByRole('button', { name: '+ Assign to another workspace' }).click();
    await dialog.getByLabel('Add workspace type for Page 3').selectOption('roof');
    await expect(dialog.getByLabel('Workspace name for Page 3 (2)').locator('option:checked')).toContainText('Roof');

    // Page 4: select Floor -> smart auto-defaults to "Main Floor" (Level 1 is already assigned & disabled)
    await dialog.getByLabel('Workspace type for Page 4').selectOption('floor');
    const page4NameSelect = dialog.getByLabel('Workspace name for Page 4');
    await expect(page4NameSelect.locator('option:checked')).toContainText('Main Floor');
    await expect(page4NameSelect.locator(`option[value="${level1Value}"]`)).toBeDisabled();
    // Switch Page 4 to "+ Custom name…" and name it "Walkout Basement" (no redundant type selector)
    await page4NameSelect.selectOption('custom');
    await dialog.getByLabel('Custom workspace label').fill('Walkout Basement');
    await dialog.getByRole('button', { name: 'Add & Assign' }).click();
    await expect(page4NameSelect.locator('option:checked')).toContainText('Walkout Basement');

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

    const fileInput = page.getByLabel('Import Drawing / Photo');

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

    // Assign to Floor (smart auto-defaults to existing Level 1) and import
    await dialog.getByLabel('Workspace type for Page 1').selectOption('floor');
    await expect(dialog.getByLabel('Workspace name for Page 1').locator('option:checked')).toContainText('Level 1');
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
    await page.getByRole('button', { name: 'Underlay Options' }).click();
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
    await page.getByRole('button', { name: 'Underlay Options' }).click();
    await expect(page.getByText('Revised.pdf · Page 1')).toBeVisible();

    // Undo restores Original.pdf
    await page.getByRole('button', { name: /Undo/i }).click();
    await expect(page.getByText('Original.pdf · Page 1')).toBeVisible();
  });
});
