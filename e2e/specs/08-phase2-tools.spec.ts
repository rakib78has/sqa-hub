import { test, expect } from '../fixtures/extensionFixture';

test.describe('Phase 2 QA Modules @regression', () => {
  test('TC-P2-01: generates offline QR, switches environment URL, and resets site origin', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    await sandboxPage.page.goto('http://127.0.0.1:4173/staging-path?x=1');
    await sidePanelPage.open();
    await sidePanelPage.switchTab('env');

    // Offline QR code SVG rendered
    await expect(sidePanelPage.page.getByTestId('qr-svg-container').locator('svg')).toBeVisible();

    // Add a local target pointing to 127.0.0.1:4173 and test URL preservation
    await sidePanelPage.page.getByTestId('env-label-input').fill('Local2');
    await sidePanelPage.page.getByTestId('env-url-input').fill('http://127.0.0.1:4173');
    await sidePanelPage.page.getByTestId('env-add-btn').click();
    await sidePanelPage.page.getByTestId('env-switch-btn-local2').click();

    await expect(sandboxPage.page).toHaveURL('http://127.0.0.1:4173/staging-path?x=1');

    // One-click site reset clears localStorage and reloads page
    await sandboxPage.page.evaluate(() => localStorage.setItem('qa_reset_marker', 'present'));
    await sidePanelPage.page.getByTestId('site-reset-btn').click();
    await expect
      .poll(async () => sandboxPage.page.evaluate(() => localStorage.getItem('qa_reset_marker')))
      .toBeNull();
  });

  test('TC-P2-02: inspects style typography and toggles Pseudo-L10n 1.5x text + RTL', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    await sidePanelPage.open();
    await sidePanelPage.switchTab('visual-auto');

    await sidePanelPage.page.getByTestId('sp-toggle-style-inspector').click();
    await sandboxPage.page.bringToFront();
    await expect(sandboxPage.overlay.styleCard).toBeVisible();
    await sandboxPage.hoverElement('#sandbox-title');
    await expect(sandboxPage.overlay.styleCard).toContainText('<h1>');

    await sidePanelPage.page.bringToFront();
    await sidePanelPage.page.getByTestId('pseudo-expand-btn').click();
    await sidePanelPage.page.getByTestId('pseudo-rtl-btn').click();

    await sandboxPage.page.bringToFront();
    await expect(sandboxPage.page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(sandboxPage.page.locator('#sandbox-title')).toContainText('[');

    // Turning Pseudo-L10n off restores original text & dir
    await sidePanelPage.page.bringToFront();
    await sidePanelPage.page.getByTestId('sp-toggle-pseudo-l10n').click();
    await sandboxPage.page.bringToFront();
    await expect(sandboxPage.page.locator('#sandbox-title')).toHaveText('SQA Hub QA Sandbox');
  });

  test('TC-P2-03: records user clicks/inputs into Playwright snippet and detects Shadow/iFrame boundaries', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    await sidePanelPage.open();
    await sidePanelPage.switchTab('visual-auto');

    await sidePanelPage.page.getByTestId('sp-toggle-action-recorder').click();
    await sidePanelPage.page.getByTestId('sp-toggle-dom-boundary-detector').click();

    await sandboxPage.page.bringToFront();
    await expect(sandboxPage.overlay.recorderBadge).toBeVisible();
    await expect(sandboxPage.overlay.boundaryBadges.first()).toBeVisible();

    await sandboxPage.page.locator('#field-name').fill('Tanvir');
    await sandboxPage.page.locator('#field-name').dispatchEvent('change', { bubbles: true });
    await sandboxPage.page.locator('#submit-btn').click();

    await sidePanelPage.page.bringToFront();
    await sidePanelPage.page.getByTestId('scan-boundaries-btn').click();
    await expect(sidePanelPage.page.getByTestId('boundary-scan-result')).toContainText(
      'iframes: 1 | shadowRoots: 1'
    );
    await expect(sidePanelPage.page.getByTestId('recorded-code-preview')).toContainText(
      "fill('Tanvir')"
    );
    await expect(sidePanelPage.page.getByTestId('recorded-code-preview')).toContainText('.click()');
  });

  test('TC-P2-04: runs secret/cookie security scan, measures Web Vitals, downloads dummy file, and saves QA notes', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    await sandboxPage.page.bringToFront();
    await sidePanelPage.open();
    await sidePanelPage.switchTab('security-qa');

    // Secret & Security scan
    await sidePanelPage.page.getByTestId('run-security-audit-btn').click();
    await expect(sidePanelPage.page.getByTestId('security-audit-results')).toBeVisible();
    const secretsCount = Number(
      await sidePanelPage.page.getByTestId('sec-secrets-count').textContent()
    );
    expect(secretsCount).toBeGreaterThanOrEqual(2);

    // Core Web Vitals
    await sidePanelPage.page.getByTestId('measure-vitals-btn').click();
    await expect(sidePanelPage.page.getByTestId('web-vitals-results')).toContainText('DOM Nodes');

    // Dummy upload file download
    const dlPromise = sidePanelPage.page.waitForEvent('download');
    await sidePanelPage.page.getByTestId('dummy-file-pdf-1kb').click();
    const dl = await dlPromise;
    expect(dl.suggestedFilename()).toBe('sqa-dummy-1kb.pdf');

    // Exploratory QA Checklist & Notes
    await sidePanelPage.page.getByTestId('qa-checklist-input').fill('Verify BD phone validation');
    await sidePanelPage.page.getByTestId('qa-checklist-add-btn').click();
    await expect(sidePanelPage.page.getByTestId('qa-checklist-item').first()).toContainText(
      'Verify BD phone validation'
    );
    await sidePanelPage.page.getByTestId('qa-notes-textarea').fill('Checkout looks solid.');
    await sidePanelPage.page.getByTestId('qa-notes-export-btn').click();

    const exportedMd = await sidePanelPage.page.evaluate(() => navigator.clipboard.readText());
    expect(exportedMd).toContain('Verify BD phone validation');
    expect(exportedMd).toContain('Checkout looks solid.');
  });
});
