import { test, expect } from '@e2e/fixtures';
import { RED_OUTLINE_COLOR, RED_OUTLINE_RULE } from '@e2e/data/customRules';

const DUMMY_EXTENSION = 'Dummy Companion Extension';

test.describe('Custom Hub, JSON Sync & Extension Manager', { tag: '@regression' }, () => {
  test('TC-REG-16..19: injects/removes custom CSS, roundtrips JSON config, and toggles external extension', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    const { customRules, sync, extensions } = sidePanelPage;
    await sidePanelPage.open();

    await test.step('custom CSS rule is injected and removed', async () => {
      await customRules.addRule(RED_OUTLINE_RULE);

      await sandboxPage.bringToFront();
      await expect
        .poll(async () => (await sandboxPage.bodyOutline()).color)
        .toBe(RED_OUTLINE_COLOR);

      await sidePanelPage.bringToFront();
      await customRules.toggleRule(RED_OUTLINE_RULE.name);

      await sandboxPage.bringToFront();
      await expect.poll(async () => (await sandboxPage.bodyOutline()).style).toBe('none');
    });

    await test.step('JSON export -> reset -> import roundtrip', async () => {
      await sidePanelPage.bringToFront();
      const exportedJson = await sync.exportViaClipboard();
      expect(exportedJson).toContain(RED_OUTLINE_RULE.name);

      await sidePanelPage.resetExtensionStorage();
      await sync.importJson(exportedJson);
      await customRules.open();
      await expect(customRules.row(RED_OUTLINE_RULE.name)).toBeVisible();
    });

    await test.step('external extension toggle via chrome.management', async () => {
      await extensions.toggleExtension(DUMMY_EXTENSION);
      await expect(extensions.toggle(DUMMY_EXTENSION)).toHaveAttribute('aria-checked', 'false');
    });
  });
});
