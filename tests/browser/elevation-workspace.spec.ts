import { test, expect } from '@playwright/test';
import { jsPDF } from 'jspdf';

function buildSyntheticElevationPdf(
  pages: Array<{ label: string; widthIn: number; heightIn: number }>
): Buffer {
  const first = pages[0];
  const doc = new jsPDF({
    orientation: first.widthIn >= first.heightIn ? 'landscape' : 'portrait',
    unit: 'in',
    format: [first.widthIn, first.heightIn],
  });

  pages.forEach((p, idx) => {
    if (idx > 0) {
      doc.addPage([p.widthIn, p.heightIn], p.widthIn >= p.heightIn ? 'landscape' : 'portrait');
    }
    doc.setFontSize(22);
    doc.text(p.label, 1.5, 2);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.05);
    doc.line(2, 4, 7, 4);
  });

  return Buffer.from(doc.output('arraybuffer'));
}

test.describe('ELEV-R1-A Typed Exterior Elevation Workspace & PDF Assignment', () => {
  test('EA-V01 / EA-V07 / EA-V08: create Elevation workspace, verify Floor-aligned UI & strict tool/shortcut isolation', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('canvas');

    // Create Elevation workspace via WorkspaceBar
    await page.getByRole('button', { name: '+ Add workspace' }).click();
    await page.getByLabel('Workspace type').selectOption('elevation');
    await page.getByLabel('New workspace name').fill('Elevation Page 1');
    await page.getByRole('button', { name: 'Create' }).click();

    // Verify workspace button & Floor-aligned Elevation toolbar / inspector
    const wsGroup = page.getByRole('group', { name: 'Select workspace' });
    await expect(wsGroup.getByRole('button', { name: /Elevation Page 1 · Elevation/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    const toolbar = page.getByRole('complementary', { name: 'Elevation tool palette' });
    await expect(toolbar).toBeVisible();
    await expect(toolbar.getByRole('button', { name: 'Select & Pan' })).toBeVisible();
    await expect(toolbar.getByRole('button', { name: 'Tape Measure' })).toBeVisible();
    await expect(toolbar.getByRole('button', { name: 'Text Label / Note' })).toBeVisible();
    await expect(toolbar.getByRole('button', { name: /Wall Pen/i })).toHaveCount(0);

    // Floor layer visibility HUD must NOT appear in Elevation workspace
    await expect(page.getByRole('group', { name: 'Floor layer visibility' })).toHaveCount(0);

    // Floor-aligned docked Elevation inspector with 3 tabs
    const inspector = page.getByRole('complementary', { name: 'Elevation workspace inspector' });
    await expect(inspector).toBeVisible();
    await expect(inspector.getByRole('tab', { name: 'Construction' })).toHaveAttribute('aria-selected', 'true');
    await inspector.getByRole('tab', { name: 'Geometry' }).click();
    await expect(inspector.getByText('Vertical Elevation (2D)')).toBeVisible();
    await inspector.getByRole('tab', { name: 'Quantities' }).click();
    await expect(inspector.getByText(/No measured exterior quantities/i)).toBeVisible();

    // Press Floor drafting hotkeys (W, R, P) and verify tool stays on Select & Pan
    await page.keyboard.press('w');
    await page.keyboard.press('r');
    await page.keyboard.press('p');
    await expect(toolbar.getByRole('button', { name: 'Select & Pan' })).toHaveAttribute('aria-pressed', 'true');

    // Press shared M hotkey -> activates Tape Measure; V -> back to Select & Pan
    await page.keyboard.press('m');
    await expect(toolbar.getByRole('button', { name: 'Tape Measure' })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('v');
    await expect(toolbar.getByRole('button', { name: 'Select & Pan' })).toHaveAttribute('aria-pressed', 'true');

    // Switching back to Level 1 restores Floor workspace cleanly
    await wsGroup.getByRole('button', { name: /Level 1 · Floor/ }).click();
    await expect(page.getByRole('complementary', { name: 'Floor workspace inspector' })).toBeVisible();
  });

  test('EA-V02 / EA-V03 / EA-V05 / EA-C03: multi-page PDF assignment to Elevation workspaces, independent scales & UTM-R1 trigger', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('canvas');

    const elevPdf = buildSyntheticElevationPdf([
      { label: 'Sheet A04 - North & West Elevations', widthIn: 36, heightIn: 24 },
      { label: 'Sheet A05 - South & East Elevations', widthIn: 36, heightIn: 24 },
    ]);

    await page.getByLabel('Import Blueprint').setInputFiles({
      name: 'Elevation-Set.pdf',
      mimeType: 'application/pdf',
      buffer: elevPdf,
    });

    const dialog = page.getByRole('dialog', { name: 'Project Drawing Import & Workspace Assignment' });
    await expect(dialog).toBeVisible();

    // Assign Page 1 to generic Elevation preset AND a second custom Elevation workspace (mixed-scale workflow)
    const assignSelect = dialog.getByLabel('Assign page to workspace');
    await assignSelect.selectOption('preset:elevation:Exterior Elevations');
    await assignSelect.selectOption('custom:elevation');
    await dialog.getByLabel('Custom workspace label').fill('Garage Elevations');
    await dialog.getByRole('button', { name: 'Add & Assign' }).click();

    // Independent architectural scales on the two Elevation workspaces
    await dialog.getByLabel('Scale preset for Exterior Elevations').selectOption('preset:imp_1_4');
    await dialog.getByLabel('Scale preset for Garage Elevations').selectOption('preset:imp_1_8');

    await dialog.getByRole('button', { name: /Review Assignments \(2\)/ }).click();
    await dialog.getByRole('button', { name: 'Import 2 Sheets' }).click();
    await expect(dialog).toBeHidden({ timeout: 25000 });

    // Both Elevation workspaces exist and show independent proposed scale calibration status
    const wsGroup = page.getByRole('group', { name: 'Select workspace' });
    await expect(wsGroup.getByRole('button', { name: /Exterior Elevations · Elevation/ })).toBeVisible();
    await expect(wsGroup.getByRole('button', { name: /Garage Elevations · Elevation/ })).toBeVisible();

    await wsGroup.getByRole('button', { name: /Exterior Elevations · Elevation/ }).click();
    const inspector = page.getByRole('complementary', { name: 'Elevation workspace inspector' });
    await expect(inspector.getByText('Proposed: 1/4" = 1\'-0" (Unverified)', { exact: true })).toBeVisible();

    // Clicking Verify Scale activates Tape Measure (UTM-R1)
    await inspector.getByRole('button', { name: 'Verify Scale' }).click();
    const toolbar = page.getByRole('complementary', { name: 'Elevation tool palette' });
    await expect(toolbar.getByRole('button', { name: 'Tape Measure' })).toHaveAttribute('aria-pressed', 'true');

    // Switch to second Elevation workspace and confirm independent 1/8" scale
    await wsGroup.getByRole('button', { name: /Garage Elevations · Elevation/ }).click();
    await expect(inspector.getByText('Proposed: 1/8" = 1\'-0" (Unverified)', { exact: true })).toBeVisible();
  });
});
