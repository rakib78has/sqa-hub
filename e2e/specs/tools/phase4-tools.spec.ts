import { readFileSync } from 'node:fs';
import { test, expect } from '@e2e/fixtures';
import { CSV_ROW, OTP_SMS, STRIPE_3DS_CARD } from '@e2e/data/formInputs';
import { SANDBOX_API } from '@e2e/data/mocks';

test.describe('Phase 4 Power Tools', { tag: '@regression' }, () => {
  test('TC-P4-01: Command Palette fuzzy toggles & Sandbox Card + Temp Email/OTP autofill', async ({
    sandboxPage,
    popupPage,
    sidePanelPage
  }) => {
    const { phase4Data } = sidePanelPage;

    await test.step('command palette (Ctrl+Shift+K) toggles a module', async () => {
      const palette = popupPage.commandPalette;
      await popupPage.open();
      await palette.open();
      await expect(palette.modal).toBeVisible();
      await palette.toggleModule('media-mocker');
      await expect(palette.item('media-mocker')).toContainText('ON');
      await palette.close();
      await expect(palette.modal).toBeHidden();
    });

    await sandboxPage.bringToFront();
    await sidePanelPage.open();
    await phase4Data.open();

    await test.step('sandbox card autofill', async () => {
      await phase4Data.autofillSandboxCard(STRIPE_3DS_CARD.id);
      await expect(sandboxPage.ccNumber).toHaveValue(STRIPE_3DS_CARD.number);
      await expect(sandboxPage.ccExp).toHaveValue(STRIPE_3DS_CARD.exp);
      await expect(sandboxPage.ccCvv).toHaveValue(STRIPE_3DS_CARD.cvv);
    });

    await test.step('temp inbox alias + OTP paster', async () => {
      expect(await phase4Data.generateTempEmail()).toMatch(/^sqa\..+@mail\.tm$/);
      await phase4Data.pasteOtpFrom(OTP_SMS.message);
      await expect(sandboxPage.otpCode).toHaveValue(OTP_SMS.code);
    });
  });

  test('TC-P4-02: generates POM class, runs CSV dataset row, and captures Flight Recorder steps', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    const { phase4Data } = sidePanelPage;
    await sandboxPage.bringToFront();
    await sidePanelPage.open();
    await phase4Data.open();

    await test.step('POM class generator', async () => {
      await phase4Data.generatePom('playwright');
      await expect(phase4Data.pomCodeOutput).toContainText('export class GeneratedPage');
    });

    await test.step('CSV runner fills the next row', async () => {
      await phase4Data.runNextCsvRow(CSV_ROW.dataset);
      await expect(sandboxPage.emailInput).toHaveValue(CSV_ROW.email);
      await expect(sandboxPage.nameInput).toHaveValue(CSV_ROW.fullname);
    });

    await test.step('bug flight recorder captures steps', async () => {
      await phase4Data.toggleFlightRecorder();
      await sandboxPage.bringToFront();
      await sandboxPage.fetchProfile();
      await sandboxPage.typeAndCommit(sandboxPage.noteInput, 'flight note');

      await sidePanelPage.bringToFront();
      await expect.poll(() => phase4Data.refreshFlightStepCount()).toBeGreaterThan(0);
    });
  });

  test('TC-P4-03: verifies Media Mock, Layout Overflow scan, Visual Emulation & Dead-Click Detector', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    const { phase4Layout } = sidePanelPage;
    await sidePanelPage.open();
    await phase4Layout.open();

    await test.step('media mocker gives a fake webcam stream', async () => {
      await phase4Layout.toggleTool('media-mocker');
      await sandboxPage.bringToFront();
      await sandboxPage.testMedia();
      await expect(sandboxPage.mediaResult).toContainText('"videoTracks":1');
      await expect(sandboxPage.mediaResult).toContainText('"audioTracks":1');
    });

    await test.step('layout overflow scan + overlay', async () => {
      await sandboxPage.toggleOverflowBox();
      await sidePanelPage.bringToFront();
      await phase4Layout.toggleTool('overflow-zindex-finder');
      await phase4Layout.scanLayout();
      await expect(phase4Layout.overflowCountBadge).not.toHaveText(/^0Overflow/);
      await expect(sandboxPage.overlay.overflowLayer).toBeAttached();
    });

    await test.step('visual emulation: protanopia + reduced motion', async () => {
      await phase4Layout.emulateColorblind('protanopia');
      await phase4Layout.enableReducedMotion();
      await expect.poll(() => sandboxPage.visualEmulationCss()).toContain('sqa-hub-cb-filter');
      await expect.poll(() => sandboxPage.visualEmulationCss()).toContain('0.001ms');
      await expect(sandboxPage.colorblindFilter).toBeAttached();
    });

    await test.step('dead-click detector', async () => {
      await phase4Layout.toggleTool('dead-click-detector');
      await sandboxPage.bringToFront();
      await sandboxPage.clickDeadButton();
      await expect(sandboxPage.overlay.deadClickBadge).toContainText('DEAD CLICK', {
        timeout: 4000
      });

      await sidePanelPage.bringToFront();
      await expect.poll(() => phase4Layout.refreshDeadClickCount()).toBeGreaterThan(0);
    });

    await test.step('3rd-party blocker rule persists', async () => {
      await phase4Layout.addBlockerPattern('ads.example-tracker.test');
      await phase4Layout.toggleTool('third-party-blocker');
      await expect(phase4Layout.blockerRule('ads.example-tracker.test')).toBeVisible();
    });
  });

  test('TC-P4-04: exports HAR 1.2 archive & executes concurrent API Burst test in DevTools', async ({
    sandboxPage,
    devtoolsPanelPage
  }) => {
    const { network, replay } = devtoolsPanelPage;
    await sandboxPage.bringToFront();
    await sandboxPage.fetchProfile();

    await devtoolsPanelPage.open();
    await expect(network.tabButton).not.toContainText('Network (0)');

    await test.step('HAR 1.2 export', async () => {
      const download = await network.exportHar();
      expect(download.suggestedFilename()).toMatch(/\.har$/);
      const harPath = await download.path();
      const har = JSON.parse(readFileSync(harPath, 'utf8'));
      expect(har.log.version).toBe('1.2');
      expect(har.log.entries.length).toBeGreaterThan(0);
    });

    await test.step('API burst: 6 requests, concurrency 3', async () => {
      await replay.runBurst({ method: 'GET', url: SANDBOX_API.burstPing, count: 6, concurrency: 3 });
      await expect(replay.burstResult).toContainText('Total: 6');
      await expect(replay.burstResult).toContainText('OK: 6');
      await expect(replay.burstResult).toContainText('"200":6');
    });
  });

  test('TC-P4-05: runs SPA leak check, SW Cache buster, GDPR Consent audit & QA Micro-Toolbox', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    const { phase4Layout: tab } = sidePanelPage;
    await sidePanelPage.open();
    await tab.open();

    await test.step('SPA heap/DOM snapshot + SW/cache inspection', async () => {
      await tab.takeSpaSnapshot();
      await expect(tab.spaLeakOutput).toContainText('DOM nodes');
      await tab.inspectServiceWorkers();
      await expect(tab.swCacheStatus).toContainText('SW Registrations:');
    });

    await test.step('GDPR consent audit flags _ga before consent', async () => {
      await sandboxPage.bringToFront();
      await sandboxPage.setGaCookie();
      await sidePanelPage.bringToFront();
      await tab.runConsentAudit();
      await expect(tab.consentAuditBadge).toHaveText('VIOLATION');
      await expect(tab.consentAuditResult).toContainText('_ga');
    });

    await test.step('QA micro-toolbox', async () => {
      await tab.formatJson('{"ok":true}');
      await expect(tab.toolbox.jsonOutput).toContainText('"ok": true');

      await tab.convertEpoch('1733100000');
      await expect(tab.toolbox.epochOutput).toContainText('BDT:');

      await tab.encodeBase64('SQA Hub QA Pass');
      await expect(tab.toolbox.b64Output).toHaveText('U1FBIEh1YiBRQSBQYXNz');

      await tab.generateUuid();
      await expect(tab.toolbox.uuidOutput).toContainText('-4');
      await tab.sha256('abc');
      await expect(tab.toolbox.shaOutput).toContainText('ba7816bf');

      await tab.runRegex();
      await expect(tab.toolbox.regexOutput).toContainText('qa.support@example.com');
    });
  });
});
