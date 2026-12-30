import { test, expect } from '@playwright/test';

test('UWS-GUI-15: Floor, Elevation, Roof, and Foundation share symmetric w-64 left tool palettes', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');

  // 1. Floor (CAD Tool Palette)
  const floorPalette = page.getByLabel('CAD tool palette');
  await expect(floorPalette.getByRole('heading', { name: 'CAD Tool Palette' })).toBeVisible();
  expect(Math.round((await floorPalette.boundingBox())!.width)).toBe(256);
  await expect(floorPalette.getByRole('button', { name: 'DRAFTING & GEOMETRY', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(floorPalette.getByRole('button', { name: 'Tape Measure', exact: true })).toBeVisible();
  await expect(floorPalette.getByRole('button', { name: 'Text Label / Note', exact: true })).toBeVisible();

  // 2. Exterior Elevation
  await page.getByRole('button', { name: '+ Add workspace', exact: true }).click();
  await page.getByLabel('Workspace type').selectOption('elevation');
  await page.getByLabel('New workspace name').fill('Front Elevation');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  const elevPalette = page.getByLabel('Elevation tool palette');
  await expect(elevPalette.getByRole('heading', { name: 'Elevation Tool Palette' })).toBeVisible();
  expect(Math.round((await elevPalette.boundingBox())!.width)).toBe(256);
  await expect(elevPalette.getByRole('button', { name: 'DRAFTING & GEOMETRY', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(elevPalette.getByRole('button', { name: 'Tape Measure', exact: true })).toBeVisible();
  await expect(elevPalette.getByRole('button', { name: 'Text Label / Note', exact: true })).toBeVisible();

  // 3. Roof
  await page.getByRole('button', { name: '+ Add workspace', exact: true }).click();
  await page.getByLabel('Workspace type').selectOption('roof');
  await page.getByLabel('New workspace name').fill('Main Roof');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  const roofPalette = page.getByLabel('Roof tool palette');
  await expect(roofPalette.getByRole('heading', { name: 'Roof Tool Palette' })).toBeVisible();
  expect(Math.round((await roofPalette.boundingBox())!.width)).toBe(256);
  await expect(roofPalette.getByRole('button', { name: 'DRAFTING & GEOMETRY', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(roofPalette.getByRole('button', { name: 'Create roof assembly', exact: true })).toBeVisible();
  await expect(roofPalette.getByRole('button', { name: 'Rectangular roof plane', exact: true })).toBeVisible();
  await expect(roofPalette.getByRole('button', { name: 'Polygon roof plane', exact: true })).toBeVisible();
  await expect(roofPalette.getByRole('button', { name: 'Select & Move', exact: true })).toBeVisible();
  await expect(roofPalette.getByRole('button', { name: 'Tape Measure', exact: true })).toBeVisible();
  await expect(roofPalette.getByRole('button', { name: 'Text Label / Note', exact: true })).toBeVisible();

  const roofComponentsBtn = roofPalette.getByRole('button', { name: 'ROOF COMPONENTS', exact: true });
  await expect(roofComponentsBtn).toHaveAttribute('aria-expanded', 'false');
  await expect(roofPalette.getByRole('button', { name: 'Classify edge', exact: true })).toHaveCount(0);
  await roofComponentsBtn.click();
  await expect(roofComponentsBtn).toHaveAttribute('aria-expanded', 'true');
  await expect(roofPalette.getByRole('button', { name: 'Classify edge', exact: true })).toBeVisible();

  const roofSpecialistBtn = roofPalette.getByRole('button', { name: 'Specialist Drawing Tools', exact: true });
  await expect(roofSpecialistBtn).toHaveAttribute('aria-expanded', 'false');
  await roofSpecialistBtn.click();
  await expect(roofPalette.getByRole('button', { name: 'Edit vertex', exact: true })).toBeVisible();

  // 4. Foundation
  await page.getByRole('button', { name: '+ Add workspace', exact: true }).click();
  await page.getByLabel('Workspace type').selectOption('foundation');
  await page.getByLabel('New workspace name').fill('Main Foundation');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  const foundationPalette = page.getByLabel('Foundation tool palette');
  await expect(foundationPalette.getByRole('heading', { name: 'Foundation Tool Palette' })).toBeVisible();
  expect(Math.round((await foundationPalette.boundingBox())!.width)).toBe(256);
  await expect(foundationPalette.getByRole('button', { name: 'DRAFTING & GEOMETRY', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(foundationPalette.getByRole('button', { name: 'Rectangle foundation', exact: true })).toBeVisible();
  await expect(foundationPalette.getByRole('button', { name: 'Polygon foundation perimeter', exact: true })).toBeVisible();
  await expect(foundationPalette.getByRole('button', { name: 'Draw foundation wall', exact: true })).toBeVisible();
  await expect(foundationPalette.getByRole('button', { name: 'Select & Move', exact: true })).toBeVisible();
  await expect(foundationPalette.getByRole('button', { name: 'Tape Measure', exact: true })).toBeVisible();
  await expect(foundationPalette.getByRole('button', { name: 'Text Label / Note', exact: true })).toBeVisible();

  const foundationComponentsBtn = foundationPalette.getByRole('button', { name: 'FOUNDATION COMPONENTS', exact: true });
  await expect(foundationComponentsBtn).toHaveAttribute('aria-expanded', 'false');
  await expect(foundationPalette.getByRole('button', { name: 'Draw rectangular slab', exact: true })).toHaveCount(0);
  await expect(foundationPalette.getByRole('button', { name: 'Place helical pier', exact: true })).toHaveCount(0);
  await foundationComponentsBtn.click();
  await expect(foundationComponentsBtn).toHaveAttribute('aria-expanded', 'true');
  await expect(foundationPalette.getByRole('button', { name: 'Draw rectangular slab', exact: true })).toBeVisible();
  await expect(foundationPalette.getByRole('button', { name: 'Draw rectangular pad footing', exact: true })).toBeVisible();
  await expect(foundationPalette.getByRole('button', { name: 'Place helical pier', exact: true })).toBeVisible();

  const foundationSpecialistBtn = foundationPalette.getByRole('button', { name: 'Specialist drawing tools', exact: true });
  await expect(foundationSpecialistBtn).toHaveAttribute('aria-expanded', 'false');
  await foundationSpecialistBtn.click();
  await expect(foundationPalette.getByRole('button', { name: 'Granular base', exact: true })).toBeVisible();
  await expect(foundationPalette.getByRole('button', { name: 'Trench excavation', exact: true })).toHaveCount(0);
  await expect(foundationPalette.getByRole('button', { name: 'Strip footing', exact: true })).toHaveCount(0);

  // 5. Site (SITE-C1D-A)
  await page.getByRole('button', { name: '+ Add workspace', exact: true }).click();
  await page.getByLabel('Workspace type').selectOption('site');
  await page.getByLabel('New workspace name').fill('Main Site');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  const sitePalette = page.getByLabel('Site tool palette');
  await expect(sitePalette.getByRole('heading', { name: 'Site Tool Palette' })).toBeVisible();
  expect(Math.round((await sitePalette.boundingBox())!.width)).toBe(256);
  await expect(sitePalette.getByRole('button', { name: 'DRAFTING & GEOMETRY', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(sitePalette.getByRole('button', { name: 'Area Excavation', exact: true })).toBeVisible();
  await expect(sitePalette.getByRole('button', { name: 'Trench Excavation', exact: true })).toBeVisible();
  await expect(sitePalette.getByRole('button', { name: 'Backfill & Fill', exact: true })).toBeVisible();
  await expect(sitePalette.getByRole('button', { name: 'Select & Move', exact: true })).toBeVisible();
  await expect(sitePalette.getByRole('button', { name: 'Tape Measure', exact: true })).toBeVisible();
  await expect(sitePalette.getByRole('button', { name: 'Text Label / Note', exact: true })).toBeVisible();

  const hardscapeGroupBtn = sitePalette.getByRole('button', { name: 'HARDSCAPE & PAVING', exact: true });
  await expect(hardscapeGroupBtn).toHaveAttribute('aria-expanded', 'false');
  await hardscapeGroupBtn.click();
  await expect(sitePalette.getByRole('button', { name: 'Rectangular Hardscape / Paving', exact: true })).toBeVisible();

  const landscapeGroupBtn = sitePalette.getByRole('button', { name: 'GRADING & LANDSCAPE', exact: true });
  await expect(landscapeGroupBtn).toHaveAttribute('aria-expanded', 'false');
  await landscapeGroupBtn.click();
  await expect(sitePalette.getByRole('button', { name: 'Rectangular Grading / Landscape', exact: true })).toBeVisible();

  const structuresGroupBtn = sitePalette.getByRole('button', { name: 'SITE STRUCTURES & DRAINAGE', exact: true });
  await expect(structuresGroupBtn).toHaveAttribute('aria-expanded', 'false');
  await structuresGroupBtn.click();
  await expect(sitePalette.getByRole('button', { name: 'Retaining Wall', exact: true })).toBeVisible();
  await expect(sitePalette.getByRole('button', { name: 'Fencing', exact: true })).toBeVisible();

  const decksGroupBtn = sitePalette.getByRole('button', { name: 'DECKS & RAILINGS', exact: true });
  await expect(decksGroupBtn).toHaveAttribute('aria-expanded', 'false');
  await decksGroupBtn.click();
  await expect(sitePalette.getByRole('button', { name: 'Rectangular Deck', exact: true })).toBeVisible();
  await expect(sitePalette.getByRole('button', { name: 'Classify Deck Edge', exact: true })).toBeVisible();

  const pointsGroupBtn = sitePalette.getByRole('button', { name: 'SITE FEATURES & POINTS', exact: true });
  await expect(pointsGroupBtn).toHaveAttribute('aria-expanded', 'false');
  await pointsGroupBtn.click();
  await expect(sitePalette.getByRole('button', { name: 'Catch Basin / Yard Drain', exact: true })).toBeVisible();

  expect(errors).toEqual([]);
});
