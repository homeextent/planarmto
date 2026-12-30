import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { ProjectDocument } from '../../src/engine/projectDocument';
import type { FoundationEntity } from '../../src/engine/measurements/measurementTypes';

async function foundationSnapshot(page: Page): Promise<ProjectDocument> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTitle('Save Project JSON', { exact: true }).click(),
  ]);
  const path = await download.path();
  if (!path) throw new Error('Missing JSON download');
  return JSON.parse(await readFile(path, 'utf8'));
}

const foundationOf = (doc: ProjectDocument) =>
  doc.workspaces.find((w) => w.type === 'foundation')!.measurements as FoundationEntity[];

async function dragOnCanvas(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number }
) {
  const box = await page.locator('canvas').first().boundingBox();
  if (!box) throw new Error('Missing canvas bounding box');
  await page.mouse.move(box.x + from.x, box.y + from.y);
  await page.mouse.down();
  await page.mouse.move(box.x + to.x, box.y + to.y, { steps: 6 });
  await page.mouse.up();
}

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

test('Foundation Option B: 3-wall addition with angled walls, standalone slab, pad footing & Granular base (earthworks migrated to Site)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await addFoundationWorkspace(page, 'Addition Foundation');
  const canvas = page.locator('canvas').first();
  const palette = page.getByRole('complementary', { name: 'Foundation tool palette' });
  const inspector = page.getByRole('complementary', { name: 'Foundation inspector' });

  // Verify Granular base retained and earthwork tools migrated to Site (SITE-C1D-A)
  await palette.getByRole('button', { name: 'Specialist drawing tools', exact: true }).click();
  await expect(palette.getByRole('button', { name: 'Granular base', exact: true })).toBeVisible();
  await expect(palette.getByRole('button', { name: 'Area excavation', exact: true })).toHaveCount(0);
  await expect(palette.getByRole('button', { name: 'Trench excavation', exact: true })).toHaveCount(0);
  await expect(palette.getByRole('button', { name: 'Backfill', exact: true })).toHaveCount(0);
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

  // Draw Granular base specialist tool and verify Geometry tab shows Traced Area
  await palette.getByRole('button', { name: 'Granular base', exact: true }).click();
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
  await expect(qPanel).toContainText('foundation.granular.volume');
  await expect(qPanel.getByText('Pending')).toHaveCount(0);

  expect(errors).toEqual([]);
});

