import { test, expect } from '../fixtures/extensionFixture';

test.describe('Custom Hub, JSON Sync & Extension Manager @regression', () => {
  test('TC-REG-16..19: injects/removes custom CSS, roundtrips JSON config, and toggles external extension', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    await sidePanelPage.open();

    // 1. Custom CSS rule injection and removal
    await sidePanelPage.addCustomRule({
      name: 'QA Red Outline',
      type: 'css',
      matches: '*://*/*',
      code: 'body { outline: 5px solid rgb(239, 68, 68) !important; }'
    });

    await sandboxPage.page.bringToFront();
    await expect
      .poll(async () =>
        sandboxPage.page.evaluate(() => getComputedStyle(document.body).outlineColor)
      )
      .toBe('rgb(239, 68, 68)');

    await sidePanelPage.page.bringToFront();
    await sidePanelPage.toggleCustomRule('QA Red Outline');

    await sandboxPage.page.bringToFront();
    await expect
      .poll(async () =>
        sandboxPage.page.evaluate(() => getComputedStyle(document.body).outlineStyle)
      )
      .toBe('none');

    // 2. JSON Export -> Reset -> Import roundtrip
    await sidePanelPage.page.bringToFront();
    const exportedJson = await sidePanelPage.exportConfigViaClipboard();
    expect(exportedJson).toContain('QA Red Outline');

    await sidePanelPage.resetExtensionStorage();
    await sidePanelPage.importConfigJson(exportedJson);
    await sidePanelPage.switchTab('custom');
    await expect(sidePanelPage.page.getByTestId('custom-rule-row-QA Red Outline')).toBeVisible();

    // 3. External extension toggle via chrome.management
    await sidePanelPage.toggleExternalExtension('Dummy Companion Extension');
    const toggle = sidePanelPage.page.getByTestId('ext-toggle-Dummy Companion Extension');
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
  });
});
