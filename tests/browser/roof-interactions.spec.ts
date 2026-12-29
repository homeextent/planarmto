import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { ProjectDocument } from '../../src/engine/projectDocument';
import type { RoofEntity } from '../../src/engine/measurements/measurementTypes';

async function addRoofWorkspace(page: Page, name = 'Synthetic roof') {
  await page.goto('/');
  await page.getByRole('button', { name: '+ Add workspace', exact: true }).click();
  await page.getByLabel('Workspace type').selectOption('roof');
  await page.getByLabel('New workspace name').fill(name);
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Roof Tool Palette' })).toBeVisible();
}

async function clickCanvas(page: Page, x: number, y: number) {
  await page.locator('canvas').first().click({ position: { x, y } });
}

async function dimensions(page: Page, value: string) {
  await page.keyboard.type(value);
  await page.keyboard.press('Enter');
}

async function roofSnapshot(page: Page): Promise<ProjectDocument> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTitle('Save Project JSON', { exact: true }).click(),
  ]);
  const path = await download.path();
  if (!path) throw Error('Missing JSON download');
  return JSON.parse(await readFile(path, 'utf8'));
}

const roofOf = (doc: ProjectDocument) =>
  doc.workspaces.find((w) => w.type === 'roof')!.measurements as RoofEntity[];

const runtimeErrors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  runtimeErrors.set(page, errors);
  page.on('pageerror', (e) => errors.push(e.message));
  await addRoofWorkspace(page);
});
test.afterEach(async ({ page }) => {
  expect(runtimeErrors.get(page) || []).toEqual([]);
});