test('CAD-EDIT-R1: Foundation rigid Select & Move drag (walls + attached layers & slab + under-layers), Escape cancel, single Undo/Redo & idle Dimensions HUD', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await addFoundationWorkspace(page, 'Rigid Move Foundation');
  const canvas = page.locator('canvas').first();
  const palette = page.getByRole('complementary', { name: 'Foundation tool palette' });
  const inspector = page.getByRole('complementary', { name: 'Foundation inspector' });

  // 1. Idle Dimensions input must be hidden in Select & Move
  await expect(page.getByLabel('Dimensions', { exact: true })).toHaveCount(0);

  // 2. Dimensions input appears during active drafting and hides again on commit
  await palette.getByRole('button', { name: 'Rectangle foundation', exact: true }).click();
  await canvas.click({ position: { x: 240, y: 180 } });
  await expect(page.getByLabel('Dimensions', { exact: true })).toBeVisible();
  await canvas.click({ position: { x: 480, y: 340 } });
  await expect(page.getByLabel('Dimensions', { exact: true })).toHaveCount(0);

  // Add exterior waterproofing so walls carry multiple attached child layers
  await inspector.getByRole('button', { name: /Waterproofing & Exterior Insulation/ }).click();
  await inspector.getByLabel('Enable exterior waterproofing').check();

  // Record baseline wall + attached footing/waterproofing coordinates & quantities
  await inspector.getByRole('tab', { name: 'Quantities', exact: true }).click();
  const qPanel = inspector.getByLabel('Foundation quantities panel');
  const beforeQuantitiesText = await qPanel.textContent();
  const beforeDoc = await foundationSnapshot(page);
  const beforeEntities = foundationOf(beforeDoc);
  const beforeWalls = beforeEntities.filter((e) => e.kind === 'foundationWall');
  expect(beforeWalls.length).toBe(4);
  const origWall0Start = 'start' in beforeWalls[0] ? { ...beforeWalls[0].start } : { x: 0, y: 0 };

  // 3. Escape mid-drag cancels without mutating committed geometry
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Missing canvas bounding box');
  await page.mouse.move(box.x + 360, box.y + 180);
  await page.mouse.down();
  await page.mouse.move(box.x + 440, box.y + 240, { steps: 5 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  const afterEscWalls = foundationOf(await foundationSnapshot(page)).filter(
    (e) => e.kind === 'foundationWall'
  );
  expect('start' in afterEscWalls[0] && afterEscWalls[0].start).toEqual(origWall0Start);

  // 4. Drag the 4 selected walls together: all 4 walls + attached footings + waterproofing move atomically
  await dragOnCanvas(page, { x: 360, y: 180 }, { x: 456, y: 228 });
  const afterMoveEntities = foundationOf(await foundationSnapshot(page));
  const afterMoveWalls = afterMoveEntities.filter((e) => e.kind === 'foundationWall');
  const movedW0 = afterMoveWalls.find((w) => w.id === beforeWalls[0].id)!;
  expect('start' in movedW0).toBe(true);
  if ('start' in movedW0) {
    expect(Math.hypot(movedW0.start.x - origWall0Start.x, movedW0.start.y - origWall0Start.y)).toBeGreaterThan(2);
    // Attached footing and waterproofing must stay strictly aligned with parent wall
    for (const child of afterMoveEntities.filter(
      (e) => e.foundation?.attachedToWallId === movedW0.id
    )) {
      expect('start' in child).toBe(true);
      if ('start' in child) {
        expect(child.start.x).toBeCloseTo(movedW0.start.x, 6);
        expect(child.start.y).toBeCloseTo(movedW0.start.y, 6);
      }
    }
  }
  // Quantities remain strictly invariant after rigid move
  expect(await qPanel.textContent()).toEqual(beforeQuantitiesText);

  // 5. Single Ctrl+Z restores original coordinates; Ctrl+Y redoes
  await page.keyboard.press('Control+z');
  const undoneWall0 = foundationOf(await foundationSnapshot(page)).find(
    (e) => e.id === beforeWalls[0].id
  )!;
  expect('start' in undoneWall0 && undoneWall0.start.x).toBeCloseTo(origWall0Start.x, 6);
  expect('start' in undoneWall0 && undoneWall0.start.y).toBeCloseTo(origWall0Start.y, 6);

  await page.keyboard.press('Control+y');
  const redoneWall0 = foundationOf(await foundationSnapshot(page)).find(
    (e) => e.id === beforeWalls[0].id
  )!;
  if ('start' in movedW0 && 'start' in redoneWall0) {
    expect(redoneWall0.start.x).toBeCloseTo(movedW0.start.x, 6);
    expect(redoneWall0.start.y).toBeCloseTo(movedW0.start.y, 6);
  }

  // 6. Standalone slab with attached granular base drags atomically without detaching under-layer
  await palette.getByRole('button', { name: 'FOUNDATION COMPONENTS', exact: true }).click();
  await palette.getByRole('button', { name: 'Draw rectangular slab', exact: true }).click();
  await canvas.click({ position: { x: 140, y: 380 } });
  await canvas.click({ position: { x: 260, y: 460 } });
  const beforeSlab = foundationOf(await foundationSnapshot(page)).find((e) => e.kind === 'slab')!;
  const origSlabPt0 = 'polygon' in beforeSlab ? { ...beforeSlab.polygon[0] } : { x: 0, y: 0 };

  await dragOnCanvas(page, { x: 200, y: 420 }, { x: 272, y: 444 });
  const afterSlabEntities = foundationOf(await foundationSnapshot(page));
  const movedSlab = afterSlabEntities.find((e) => e.id === beforeSlab.id)!;
  expect('polygon' in movedSlab).toBe(true);
  if ('polygon' in movedSlab) {
    expect(Math.hypot(movedSlab.polygon[0].x - origSlabPt0.x, movedSlab.polygon[0].y - origSlabPt0.y)).toBeGreaterThan(1.5);
    const attachedGranular = afterSlabEntities.find(
      (e) => e.foundation?.attachedToWallId === movedSlab.id
    )!;
    expect(attachedGranular && 'polygon' in attachedGranular).toBe(true);
    if (attachedGranular && 'polygon' in attachedGranular) {
      expect(attachedGranular.polygon[0].x).toBeCloseTo(movedSlab.polygon[0].x, 6);
      expect(attachedGranular.polygon[0].y).toBeCloseTo(movedSlab.polygon[0].y, 6);
    }
  }

  expect(errors).toEqual([]);
});

test('FND-BLK-PIER-R1: CMU block walls + opening deduction + poured strip footings, mixed poured/CMU select, single-click helical piers + rigid drag + UX-HIST-01 + C.2 Takeoff', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await addFoundationWorkspace(page, 'CMU & Pier Foundation');
  const canvas = page.locator('canvas').first();
  const palette = page.getByRole('complementary', { name: 'Foundation tool palette' });
  const inspector = page.getByRole('complementary', { name: 'Foundation inspector' });

  // 1. Draw rectangular CMU foundation (10" Concrete Block, strip footing enabled)
  await palette.getByRole('button', { name: 'Rectangle foundation', exact: true }).click();
  await palette.getByLabel('Default wall construction').selectOption('concrete block');
  await palette.getByLabel('Default wall thickness').selectOption(String(10 / 12));
  await canvas.click({ position: { x: 240, y: 170 } });
  await canvas.click({ position: { x: 520, y: 330 } });

  // 4 CMU walls selected -> verify Concrete block (CMU) summary & wall construction control
  const wallsCardBtn = inspector.getByRole('button', { name: /Foundation Walls \(4\)/ });
  await expect(wallsCardBtn).toContainText('Concrete block (CMU)');
  await wallsCardBtn.click();
  await expect(inspector.getByLabel('Wall construction')).toHaveValue('concrete block');

  // Toggle waterproofing & drainage on CMU walls
  await inspector.getByRole('button', { name: /Waterproofing & Exterior Insulation/ }).click();
  await inspector.getByLabel('Enable exterior waterproofing').check();
  await inspector.getByRole('button', { name: /Perimeter Weeping Tile \/ Drainage/ }).click();
  await inspector.getByLabel('Enable perimeter drainage').check();

  // Verify Quantities shows CMU SF + poured strip footing CY + waterproofing + drainage, and ZERO poured wall concrete CY
  await inspector.getByRole('tab', { name: 'Quantities', exact: true }).click();
  const qPanel = inspector.getByLabel('Foundation quantities panel');
  await expect(qPanel).toContainText('foundation.wall.cmu.10in.sf');
  await expect(qPanel).toContainText('foundation.footing.strip.concrete');
  await expect(qPanel).toContainText('foundation.waterproofing.area');
  await expect(qPanel).toContainText('foundation.drainage.length');
  await expect(qPanel).not.toContainText('foundation.wall.concrete');

  // 2. Select single top CMU wall -> add an opening, then switch it to Poured Concrete -> mixed multi-select shows "Mixed"
  await inspector.getByRole('tab', { name: 'Construction', exact: true }).click();
  await inspector.getByRole('button', { name: 'Clear selection', exact: true }).click();
  await canvas.click({ position: { x: 380, y: 170 } });
  const singleWallBtn = inspector.getByRole('button', { name: /Foundation Walls \(1\)/ });
  await expect(singleWallBtn).toContainText('Concrete block (CMU)');
  await singleWallBtn.click();
  await inspector.getByRole('button', { name: /Add Opening/ }).click();
  await inspector.getByRole('button', { name: 'Save Opening', exact: true }).click();
  await expect(inspector.getByText(/Wall Openings \(1\)/)).toBeVisible();
  await inspector.getByLabel('Wall construction').selectOption('poured concrete');
  await expect(singleWallBtn).toContainText('Poured concrete');

  // Clear selection -> select all 4 walls (1 poured + 3 CMU) -> Wall construction shows Mixed & editing height preserves both
  await inspector.getByRole('button', { name: 'Clear selection', exact: true }).click();
  await inspector.getByRole('button', { name: /Select all 4 foundation walls/ }).click();
  const mixedWallsBtn = inspector.getByRole('button', { name: /Foundation Walls \(4\)/ });
  await expect(mixedWallsBtn).toContainText('Mixed');
  await mixedWallsBtn.click();
  await expect(inspector.getByLabel('Wall construction')).toHaveValue('');
  await inspector.getByLabel('Wall height').fill('9');
  // Switch all 4 back to Concrete Block (CMU) cleanly
  await inspector.getByLabel('Wall construction').selectOption('concrete block');
  await expect(mixedWallsBtn).toContainText('Concrete block (CMU)');

  // 3. Place Helical Piers via FOUNDATION COMPONENTS (idle Dimensions HUD stays hidden)
  await palette.getByRole('button', { name: 'FOUNDATION COMPONENTS', exact: true }).click();
  await palette.getByRole('button', { name: 'Place helical pier', exact: true }).click();
  await expect(page.getByLabel('Dimensions', { exact: true })).toHaveCount(0);
  await expect(palette.getByLabel('Default helical pier specification')).toBeVisible();

  await canvas.click({ position: { x: 310, y: 240 } });
  await expect(page.getByLabel('Dimensions', { exact: true })).toHaveCount(0);
  await canvas.click({ position: { x: 430, y: 240 } });
  await page.keyboard.press('Escape');

  // Edit second pier count, spec, and verify FoundationPierCard controls
  const pierCardBtn = inspector.getByRole('button', { name: /Helical Piers \(1\)/ });
  await expect(pierCardBtn).toBeVisible();
  await pierCardBtn.click();
  await inspector.getByLabel('Helical pier specification').selectOption('helical pier heavy');
  await inspector.getByLabel('Helical pier count').fill('3');
  await expect(pierCardBtn).toContainText('3 EA');

  // Record pier coordinates, test Escape mid-drag cancel, then rigid-drag pier + Ctrl+Z / Ctrl+Y UX-HIST-01 retention
  const beforePierDoc = await foundationSnapshot(page);
  const beforePiers = foundationOf(beforePierDoc).filter((e) => e.kind === 'foundationPier');
  expect(beforePiers.length).toBe(2);
  const targetPier = beforePiers[1];
  const origPoint = targetPier.kind === 'foundationPier' ? { ...targetPier.point } : { x: 0, y: 0 };

  const box = await canvas.boundingBox();
  if (!box) throw new Error('Missing canvas bounding box');
  await page.mouse.move(box.x + 430, box.y + 240);
  await page.mouse.down();
  await page.mouse.move(box.x + 480, box.y + 280, { steps: 5 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  const afterEscPier = foundationOf(await foundationSnapshot(page)).find((e) => e.id === targetPier.id)!;
  expect(afterEscPier.kind === 'foundationPier' && afterEscPier.point).toEqual(origPoint);

  // Rigid-drag pier to new location
  await dragOnCanvas(page, { x: 430, y: 240 }, { x: 478, y: 288 });
  const movedPier = foundationOf(await foundationSnapshot(page)).find((e) => e.id === targetPier.id)!;
  expect(movedPier.kind === 'foundationPier').toBe(true);
  if (movedPier.kind === 'foundationPier') {
    expect(Math.hypot(movedPier.point.x - origPoint.x, movedPier.point.y - origPoint.y)).toBeGreaterThan(1.5);
  }

  // UX-HIST-01: Single Ctrl+Z restores original coordinates AND retains pier selection; Ctrl+Y redoes
  await page.keyboard.press('Control+z');
  await expect(inspector.getByRole('button', { name: /Helical Piers \(1\)/ })).toBeVisible();
  const undonePier = foundationOf(await foundationSnapshot(page)).find((e) => e.id === targetPier.id)!;
  expect(undonePier.kind === 'foundationPier' && undonePier.point.x).toBeCloseTo(origPoint.x, 6);
  await page.keyboard.press('Control+y');
  await expect(inspector.getByRole('button', { name: /Helical Piers \(1\)/ })).toBeVisible();

  // 4. Verify Quantities tab & C.2 Takeoff Report render CMU blocks (16"×8"), Strip Footings, and Helical Piers cleanly
  await inspector.getByRole('tab', { name: 'Quantities', exact: true }).click();
  await expect(qPanel).toContainText('foundation.wall.cmu.10in.sf');
  await expect(qPanel).toContainText('foundation.pier.helical.standard.ea');
  await expect(qPanel).toContainText('foundation.pier.helical.heavy.ea');

  await page.getByRole('button', { name: /Takeoff Report/i }).click();
  await expect(page.getByText(/10" Concrete Block \(CMU\) Wall/i).first()).toBeVisible();
  await expect(page.getByText(/blocks \(16"×8"\)/i).first()).toBeVisible();
  await expect(page.getByText(/Helical Pier — Heavy-Duty Structural/i).first()).toBeVisible();

  expect(errors).toEqual([]);
});
