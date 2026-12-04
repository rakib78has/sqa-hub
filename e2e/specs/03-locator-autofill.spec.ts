import { test, expect } from '../fixtures/extensionFixture';

test.describe('Smart Locator, Test-ID & Form Autofill @regression', () => {
  test('TC-REG-03..04: inspects hovered element selectors and highlights test IDs', async ({
    sandboxPage,
    popupPage
  }) => {
    await popupPage.open();
    await popupPage.toggles.setModule('locator-inspector', true);
    await popupPage.toggles.setModule('testid-highlighter', true);

    await sandboxPage.page.bringToFront();
    await expect(sandboxPage.overlay.locatorCard).toBeVisible();

    await sandboxPage.hoverElement('#field-email');
    await expect(sandboxPage.overlay.playwrightText).toContainText("getByTestId('input-email')");
    await expect(sandboxPage.overlay.uniqueBadge).toContainText('1 of 1');

    await expect(sandboxPage.overlay.testIdPresentBadges.first()).toBeVisible();
    await expect(sandboxPage.overlay.testIdMissingBadges.first()).toBeVisible();
  });

  test('TC-REG-05..06: autofills valid BD locale and negative edge-case payloads', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    await sidePanelPage.open();
    await sidePanelPage.runAutofill('bd');

    const bdValues = await sandboxPage.readFormValues();
    expect(bdValues.email).toMatch(/@shopdemo\.com\.bd$/);
    expect(bdValues.phone).toMatch(/^017\d{8}$/);
    expect(bdValues.name.length).toBeGreaterThan(2);

    await sidePanelPage.runAutofill('edge');
    const edgeValues = await sandboxPage.readFormValues();
    expect(edgeValues.email).toContain('invalid-email');
    expect(edgeValues.name).toContain('<script>');
  });
});
