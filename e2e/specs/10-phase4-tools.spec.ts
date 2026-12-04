import { readFileSync } from 'node:fs';
import { test, expect } from '../fixtures/extensionFixture';

test.describe('Phase 4 Power Tools @regression', () => {
  test('TC-P4-01: Command Palette fuzzy toggles & Sandbox Card + Temp Email/OTP autofill', async ({
    sandboxPage,
    popupPage,
    sidePanelPage
  }) => {
    // 1. Command Palette via Ctrl+Shift+K in Popup
    await popupPage.open();
    await popupPage.page.keyboard.press('Control+Shift+KeyK');
    await expect(popupPage.page.getByTestId('command-palette-modal')).toBeVisible();
    await popupPage.page.getByTestId('command-palette-input').fill('media-mocker');
    await popupPage.page.getByTestId('cmd-item-media-mocker').click();
    await expect(popupPage.page.getByTestId('cmd-item-media-mocker')).toContainText('ON');
    await popupPage.page.keyboard.press('Escape');
    await expect(popupPage.page.getByTestId('command-palette-modal')).toBeHidden();

    // 2. Sandbox Card + Temp Inbox / OTP Paster
    await sandboxPage.page.bringToFront();
    await sidePanelPage.open();
    await sidePanelPage.switchTab('phase4-data-auto');

    await sidePanelPage.page.getByTestId('sandbox-card-select').selectOption('stripe-3ds');
    await sidePanelPage.page.getByTestId('sandbox-autofill-btn').click();
    await expect(sandboxPage.page.getByTestId('cc-number-input')).toHaveValue('4000002500003155');
    await expect(sandboxPage.page.getByTestId('cc-exp-input')).toHaveValue('12/30');
    await expect(sandboxPage.page.getByTestId('cc-cvv-input')).toHaveValue('315');

    await sidePanelPage.page.getByTestId('temp-email-generate-btn').click();
    const aliasVal = await sidePanelPage.page.getByTestId('temp-email-alias-input').inputValue();
    expect(aliasVal).toMatch(/^sqa\..+@mail\.tm$/);

    await sidePanelPage.page
      .getByTestId('otp-message-input')
      .fill('Use OTP 739104 to confirm checkout.');
    await sidePanelPage.page.getByTestId('otp-paste-btn').click();
    await expect(sandboxPage.page.getByTestId('otp-code-input')).toHaveValue('739104');
  });

  test('TC-P4-02: generates POM class, runs CSV dataset row, and captures Flight Recorder steps', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    await sandboxPage.page.bringToFront();
    await sidePanelPage.open();
    await sidePanelPage.switchTab('phase4-data-auto');

    // POM Class Generator
    await sidePanelPage.page.getByTestId('pom-fw-playwright').click();
    await sidePanelPage.page.getByTestId('pom-generate-btn').click();
    await expect(sidePanelPage.page.getByTestId('pom-code-output')).toContainText(
      'export class GeneratedPage'
    );

    // CSV Runner
    await sidePanelPage.page
      .getByTestId('csv-dataset-input')
      .fill('email,fullname,phone\ncsv1@example.com,CSV Row One,+8801712345678');
    await sidePanelPage.page.getByTestId('csv-run-next-btn').click();
    await expect(sandboxPage.page.getByTestId('input-email')).toHaveValue('csv1@example.com');
    await expect(sandboxPage.page.getByTestId('input-fullname')).toHaveValue('CSV Row One');

    // Bug Flight Recorder
    await sidePanelPage.page.getByTestId('toggle-flight-recorder').click();
    await sandboxPage.page.bringToFront();
    await sandboxPage.triggerProfileFetch();
    await sandboxPage.page.locator('#unlabeled-note').fill('flight note');
    await sandboxPage.page.locator('#unlabeled-note').dispatchEvent('change');

    await sidePanelPage.page.bringToFront();
    await expect
      .poll(async () => {
        await sidePanelPage.page.getByTestId('flight-refresh-btn').click();
        return await sidePanelPage.page.getByTestId('flight-step-item').count();
      })
      .toBeGreaterThan(0);
  });

  test('TC-P4-03: verifies Media Mock, Layout Overflow scan, Visual Emulation & Dead-Click Detector', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    await sidePanelPage.open();
    await sidePanelPage.switchTab('phase4-layout-toolbox');

    // Enable Media Mocker & verify Canvas webcam stream in headless browser
    await sidePanelPage.page.getByTestId('toggle-media-mocker').click();
    await sandboxPage.page.bringToFront();
    await sandboxPage.page.getByTestId('btn-test-media').click();
    await expect(sandboxPage.page.getByTestId('media-result')).toContainText('"videoTracks":1');
    await expect(sandboxPage.page.getByTestId('media-result')).toContainText('"audioTracks":1');

    // Toggle horizontal overflow box + run Layout Scan & overlay
    await sandboxPage.page.getByTestId('btn-toggle-overflow').click();
    await sidePanelPage.page.bringToFront();
    await sidePanelPage.page.getByTestId('toggle-overflow-zindex-finder').click();
    await sidePanelPage.page.getByTestId('layout-scan-btn').click();
    await expect(sidePanelPage.page.getByTestId('overflow-count-badge')).not.toHaveText(/^0Overflow/);
    await expect(sandboxPage.overlay.overflowLayer).toBeAttached();

    // Visual Emulation: Protanopia SVG filter + reduce motion
    await sidePanelPage.page.getByTestId('visual-colorblind-select').selectOption('protanopia');
    await sidePanelPage.page.getByTestId('visual-reduce-motion').check();
    await expect
      .poll(async () =>
        sandboxPage.page.locator('style[data-sqa-visual-emu="true"]').textContent()
      )
      .toContain('sqa-hub-cb-filter');
    await expect
      .poll(async () =>
        sandboxPage.page.locator('style[data-sqa-visual-emu="true"]').textContent()
      )
      .toContain('0.001ms');
    await expect(sandboxPage.page.locator('filter#sqa-hub-cb-filter')).toBeAttached();

    // Dead-Click Detector
    await sidePanelPage.page.getByTestId('toggle-dead-click-detector').click();
    await sandboxPage.page.bringToFront();
    await sandboxPage.page.getByTestId('dead-click-btn').click();
    await expect(sandboxPage.overlay.deadClickBadge).toContainText('DEAD CLICK', {
      timeout: 4000
    });

    await sidePanelPage.page.bringToFront();
    await expect
      .poll(async () => {
        await sidePanelPage.page.getByTestId('dead-click-refresh-btn').click();
        return await sidePanelPage.page.getByTestId('dead-click-item').count();
      })
      .toBeGreaterThan(0);

    // 3rd-Party Blocker rule persistence
    await sidePanelPage.page.getByTestId('blocker-pattern-input').fill('ads.example-tracker.test');
    await sidePanelPage.page.getByTestId('blocker-add-btn').click();
    await sidePanelPage.page.getByTestId('toggle-third-party-blocker').click();
    await expect(
      sidePanelPage.page.getByText('ads.example-tracker.test', { exact: true })
    ).toBeVisible();
  });

  test('TC-P4-04: exports HAR 1.2 archive & executes concurrent API Burst test in DevTools', async ({
    sandboxPage,
    devtoolsPanelPage
  }) => {
    await sandboxPage.page.bringToFront();
    await sandboxPage.triggerProfileFetch();

    await devtoolsPanelPage.open();
    await expect(devtoolsPanelPage.page.getByTestId('dt-tab-network')).not.toContainText(
      'Network (0)'
    );

    const downloadPromise = devtoolsPanelPage.page.waitForEvent('download');
    await devtoolsPanelPage.page.getByTestId('dt-export-har-btn').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.har$/);
    const harPath = await download.path();
    expect(harPath).toBeTruthy();
    const harJson = JSON.parse(readFileSync(harPath!, 'utf8'));
    expect(harJson.log.version).toBe('1.2');
    expect(harJson.log.entries.length).toBeGreaterThan(0);

    await devtoolsPanelPage.switchSubTab('replay');
    await devtoolsPanelPage.page.getByTestId('replay-method-select').selectOption('GET');
    await devtoolsPanelPage.page
      .getByTestId('replay-url-input')
      .fill('http://127.0.0.1:4173/api/burst-ping');
    await devtoolsPanelPage.page.getByTestId('burst-count-input').fill('6');
    await devtoolsPanelPage.page.getByTestId('burst-concurrency-input').fill('3');
    await devtoolsPanelPage.page.getByTestId('burst-run-btn').click();

    await expect(devtoolsPanelPage.page.getByTestId('burst-result-box')).toContainText('Total: 6');
    await expect(devtoolsPanelPage.page.getByTestId('burst-result-box')).toContainText('OK: 6');
    await expect(devtoolsPanelPage.page.getByTestId('burst-result-box')).toContainText('"200":6');
  });

  test('TC-P4-05: runs SPA leak check, SW Cache buster, GDPR Consent audit & QA Micro-Toolbox', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    await sidePanelPage.open();
    await sidePanelPage.switchTab('phase4-layout-toolbox');

    // SPA Heap/DOM Snapshot & SW/Cache inspection
    await sidePanelPage.page.getByTestId('spa-snapshot-btn').click();
    await expect(sidePanelPage.page.getByTestId('spa-leak-output')).toContainText('DOM nodes');
    await sidePanelPage.page.getByTestId('sw-inspect-btn').click();
    await expect(sidePanelPage.page.getByTestId('sw-cache-status')).toContainText(
      'SW Registrations:'
    );

    // GDPR Cookie Consent audit detects _ga tracker cookie before consent
    await sandboxPage.page.bringToFront();
    await sandboxPage.page.getByTestId('btn-set-ga-cookie').click();
    await sidePanelPage.page.bringToFront();
    await sidePanelPage.page.getByTestId('consent-audit-btn').click();
    await expect(sidePanelPage.page.getByTestId('consent-audit-badge')).toHaveText('VIOLATION');
    await expect(sidePanelPage.page.getByTestId('consent-audit-result')).toContainText('_ga');

    // QA Micro-Toolbox checks
    await sidePanelPage.page.getByTestId('toolbox-tab-json').click();
    await sidePanelPage.page.getByTestId('toolbox-json-input').fill('{"ok":true}');
    await sidePanelPage.page.getByTestId('toolbox-json-btn').click();
    await expect(sidePanelPage.page.getByTestId('toolbox-json-output')).toContainText('"ok": true');

    await sidePanelPage.page.getByTestId('toolbox-tab-epoch').click();
    await sidePanelPage.page.getByTestId('toolbox-epoch-input').fill('1733100000');
    await expect(sidePanelPage.page.getByTestId('toolbox-epoch-output')).toContainText('BDT:');

    await sidePanelPage.page.getByTestId('toolbox-tab-base64').click();
    await sidePanelPage.page.getByTestId('toolbox-b64-input').fill('SQA Hub QA Pass');
    await sidePanelPage.page.getByTestId('toolbox-b64-encode-btn').click();
    await expect(sidePanelPage.page.getByTestId('toolbox-b64-output')).toHaveText(
      'U1FBIEh1YiBRQSBQYXNz'
    );

    await sidePanelPage.page.getByTestId('toolbox-tab-uuid').click();
    await sidePanelPage.page.getByTestId('toolbox-uuid-btn').click();
    await expect(sidePanelPage.page.getByTestId('toolbox-uuid-output')).toContainText('-4');
    await sidePanelPage.page.getByTestId('toolbox-sha-input').fill('abc');
    await sidePanelPage.page.getByTestId('toolbox-sha-btn').click();
    await expect(sidePanelPage.page.getByTestId('toolbox-sha-output')).toContainText('ba7816bf');

    await sidePanelPage.page.getByTestId('toolbox-tab-regex').click();
    await sidePanelPage.page.getByTestId('toolbox-regex-btn').click();
    await expect(sidePanelPage.page.getByTestId('toolbox-regex-output')).toContainText(
      'qa.support@example.com'
    );
  });
});
