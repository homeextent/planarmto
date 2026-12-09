import { test, expect } from '@playwright/test';

test.describe('C.2A Consolidated Material Takeoff Reporting', () => {
  test('mode switch preserves mounted drafting workspace non-destructively & shows 16ft plate snapping + trade filtering + manual items + Undo/Redo', async ({
    page,
  }) => {
    await page.goto('/');
    await page.waitForSelector('canvas');

    // Verify top-bar mode switch is visible in HeaderBar
    const draftingTab = page.getByTestId('mode-switch-drafting');
    const reportTab = page.getByTestId('mode-switch-report');
    await expect(draftingTab).toBeVisible();
    await expect(reportTab).toBeVisible();
    await expect(draftingTab).toHaveAttribute('aria-pressed', 'true');

    // Tag the mounted canvas DOM node to prove it is NOT unmounted across mode switches
    await page.evaluate(() => {
      const c = document.querySelector('canvas');
      if (c) (c as unknown as Record<string, string>).__c2aMountMarker = 'mounted-ok';
    });

    // Switch to Takeoff Report
    await reportTab.click();
    await expect(page.getByTestId('takeoff-report-view')).toBeVisible();
    await expect(reportTab).toHaveAttribute('aria-pressed', 'true');

    // Verify the drafting canvas stayed mounted in the DOM (hidden, not unmounted)
    const markerWhileInReport = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      return c ? (c as unknown as Record<string, string>).__c2aMountMarker : null;
    });
    expect(markerWhileInReport).toBe('mounted-ok');

    // Switch back to Drafting and verify the exact same canvas node is still mounted & visible
    await draftingTab.click();
    await expect(page.locator('canvas').first()).toBeVisible();
    const markerAfterReturn = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      return c ? (c as unknown as Record<string, string>).__c2aMountMarker : null;
    });
    expect(markerAfterReturn).toBe('mounted-ok');

    // Switch back to Takeoff Report to verify Trade Package Filtering & Empty State
    await reportTab.click();
    await expect(page.getByTestId('takeoff-report-view')).toBeVisible();

    // Filter to Site & Manual (empty by default -> explicit "Not Quantified", never 0 required)
    await page.getByTestId('trade-pill-site_manual').click();
    await expect(page.getByTestId('takeoff-empty-state')).toBeVisible();
    await expect(page.getByTestId('takeoff-empty-state')).toContainText('Not Quantified');

    // Add a Sourced Manual Item for Site
    await page.getByRole('button', { name: 'Add Manual Item' }).click();
    await page.getByPlaceholder(/3\/4" Clear Gravel/i).fill('Driveway Granular A Base');
    await page.getByPlaceholder('0.00').fill('18.5');
    await page.getByPlaceholder(/Site Plan A-01/i).fill('Site Plan A-01');
    await page.getByRole('dialog').getByRole('button', { name: 'Add Manual Item' }).click();

    // Verify the manual item appears with Manual (Sourced) badge
    await expect(page.getByTestId('takeoff-report-table')).toContainText('Driveway Granular A Base');
    await expect(page.getByTestId('takeoff-report-table')).toContainText('Manual (Sourced)');

    // Test Undo removes the manual item, and Redo restores it
    await page.getByTitle('Undo (Ctrl+Z)').click();
    await expect(page.getByTestId('takeoff-empty-state')).toBeVisible();
    await page.getByTitle('Redo (Ctrl+Y)').click();
    await expect(page.getByTestId('takeoff-report-table')).toContainText('Driveway Granular A Base');

    // Open Purchasing Rules and confirm plate stock length preset
    await page.getByRole('button', { name: 'Purchasing Rules' }).click();
    await expect(page.getByTestId('purchasing-rules-panel')).toBeVisible();
    await page.getByLabel('Plate stock length').selectOption('16');
    const confirmCheckbox = page
      .getByTestId('purchasing-rules-panel')
      .getByText('Confirm spec')
      .first();
    await confirmCheckbox.click();
  });

  test('C.2B Material Catalogue, optional Estimated Material Value pricing, separate Wall/Ceiling drywall rules & transient row-level export selection', async ({
    page,
  }) => {
    await page.goto('/');
    await page.waitForSelector('canvas');

    // Switch to Takeoff Report
    await page.getByTestId('mode-switch-report').click();
    await expect(page.getByTestId('takeoff-report-view')).toBeVisible();

    // Verify separate Wall Drywall (4x8) & Ceiling Drywall (4x10) presets in Purchasing Rules
    await page.getByRole('button', { name: 'Purchasing Rules' }).click();
    await expect(page.getByLabel('Wall drywall sheet size')).toHaveValue('32');
    await expect(page.getByLabel('Ceiling drywall sheet size')).toHaveValue('40');
    await page.getByRole('button', { name: 'Purchasing Rules' }).click();

    // Add two sourced manual items so we can test transient row-level selection + pricing
    await page.getByRole('button', { name: 'Add Manual Item' }).click();
    await page.getByPlaceholder(/3\/4" Clear Gravel/i).fill('Driveway Granular A');
    await page.getByPlaceholder('0.00').fill('10');
    await page.getByPlaceholder(/Site Plan A-01/i).fill('Site Plan A-01');
    await page.getByRole('dialog').getByRole('button', { name: 'Add Manual Item' }).click();

    await page.getByRole('button', { name: 'Add Manual Item' }).click();
    await page.getByPlaceholder(/3\/4" Clear Gravel/i).fill('Landscaping Topsoil');
    await page.getByPlaceholder('0.00').fill('5');
    await page.getByPlaceholder(/Site Plan A-01/i).fill('Site Plan A-01');
    await page.getByRole('dialog').getByRole('button', { name: 'Add Manual Item' }).click();

    // Open Material Catalogue & enter rate for Driveway Granular A only (leaving Topsoil unpriced -> never $0)
    await page.getByTestId('open-material-catalogue-btn').click();
    await expect(page.getByTestId('material-catalogue-modal')).toBeVisible();
    await page.getByLabel('Material rate for Driveway Granular A').fill('45.00');
    await page.getByTestId('save-catalogue-to-project').click();

    // Toggle Optional Material Pricing ON and verify Partial pricing completeness + $450.00
    await page.getByTestId('toggle-material-pricing').click();
    await expect(page.getByTestId('pricing-summary-banner')).toBeVisible();
    await expect(page.getByTestId('pricing-summary-banner')).toContainText('$450.00');
    await expect(page.getByTestId('pricing-summary-banner')).toContainText('Partial');

    // Deselect Landscaping Topsoil via transient row checkbox -> Filtered Selection banner + Complete pricing!
    await page.getByLabel('Include Landscaping Topsoil in export').uncheck();
    await expect(page.getByTestId('filtered-selection-banner')).toContainText('Filtered Selection (1 of 2 items)');
    await expect(page.getByTestId('pricing-summary-banner')).toContainText('Complete (1/1 priced)');

    // Open PDF / Print preview and verify Filtered Selection disclosure is shown
    await page.getByTestId('export-takeoff-pdf').click();
    await expect(page.getByTestId('takeoff-print-preview-modal')).toBeVisible();
    await expect(page.getByTestId('takeoff-print-document')).toContainText('Filtered Selection (1 of 2 items)');
    await expect(page.getByTestId('takeoff-print-document')).toContainText('Driveway Granular A');
    await expect(page.getByTestId('takeoff-print-document')).not.toContainText('Landscaping Topsoil');
  });

  test('C.2C Pre-seeded Master Catalogue on blank project, 3-tab Project Settings & Branding, and Quick Reference HelpModal', async ({
    page,
  }) => {
    await page.goto('/');
    await page.waitForSelector('canvas');

    // 1. Open Material Catalogue from Takeoff Report on blank project -> pre-seeded standard variants visible under real Trade Packages
    await page.getByTestId('mode-switch-report').click();
    await expect(page.getByTestId('takeoff-report-view')).toBeVisible();
    await page.getByTestId('open-material-catalogue-btn').click();
    await expect(page.getByTestId('material-catalogue-modal')).toBeVisible();
    await expect(page.getByTestId('material-catalogue-modal')).toContainText('3/4" T&G OSB Subfloor');
    await expect(page.getByTestId('material-catalogue-modal')).toContainText('Lumber & Framing');
    await expect(page.getByTestId('material-catalogue-modal')).not.toContainText('Saved Catalogue Variants');
    await page.getByLabel('Close Material Catalogue').click();
    await page.getByTestId('mode-switch-drafting').click();

    // 2. Open redesigned 3-tab Project Settings & Branding modal
    await page.getByTitle('Global Project & Engine Settings').click();
    await expect(page.getByTestId('project-settings-modal')).toBeVisible();

    // Verify Drafting Defaults tab (strictly 16" and 24" O.C., no 12")
    await expect(page.getByTestId('settings-panel-drafting')).toContainText('16" O.C.');
    await expect(page.getByTestId('settings-panel-drafting')).toContainText('24" O.C.');
    await expect(page.getByTestId('settings-panel-drafting')).not.toContainText('12" O.C.');

    // Switch to Project Info & Branding tab and fill Client Name & Jobsite Address
    await page.getByTestId('settings-tab-branding').click();
    await page.getByLabel('Client Name').fill('Smith Residence');
    await page.getByLabel('Jobsite Address').fill('42 Maple Crescent, Barrie ON');

    // Verify Scope & Exclusions tab -> exclude Site scope with reason
    await page.getByTestId('settings-tab-scope').click();
    await page.getByTestId('scope-exclude-site').check();
    await page.getByTestId('scope-reason-site').fill('Site work by owner');
    await page.getByTestId('save-project-settings').click();

    // Verify Site exclusion flows straight into Takeoff Report
    await page.getByTestId('mode-switch-report').click();
    await expect(page.getByTestId('takeoff-report-view')).toContainText('Site work by owner');

    // 3. Open updated Quick Reference & Shortcuts HelpModal
    await page.getByTitle('Quick Reference & Shortcuts').click();
    await expect(page.getByTestId('help-quick-reference-modal')).toBeVisible();
    await expect(page.getByTestId('help-quick-reference-modal')).toContainText('Multi-Workspace Measurement Model');
    await expect(page.getByTestId('help-quick-reference-modal')).toContainText('EXT-AUTH-R1-A');
  });
});
