import { test, expect } from '@e2e/fixtures';
import { SANDBOX_API, WS_MOCK_RULE } from '@e2e/data/mocks';

test.describe('Phase 5 Security, Fuzzing, Pixel Diff & Triage', { tag: '@regression' }, () => {
  test('TC-P5-01: runs API negative Fuzzer catching 500 crashes and replays forged Admin JWT (403 -> 200)', async ({
    devtoolsPanelPage
  }) => {
    const { securityFuzz: fuzz } = devtoolsPanelPage;
    await devtoolsPanelPage.open();
    await fuzz.open();

    await test.step('fuzzer detects simulated SQLi/XSS 500 crashes', async () => {
      await fuzz.runFuzzer(SANDBOX_API.fuzzCrash);
      await expect(fuzz.crashCount).toContainText('5xx / Crashes: 2');
      await expect(fuzz.caseRows.first()).toBeVisible();
    });

    await test.step('JWT tamper: role user -> admin is granted (200)', async () => {
      await fuzz.setTargetUrl(SANDBOX_API.adminCheck);
      await fuzz.forgeJwt('{"role": "admin"}');
      await expect(fuzz.tamperedJwt).toBeVisible();
      await fuzz.replayForgedJwt();
      await expect(fuzz.jwtReplayStatus).toContainText('Replay Status: 200');
      await expect(fuzz.jwtReplayStatus).toContainText('"granted":true');
    });
  });

  test('TC-P5-02: mocks WebSocket auto-responses offline & groups duplicate Console errors', async ({
    sandboxPage,
    devtoolsPanelPage
  }) => {
    const { wsMock, errorTriage } = devtoolsPanelPage;
    await devtoolsPanelPage.open();
    await wsMock.open();

    await test.step('virtual WS replies without a real backend', async () => {
      await wsMock.addRule(WS_MOCK_RULE);
      await sandboxPage.bringToFront();
      await sandboxPage.testWsMock();
      await expect(sandboxPage.wsMockResult).toContainText('"mockPong":true');
    });

    await test.step('duplicate console errors are grouped as first-party', async () => {
      await sandboxPage.triggerConsoleError();
      await sandboxPage.triggerConsoleError();

      await devtoolsPanelPage.bringToFront();
      await errorTriage.open();
      await expect(errorTriage.groupRows.first()).toBeVisible();
      await expect(errorTriage.groupRows.first()).toContainText('first-party');
    });
  });

  test('TC-P5-03: captures Visual Baseline Pixel-Diff, generates Test Matrix, and audits i18n, Keyboard, Security Headers & IDB/Cookie bloat', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    const { phase5 } = sidePanelPage;
    await sidePanelPage.open();
    await phase5.open();

    await test.step('capture visual baseline before the change', async () => {
      await phase5.captureBaseline();
      await expect(phase5.baselineImg).toBeVisible();
    });

    // Defect box, i18n keys, keyboard anti-patterns, yellow section, IDB + 650B cookie
    await sandboxPage.bringToFront();
    await sandboxPage.injectPhase5Defects();
    await sidePanelPage.bringToFront();

    await test.step('pixel diff after the change', async () => {
      await phase5.comparePixelDiff();
      await expect(phase5.pixelDiffCanvas).toBeVisible();
      await expect(phase5.pixelDiffSummary).toContainText('Mismatch:');
    });

    await test.step('auto test matrix + Playwright expect()', async () => {
      await phase5.generateTestMatrix();
      // Web-first: waits until at least 6 rows render (old code read .count() once and raced).
      await expect(phase5.matrixCaseRows.nth(5)).toBeVisible();
      await expect(phase5.matrixPlaywrightOutput).toContainText('expect(');
    });

    await test.step('i18n key & NaN auditor', async () => {
      await phase5.scanI18n();
      await expect(phase5.i18nIssues.first()).toContainText('auth.login.missing_key');
    });

    await test.step('keyboard focus-trap audit', async () => {
      await phase5.runKeyboardAudit();
      await expect(phase5.keyboardIssues.first()).toBeVisible();
    });

    await test.step('security header grade', async () => {
      await phase5.gradeSecurityHeaders();
      await expect(phase5.securityGradeBadge).toContainText('Grade ');
    });

    await test.step('IDB & cookie bloat audit', async () => {
      await phase5.auditIdbAndCookies();
      await expect(phase5.idbBloatResult).toContainText('_qa_bloat');
    });
  });
});
