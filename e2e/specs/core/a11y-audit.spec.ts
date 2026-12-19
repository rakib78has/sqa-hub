import { test, expect } from '@e2e/fixtures';

test.describe('UI, Ruler/Grid & Accessibility Audit', { tag: '@regression' }, () => {
  test('TC-REG-07..09: scans broken assets/a11y defects and toggles Ruler/Grid + Tab-Order', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    await sidePanelPage.open();

    await test.step('broken asset + a11y scan on the sandbox', async () => {
      // Broken Link & Image Scanner is off by default.
      await sidePanelPage.tools.setModule('broken-scanner', true);
      const counts = await sidePanelPage.runPageAudit();
      expect(counts.broken).toBeGreaterThanOrEqual(2);
      expect(counts.a11y).toBeGreaterThanOrEqual(3);
      await expect(sidePanelPage.tools.auditLinkCoverage).toContainText(/Checked [1-9]\d* of [1-9]\d* links/);
    });

    await test.step('Ruler/Grid + Tab-Order overlays', async () => {
      await sidePanelPage.tools.toggleModule('ruler-grid');
      await sidePanelPage.tools.toggleModule('a11y-audit');

      await sandboxPage.bringToFront();
      await expect(sandboxPage.overlay.rulerGrid).toBeVisible();
      await expect(sandboxPage.overlay.viewportBadge).toBeVisible();
      await expect(sandboxPage.overlay.tabOrderBadges.first()).toBeVisible();
    });
  });
});