test('Stage 3 Roof: direct-commit rectangular hip assembly, collapsed cards, perimeter, soffit, insulation, Undo/Redo & C.2 Takeoff Report', async ({ page }) => {
  const palette = page.getByRole('complementary', { name: 'Roof tool palette' });
  const inspector = page.getByRole('complementary', { name: 'Roof inspector' });

  // 1. Direct-commit rectangular Hip roof assembly (6:12 default) — zero Preview/Apply modal
  await palette.getByRole('button', { name: 'Create roof assembly', exact: true }).click();
  await expect(palette.getByLabel('Roof tool options')).toBeVisible();
  await expect(palette.getByLabel('Roof assembly perimeter mode')).toHaveValue('rectangle');
  await expect(palette.getByLabel('Roof assembly type')).toHaveValue('hip');

  await clickCanvas(page, 250, 200);
  await clickCanvas(page, 550, 380);
  await expect(page.getByRole('heading', { name: 'Roof assembly configuration' })).toHaveCount(0);

  // Assembly is automatically selected (4 planes + 9 edges = 13 entities)
  await expect(inspector.getByText('Roof Assembly', { exact: true })).toBeVisible();

  // All modular Construction cards are collapsed by default
  const planesCardBtn = inspector.getByRole('button', { name: /Roof Planes \(4\)/ });
  const perimeterCardBtn = inspector.getByRole('button', { name: /Perimeter Construction/ });
  const soffitCardBtn = inspector.getByRole('button', { name: /Overhangs & Derived Soffit/ });
  const insulationCardBtn = inspector.getByRole('button', { name: /Thermal Insulation/ });
  await expect(planesCardBtn).toHaveAttribute('aria-expanded', 'false');
  await expect(perimeterCardBtn).toHaveAttribute('aria-expanded', 'false');
  await expect(soffitCardBtn).toHaveAttribute('aria-expanded', 'false');
  await expect(insulationCardBtn).toHaveAttribute('aria-expanded', 'false');

  // 2. Verify residential defaults auto-applied on creation: eave fascia/gutter/soffit included, 16" derived soffit active, insulation off
  await perimeterCardBtn.click();
  const assemblyFascia = inspector.getByLabel('Assembly Fascia');
  await expect(assemblyFascia).toHaveValue('included');
  await expect(assemblyFascia.locator('option')).toHaveText(['Included', 'Excluded']);
  await expect(inspector.getByLabel('Assembly Eavestrough (gutter)')).toHaveValue('included');
  await expect(inspector.getByLabel('Assembly Soffit run')).toHaveValue('included');

  // 3. Verify 16" Overhangs & Derived Soffit already active by default (no extra click required)
  await soffitCardBtn.click();
  await expect(inspector.getByLabel('Uniform overhang (in)')).toHaveValue('16');
  await expect(inspector.getByLabel('Include finished soffit')).toBeChecked();
  await expect(inspector.getByRole('button', { name: 'Remove derived soffit', exact: true })).toBeVisible();

  // 4. Verify Thermal Insulation is unspecified/unapplied by default, then apply closed cell foam (SF + BF)
  await insulationCardBtn.click();
  await expect(inspector.getByLabel('Derived insulation material')).toHaveValue('');
  await expect(inspector.getByRole('button', { name: 'Remove derived insulation', exact: true })).toHaveCount(0);
  await inspector.getByLabel('Derived insulation material').selectOption('closed cell foam');
  await inspector.getByLabel('Derived insulation thickness (in)').fill('6');
  await inspector.getByRole('button', { name: 'Apply thermal insulation', exact: true }).click();
  await expect(inspector.getByRole('button', { name: 'Remove derived insulation', exact: true })).toBeVisible();

  // 5. Verify Quantities tab shows Measured, References, Informational (SQ & BF)
  await inspector.getByRole('tab', { name: 'Quantities', exact: true }).click();
  const qSection = inspector.getByLabel('Roof quantities');
  await expect(qSection).toContainText('Roof covering area');
  await expect(qSection).toContainText('Fascia length');
  await expect(qSection).toContainText('Eavestrough (gutter) length');
  await expect(qSection).toContainText('Soffit area');
  await expect(qSection).toContainText('Insulation area');
  await expect(qSection).toContainText('Insulation board feet');
  await expect(qSection).toContainText('Roofing squares');

  // 6. Verify Undo/Redo removes and restores derived insulation cleanly
  await page.getByTitle('Undo (Ctrl+Z)', { exact: true }).click();
  await expect(qSection).not.toContainText('Insulation board feet');
  await page.getByTitle('Redo (Ctrl+Y)', { exact: true }).click();
  await expect(qSection).toContainText('Insulation board feet');

  // 7. Clear selection -> Overview card lists Roof Assembly 1 -> 1-click re-selects
  await inspector.getByRole('tab', { name: 'Construction', exact: true }).click();
  await inspector.getByRole('button', { name: 'Clear selection', exact: true }).click();
  await expect(inspector.getByRole('button', { name: /Roof Assembly 1/ })).toBeVisible();

  // 7b. Even with derived thermal insulation covering the roof, clicking inside hits the parent roofPlane (not Insulation area)
  await clickCanvas(page, 400, 235);
  await expect(inspector.getByText(/^Roof plane /)).toBeVisible();

  // Place a Roof opening directly on the insulation-covered roof plane
  await palette.getByRole('button', { name: 'ROOF COMPONENTS', exact: true }).click();
  await palette.getByRole('button', { name: 'Roof opening', exact: true }).click();
  await clickCanvas(page, 370, 220);
  await clickCanvas(page, 430, 250);
  await expect(inspector.getByText(/^Roof opening /)).toBeVisible();

  // Re-select full assembly via Overview
  await inspector.getByRole('button', { name: 'Clear selection', exact: true }).click();
  await inspector.getByRole('button', { name: /Roof Assembly 1/ }).click();
  await expect(inspector.getByText('Roof Assembly', { exact: true })).toBeVisible();

  // 8. Verify C.2 Takeoff Report renders Roof package cleanly
  await page.getByRole('button', { name: /Takeoff Report/i }).click();
  await expect(page.getByText(/Roofing/i).first()).toBeVisible();
});

