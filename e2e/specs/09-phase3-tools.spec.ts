import { test, expect } from '../fixtures/extensionFixture';

test.describe('Phase 3 QA & Team Integrations @regression', () => {
  test('TC-P3-01: validates OpenAPI schema mismatches and groups GraphQL operations', async ({
    sandboxPage,
    devtoolsPanelPage
  }) => {
    await sandboxPage.page.bringToFront();
    await sandboxPage.triggerProfileFetch();
    await sandboxPage.page.getByTestId('btn-graphql-call').click();
    await expect(sandboxPage.page.getByTestId('api-result')).toContainText('Tanvir');

    await devtoolsPanelPage.open();
    await expect(devtoolsPanelPage.page.getByTestId('dt-tab-network')).not.toContainText(
      'Network (0)'
    );
    await devtoolsPanelPage.switchSubTab('contracts');

    const spec = JSON.stringify({
      paths: {
        '/api/profile': {
          get: {
            responses: {
              '200': {
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      required: ['user', 'avatarUrl'],
                      properties: { user: { type: 'string' }, avatarUrl: { type: 'string' } }
                    }
                  }
                }
              }
            }
          }
        }
      }
    });

    await devtoolsPanelPage.page.getByTestId('openapi-spec-textarea').fill(spec);
    await devtoolsPanelPage.page.getByTestId('openapi-validate-btn').click();
    await expect(devtoolsPanelPage.page.getByTestId('openapi-result-row').first()).toContainText(
      'avatarUrl'
    );
    await expect(devtoolsPanelPage.page.getByTestId('graphql-op-row').first()).toContainText(
      '[query] GetUserProfile'
    );
  });

  test('TC-P3-02: monitors SSE events and dataLayer analytics pushes', async ({
    sandboxPage,
    devtoolsPanelPage
  }) => {
    await sandboxPage.page.bringToFront();
    await sandboxPage.page.getByTestId('btn-sse-connect').click();
    await sandboxPage.page.getByTestId('btn-analytics-push').click();
    await expect(sandboxPage.page.getByTestId('api-result')).toContainText('hello-sse');

    await devtoolsPanelPage.open();
    await devtoolsPanelPage.switchSubTab('realtime');

    await expect(devtoolsPanelPage.page.getByTestId('ws-event-row').first()).toContainText('sse');
    await expect(
      devtoolsPanelPage.page.getByTestId('analytics-event-row').first()
    ).toContainText('begin_checkout');
  });

  test('TC-P3-03: injects Chaos 503 failures and spoofs Date, Timezone & Geolocation', async ({
    sandboxPage,
    devtoolsPanelPage
  }) => {
    await devtoolsPanelPage.open();
    await devtoolsPanelPage.switchSubTab('chaos');

    await devtoolsPanelPage.page.getByTestId('chaos-rate-input').fill('100');
    await devtoolsPanelPage.page.getByTestId('chaos-status-input').fill('503');
    await devtoolsPanelPage.page.getByTestId('dt-toggle-chaos-mode').click();

    await devtoolsPanelPage.page.getByTestId('spoof-date-input').fill('2030-06-15T12:00:00.000Z');
    await devtoolsPanelPage.page.getByTestId('spoof-tz-input').fill('Asia/Dhaka');
    await devtoolsPanelPage.page.getByTestId('spoof-geo-checkbox').check();
    await devtoolsPanelPage.page.getByTestId('dt-toggle-env-spoofer').click();

    await sandboxPage.page.bringToFront();
    const chaosResp = await sandboxPage.triggerProfileFetch();
    expect(chaosResp.status).toBe(503);

    await sandboxPage.page.getByTestId('btn-read-spoof').click();
    const spoofEl = sandboxPage.page.getByTestId('spoof-result');
    await expect(spoofEl).toContainText('2030-06-15');
    await expect(spoofEl).toContainText('Asia/Dhaka');
    await expect(spoofEl).toContainText('23.8103');
  });

  test('TC-P3-04: audits SEO noindex, switches Multi-Role snapshots, restores Form Draft & computes Diff', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    await sandboxPage.page.bringToFront();
    await sandboxPage.page.locator('#field-name').fill('Admin Tester');
    await sandboxPage.page.evaluate(() => localStorage.setItem('role_tag', 'admin_session'));

    await sidePanelPage.open();
    await sidePanelPage.switchTab('phase3-qa');

    // SEO audit flags noindex
    await sidePanelPage.page.getByTestId('run-seo-audit-btn').click();
    await expect(sidePanelPage.page.getByTestId('seo-noindex-alert')).toBeVisible();

    // Save Multi-Role Snapshot -> mutate storage -> Switch Role back
    await sidePanelPage.page.getByTestId('role-name-input').fill('Admin');
    await sidePanelPage.page.getByTestId('role-save-btn').click();
    await expect(sidePanelPage.page.getByTestId('role-row-Admin')).toBeVisible();

    await sandboxPage.page.evaluate(() => localStorage.setItem('role_tag', 'guest_session'));
    await sidePanelPage.page.getByTestId('role-apply-Admin').click();
    await expect
      .poll(async () => {
        try {
          return await sandboxPage.page.evaluate(() => localStorage.getItem('role_tag'));
        } catch {
          return null;
        }
      })
      .toBe('admin_session');

    // Save Form Draft -> reload -> Restore Draft
    await sandboxPage.page.locator('#field-name').fill('MultiStep Draft User');
    await sidePanelPage.page.getByTestId('form-draft-save-btn').click();
    await expect(sidePanelPage.page.getByTestId('form-draft-restore-btn')).toBeEnabled();
    await sandboxPage.page.reload();
    await expect(sandboxPage.page.locator('#field-name')).toHaveValue('');
    await sidePanelPage.page.getByTestId('form-draft-restore-btn').click();
    await expect(sandboxPage.page.locator('#field-name')).toHaveValue('MultiStep Draft User');

    // Snapshot Diff
    await sidePanelPage.page.getByTestId('diff-left-textarea').fill('line1\noldLine');
    await sidePanelPage.page.getByTestId('diff-right-textarea').fill('line1\nnewLine');
    await expect(sidePanelPage.page.getByTestId('snapshot-diff-output')).toContainText('- oldLine');
    await expect(sidePanelPage.page.getByTestId('snapshot-diff-output')).toContainText('+ newLine');
  });

  test('TC-P3-05: configures Trello push, polishes & pushes bug with screenshot, and generates BDD tests', async ({
    sandboxPage,
    sidePanelPage,
    annotatorPage
  }) => {
    await sandboxPage.page.bringToFront();
    await sidePanelPage.open();
    await sidePanelPage.switchTab('integrations');

    // Configure Trello pointing to deterministic sandbox mock endpoint
    await sidePanelPage.page.getByTestId('trello-baseurl-input').fill('http://127.0.0.1:4173/mock-trello');
    await sidePanelPage.page.getByTestId('trello-key-input').fill('demo_key');
    await sidePanelPage.page.getByTestId('trello-token-input').fill('demo_token');
    await sidePanelPage.page.getByTestId('trello-listid-input').fill('list_qa');
    await expect
      .poll(async () =>
        sidePanelPage.page.evaluate(async () => {
          const res = await chrome.storage.local.get('sqa_hub_state_v1');
          return res.sqa_hub_state_v1?.trackerConfig?.trello?.listId;
        })
      )
      .toBe('list_qa');

    // Generate BDD edge-case scenarios
    await sidePanelPage.page.getByTestId('ai-suggest-bdd-btn').click();
    await expect(sidePanelPage.page.getByTestId('ai-bdd-output')).toContainText('Scenario:');

    // Annotator AI Polish & 1-Click Trello Card Push
    await annotatorPage.open();
    await annotatorPage.drawShape('rect');
    await annotatorPage.page.getByTestId('annotator-ai-polish-btn').click();
    await expect(annotatorPage.page.getByTestId('annotator-bug-markdown')).toContainText(
      'Steps to Reproduce'
    );

    await annotatorPage.page.getByTestId('annotator-bug-title-input').fill('Checkout 500 Defect');
    await annotatorPage.page.getByTestId('annotator-tracker-select').selectOption('trello');
    await annotatorPage.page.getByTestId('annotator-push-tracker-btn').click();
    await expect(annotatorPage.page.getByTestId('annotator-toast')).toContainText('card_999');
  });
});
