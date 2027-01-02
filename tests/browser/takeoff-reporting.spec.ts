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

  test('RETAIL-SYNC-R1: 1-step Apply & Save to Project and Project + Master protect manual overrides, skip blanks, and handle errors safely', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      (window as unknown as { planarMTOConfig?: Record<string, unknown> }).planarMTOConfig = {
        restUrl: '/wp-json/planarmto/v1/',
        nonce: 'test-wp-nonce',
        currentUserId: 1,
        retailFeedConfigured: true,
      };
    });

    const buildMockedCsv = (studRate: string, updatedDate: string) =>
      [
        'Material Variant Key,Catalogue Key,Trade Package,Material & Specification,Unit,Material Rate (CAD),Supplier,SKU,Updated Date',
        `"lumber.subfloor_sheathing::3/4"" t&g osb subfloor::standard::floor subfloor decking::SF",lumber.subfloor_sheathing,Lumber & Framing,"3/4"" T&G OSB Subfloor",SF,0.98,Home Depot Canada,1000427607,${updatedDate}`,
        `lumber.wall_studs::2x6 spf wall studs::standard::wall framing studs::EA,lumber.wall_studs,Lumber & Framing,2x6 SPF Wall Studs,EA,${studRate},Home Depot Canada,1000112113,${updatedDate}`,
        'roof.covering_sloped::sloped roof covering (net)::standard::net sloped roof covering::SF,roof.covering_sloped,Roofing,Sloped Roof Covering (Net),SQ,,,,',
      ].join('\n');

    let currentCsv = buildMockedCsv('7.11', '2026-12-30');
    let failNextRequest = false;
    await page.route('**/wp-json/planarmto/v1/retail-feed', async (route) => {
      if (failNextRequest) {
        await route.fulfill({
          status: 502,
          contentType: 'application/json',
          body: JSON.stringify({
            code: 'planarmto_retail_feed_unreachable',
            message: 'Unable to reach the configured retail price feed.',
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          csv: currentCsv,
          fetchedAt: '2026-12-30T12:00:00Z',
          sourceLabel: 'Published Retail Feed',
        }),
      });
    });

    await page.goto('/');
    await page.waitForSelector('canvas');

    await page.getByTestId('mode-switch-report').click();
    await expect(page.getByTestId('takeoff-report-view')).toBeVisible();
    await page.getByTestId('open-material-catalogue-btn').click();
    await expect(page.getByTestId('material-catalogue-modal')).toBeVisible();

    // Enter a hand-typed manual override for 3/4" T&G OSB Subfloor ($1.55)
    const osbInput = page.getByLabel('Material rate for 3/4" T&G OSB Subfloor');
    await osbInput.fill('1.55');

    // Click Sync Retail Prices -> Diff Review opens with Preserve Manual Overrides checked by default
    const syncBtn = page.getByTestId('sync-retail-prices-btn');
    await expect(syncBtn).toBeEnabled();
    await syncBtn.click();

    const reviewPanel = page.getByTestId('material-csv-review-panel');
    await expect(reviewPanel).toBeVisible();
    const preserveCheckbox = page.getByTestId('preserve-manual-overrides-checkbox');
    await expect(preserveCheckbox).toBeChecked();
    await expect(page.getByTestId('preserved-manual-overrides-badge')).toContainText(
      '1 Manual Override Protected'
    );
    await expect(reviewPanel).toContainText('Protected (Manual)');
    await expect(page.getByTestId('csv-review-applicable-count')).toContainText(
      '1 reviewed rate ready to apply'
    );

    // Uncheck Preserve Manual Overrides -> reactively switches OSB row to Update (2 applicable rates)
    await preserveCheckbox.uncheck();
    await expect(page.getByTestId('preserved-manual-overrides-badge')).toBeHidden();
    await expect(page.getByTestId('csv-review-applicable-count')).toContainText(
      '2 reviewed rates ready to apply'
    );

    // Re-check and click 1-step "Apply & Save to Project" -> immediately persists without needing "Save to Project"
    await preserveCheckbox.check();
    await page.getByTestId('csv-review-apply-project').click();
    await expect(reviewPanel).toBeHidden();
    await expect(page.getByTestId('material-catalogue-modal')).toContainText(
      'Applied & saved 1 reviewed rate to this project.'
    );
    await expect(osbInput).toHaveValue('1.55');
    await expect(page.getByLabel('Material rate for 2x6 SPF Wall Studs')).toHaveValue('7.11');
    // Blank trade-quoted roof rate stays unpriced (never $0)
    await expect(page.getByLabel('Material rate for Sloped Roof Covering (Net)')).toHaveValue('');

    // Close modal via X (without clicking footer "Save to Project") and reopen -> synced rates persisted!
    await page.getByLabel('Close Material Catalogue').click();
    await expect(page.getByTestId('material-catalogue-modal')).toBeHidden();
    await page.getByTestId('open-material-catalogue-btn').click();
    await expect(page.getByTestId('material-catalogue-modal')).toBeVisible();
    await expect(page.getByLabel('Material rate for 3/4" T&G OSB Subfloor')).toHaveValue('1.55');
    await expect(page.getByLabel('Material rate for 2x6 SPF Wall Studs')).toHaveValue('7.11');

    // Now update retail feed and click 1-step "Apply & Save to Project + Master"
    currentCsv = buildMockedCsv('7.45', '2026-12-30');
    await syncBtn.click();
    await expect(reviewPanel).toBeVisible();
    await expect(preserveCheckbox).toBeChecked();
    await page.getByTestId('csv-review-apply-project-master').click();
    await expect(reviewPanel).toBeHidden();
    await expect(page.getByTestId('material-catalogue-modal')).toContainText(
      'Applied & saved 1 reviewed rate to this project and Master Catalogue.'
    );
    await expect(page.getByLabel('Material rate for 2x6 SPF Wall Studs')).toHaveValue('7.45');
    await expect(page.getByLabel('Material rate for 3/4" T&G OSB Subfloor')).toHaveValue('1.55');

    // Verify Master Material Catalogue in localStorage persisted the updated rate & preserved OSB override
    const masterPayload = await page.evaluate(() => {
      const raw = window.localStorage.getItem('planarmto_c2_master_catalogue_v1');
      return raw ? JSON.parse(raw) : null;
    });
    expect(masterPayload).not.toBeNull();
    expect(
      masterPayload.entries['lumber.wall_studs::2x6 spf wall studs::standard::wall framing studs::EA']
        ?.materialRate
    ).toBe(7.45);
    expect(
      masterPayload.entries[
        'lumber.subfloor_sheathing::3/4" t&g osb subfloor::standard::floor subfloor decking::SF'
      ]?.materialRate
    ).toBe(1.55);

    // Simulate proxy 502 error -> clean error banner shown without mutating existing rates
    failNextRequest = true;
    await syncBtn.click();
    await expect(page.getByTestId('material-catalogue-modal')).toContainText(
      'Retail price sync failed: Unable to reach the configured retail price feed.'
    );
    await expect(page.getByLabel('Material rate for 3/4" T&G OSB Subfloor')).toHaveValue('1.55');
    await expect(page.getByLabel('Material rate for 2x6 SPF Wall Studs')).toHaveValue('7.45');
  });

  test('RETAIL-SYNC-R1: non-blocking >30d stale retail rates pill opens Material Catalogue and clears after fresh sync', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      (window as unknown as { planarMTOConfig?: Record<string, unknown> }).planarMTOConfig = {
        restUrl: '/wp-json/planarmto/v1/',
        nonce: 'test-wp-nonce',
        currentUserId: 1,
        retailFeedConfigured: true,
      };
    });

    const todayIso = new Date().toISOString().slice(0, 10);
    let feedPhase: 'stale' | 'fresh' = 'stale';
    await page.route('**/wp-json/planarmto/v1/retail-feed', async (route) => {
      const csv =
        feedPhase === 'stale'
          ? [
              'Material Variant Key,Catalogue Key,Trade Package,Material & Specification,Unit,Material Rate (CAD),Supplier,SKU,Updated Date',
              'lumber.wall_studs::2x6 spf wall studs::standard::wall framing studs::EA,lumber.wall_studs,Lumber & Framing,2x6 SPF Wall Studs,EA,6.90,Home Depot Canada,1000112113,2020-01-15',
            ].join('\n')
          : [
              'Material Variant Key,Catalogue Key,Trade Package,Material & Specification,Unit,Material Rate (CAD),Supplier,SKU,Updated Date',
              `lumber.wall_studs::2x6 spf wall studs::standard::wall framing studs::EA,lumber.wall_studs,Lumber & Framing,2x6 SPF Wall Studs,EA,7.25,Home Depot Canada,1000112113,${todayIso}`,
            ].join('\n');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          csv,
          fetchedAt: new Date().toISOString(),
          sourceLabel: 'Published Retail Feed',
        }),
      });
    });

    await page.goto('/');
    const canvas = page.locator('canvas').first();
    await expect(canvas).toBeVisible();

    // Draw a single exterior wall using Wall Pen (Continuous) so Floor takeoff has 2x6 wall studs
    await page.getByRole('button', { name: 'Wall Pen (Continuous)', exact: true }).click();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width * 0.35, box!.y + box!.height * 0.45);
    await page.mouse.click(box!.x + box!.width * 0.6, box!.y + box!.height * 0.45);
    await page.keyboard.press('Escape');

    // Switch to Takeoff Report -> pill is hidden while unpriced
    await page.getByTestId('mode-switch-report').click();
    await expect(page.getByTestId('takeoff-report-view')).toBeVisible();
    await expect(page.getByTestId('stale-retail-rates-pill')).toBeHidden();

    // Sync a stale (>30d) retail rate via 1-step Apply & Save to Project and close modal
    await page.getByTestId('open-material-catalogue-btn').click();
    await page.getByTestId('sync-retail-prices-btn').click();
    await expect(page.getByTestId('material-csv-review-panel')).toBeVisible();
    await page.getByTestId('csv-review-apply-project').click();
    await page.getByLabel('Close Material Catalogue').click();

    // Non-blocking stale-rate pill now appears in Takeoff Report header (even with Show Pricing off)
    const stalePill = page.getByTestId('stale-retail-rates-pill');
    await expect(stalePill).toBeVisible();
    await expect(stalePill).toContainText('Retail rates >30d old · Sync');

    // Clicking the pill opens Material Catalogue & Optional Pricing directly
    feedPhase = 'fresh';
    await stalePill.click();
    await expect(page.getByTestId('material-catalogue-modal')).toBeVisible();

    // Sync fresh rate via 1-step Apply & Save to Project -> pill disappears upon close
    await page.getByTestId('sync-retail-prices-btn').click();
    await expect(page.getByTestId('material-csv-review-panel')).toBeVisible();
    await page.getByTestId('csv-review-apply-project').click();

    // Export CSV with an open drafted Floor project -> strictly 218 canonical Master rows (219 lines with header)
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-master-csv-btn').click(),
    ]);
    expect(download.suggestedFilename()).toBe('catalog_planarmto_current.csv');
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
    const exportedLines = Buffer.concat(chunks)
      .toString('utf8')
      .trim()
      .split(/\r?\n/);
    expect(exportedLines.length).toBe(219);
    expect(exportedLines[5]).toContain(
      'lumber.floor_joists_i_joist::engineered i-joists::standard::engineered floor i-joists (linear)::LF'
    );
    expect(exportedLines[218]).toContain(
      'lumber.floor_joists_truss::engineered floor trusses::standard::engineered floor trusses (linear)::LF'
    );
    await expect(page.getByTestId('material-catalogue-modal')).toContainText(
      'Exported 218 canonical Master Catalogue rows'
    );

    await page.getByLabel('Close Material Catalogue').click();
    await expect(stalePill).toBeHidden();
  });
});