test('Stage 3 Roof: direct-commit Gable, Shed, Flat, and Orthogonal Polygon Hip assemblies with synced Hold-S HUD', async ({ page }) => {
  const palette = page.getByRole('complementary', { name: 'Roof tool palette' });
  const inspector = page.getByRole('complementary', { name: 'Roof inspector' });

  // Gable assembly
  await palette.getByRole('button', { name: 'Create roof assembly', exact: true }).click();
  await palette.getByLabel('Roof assembly type').selectOption('gable');
  await palette.getByLabel('Gable ridge orientation').selectOption('vertical');
  await clickCanvas(page, 180, 160);
  await clickCanvas(page, 320, 260);
  await expect(inspector.getByRole('button', { name: /Roof Planes \(2\)/ })).toBeVisible();

  // Shed assembly
  await palette.getByRole('button', { name: 'Create roof assembly', exact: true }).click();
  await palette.getByLabel('Roof assembly type').selectOption('shed');
  await palette.getByLabel('Shed downslope direction').selectOption('90');
  await clickCanvas(page, 360, 160);
  await clickCanvas(page, 480, 260);
  await expect(inspector.getByRole('button', { name: /Roof Plane Pitch & Slope/ })).toBeVisible();

  // Flat assembly
  await palette.getByRole('button', { name: 'Create roof assembly', exact: true }).click();
  await palette.getByLabel('Roof assembly type').selectOption('flat');
  await clickCanvas(page, 520, 160);
  await clickCanvas(page, 640, 260);
  await expect(inspector.getByRole('button', { name: /Roof Plane Pitch & Slope/ })).toContainText('0:12');

  // Orthogonal Polygon Hip assembly — verify Tool Options hint + HUD ortho_locked + Hold-S behavior
  await palette.getByRole('button', { name: 'Create roof assembly', exact: true }).click();
  await palette.getByLabel('Roof assembly perimeter mode').selectOption('polygon');
  await expect(palette.getByText(/90° orthogonal required \(automatic hip solver\)/)).toBeVisible();
  await page.locator('canvas').first().hover({ position: { x: 200, y: 340 } });
  await expect(page.getByRole('status').filter({ hasText: 'Ortho 90° locked by tool' })).toBeVisible();

  await page.keyboard.down('s');
  await expect(
    page.getByRole('status').filter({ hasText: 'Snaps paused (Hold S) — tool requires Ortho 90°' })
  ).toBeVisible();
  await page.keyboard.up('s');

  // Enable Grid Snap (1') for exact orthogonal polygon tracing, then trace L-shape perimeter
  await page.getByRole('button', { name: /Grid Snap/ }).click();
  await clickCanvas(page, 180, 380);
  await clickCanvas(page, 564, 380);
  await clickCanvas(page, 564, 500);
  await clickCanvas(page, 348, 500);
  await clickCanvas(page, 348, 668);
  await clickCanvas(page, 180, 668);
  await page.getByRole('button', { name: 'Finish polygon', exact: true }).click();

  // L-shape produces 6 roof planes + 1 valley
  await expect(inspector.getByRole('button', { name: /Roof Planes \(6\)/ })).toBeVisible();
});

