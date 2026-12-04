import { test, expect } from '../fixtures/extensionFixture';

test.describe('Extension Boot & Smoke @smoke', () => {
  test('TC-SMK-01: loads MV3 service worker and all UI surfaces cleanly', async ({
    extensionId,
    popupPage,
    sidePanelPage,
    devtoolsPanelPage,
    annotatorPage
  }) => {
    expect(extensionId).toMatch(/^[a-p]{32}$/);

    await popupPage.open();
    await expect(popupPage.page.getByText('SQA Hub')).toBeVisible();
    await popupPage.expectNoRuntimeErrors();

    await sidePanelPage.open();
    await expect(sidePanelPage.page.getByText('SQA Hub Workspace')).toBeVisible();
    await sidePanelPage.expectNoRuntimeErrors();

    await devtoolsPanelPage.open();
    await expect(devtoolsPanelPage.page.getByText('SQA Hub DevTools')).toBeVisible();
    await devtoolsPanelPage.expectNoRuntimeErrors();

    await annotatorPage.open();
    await expect(annotatorPage.page.getByTestId('annotator-canvas')).toBeVisible();
    await annotatorPage.expectNoRuntimeErrors();

    await annotatorPage.openExtensionRoute('src/pages/recorder/recorder.html');
    await expect(annotatorPage.page.getByTestId('recorder-start-btn')).toBeVisible();
    await annotatorPage.expectNoRuntimeErrors();
  });
});
