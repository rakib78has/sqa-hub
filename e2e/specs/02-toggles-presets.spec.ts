import { test, expect } from '../fixtures/extensionFixture';

test.describe('Module Toggles & Presets @regression', () => {
  test('TC-REG-01: persists module On/Off toggles across reload', async ({ popupPage }) => {
    await popupPage.open();
    await popupPage.toggles.setModule('locator-inspector', true);
    await popupPage.toggles.setModule('ruler-grid', true);

    await popupPage.page.reload();

    await expect(popupPage.toggles.getToggle('locator-inspector')).toHaveAttribute(
      'aria-checked',
      'true'
    );
    await expect(popupPage.toggles.getToggle('ruler-grid')).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });

  test('TC-REG-02: preset profiles activate target module groups and search filters list', async ({
    popupPage
  }) => {
    await popupPage.open();

    await popupPage.toggles.applyPreset('automation-mode');
    await expect(popupPage.toggles.getToggle('locator-inspector')).toHaveAttribute(
      'aria-checked',
      'true'
    );
    await expect(popupPage.toggles.getToggle('testid-highlighter')).toHaveAttribute(
      'aria-checked',
      'true'
    );
    await expect(popupPage.toggles.getToggle('api-mocker')).toHaveAttribute(
      'aria-checked',
      'false'
    );

    await popupPage.toggles.search('Mock');
    await expect(popupPage.toggles.getToggle('api-mocker')).toBeVisible();
    await expect(popupPage.toggles.getToggle('locator-inspector')).toBeHidden();
  });
});
