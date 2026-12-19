import { test, expect } from '@e2e/fixtures';
import { SANDBOX_URL } from '@e2e/sandbox/testids';

test.describe('Phase 2 QA Modules', { tag: '@regression' }, () => {
  test('TC-P2-01: generates offline QR, switches environment URL, and resets site origin', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    const { env } = sidePanelPage;
    await sandboxPage.goto('/staging-path?x=1');
    await sidePanelPage.open();
    await env.open();

    await expect(env.qrCode).toBeVisible();

    await test.step('switching environment keeps path + query', async () => {
      await env.addTarget('Local2', SANDBOX_URL);
      await env.switchTo('Local2');
      await sandboxPage.expectUrl(`${SANDBOX_URL}/staging-path?x=1`);
    });

    await test.step('one-click site reset clears localStorage', async () => {
      await sandboxPage.setLocalStorage('qa_reset_marker', 'present');
      await env.resetSite();
      await expect.poll(() => sandboxPage.getLocalStorage('qa_reset_marker')).toBeNull();
    });
  });

  test('TC-P2-02: inspects style typography and toggles Pseudo-L10n 1.5x text + RTL', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    const { visualAuto } = sidePanelPage;
    await sidePanelPage.open();
    await visualAuto.open();

    await test.step('style inspector card', async () => {
      await visualAuto.toggleModule('style-inspector');
      await sandboxPage.bringToFront();
      await expect(sandboxPage.overlay.styleCard).toBeVisible();
      await sandboxPage.title.hover();
      await expect(sandboxPage.overlay.styleCard).toContainText('<h1>');
    });

    await test.step('pseudo-l10n expand + RTL', async () => {
      await sidePanelPage.bringToFront();
      await visualAuto.pseudoExpandText();
      await visualAuto.pseudoRtl();

      await sandboxPage.bringToFront();
      await expect(sandboxPage.htmlRoot).toHaveAttribute('dir', 'rtl');
      await expect(sandboxPage.title).toContainText('[');
    });

    await test.step('turning pseudo-l10n off restores text', async () => {
      await sidePanelPage.bringToFront();
      await visualAuto.toggleModule('pseudo-l10n');
      await sandboxPage.bringToFront();
      await expect(sandboxPage.title).toHaveText('SQA Hub QA Sandbox');
    });
  });

  test('TC-P2-03: records user clicks/inputs into Playwright snippet and detects Shadow/iFrame boundaries', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    const { visualAuto } = sidePanelPage;
    await sidePanelPage.open();
    await visualAuto.open();

    await visualAuto.toggleModule('action-recorder');
    await visualAuto.toggleModule('dom-boundary-detector');

    await sandboxPage.bringToFront();
    await expect(sandboxPage.overlay.recorderBadge).toBeVisible();
    await expect(sandboxPage.overlay.boundaryBadges.first()).toBeVisible();

    await sandboxPage.typeAndCommit(sandboxPage.nameInput, 'Tanvir');
    await sandboxPage.submit();

    await sidePanelPage.bringToFront();
    await visualAuto.scanBoundaries();
    await expect(visualAuto.boundaryScanResult).toContainText('iframes: 1 | shadowRoots: 1');
    await expect(visualAuto.recordedCodePreview).toContainText("fill('Tanvir')");
    await expect(visualAuto.recordedCodePreview).toContainText('.click()');
  });

  test('TC-P2-04: runs secret/cookie security scan, measures Web Vitals, downloads dummy file, and saves QA notes', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    const { securityQa } = sidePanelPage;
    await sandboxPage.bringToFront();
    await sidePanelPage.open();
    await securityQa.open();

    await test.step('secret & security scan', async () => {
      expect(await securityQa.runSecurityAudit()).toBeGreaterThanOrEqual(2);
    });

    await test.step('core web vitals', async () => {
      await securityQa.measureWebVitals();
      await expect(securityQa.webVitalsResults).toContainText('DOM Nodes');
    });

    await test.step('dummy upload file download', async () => {
      const dl = await securityQa.downloadDummyFile('pdf-1kb');
      expect(dl.suggestedFilename()).toBe('sqa-dummy-1kb.pdf');
    });

    await test.step('exploratory checklist & notes export', async () => {
      await securityQa.addChecklistItem('Verify BD phone validation');
      await expect(securityQa.checklistItems.first()).toContainText('Verify BD phone validation');

      const md = await securityQa.exportNotes('Checkout looks solid.');
      expect(md).toContain('Verify BD phone validation');
      expect(md).toContain('Checkout looks solid.');
    });
  });

  test('TC-P2-05: style inspector shows page CSS as text, never as HTML', async ({ sandboxPage, sidePanelPage }) => {
    // A site that lets users style content but not script it: a font-family name can carry markup.
    const payload = '<img src=x onerror=window.__sqaStyleXss=1>';
    const { visualAuto } = sidePanelPage;
    await sidePanelPage.open();
    await visualAuto.open();
    await visualAuto.toggleModule('style-inspector');
    await sandboxPage.bringToFront();

    const probe = await sandboxPage.appendElement('span', {}, 'Font probe');
    await sandboxPage.setStyle(probe, 'font-family', `"${payload}", serif`);
    await probe.hover();

    await expect(sandboxPage.overlay.styleCard).toContainText(payload);
    await expect(sandboxPage.overlay.styleCardImages).toHaveCount(0);
    expect(await sandboxPage.readGlobal('__sqaStyleXss')).toBeUndefined();
  });
});
