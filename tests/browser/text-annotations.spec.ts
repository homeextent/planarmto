import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { ProjectDocument } from '../../src/engine/projectDocument';

async function projectSnapshot(page: Page): Promise<ProjectDocument> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTitle('Save Project JSON', { exact: true }).click(),
  ]);
  const path = await download.path();
  if (!path) throw new Error('Expected downloaded JSON snapshot');
  return JSON.parse(await readFile(path, 'utf8')) as ProjectDocument;
}

async function verifyUniversalTextAnnotationWorkflow(
  page: Page,
  workspaceType: 'floor' | 'elevation' | 'roof' | 'foundation'
) {
  await page.getByRole('button', { name: 'Text Label / Note', exact: true }).click();
  await page.locator('canvas').first().click({ position: { x: 320, y: 260 } });

  const dialog = page.getByRole('dialog', { name: 'Text annotation properties' });
  await expect(dialog).toBeVisible();

  // Floor and Elevation must not render duplicate legacy note cards
  if (workspaceType === 'floor') {
    await expect(page.getByText('Plan Note', { exact: true })).toHaveCount(0);
  }
  if (workspaceType === 'elevation') {
    await expect(page.getByText('Drawing Note', { exact: true })).toHaveCount(0);
  }

  // Edit multiline note text, font size, accent color, and 45-degree orientation
  await dialog.getByLabel('Note Text', { exact: true }).fill('Line 1\nLine 2 Spec');
  await dialog.getByLabel('Font Size', { exact: true }).selectOption('24');
  await dialog.getByRole('button', { name: 'Amber', exact: true }).click();
  await dialog.getByRole('button', { name: 'Rotate text 45 degrees', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Rotate text 45 degrees', exact: true })).toContainText('45°');

  // Verify persisted CadAnnotation state in Schema v3 projectSnapshot
  const saved = await projectSnapshot(page);
  const workspace = saved.workspaces.find((w) => w.type === workspaceType);
  expect(workspace).toBeTruthy();
  const annotations = workspace!.geometry.annotations || [];
  expect(annotations).toHaveLength(1);
  expect(annotations[0]).toMatchObject({
    text: 'Line 1\nLine 2 Spec',
    fontSize: 24,
    color: '#fbbf24',
    rotation: 45,
  });

  // Delete via Delete Text button, then verify Undo restores and Redo reapplies
  await dialog.getByRole('button', { name: 'Delete Text', exact: true }).click();
  await expect(dialog).toHaveCount(0);

  const afterDelete = await projectSnapshot(page);
  expect(afterDelete.workspaces.find((w) => w.type === workspaceType)!.geometry.annotations || []).toHaveLength(0);

  await page.getByTitle('Undo (Ctrl+Z)', { exact: true }).click();
  const afterUndo = await projectSnapshot(page);
  const restored = afterUndo.workspaces.find((w) => w.type === workspaceType)!.geometry.annotations || [];
  expect(restored).toHaveLength(1);
  expect(restored[0].text).toBe('Line 1\nLine 2 Spec');

  await page.getByTitle('Redo (Ctrl+Y)', { exact: true }).click();
  const afterRedo = await projectSnapshot(page);
  expect(afterRedo.workspaces.find((w) => w.type === workspaceType)!.geometry.annotations || []).toHaveLength(0);
}

test('UWS-ANN-01: universal Text Annotation Properties popover works across Floor, Elevation, Roof, and Foundation', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');

  // 1. Floor
  await verifyUniversalTextAnnotationWorkflow(page, 'floor');

  // 2. Exterior Elevation
  await page.getByRole('button', { name: '+ Add workspace', exact: true }).click();
  await page.getByLabel('Workspace type').selectOption('elevation');
  await page.getByLabel('New workspace name').fill('Front Elevation');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await verifyUniversalTextAnnotationWorkflow(page, 'elevation');

  // 3. Roof
  await page.getByRole('button', { name: '+ Add workspace', exact: true }).click();
  await page.getByLabel('Workspace type').selectOption('roof');
  await page.getByLabel('New workspace name').fill('Main Roof');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await verifyUniversalTextAnnotationWorkflow(page, 'roof');

  // 4. Foundation
  await page.getByRole('button', { name: '+ Add workspace', exact: true }).click();
  await page.getByLabel('Workspace type').selectOption('foundation');
  await page.getByLabel('New workspace name').fill('Main Foundation');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await verifyUniversalTextAnnotationWorkflow(page, 'foundation');

  expect(errors).toEqual([]);
});
