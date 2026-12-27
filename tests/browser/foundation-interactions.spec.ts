import { test, expect, type Page } from '@playwright/test';

async function addFoundationWorkspace(page: Page, name = 'Main Foundation') {
  await page.getByRole('button', { name: '+ Add workspace', exact: true }).click();
  await page.getByLabel('Workspace type').selectOption('foundation');
  await page.getByLabel('New workspace name').fill(name);
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByRole('complementary', { name: 'Foundation tool palette' })).toBeVisible();
}

test('Foundation Option B: direct-commit rectangle foundation, 1-click interior slab, per-wall toggles, stepped footing & C.2 Takeoff Report', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await addFoundationWorkspace(page, 'Option B Foundation');
  const canvas = page.locator('canvas').first();

  // 1. Draw rectangular foundation (direct-commit — no Preview/Apply modal)
  await page.getByRole('button', { name: 'Rectangle foundation', exact: true }).click();
  await expect(page.getByLabel('Foundation tool options')).toBeVisible();
  await canvas.click({ position: { x: 260, y: 200 } });
  await canvas.click({ position: { x: 560, y: 380 } });
  await expect(page.getByLabel('Uncommitted foundation trace')).toHaveCount(0);

  // 4 walls selected automatically -> modular cards collapsed by default
  const inspector = page.getByRole('complementary', { name: 'Foundation inspector' });
  await expect(inspector.getByText('4 Foundation Components')).toBeVisible();

  const wallsCardBtn = inspector.getByRole('button', { name: /Foundation Walls \(4\)/ });
  await expect(wallsCardBtn).toHaveAttribute('aria-expanded', 'false');
  await wallsCardBtn.click();
  await expect(inspector.getByLabel('Wall height')).toBeVisible();

  // 2. Toggle Footing Step Drop on Strip Footing card
  const footingBtn = inspector.getByRole('button', { name: /Strip Footing/ });
  await expect(footingBtn).toHaveAttribute('aria-expanded', 'false');
  await footingBtn.click();
  await expect(inspector.getByLabel('Enable strip footing')).toBeChecked();
  await inspector.getByLabel('Footing step drop').fill('2');

  // 3. Toggle Exterior Waterproofing & Vertical Insulation
  await inspector.getByRole('button', { name: /Waterproofing & Exterior Insulation/ }).click();
  await inspector.getByLabel('Enable exterior waterproofing').check();
  await inspector.getByLabel('Enable exterior vertical insulation').check();

  // 4. Toggle Perimeter Weeping Tile / Drainage (no redundant Perforation dropdown)
  await inspector.getByRole('button', { name: /Perimeter Weeping Tile \/ Drainage/ }).click();
  await inspector.getByLabel('Enable perimeter drainage').check();
  await expect(inspector.getByLabel('Drainage pipe type')).toBeVisible();
  await expect(inspector.getByLabel('Drainage perforation')).toHaveCount(0);

  // 5. Clear selection -> Overview shows Detected Closed Wall Loop -> 1-click Add Interior Slab
  await inspector.getByRole('button', { name: 'Clear selection', exact: true }).click();
  await expect(inspector.getByText(/Closed Wall Loop Detected/)).toBeVisible();
  await inspector.getByRole('button', { name: /Add Interior Slab/ }).click();
  await expect(inspector.getByText('Concrete Slab', { exact: true })).toBeVisible();

  // 6. Verify live Quantities tab shows Concrete, Waterproofing, Insulation, Drainage, Granular
  await inspector.getByRole('tab', { name: 'Quantities', exact: true }).click();
  const qPanel = inspector.getByLabel('Foundation quantities panel');
  await expect(qPanel).toContainText('foundation.wall.concrete');
  await expect(qPanel).toContainText('foundation.footing.strip.concrete');
  await expect(qPanel).toContainText('foundation.slab.concrete');
  await expect(qPanel).toContainText('foundation.waterproofing.area');
  await expect(qPanel).toContainText('foundation.insulation.area');
  await expect(qPanel).toContainText('foundation.drainage.length');

  // 7. Verify Undo/Redo (Ctrl+Z removes interior slab, Ctrl+Y restores it)
  await page.keyboard.press('Control+z');
  await expect(qPanel).not.toContainText('foundation.slab.concrete');
  await page.keyboard.press('Control+y');
  await expect(qPanel).toContainText('foundation.slab.concrete');

  // 8. Verify C.2 Takeoff Report renders Foundation & Concrete package cleanly
  await page.getByRole('button', { name: /Takeoff Report/i }).click();
  await expect(page.getByText(/Foundation & Concrete/i).first()).toBeVisible();

  expect(errors).toEqual([]);
});