test('Stage 3 Roof: standalone plane keyboard dimensions, metric conversion, bow-tie rejection & workspace independence', async ({ page }) => {
  const palette = page.getByRole('complementary', { name: 'Roof tool palette' });
  const inspector = page.getByRole('complementary', { name: 'Roof inspector' });

  // Rectangular plane with post-placement keyboard dimensions & repeated correction in 1 Undo
  await palette.getByRole('button', { name: 'Rectangular roof plane', exact: true }).click();
  await clickCanvas(page, 240, 200);
  await clickCanvas(page, 440, 350);
  await dimensions(page, '40,30');

  await inspector.getByRole('tab', { name: 'Geometry', exact: true }).click();
  await expect(inspector.getByText('1200.00 SF', { exact: true })).toBeVisible();
  await expect(inspector.getByLabel('Projected width (ft)')).toHaveValue('40');

  await inspector.getByRole('tab', { name: 'Geometry', exact: true }).blur();
  await dimensions(page, '40,20');
  await expect(inspector.getByText('800.00 SF', { exact: true })).toBeVisible();

  // Workspace independence when switching to Floor and back
  const group = page.getByRole('group', { name: 'Select workspace' });
  await group.getByRole('button', { name: /^Floor:/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Roof Tool Palette' })).toHaveCount(0);
  await group.getByRole('button', { name: /Synthetic roof/ }).click();
  await expect(inspector.getByRole('button', { name: /Roof plane 1/ })).toBeVisible();

  // Single Undo removes the corrected plane atomically
  await page.getByTitle('Undo (Ctrl+Z)', { exact: true }).click();
  await expect(inspector.getByText('No Roof geometry yet')).toBeVisible();

  // Metric keyboard dimensions convert cleanly to canonical feet
  await page.getByRole('button', { name: 'Metric (m)', exact: true }).click();
  await palette.getByRole('button', { name: 'Rectangular roof plane', exact: true }).click();
  await clickCanvas(page, 240, 200);
  await clickCanvas(page, 440, 350);
  await dimensions(page, '12.192,9.144');
  await inspector.getByRole('tab', { name: 'Geometry', exact: true }).click();
  await expect(inspector.getByText('111.48 m²', { exact: true })).toBeVisible();

  const doc = await roofSnapshot(page);
  const plane = roofOf(doc)[0];
  expect(plane.kind).toBe('roofPlane');
  if (plane.kind === 'roofPlane') {
    expect(Math.abs(plane.polygon[2].x - plane.polygon[0].x)).toBeCloseTo(40, 6);
    expect(Math.abs(plane.polygon[2].y - plane.polygon[0].y)).toBeCloseTo(30, 6);
  }

  // Invalid bow-tie polygon retains draft and actionable diagnostic
  await palette.getByRole('button', { name: 'Polygon roof plane', exact: true }).click();
  await clickCanvas(page, 250, 250);
  await clickCanvas(page, 550, 250);
  await clickCanvas(page, 550, 450);
  await clickCanvas(page, 350, 450);
  await clickCanvas(page, 350, 150);
  await clickCanvas(page, 650, 150);
  await page.getByRole('button', { name: 'Finish polygon', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: /edge|cross|polygon/i })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Finish polygon', exact: true })).toBeVisible();
});

test('Stage 3 Roof: opening containment/overlap guard, manual surfaces & classify edge', async ({ page }) => {
  const palette = page.getByRole('complementary', { name: 'Roof tool palette' });
  const inspector = page.getByRole('complementary', { name: 'Roof inspector' });

  // Draw standalone plane
  await palette.getByRole('button', { name: 'Rectangular roof plane', exact: true }).click();
  await clickCanvas(page, 240, 200);
  await clickCanvas(page, 520, 400);

  // Open ROOF COMPONENTS
  await palette.getByRole('button', { name: 'ROOF COMPONENTS', exact: true }).click();

  // Opening outside parent plane is rejected
  await palette.getByRole('button', { name: 'Roof opening', exact: true }).click();
  await clickCanvas(page, 580, 450);
  await clickCanvas(page, 640, 510);
  await expect(
    page.getByRole('alert').filter({ hasText: /contain|outside|parent|boundary|within/i })
  ).toBeVisible();

  // Valid opening inside parent plane commits cleanly
  await clickCanvas(page, 300, 250);
  await clickCanvas(page, 380, 320);
  await expect(inspector.getByText(/Roof opening/)).toBeVisible();

  // Classify edge stays sticky across consecutive boundary clicks until Escape; defaults to Excluded
  const classifyBtn = palette.getByRole('button', { name: 'Classify edge', exact: true });
  await classifyBtn.click();
  await clickCanvas(page, 380, 200);
  await expect(classifyBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(inspector.getByText(/Roof edge/)).toBeVisible();
  await inspector.getByRole('button', { name: /Perimeter Construction/ }).click();
  await expect(inspector.getByLabel('Fascia')).toHaveValue('excluded');
  await expect(inspector.getByLabel('Fascia').locator('option')).toHaveText(['Included', 'Excluded']);
  await inspector.getByLabel('Edge classification').selectOption('eave');
  await inspector.getByLabel('Fascia').selectOption('included');

  // Click a second boundary edge directly without re-selecting Classify edge
  await clickCanvas(page, 520, 300);
  await expect(classifyBtn).toHaveAttribute('aria-pressed', 'true');
  await inspector.getByLabel('Edge classification').selectOption('rake');
  await page.keyboard.press('Escape');
  await expect(classifyBtn).toHaveAttribute('aria-pressed', 'false');

  // Selecting the standalone plane shows inline Perimeter Construction classification controls with hover/focus highlight
  await clickCanvas(page, 450, 350);
  await expect(inspector.getByText(/^Roof plane /)).toBeVisible();
  const perimBtn = inspector.getByRole('button', { name: /Perimeter Construction/ });
  await expect(perimBtn).toContainText('Boundary incomplete');
  await perimBtn.click();
  const edge3Select = inspector.getByLabel('Perimeter edge 3 classification');
  await edge3Select.hover();
  await edge3Select.focus();
  // Attempting ridge on a non-shared edge displays clear inline guidance
  await edge3Select.selectOption('ridge');
  await expect(
    inspector.getByRole('alert').filter({ hasText: /requires two adjacent roof planes/i })
  ).toBeVisible();
  await edge3Select.selectOption('eave');
  const edge4Select = inspector.getByLabel('Perimeter edge 4 classification');
  await edge4Select.hover();
  await edge4Select.selectOption('rake');
  await edge4Select.blur();
  await expect(perimBtn).not.toContainText('Boundary incomplete');

  // Manual insulation surface preserves unquantified pending defaults
  await palette.getByRole('button', { name: 'Insulation area', exact: true }).click();
  await clickCanvas(page, 560, 200);
  await clickCanvas(page, 660, 300);
  await expect(inspector.getByText(/Insulation area/)).toBeVisible();
  await inspector.getByRole('button', { name: /Manual Thermal Insulation/ }).click();
  await expect(inspector.getByLabel('Manual insulation material')).toHaveValue('');
});

test('Roof Option B: Click-an-Edge Hip <-> Gable flip, single Undo, clean checks & standalone 1-click overhang', async ({
  page,
}) => {
  const palette = page.getByRole('complementary', { name: 'Roof tool palette' });
  const inspector = page.getByRole('complementary', { name: 'Roof inspector' });

  // 1. Create a 40x30-like rectangular Hip roof directly
  await palette.getByRole('button', { name: 'Create roof assembly', exact: true }).click();
  await clickCanvas(page, 240, 200);
  await clickCanvas(page, 520, 400);

  // Verify Quantities tab has zero legacy insulation / 3D elevation noise and human-readable soffit label
  await inspector.getByRole('tab', { name: 'Quantities', exact: true }).click();
  await expect(inspector.getByText(/Insulation area not quantified/i)).toHaveCount(0);
  await expect(inspector.getByText(/junction elevation not verified/i)).toHaveCount(0);
  await expect(inspector.getByText('Roof soffit area', { exact: true })).toBeVisible();
  await expect(inspector.getByText('roof.soffit.area', { exact: true })).toHaveCount(0);
  await expect(inspector.getByText(/hip edge length/i)).toBeVisible();

  // 2. Use sticky Flip Hip <-> Gable canvas tool to flip East eave (x = 520, y = 300) to Gable
  const flipBtn = palette.getByRole('button', { name: 'Flip Hip ↔ Gable', exact: true });
  await flipBtn.click();
  await expect(flipBtn).toHaveAttribute('aria-pressed', 'true');
  await clickCanvas(page, 520, 300);

  // Rake edge length now appears in Quantities
  await expect(inspector.getByText(/rake edge length/i)).toBeVisible();

  // Single Ctrl+Z undo restores full Hip roof (0 rake edges)
  await page.keyboard.press('Control+z');
  await expect(inspector.getByText(/rake edge length/i)).toHaveCount(0);

  // 3. Flip via inline button in Perimeter Construction when selecting an eligible eave
  await page.keyboard.press('Escape');
  await palette.getByRole('button', { name: 'Select & Move', exact: true }).click();
  await clickCanvas(page, 520, 300);
  await inspector.getByRole('tab', { name: 'Construction', exact: true }).click();
  await inspector.getByRole('button', { name: /Perimeter Construction/ }).click();
  const flipToGableBtn = inspector.getByRole('button', { name: 'Flip End to Gable', exact: true });
  await expect(flipToGableBtn).toBeVisible();
  await flipToGableBtn.click();
  await inspector.getByRole('tab', { name: 'Quantities', exact: true }).click();
  await expect(inspector.getByText(/rake edge length/i)).toBeVisible();

  // Flip the gable end back to Hip via canvas tool
  await flipBtn.click();
  await clickCanvas(page, 520, 250);
  await expect(inspector.getByText(/rake edge length/i)).toHaveCount(0);
  await page.keyboard.press('Escape');

  // 4. Standalone rectangular plane: 1-click 16" Overhang & Soffit + non-blocking derived overlay
  await palette.getByRole('button', { name: 'Rectangular roof plane', exact: true }).click();
  await clickCanvas(page, 580, 200);
  await clickCanvas(page, 760, 360);
  await inspector.getByRole('tab', { name: 'Construction', exact: true }).click();
  await inspector.getByRole('button', { name: /Overhangs & Derived Soffit/ }).click();
  await inspector.getByRole('button', { name: /Apply 16" Overhang & Soffit/ }).click();
  await expect(inspector.getByText(/4 derived soffit strips/)).toBeVisible();

  // Derived soffit overlay must not block plane selection or Roof opening placement
  await palette.getByRole('button', { name: 'ROOF COMPONENTS', exact: true }).click();
  await palette.getByRole('button', { name: 'Roof opening', exact: true }).click();
  await clickCanvas(page, 630, 240);
  await clickCanvas(page, 690, 300);
  await expect(inspector.getByText(/Roof opening/)).toBeVisible();
});

test('CAD-EDIT-R1: Roof rigid Select & Move drag (generated assembly + manual plane), scoped Edit vertex with zero window.alert & idle Dimensions HUD', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });

  const palette = page.getByRole('complementary', { name: 'Roof tool palette' });
  const inspector = page.getByRole('complementary', { name: 'Roof inspector' });
  const canvas = page.locator('canvas').first();

  // 1. Idle Dimensions input must be hidden in Select & Move
  await expect(page.getByLabel('Dimensions', { exact: true })).toHaveCount(0);

  // 2. Generate rectangular hip Roof Assembly (auto-includes 16" derived soffit)
  await palette.getByRole('button', { name: 'Create roof assembly', exact: true }).click();
  await clickCanvas(page, 220, 180);
  await expect(page.getByLabel('Dimensions', { exact: true })).toBeVisible();
  await clickCanvas(page, 460, 340);
  await expect(page.getByLabel('Dimensions', { exact: true })).toHaveCount(0);

  // Record baseline assembly geometry & quantities
  await inspector.getByRole('tab', { name: 'Quantities', exact: true }).click();
  const qPanel = inspector.getByLabel('Roof quantities', { exact: true });
  const beforeQuantitiesText = await qPanel.textContent();
  const beforeEntities = roofOf(await roofSnapshot(page));
  const beforePlane0 = beforeEntities.find((e) => e.kind === 'roofPlane')!;
  const origPlanePt0 = 'polygon' in beforePlane0 ? { ...beforePlane0.polygon[0] } : { x: 0, y: 0 };

  // 3. Clicking Edit vertex on generated Roof Assembly shows inline alert guidance and fires ZERO window.alert dialogs
  await palette.getByRole('button', { name: 'Specialist Drawing Tools', exact: true }).click();
  await palette.getByRole('button', { name: 'Edit vertex', exact: true }).click();
  await clickCanvas(page, 340, 260);
  const roofAlert = page.getByRole('alert').filter({ hasText: /Select & Move \(V\)/i });
  await expect(roofAlert).toBeVisible();
  // Ensure inline alert wraps cleanly inside its border with zero horizontal text overflow
  const overflowCheck = await roofAlert.evaluate((el) => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }));
  expect(overflowCheck.scrollWidth).toBeLessThanOrEqual(overflowCheck.clientWidth + 1);
  expect(dialogs).toEqual([]);

  // 4. Switch to Select & Move (V) and rigidly drag the entire Roof Assembly
  await palette.getByRole('button', { name: 'Select & Move', exact: true }).click();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Missing canvas bounding box');

  // Escape mid-drag cancels cleanly
  await page.mouse.move(box.x + 340, box.y + 260);
  await page.mouse.down();
  await page.mouse.move(box.x + 420, box.y + 320, { steps: 5 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  const afterEscPlane0 = roofOf(await roofSnapshot(page)).find((e) => e.id === beforePlane0.id)!;
  expect('polygon' in afterEscPlane0 && afterEscPlane0.polygon[0]).toEqual(origPlanePt0);

  // Actual rigid drag moves planes, edges, and derived soffit together in 1 Undo/Redo commit
  await page.mouse.move(box.x + 340, box.y + 260);
  await page.mouse.down();
  await page.mouse.move(box.x + 436, box.y + 308, { steps: 6 });
  await page.mouse.up();

  const movedEntities = roofOf(await roofSnapshot(page));
  const movedPlane0 = movedEntities.find((e) => e.id === beforePlane0.id)!;
  expect('polygon' in movedPlane0).toBe(true);
  if ('polygon' in movedPlane0) {
    const dx = movedPlane0.polygon[0].x - origPlanePt0.x;
    const dy = movedPlane0.polygon[0].y - origPlanePt0.y;
    expect(Math.hypot(dx, dy)).toBeGreaterThan(2);
    // Derived soffit surface must have shifted by exact same (dx, dy)
    const origSoffit = beforeEntities.find((e) => e.kind === 'roofSurface' && e.purpose === 'soffit')!;
    const movedSoffit = movedEntities.find((e) => e.id === origSoffit.id)!;
    if ('polygon' in origSoffit && 'polygon' in movedSoffit) {
      expect(movedSoffit.polygon[0].x - origSoffit.polygon[0].x).toBeCloseTo(dx, 6);
      expect(movedSoffit.polygon[0].y - origSoffit.polygon[0].y).toBeCloseTo(dy, 6);
    }
  }
  expect(await qPanel.textContent()).toEqual(beforeQuantitiesText);

  // Single Ctrl+Z restores exact original assembly coordinates
  await page.keyboard.press('Control+z');
  const undonePlane0 = roofOf(await roofSnapshot(page)).find((e) => e.id === beforePlane0.id)!;
  expect('polygon' in undonePlane0 && undonePlane0.polygon[0].x).toBeCloseTo(origPlanePt0.x, 6);
  expect('polygon' in undonePlane0 && undonePlane0.polygon[0].y).toBeCloseTo(origPlanePt0.y, 6);

  // 5. Standalone manual roofPlane: Edit vertex moves corner cleanly without pre-selecting & zero window.alert dialogs
  await palette.getByRole('button', { name: 'Rectangular roof plane', exact: true }).click();
  await clickCanvas(page, 560, 180);
  await clickCanvas(page, 680, 280);
  // Clear selection so we prove direct click works without pre-selecting
  await page.keyboard.press('Escape');
  const beforeManual = roofOf(await roofSnapshot(page)).find(
    (e) => e.kind === 'roofPlane' && !e.roofGroupId
  )!;
  const origCorner1 = 'polygon' in beforeManual ? { ...beforeManual.polygon[1] } : { x: 0, y: 0 };

  await palette.getByRole('button', { name: 'Edit vertex', exact: true }).click();
  // Click top-right corner (680, 180) and move it right to (740, 180)
  await clickCanvas(page, 680, 180);
  await clickCanvas(page, 740, 180);

  const afterManual = roofOf(await roofSnapshot(page)).find((e) => e.id === beforeManual.id)!;
  expect('polygon' in afterManual).toBe(true);
  if ('polygon' in afterManual) {
    expect(afterManual.polygon[1].x).toBeGreaterThan(origCorner1.x + 1);
  }
  expect(dialogs).toEqual([]);
});
