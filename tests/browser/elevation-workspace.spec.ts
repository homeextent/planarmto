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
    await expect(wsGroup.getByRole('button', { name: /Elevation: Elevation Page 1/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    const toolbar = page.getByRole('complementary', { name: 'Elevation tool palette' });
    await expect(toolbar).toBeVisible();
    await expect(toolbar.getByRole('button', { name: 'DRAFTING & GEOMETRY' })).toBeVisible();
    await expect(toolbar.getByRole('button', { name: 'OPENINGS & LINEAR' })).toBeVisible();
    await expect(toolbar.getByRole('button', { name: 'Select & Move' })).toBeVisible();
    await expect(toolbar.getByRole('button', { name: 'Tape Measure' })).toBeVisible();
    await expect(toolbar.getByRole('button', { name: 'Text Label / Note' })).toBeVisible();
    await expect(toolbar.getByRole('button', { name: /Wall Pen/i })).toHaveCount(0);

    // Inline Tool Options appear directly inside DRAFTING & GEOMETRY when a surface tool is active
    await toolbar.getByRole('button', { name: 'Trace Surface (Rect)' }).click();
    await expect(toolbar.locator('[data-palette-group="drafting_geometry"] [aria-label="Surface tool options"]')).toBeVisible();
    await toolbar.getByRole('button', { name: 'Opening Cutout (Rect)' }).click();
    await expect(toolbar.locator('[data-palette-group="openings_linear"] [aria-label="Openings and linear tool options"]')).toBeVisible();
    await toolbar.getByRole('button', { name: 'Select & Move' }).click();

    // Floor layer visibility HUD and inactive Dimensions input must NOT appear in Elevation workspace
    await expect(page.getByRole('group', { name: 'Floor layer visibility' })).toHaveCount(0);
    await expect(page.getByLabel('Dimensions')).toHaveCount(0);

    // Floor-aligned docked Elevation inspector with 3 tabs
    const inspector = page.getByRole('complementary', { name: 'Elevation workspace inspector' });
    await expect(inspector).toBeVisible();
    await expect(inspector.getByRole('tab', { name: 'Construction' })).toHaveAttribute('aria-selected', 'true');
    await inspector.getByRole('tab', { name: 'Geometry' }).click();
    await expect(inspector.getByText('Vertical Elevation (2D)')).toBeVisible();
    await inspector.getByRole('tab', { name: 'Quantities' }).click();
    await expect(inspector.getByText(/No measured exterior cladding recorded yet/i)).toBeVisible();

    // Floor Wall Pen hotkey (W) must NOT leak into Elevation workspace
    await page.keyboard.press('w');
    await expect(toolbar.getByRole('button', { name: 'Select & Move' })).toHaveAttribute('aria-pressed', 'true');

    // Elevation drafting hotkeys (R, P, D, O, L) activate Elevation tools cleanly
    await page.keyboard.press('r');
    await expect(toolbar.getByRole('button', { name: 'Trace Surface (Rect)' })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('d');
    await expect(toolbar.getByRole('button', { name: 'Divide Surface' })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('v');
    await expect(toolbar.getByRole('button', { name: 'Select & Move' })).toHaveAttribute('aria-pressed', 'true');

    // Press shared M hotkey -> activates Tape Measure; V -> back to Select & Move
    await page.keyboard.press('m');
    await expect(toolbar.getByRole('button', { name: 'Tape Measure' })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('v');
    await expect(toolbar.getByRole('button', { name: 'Select & Move' })).toHaveAttribute('aria-pressed', 'true');

    // Switching back to Level 1 restores Floor workspace cleanly; idle Dimensions stays hidden until drafting starts (CAD-EDIT-R1 Option A1)
    await wsGroup.getByRole('button', { name: /Floor: Level 1/ }).click();
    await expect(page.getByRole('complementary', { name: 'Floor workspace inspector' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Floor layer visibility' })).toBeVisible();
    await expect(page.getByLabel('Dimensions', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Wall Pen (Continuous)', exact: true }).click();
    await page.locator('canvas').first().click({ position: { x: 260, y: 220 } });
    await expect(page.getByLabel('Dimensions', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Dimensions', { exact: true })).toHaveCount(0);
  });

  test('EA-V02 / EA-V03 / EA-V05 / EA-C03: multi-page PDF assignment to Elevation workspaces, independent scales & UTM-R1 trigger', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('canvas');

    const elevPdf = buildSyntheticElevationPdf([
      { label: 'Sheet A04 - North & West Elevations', widthIn: 36, heightIn: 24 },
      { label: 'Sheet A05 - South & East Elevations', widthIn: 36, heightIn: 24 },
    ]);

    await page.getByLabel('Import Drawing / Photo').setInputFiles({
      name: 'Elevation-Set.pdf',
      mimeType: 'application/pdf',
      buffer: elevPdf,
    });

    const dialog = page.getByRole('dialog', { name: 'Project Drawing Import & Workspace Assignment' });
    await expect(dialog).toBeVisible();

    // Assign Page 1 to Elevation (smart auto-defaults to Exterior Elevations), then add a second custom Elevation workspace
    await dialog.getByLabel('Workspace type for Page 1').selectOption('elevation');
    await expect(dialog.getByLabel('Workspace name for Page 1').locator('option:checked')).toContainText('Exterior Elevations');
    await dialog.getByTestId('import-page-row-1').getByRole('button', { name: '+ Assign to another workspace' }).click();
    await dialog.getByLabel('Add workspace type for Page 1').selectOption('elevation');
    await dialog.getByLabel('Workspace name for Page 1 (2)').selectOption('custom');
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
    await expect(wsGroup.getByRole('button', { name: /Elevation: Exterior Elevations/ })).toBeVisible();
    await expect(wsGroup.getByRole('button', { name: /Elevation: Garage Elevations/ })).toBeVisible();

    await wsGroup.getByRole('button', { name: /Elevation: Exterior Elevations/ }).click();
    const inspector = page.getByRole('complementary', { name: 'Elevation workspace inspector' });
    await expect(inspector.getByText('Proposed: 1/4" = 1\'-0" (Unverified)', { exact: true })).toBeVisible();

    // Clicking Verify Scale activates Tape Measure (UTM-R1)
    await inspector.getByRole('button', { name: 'Verify Scale' }).click();
    const toolbar = page.getByRole('complementary', { name: 'Elevation tool palette' });
    await expect(toolbar.getByRole('button', { name: 'Tape Measure' })).toHaveAttribute('aria-pressed', 'true');

    // Switch to second Elevation workspace and confirm independent 1/8" scale
    await wsGroup.getByRole('button', { name: /Elevation: Garage Elevations/ }).click();
    await expect(inspector.getByText('Proposed: 1/8" = 1\'-0" (Unverified)', { exact: true })).toBeVisible();
  });

  test('ELEV-R1-B: Trace surface, divide horizontally, cut crossing opening, toggle Full Envelope, verify live Quantities & Undo/Redo', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('canvas');

    // Create Elevation workspace
    await page.getByRole('button', { name: '+ Add workspace' }).click();
    await page.getByLabel('Workspace type').selectOption('elevation');
    await page.getByLabel('New workspace name').fill('Front Elevation Sheet');
    await page.getByRole('button', { name: 'Create' }).click();

    const canvas = page.locator('canvas').first();
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas bounding box unavailable');

    const toolbar = page.getByRole('complementary', { name: 'Elevation tool palette' });
    const inspector = page.getByRole('complementary', { name: 'Elevation workspace inspector' });

    // 1. Trace rectangular elevation surface (auto-creates "Elevation 1")
    await toolbar.getByRole('button', { name: 'Trace Surface (Rect)' }).click();
    await page.mouse.click(box.x + 120, box.y + 120);
    await page.mouse.click(box.x + 480, box.y + 360);

    // Surface is selected in Construction tab and "Elevation 1" was auto-created; Assembly list hidden while editing
    await expect(inspector.getByLabel('Elevation name')).toHaveValue('Elevation 1');
    await expect(inspector.getByLabel('Host surface label')).toBeVisible();
    await expect(inspector.getByText('Material Regions (1)')).toBeVisible();
    await expect(inspector.getByRole('button', { name: 'All Elevations' })).toBeVisible();
    await expect(inspector.getByLabel('Add elevation assembly')).toHaveCount(0);

    // 2. Divide surface horizontally at 48 in (4'-0") above lower boundary into Vinyl (upper) + Brick (lower)
    const divInput = inspector.getByLabel('Horizontal division height');
    await expect(divInput).toHaveAttribute('step', '1');
    await expect(divInput).toHaveAttribute('min', '0');
    await expect(divInput).toHaveValue('48');
    await expect(inspector.getByText(`4'-0"`)).toBeVisible();
    await inspector.getByLabel('Lower split cladding').selectOption('brick_veneer');
    await inspector.getByRole('button', { name: 'Split' }).click();
    await expect(inspector.getByText('Material Regions (2)')).toBeVisible();

    // Verify Remove/Merge Division button merges back to 1 region, then Ctrl+Z restores the 2-region split
    await inspector.getByRole('button', { name: 'Remove division 1' }).click();
    await expect(inspector.getByText('Material Regions (1)')).toBeVisible();
    await page.keyboard.press('Control+z');
    await expect(inspector.getByText('Material Regions (2)')).toBeVisible();

    // 3. Toggle assembly from Cladding Only -> Full Envelope directly inside Host Surface card
    await inspector.getByRole('button', { name: 'Cladding Only' }).click();
    await expect(inspector.getByRole('button', { name: 'Full Envelope' })).toBeVisible();

    // 4. Trace an opening cutout crossing the horizontal material division & verify Opening Trim preset default
    await toolbar.getByRole('button', { name: 'Opening Cutout (Rect)' }).click();
    await page.mouse.click(box.x + 220, box.y + 200);
    await page.mouse.click(box.x + 300, box.y + 320);
    await expect(inspector.getByLabel('Opening label')).toBeVisible();
    await inspector.getByLabel('Include opening exterior trim').check();
    await expect(inspector.getByLabel('Opening trim material preset')).toHaveValue('1x4 PVC Casing');

    // 5. Verify live Quantities tab shows scope selector, both cladding materials, sheathing, WRB, opening trim & info reference
    await inspector.getByRole('tab', { name: 'Quantities' }).click();
    const scopeSelect = inspector.getByLabel('Quantities elevation scope');
    await expect(scopeSelect).toBeVisible();
    await expect(scopeSelect).toHaveValue('all');
    await expect(inspector.getByText('Vinyl Horizontal / Lap Siding')).toBeVisible();
    await expect(inspector.getByText('Brick / Stone Veneer')).toBeVisible();
    await expect(inspector.getByText('7/16" OSB')).toBeVisible();
    await expect(inspector.getByText('Weather-Resistive Barrier (Housewrap)')).toBeVisible();
    await expect(inspector.getByText(/1x4 PVC Casing/)).toBeVisible();
    await expect(inspector.getByText('1 item(s) · Info')).toBeVisible();

    // 6. Undo unchecks trim, second Undo removes the opening atomically; Redo restores both
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await expect(inspector.getByText('0 item(s) · Info')).toBeVisible();
    await page.keyboard.press('Control+y');
    await expect(inspector.getByText('1 item(s) · Info')).toBeVisible();

    // 7. Return to Construction -> selection was cleared by Undo (UWS-DRF-06), so All Elevations overview is shown
    await inspector.getByRole('tab', { name: 'Construction' }).click();
    await expect(inspector.getByText('1 recorded')).toBeVisible();
    await inspector.getByRole('button', { name: 'Edit Elevation 1' }).click();
    await expect(inspector.getByRole('button', { name: 'All Elevations' })).toBeVisible();
    await expect(inspector.getByLabel('Host surface elevation assembly')).toBeVisible();
    await expect(inspector.getByText('Hosted Openings (1)')).toBeVisible();
    await expect(inspector.getByText('Hosted Linear Features (0)')).toBeVisible();
    await inspector.getByRole('button', { name: 'All Elevations' }).click();
    await expect(inspector.getByText('1 recorded')).toBeVisible();

    // 8. Trace a second polygon surface using floating Close Polygon button -> creates Elevation 2
    await toolbar.getByRole('button', { name: 'Trace Surface (Polygon)' }).click();
    await expect(toolbar.getByLabel('Target elevation assembly')).toHaveValue('');
    await page.mouse.click(box.x + 540, box.y + 120);
    await page.mouse.click(box.x + 680, box.y + 120);
    await page.mouse.click(box.x + 680, box.y + 240);
    const closePolyBtn = page.getByRole('button', { name: 'Close Polygon' });
    await expect(closePolyBtn).toBeVisible();
    await closePolyBtn.click();
    await expect(inspector.getByLabel('Elevation name')).toHaveValue('Elevation 2');
    await inspector.getByRole('button', { name: 'All Elevations' }).click();
    await expect(inspector.getByText('2 recorded')).toBeVisible();
  });

  test('ELEV-R1-C: Select & Move direct drag (opening across division, out-of-host rejection, host surface atomic drag + Undo/Redo, marquee multi-drag)', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('canvas');

    // Create Elevation workspace
    await page.getByRole('button', { name: '+ Add workspace' }).click();
    await page.getByLabel('Workspace type').selectOption('elevation');
    await page.getByLabel('New workspace name').fill('Move Test Sheet');
    await page.getByRole('button', { name: 'Create' }).click();

    const canvas = page.locator('canvas').first();
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas bounding box unavailable');

    const toolbar = page.getByRole('complementary', { name: 'Elevation tool palette' });
    const inspector = page.getByRole('complementary', { name: 'Elevation workspace inspector' });

    // 1. Trace rectangular host surface (x: 120..420, y: 100..300) and split horizontally at 48 in into Vinyl (upper) + Brick (lower)
    await toolbar.getByRole('button', { name: 'Trace Surface (Rect)' }).click();
    await page.mouse.click(box.x + 120, box.y + 100);
    await page.mouse.click(box.x + 420, box.y + 300);
    await inspector.getByLabel('Lower split cladding').selectOption('brick_veneer');
    await inspector.getByRole('button', { name: 'Split' }).click();
    await expect(inspector.getByText('Material Regions (2)')).toBeVisible();

    // 2. Place a window opening wholly inside the upper Vinyl region (x: 180..240, y: 120..170)
    await toolbar.getByRole('button', { name: 'Opening Cutout (Rect)' }).click();
    await page.mouse.click(box.x + 180, box.y + 120);
    await page.mouse.click(box.x + 240, box.y + 170);
    await expect(inspector.getByLabel('Opening label')).toBeVisible();

    // Check Quantities before moving opening
    await inspector.getByRole('tab', { name: 'Quantities' }).click();
    await expect(inspector.getByText('Vinyl Horizontal / Lap Siding')).toBeVisible();
    await expect(inspector.getByText('Brick / Stone Veneer')).toBeVisible();
    const qtyBefore = await inspector.textContent();

    // 3. Switch to Select & Move [V] and drag opening downward across the horizontal division into lower Brick region
    await page.keyboard.press('v');
    await expect(toolbar.getByRole('button', { name: 'Select & Move' })).toHaveAttribute('aria-pressed', 'true');
    await page.mouse.move(box.x + 210, box.y + 145);
    await page.mouse.down();
    await page.mouse.move(box.x + 210, box.y + 255, { steps: 6 });
    await page.mouse.up();

    // Quantities should update automatically as the opening deduction shifts from Vinyl to Brick
    const qtyAfterOpeningMove = await inspector.textContent();
    expect(qtyAfterOpeningMove).not.toBe(qtyBefore);

    // 4. Attempt to drag opening outside its host surface -> rejected with alert feedback & Quantities unchanged
    await page.mouse.move(box.x + 210, box.y + 255);
    await page.mouse.down();
    await page.mouse.move(box.x + 560, box.y + 255, { steps: 6 });
    await page.mouse.up();
    await expect(page.getByRole('alert', { name: 'Elevation drafting feedback' })).toContainText(
      /host elevation surface/i
    );
    expect(await inspector.textContent()).toBe(qtyAfterOpeningMove);

    // 5. Drag host surface + hosted opening atomically by clicking an open area of the host surface
    await page.mouse.move(box.x + 360, box.y + 145);
    await page.mouse.down();
    await page.mouse.move(box.x + 420, box.y + 185, { steps: 6 });
    await page.mouse.up();
    // Error cleared and total measured cladding quantities identically preserved
    await expect(page.getByRole('alert', { name: 'Elevation drafting feedback' })).toHaveCount(0);
    expect(await inspector.textContent()).toBe(qtyAfterOpeningMove);

    // 6. Single atomic Undo restores host surface position; clicking original host interior selects it cleanly
    await page.keyboard.press('Control+z');
    await inspector.getByRole('tab', { name: 'Construction' }).click();
    await page.mouse.click(box.x + 140, box.y + 120);
    await expect(inspector.getByLabel('Host surface label')).toBeVisible();

    // 7. Directional marquee (L→R window) selects surface + opening, and dragging moves both together without double-translation
    await page.mouse.move(box.x + 80, box.y + 70);
    await page.mouse.down();
    await page.mouse.move(box.x + 460, box.y + 340, { steps: 6 });
    await page.mouse.up();
    await page.mouse.move(box.x + 360, box.y + 145);
    await page.mouse.down();
    await page.mouse.move(box.x + 400, box.y + 175, { steps: 6 });
    await page.mouse.up();
    await inspector.getByRole('tab', { name: 'Quantities' }).click();
    expect(await inspector.textContent()).toBe(qtyAfterOpeningMove);
  });

  test('EXT-AUTH-R1-A: PDF-import conditional Authority setup, synchronized Floor/Elevation banners, supersession reassurance & simplified modal', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('canvas');

    // 1. Floor-only import: Authority setup card must NOT appear on Review Assignments
    const singlePdf = buildSyntheticElevationPdf([
      { label: 'Sheet A01 - Main Floor', widthIn: 36, heightIn: 24 },
      { label: 'Sheet A04 - Front Elevation', widthIn: 36, heightIn: 24 },
    ]);
    await page.getByLabel('Import Drawing / Photo').setInputFiles({
      name: 'Combined-Set.pdf',
      mimeType: 'application/pdf',
      buffer: singlePdf,
    });
    const importDialog = page.getByRole('dialog', { name: 'Project Drawing Import & Workspace Assignment' });
    await expect(importDialog).toBeVisible();

    // Assign Page 1 to Floor (smart auto-defaults to existing Level 1) -> Review Assignments hides Authority card
    await importDialog.getByLabel('Workspace type for Page 1').selectOption('floor');
    await importDialog.getByRole('button', { name: /Review Assignments \(1\)/ }).click();
    await expect(importDialog.getByLabel('Exterior Envelope Authority setup')).toHaveCount(0);

    // Go back, also assign Page 2 to Elevation (smart auto-defaults to Exterior Elevations) -> Review Assignments shows Authority setup
    await importDialog.getByRole('button', { name: /Back to Page Assignment/i }).click();
    await importDialog.getByLabel('Workspace type for Page 2').selectOption('elevation');
    await importDialog.getByRole('button', { name: /Review Assignments \(2\)/ }).click();

    const authCard = importDialog.getByLabel('Exterior Envelope Authority setup');
    await expect(authCard).toBeVisible();
    await expect(authCard.getByLabel('Import Exterior Cladding authority')).toHaveValue('elevation');
    await expect(authCard.getByLabel('Import Exterior Sheathing authority')).toHaveValue('floor');
    await expect(authCard.getByLabel('Import WRB / Housewrap authority')).toHaveValue('floor');
    await expect(authCard.getByLabel('Import Opening Exterior Trim authority')).toHaveValue('elevation');

    await importDialog.getByRole('button', { name: 'Import 2 Sheets' }).click();
    await expect(importDialog).toBeHidden({ timeout: 25000 });

    // 2. Trace an Elevation surface so Elevation emits cladding
    const wsGroup = page.getByRole('group', { name: 'Select workspace' });
    await wsGroup.getByRole('button', { name: /Elevation: Exterior Elevations/ }).click();
    const canvas = page.locator('canvas').first();
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas bounding box unavailable');
    const elevToolbar = page.getByRole('complementary', { name: 'Elevation tool palette' });
    await elevToolbar.getByRole('button', { name: 'Trace Surface (Rect)' }).click();
    await page.mouse.click(box.x + 150, box.y + 150);
    await page.mouse.click(box.x + 350, box.y + 280);

    // Verify Elevation Quantities tab shows Project Exterior Envelope Authority banner
    const elevInspector = page.getByRole('complementary', { name: 'Elevation workspace inspector' });
    await elevInspector.getByRole('tab', { name: 'Quantities' }).click();
    const elevBanner = elevInspector.getByLabel('Project Exterior Envelope Authority');
    await expect(elevBanner).toBeVisible();
    await expect(elevBanner.getByText('Authoritative').first()).toBeVisible();

    // 3. Switch to Floor workspace, verify synchronized banner & open simplified Exterior Envelope Authority modal
    await wsGroup.getByRole('button', { name: /Floor: Level 1/ }).click();
    const floorInspector = page.getByRole('complementary', { name: 'Floor workspace inspector' });
    await floorInspector.getByRole('tab', { name: 'Quantities' }).click();
    const floorBanner = floorInspector.getByLabel('Project Exterior Envelope Authority');
    await expect(floorBanner).toBeVisible();
    await expect(floorBanner.getByText('Superseded (Elev)').first()).toBeVisible();

    // Open simplified Authority modal: verify active workspace readout, 1-click preset & absence of legacy coverage radio gate
    await floorBanner.getByRole('button', { name: 'Manage Authority' }).click();
    const authModal = page.getByRole('dialog', { name: 'Exterior Envelope Measurement Authority' });
    await expect(authModal).toBeVisible();
    await expect(authModal.getByText('1 Elevation workspace active')).toBeVisible();
    await expect(authModal.getByLabel('Exterior Cladding authority')).toHaveValue('elevation');
    await expect(authModal.getByLabel(/Complete Exterior Coverage/i)).toHaveCount(0);
    await authModal.getByRole('button', { name: 'Apply Recommended Split' }).click();
    await authModal.getByRole('button', { name: 'Save Authority Policy' }).click();
    await expect(authModal).toBeHidden();

    // 4. UX-POLISH-R1: Importing a Roof-only sheet into a project that already has configured
    // Floor + Elevation authority must NOT display the Exterior Envelope Authority card.
    const roofOnlyPdf = buildSyntheticElevationPdf([
      { label: 'Sheet A05 - Roof Plan', widthIn: 36, heightIn: 24 },
      { label: 'Sheet A06 - Foundation Plan', widthIn: 36, heightIn: 24 },
    ]);
    await page.getByLabel('Import Drawing / Photo').setInputFiles({
      name: 'Roof-Only-Set.pdf',
      mimeType: 'application/pdf',
      buffer: roofOnlyPdf,
    });
    await expect(importDialog).toBeVisible();
    await importDialog.getByLabel('Workspace type for Page 1').selectOption('roof');
    await importDialog.getByRole('button', { name: /Review Assignments \(1\)/ }).click();
    await expect(importDialog.getByLabel('Exterior Envelope Authority setup')).toHaveCount(0);
    await importDialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(importDialog).toBeHidden();
  });
});
