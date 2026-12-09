import { test, expect } from '@e2e/fixtures';

test.describe('Module Toggles & Presets', { tag: '@regression' }, () => {
  test('TC-REG-01: persists module On/Off toggles across reload', async ({ popupPage }) => {
    await popupPage.open();
    await popupPage.toggles.setModule('locator-inspector', true);
    await popupPage.toggles.setModule('ruler-grid', true);

    await popupPage.reload();

    await popupPage.toggles.expectModuleOn('locator-inspector');
    await popupPage.toggles.expectModuleOn('ruler-grid');
  });

  test('TC-REG-02: preset profiles activate target module groups and search filters list', async ({
    popupPage
  }) => {
    await popupPage.open();

    await popupPage.toggles.applyPreset('automation-mode');
    await popupPage.toggles.expectModuleOn('locator-inspector');
    await popupPage.toggles.expectModuleOn('testid-highlighter');
    await popupPage.toggles.expectModuleOn('api-mocker', false);

    await popupPage.toggles.search('Mock');
    await expect(popupPage.toggles.toggle('api-mocker')).toBeVisible();
    await expect(popupPage.toggles.toggle('locator-inspector')).toBeHidden();
  });
});
