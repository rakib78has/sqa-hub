import { test, expect } from '@e2e/fixtures';

test.describe('Smart Locator Inspector: uniqueness, shadow DOM, copy & scroll', { tag: '@regression' }, () => {
  test.beforeEach(async ({ popupPage, sandboxPage }) => {
    await popupPage.open();
    await popupPage.toggles.setModule('locator-inspector', true);
    await sandboxPage.bringToFront();
    await expect(sandboxPage.overlay.locatorCard).toBeVisible();
  });

  test('TC-LOC-01: every locator row shows its own match count', async ({ sandboxPage }) => {
    const { overlay } = sandboxPage;
    await sandboxPage.emailInput.hover();

    await expect(overlay.locatorText('playwright')).toContainText("getByTestId('input-email')");
    for (const kind of ['playwright', 'cypress', 'css', 'xpath'] as const) {
      await expect(overlay.locatorCount(kind)).toHaveText('✓ 1');
    }
  });

  test('TC-LOC-02: inspects elements inside an open shadow root', async ({ sandboxPage }) => {
    const { overlay } = sandboxPage;
    await sandboxPage.shadowDomText.hover();

    await expect(overlay.locatorCard).toContainText('(shadow DOM)');
    await expect(overlay.locatorText('playwright')).toContainText(
      "getByText('Open Shadow DOM Node')"
    );
    await expect(overlay.locatorText('cypress')).toContainText('.shadow()');
    await expect(overlay.locatorCount('xpath')).toHaveText('n/a');
    await expect(overlay.locatorCopyBtn('xpath')).toBeDisabled();
    await expect(overlay.locatorNotes.first()).toContainText('shadow root');
  });

  test('TC-LOC-03: hovering an iframe suggests frameLocator', async ({ sandboxPage }) => {
    await sandboxPage.demoIframe.hover();
    await expect(sandboxPage.overlay.locatorNotes.first()).toContainText(
      "page.frameLocator('#demo-iframe')"
    );
  });

  test('TC-LOC-04: Copy puts the locator on the clipboard and confirms it', async ({
    sandboxPage
  }) => {
    const { overlay } = sandboxPage;
    await sandboxPage.emailInput.hover();
    await overlay.locatorLockBtn.click();

    await overlay.locatorCopyBtn('playwright').click();
    await expect(overlay.locatorCopyBtn('playwright')).toHaveText('Copied!');
    expect(await sandboxPage.readClipboard()).toBe("page.getByTestId('input-email')");
  });

  test('TC-LOC-05: locked highlight stays on its element while the page scrolls', async ({
    sandboxPage
  }) => {
    const { overlay } = sandboxPage;
    await sandboxPage.setViewport(1000, 420);
    await sandboxPage.emailInput.hover();
    await overlay.locatorLockBtn.click();
    await expect(overlay.locatorCard).toContainText('[LOCKED]');

    await sandboxPage.scrollBy(150);

    await expect
      .poll(async () => {
        const [box, target] = await Promise.all([
          overlay.locatorHoverBox.boundingBox(),
          sandboxPage.emailInput.boundingBox()
        ]);
        return box && target ? Math.round(Math.abs(box.y - target.y)) : -1;
      })
      .toBeLessThanOrEqual(1);
  });

  test('TC-LOC-06: locked highlight follows a scroll inside a shadow root', async ({ sandboxPage }) => {
    const { overlay } = sandboxPage;
    const row = sandboxPage.shadowScrollRow(2);
    await row.hover();
    await expect(overlay.locatorCard).toContainText('(shadow DOM)');
    await overlay.locatorLockBtn.click();
    await expect(overlay.locatorCard).toContainText('[LOCKED]');

    await sandboxPage.scrollShadowBox(20);

    await expect
      .poll(async () => {
        const [box, target] = await Promise.all([overlay.locatorHoverBox.boundingBox(), row.boundingBox()]);
        return box && target ? Math.round(Math.abs(box.y - target.y)) : -1;
      })
      .toBeLessThanOrEqual(1);
  });

  test('TC-LOC-07: a locked element removed by the page is flagged, not shown as live', async ({
    sandboxPage
  }) => {
    const { overlay } = sandboxPage;
    await sandboxPage.emailInput.hover();
    await overlay.locatorLockBtn.click();
    await expect(overlay.locatorCard).toContainText('[LOCKED]');

    await sandboxPage.removeFromPage(sandboxPage.emailInput);

    await expect(overlay.locatorCard).toContainText('[REMOVED]');
    await expect(overlay.locatorNotes.first()).toContainText('no longer in the page');
    await expect(overlay.locatorHoverBox).toBeHidden();

    await overlay.locatorUnlockBtn.click();
    await expect(overlay.locatorCard).not.toContainText('[LOCKED]');
    await expect(overlay.locatorLockBtn).toHaveCount(0);
  });

  test('TC-LOC-08: a custom test id attribute from the side panel drives getByTestId', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    const { overlay } = sandboxPage;
    const { tools } = sidePanelPage;
    await sandboxPage.setAttribute(sandboxPage.emailInput, 'data-qa', 'qa-email');
    await sandboxPage.emailInput.hover();
    await overlay.locatorLockBtn.click();
    await expect(overlay.locatorText('playwright')).toContainText("getByTestId('input-email')");
    await expect(overlay.uniqueBadge).toHaveText('✓ Unique');

    await test.step('an unusable name shows an error and is not applied', async () => {
      await sidePanelPage.open();
      await tools.setTestIdAttribute('data qa"]');
      await expect(tools.testIdAttributeError).toBeVisible();
      await expect(overlay.locatorText('playwright')).toContainText("getByTestId('input-email')");
    });

    await test.step('a valid name re-inspects the locked element live', async () => {
      await tools.setTestIdAttribute('data-qa');
      await expect(tools.testIdAttributeError).toBeHidden();
      await expect(overlay.locatorText('playwright')).toContainText("getByTestId('qa-email')");
      await expect(overlay.locatorCount('playwright')).toHaveText('✓ 1');
      await expect(overlay.locatorNotes.first()).toContainText("testIdAttribute: 'data-qa'");
      await expect(overlay.locatorCard).toContainText('[LOCKED]');
    });

    await test.step('clearing the field goes back to data-testid', async () => {
      await tools.setTestIdAttribute('');
      await expect(overlay.locatorText('playwright')).toContainText("getByTestId('input-email')");
    });
  });
});
