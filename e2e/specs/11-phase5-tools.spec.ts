import { test, expect } from '../fixtures/extensionFixture';

test.describe('Phase 5 Security, Fuzzing, Pixel Diff & Triage @regression', () => {
  test('TC-P5-01: runs API negative Fuzzer catching 500 crashes and replays forged Admin JWT (403 -> 200)', async ({
    devtoolsPanelPage
  }) => {
    await devtoolsPanelPage.open();
    await devtoolsPanelPage.switchSubTab('security-fuzz');

    // 1. Fuzz Tester detects simulated SQLi/XSS 500 crashes
    await devtoolsPanelPage.page
      .getByTestId('fuzz-url-input')
      .fill('http://127.0.0.1:4173/api/fuzz-crash');
    await devtoolsPanelPage.page.getByTestId('fuzz-run-btn').click();
    await expect(devtoolsPanelPage.page.getByTestId('fuzz-5xx-count')).toContainText(
      '5xx / Crashes: 2'
    );
    await expect(devtoolsPanelPage.page.getByTestId('fuzz-case-row').first()).toBeVisible();

    // 2. JWT Tamper Studio elevates role: "user" -> "admin" and verifies 200 Access Granted
    await devtoolsPanelPage.page
      .getByTestId('fuzz-url-input')
      .fill('http://127.0.0.1:4173/api/admin-check');
    await devtoolsPanelPage.page.getByTestId('jwt-patch-input').fill('{"role": "admin"}');
    await devtoolsPanelPage.page.getByTestId('jwt-forge-btn').click();
    await expect(devtoolsPanelPage.page.getByTestId('jwt-tampered-output')).toBeVisible();
    await devtoolsPanelPage.page.getByTestId('jwt-replay-btn').click();
    await expect(devtoolsPanelPage.page.getByTestId('jwt-replay-status')).toContainText(
      'Replay Status: 200'
    );
    await expect(devtoolsPanelPage.page.getByTestId('jwt-replay-status')).toContainText(
      '"granted":true'
    );
  });

  test('TC-P5-02: mocks WebSocket auto-responses offline & groups duplicate Console errors', async ({
    sandboxPage,
    devtoolsPanelPage
  }) => {
    await devtoolsPanelPage.open();
    await devtoolsPanelPage.switchSubTab('ws-mock');

    await devtoolsPanelPage.page.getByTestId('wsmock-url-input').fill('ws-mock-demo');
    await devtoolsPanelPage.page.getByTestId('wsmock-trigger-input').fill('ping-ws');
    await devtoolsPanelPage.page
      .getByTestId('wsmock-reply-input')
      .fill('{"mockPong":true,"source":"sqa-hub-ws-mock"}');
    await devtoolsPanelPage.page.getByTestId('wsmock-save-btn').click();
    await expect(devtoolsPanelPage.page.getByTestId('wsmock-row-ws-mock-demo')).toBeVisible();

    // Connect virtual WS on sandbox without real WS backend
    await sandboxPage.page.bringToFront();
    await sandboxPage.page.getByTestId('btn-ws-mock-test').click();
    await expect(sandboxPage.page.getByTestId('ws-mock-result')).toContainText('"mockPong":true');

    // Trigger duplicate console errors for First-Party Error Triage grouping
    await sandboxPage.page.getByTestId('btn-trigger-error').click();
    await sandboxPage.page.getByTestId('btn-trigger-error').click();

    await devtoolsPanelPage.page.bringToFront();
    await devtoolsPanelPage.switchSubTab('error-triage');
    await expect
      .poll(async () => devtoolsPanelPage.page.getByTestId('triage-group-row').count())
      .toBeGreaterThan(0);
    await expect(devtoolsPanelPage.page.getByTestId('triage-group-row').first()).toContainText(
      'first-party'
    );
  });

  test('TC-P5-03: captures Visual Baseline Pixel-Diff, generates Test Matrix, and audits i18n, Keyboard, Security Headers & IDB/Cookie bloat', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    await sidePanelPage.open();
    await sidePanelPage.switchTab('phase5-qa');

    // 1. Capture Visual Baseline BEFORE DOM/theme change
    await sidePanelPage.page.getByTestId('pixeldiff-baseline-btn').click();
    await expect(sidePanelPage.page.getByTestId('pixeldiff-baseline-img')).toBeVisible();

    // Inject visible defect box, i18n keys, keyboard anti-patterns, yellow section, IDB & 650B cookie
    await sandboxPage.page.bringToFront();
    await sandboxPage.page.getByTestId('btn-inject-p5-defects').click();

    // 2. Capture After & Compute Pixel-Diff
    await sidePanelPage.page.bringToFront();
    await sidePanelPage.page.getByTestId('pixeldiff-compare-btn').click();
    await expect(sidePanelPage.page.getByTestId('pixeldiff-canvas')).toBeVisible();
    await expect(sidePanelPage.page.getByTestId('pixeldiff-summary')).toContainText('Mismatch:');

    // 3. Auto Test Matrix & Playwright expect()
    await sidePanelPage.page.getByTestId('matrix-generate-btn').click();
    expect(
      await sidePanelPage.page.getByTestId('matrix-case-row').count()
    ).toBeGreaterThanOrEqual(6);
    await expect(sidePanelPage.page.getByTestId('matrix-playwright-output')).toContainText(
      'expect('
    );

    // 4. i18n Key & NaN Auditor
    await sidePanelPage.page.getByTestId('i18n-scan-btn').click();
    await expect(sidePanelPage.page.getByTestId('i18n-issue-item').first()).toContainText(
      'auth.login.missing_key'
    );

    // 5. Keyboard Focus-Trap & Clickable Non-Interactive Audit
    await sidePanelPage.page.getByTestId('kb-audit-btn').click();
    await expect(sidePanelPage.page.getByTestId('kb-issue-item').first()).toBeVisible();

    // 6. Security Header Grade A-F
    await sidePanelPage.page.getByTestId('sec-grade-btn').click();
    await expect(sidePanelPage.page.getByTestId('sec-grade-badge')).toContainText('Grade ');

    // 7. IDB & Cookie Bloat Audit
    await sidePanelPage.page.getByTestId('idb-audit-btn').click();
    await expect(sidePanelPage.page.getByTestId('idb-bloat-result')).toContainText('_qa_bloat');
  });
});
