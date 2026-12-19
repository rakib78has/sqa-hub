import { test, expect } from '@e2e/fixtures';

test.describe('Smart Locator, Test-ID & Form Autofill', { tag: '@regression' }, () => {
  test('TC-REG-03..04: inspects hovered element selectors and highlights test IDs', async ({
    sandboxPage,
    popupPage
  }) => {
    const { overlay } = sandboxPage;

    await popupPage.open();
    await popupPage.toggles.setModule('locator-inspector', true);
    await popupPage.toggles.setModule('testid-highlighter', true);

    await sandboxPage.bringToFront();
    await expect(overlay.locatorCard).toBeVisible();

    await test.step('hover shows a unique Playwright locator', async () => {
      await sandboxPage.emailInput.hover();
      await expect(overlay.playwrightText).toContainText("getByTestId('input-email')");
      await expect(overlay.uniqueBadge).toHaveText('✓ Unique');
      await expect(overlay.locatorFooter).toContainText('Alt+Click');
    });

    await test.step('Alt+Click locks the selector, Unlock restores live hover', async () => {
      await sandboxPage.emailInput.click({ modifiers: ['Alt'] });
      await expect(overlay.locatorCard).toContainText('[LOCKED]');
      await sandboxPage.nameInput.hover();
      await expect(overlay.playwrightText).toContainText("getByTestId('input-email')");

      await overlay.locatorUnlockBtn.click();
      await expect(overlay.locatorCard).not.toContainText('[LOCKED]');
      await sandboxPage.nameInput.hover();
      await expect(overlay.playwrightText).toContainText("getByTestId('input-fullname')");
    });

    await test.step('test-id highlighter marks present and missing ids', async () => {
      await expect(overlay.testIdPresentBadges.first()).toBeVisible();
      await expect(overlay.testIdMissingBadges.first()).toBeVisible();
    });
  });

  test('TC-REG-05..06: autofills valid BD locale and negative edge-case payloads', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    await sidePanelPage.open();

    await sidePanelPage.tools.autofill('bd');
    const bd = await sandboxPage.readFormValues();
    expect(bd.email).toMatch(/@shopdemo\.com\.bd$/);
    expect(bd.phone).toMatch(/^017\d{8}$/);
    expect(bd.name.length).toBeGreaterThan(2);

    await sidePanelPage.tools.autofill('edge');
    const edge = await sandboxPage.readFormValues();
    expect(edge.email).toContain('invalid-email');
    expect(edge.name).toContain('<script>');
  });

  test('TC-REG-06b: autofill and the link/image scan obey their module switches', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    const { tools } = sidePanelPage;
    await sidePanelPage.open();
    await tools.open();

    await test.step('autofill off: buttons disabled, form left empty', async () => {
      await tools.setModule('form-autofill', false);
      await expect(tools.autofillOffNote).toBeVisible();
      for (const mode of ['valid', 'bd', 'edge'] as const) {
        await expect(tools.autofillButton(mode)).toBeDisabled();
      }
      expect((await sandboxPage.readFormValues()).email).toBe('');
    });

    await test.step('autofill back on: it fills again', async () => {
      await tools.setModule('form-autofill', true);
      await expect(tools.autofillOffNote).toBeHidden();
      await tools.autofill('valid');
      await expect.poll(async () => (await sandboxPage.readFormValues()).email).toMatch(/@example\.com$/);
    });

    await test.step('scanner off: the scan checks accessibility only', async () => {
      await tools.setModule('broken-scanner', false);
      await expect(tools.assetScanOffNote).toBeVisible();
      const counts = await sidePanelPage.runPageAudit();
      expect(counts.a11y).toBeGreaterThanOrEqual(3);
      await expect(tools.auditBrokenCount).toHaveText('Off');
      await expect(tools.auditLinkCoverage).toBeHidden();
    });
  });

  test('TC-REG-06c: a domain-scoped autofill follows the tab in front', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    const { tools, modules } = sidePanelPage;
    await sidePanelPage.open();

    await test.step('limit autofill to the sandbox host', async () => {
      await modules.open();
      await modules.list.limitToCurrentSite('form-autofill');
      await tools.open();
      await expect(tools.autofillButton('valid')).toBeEnabled();
    });

    await test.step('another host in front: buttons disabled, note names that host', async () => {
      await sandboxPage.openOnOtherHost();
      await expect(tools.autofillButton('valid')).toBeDisabled();
      await expect(tools.autofillOffNote).toContainText('Not on for localhost');
    });

    await test.step('sandbox back in front: enabled again, and it fills that tab', async () => {
      await sandboxPage.bringToFront();
      await expect(tools.autofillButton('valid')).toBeEnabled();
      await tools.autofill('valid');
      await expect.poll(async () => (await sandboxPage.readFormValues()).email).toMatch(/@example\.com$/);
    });
  });
});