test('Foundation Option B: 3-wall addition with angled walls, standalone slab, pad footing & trimmed 4 specialist tools', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await addFoundationWorkspace(page, 'Addition Foundation');
  const canvas = page.locator('canvas').first();
  const palette = page.getByRole('complementary', { name: 'Foundation tool palette' });
  const inspector = page.getByRole('complementary', { name: 'Foundation inspector' });

  // Verify trimmed 4-tool SPECIALIST DRAWING TOOLS
  await palette.getByRole('button', { name: 'Specialist drawing tools', exact: true }).click();
  await expect(palette.getByRole('button', { name: 'Area excavation', exact: true })).toBeVisible();
  await expect(palette.getByRole('button', { name: 'Trench excavation', exact: true })).toBeVisible();
  await expect(palette.getByRole('button', { name: 'Backfill', exact: true })).toBeVisible();
  await expect(palette.getByRole('button', { name: 'Granular base', exact: true })).toBeVisible();
  await expect(palette.getByRole('button', { name: 'Waterproofing', exact: true })).toHaveCount(0);
  await expect(palette.getByRole('button', { name: 'Drainage', exact: true })).toHaveCount(0);

  // Draw 3-wall addition using Draw foundation wall [W] with Hold-S for an angled segment
  await palette.getByRole('button', { name: 'Draw foundation wall', exact: true }).click();
  await canvas.click({ position: { x: 240, y: 200 } });
  await canvas.click({ position: { x: 460, y: 200 } });
  await page.keyboard.down('s');
  await canvas.click({ position: { x: 520, y: 310 } });
  await page.keyboard.up('s');
  await canvas.click({ position: { x: 240, y: 310 } });
  await page.keyboard.press('Escape');

  // Draw standalone slab & pad footing inside the 3-wall addition
  await palette.getByRole('button', { name: 'FOUNDATION COMPONENTS', exact: true }).click();
  await palette.getByRole('button', { name: 'Draw rectangular slab', exact: true }).click();
  await canvas.click({ position: { x: 260, y: 220 } });
  await canvas.click({ position: { x: 440, y: 295 } });

  await palette.getByRole('button', { name: 'Draw rectangular pad footing', exact: true }).click();
  await canvas.click({ position: { x: 330, y: 240 } });
  await canvas.click({ position: { x: 370, y: 280 } });

  // Draw Area excavation specialist tool and verify Geometry tab shows Traced Area
  await palette.getByRole('button', { name: 'Area excavation', exact: true }).click();
  await canvas.click({ position: { x: 210, y: 170 } });
  await canvas.click({ position: { x: 550, y: 350 } });
  await inspector.getByRole('tab', { name: 'Geometry', exact: true }).click();
  await expect(inspector).toContainText('Traced Area');

  // Verify Quantities tab has zero unquantified/pending warnings
  await inspector.getByRole('tab', { name: 'Quantities', exact: true }).click();
  const qPanel = inspector.getByLabel('Foundation quantities panel');
  await expect(qPanel).toContainText('foundation.wall.concrete');
  await expect(qPanel).toContainText('foundation.slab.concrete');
  await expect(qPanel).toContainText('foundation.footing.pad.concrete');
  await expect(qPanel).toContainText('foundation.excavation.volume');
  await expect(qPanel.getByText('Pending')).toHaveCount(0);

  expect(errors).toEqual([]);
});
