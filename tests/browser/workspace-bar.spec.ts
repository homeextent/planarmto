import { test, expect } from '@playwright/test';

test('WorkspaceBar: Type: Name tabs, centered Add workspace modal, action cluster, and no obsolete C.2 banner', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');

  const wsGroup = page.getByRole('group', { name: 'Select workspace' });
  await expect(wsGroup.getByRole('button', { name: 'Floor: Level 1', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // Obsolete pre-C.2 preview banner must not be shown
  await expect(page.getByText(/unavailable until C\.2/i)).toHaveCount(0);

  // Action cluster buttons are visible
  await expect(page.getByRole('button', { name: 'Move workspace left', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Move workspace right', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Rename', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeDisabled();

  // Centered Add Workspace modal opens, dismisses on Escape, and creates typed workspaces cleanly
  await page.getByRole('button', { name: '+ Add workspace', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add workspace' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  for (const [type, name, expectedLabel] of [
    ['roof', 'Main Roof', 'Roof: Main Roof'],
    ['foundation', 'Garage Foundation', 'Foundation: Garage Foundation'],
    ['elevation', 'Front Elevation', 'Elevation: Front Elevation'],
  ] as const) {
    await page.getByRole('button', { name: '+ Add workspace', exact: true }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Workspace type').selectOption(type);
    await dialog.getByLabel('New workspace name').fill(name);
    await dialog.getByRole('button', { name: 'Create', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(wsGroup.getByRole('button', { name: expectedLabel, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText(/unavailable until C\.2/i)).toHaveCount(0);
  }

  // Move left / right and delete button enabled once multiple workspaces exist
  await expect(page.getByRole('button', { name: 'Move workspace left', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeEnabled();

  expect(errors).toEqual([]);
});
