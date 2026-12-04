import { test, expect } from '../fixtures/extensionFixture';

test.describe('UI, Ruler/Grid & Accessibility Audit @regression', () => {
  test('TC-REG-07..09: scans broken assets/a11y defects and toggles Ruler/Grid + Tab-Order', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    await sidePanelPage.open();

    // Run full broken asset + a11y scan on QA Sandbox
    await sidePanelPage.runPageAudit();
    const brokenCount = Number(
      await sidePanelPage.page.getByTestId('audit-broken-count').textContent()
    );
    const a11yCount = Number(
      await sidePanelPage.page.getByTestId('audit-a11y-count').textContent()
    );
    expect(brokenCount).toBeGreaterThanOrEqual(2);
    expect(a11yCount).toBeGreaterThanOrEqual(3);

    // Enable Ruler/Grid & a11y Tab-Order overlays
    await sidePanelPage.page.getByTestId('sp-toggle-ruler-grid').click();
    await sidePanelPage.page.getByTestId('sp-toggle-a11y-audit').click();

    await sandboxPage.page.bringToFront();
    await expect(sandboxPage.overlay.rulerGrid).toBeVisible();
    await expect(sandboxPage.overlay.viewportBadge).toBeVisible();
    await expect(sandboxPage.overlay.tabOrderBadges.first()).toBeVisible();
  });
});
