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
      await expect(overlay.uniqueBadge).toContainText('1 of 1');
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
});
