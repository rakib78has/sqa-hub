import { test, expect } from '@e2e/fixtures';

test.describe('Extension Boot & Smoke', { tag: '@smoke' }, () => {
  test('TC-SMK-01: loads MV3 service worker and all UI surfaces cleanly', async ({
    extensionId,
    popupPage,
    sidePanelPage,
    devtoolsPanelPage,
    annotatorPage,
    recorderPage
  }) => {
    expect(extensionId).toMatch(/^[a-p]{32}$/);

    await test.step('popup', async () => {
      await popupPage.open();
      await expect(popupPage.heading).toBeVisible();
      await popupPage.expectNoRuntimeErrors();
    });

    await test.step('side panel', async () => {
      await sidePanelPage.open();
      await expect(sidePanelPage.heading).toBeVisible();
      await sidePanelPage.expectNoRuntimeErrors();
    });

    await test.step('devtools panel', async () => {
      await devtoolsPanelPage.open();
      await expect(devtoolsPanelPage.heading).toBeVisible();
      await devtoolsPanelPage.expectNoRuntimeErrors();
    });

    await test.step('annotator', async () => {
      await annotatorPage.open();
      await expect(annotatorPage.canvas).toBeVisible();
      await annotatorPage.expectNoRuntimeErrors();
    });

    await test.step('recorder', async () => {
      await recorderPage.open();
      await expect(recorderPage.startBtn).toBeVisible();
      await recorderPage.expectNoRuntimeErrors();
    });
  });
});
