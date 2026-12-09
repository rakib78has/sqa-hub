import { test, expect } from '@e2e/fixtures';
import { ENV_SPOOF } from '@e2e/data/formInputs';
import { PROFILE_OPENAPI_SPEC, SANDBOX_API } from '@e2e/data/mocks';

test.describe('Phase 3 QA & Team Integrations', { tag: '@regression' }, () => {
  test('TC-P3-01: validates OpenAPI schema mismatches and groups GraphQL operations', async ({
    sandboxPage,
    devtoolsPanelPage
  }) => {
    const { network, contracts } = devtoolsPanelPage;

    await sandboxPage.bringToFront();
    await sandboxPage.fetchProfile();
    await sandboxPage.callGraphql();
    await expect(sandboxPage.apiResult).toContainText('Tanvir');

    await devtoolsPanelPage.open();
    await expect(network.tabButton).not.toContainText('Network (0)');
    await contracts.open();

    await contracts.validateOpenApi(PROFILE_OPENAPI_SPEC);
    await expect(contracts.openapiResultRows.first()).toContainText('avatarUrl');
    await expect(contracts.graphqlOpRows.first()).toContainText('[query] GetUserProfile');
  });

  test('TC-P3-02: monitors SSE events and dataLayer analytics pushes', async ({
    sandboxPage,
    devtoolsPanelPage
  }) => {
    const { realtime } = devtoolsPanelPage;

    await sandboxPage.bringToFront();
    await sandboxPage.connectSseAndPushAnalytics();
    await expect(sandboxPage.apiResult).toContainText('hello-sse');

    await devtoolsPanelPage.open();
    await realtime.open();
    await expect(realtime.wsEventRows.first()).toContainText('sse');
    await expect(realtime.analyticsEventRows.first()).toContainText('begin_checkout');
  });

  test('TC-P3-03: injects Chaos 503 failures and spoofs Date, Timezone & Geolocation', async ({
    sandboxPage,
    devtoolsPanelPage
  }) => {
    const { chaos } = devtoolsPanelPage;
    await devtoolsPanelPage.open();
    await chaos.open();

    await chaos.enableChaos({ failureRatePct: 100, statusCode: 503 });
    await chaos.enableEnvSpoofer({
      date: ENV_SPOOF.date,
      timezone: ENV_SPOOF.timezone,
      geolocation: true
    });

    await sandboxPage.bringToFront();
    expect((await sandboxPage.fetchProfile()).status).toBe(503);

    await sandboxPage.readSpoofedEnv();
    await expect(sandboxPage.spoofResult).toContainText('2030-06-15');
    await expect(sandboxPage.spoofResult).toContainText(ENV_SPOOF.timezone);
    await expect(sandboxPage.spoofResult).toContainText(ENV_SPOOF.latitude);
  });

  test('TC-P3-04: audits SEO noindex, switches Multi-Role snapshots, restores Form Draft & computes Diff', async ({
    sandboxPage,
    sidePanelPage
  }) => {
    const { phase3 } = sidePanelPage;

    await sandboxPage.bringToFront();
    await sandboxPage.nameInput.fill('Admin Tester');
    await sandboxPage.setLocalStorage('role_tag', 'admin_session');

    await sidePanelPage.open();
    await phase3.open();

    await test.step('SEO audit flags noindex', async () => {
      await phase3.runSeoAudit();
      await expect(phase3.seoNoindexAlert).toBeVisible();
    });

    await test.step('multi-role snapshot save -> mutate -> apply', async () => {
      await phase3.saveRoleSnapshot('Admin');
      await sandboxPage.setLocalStorage('role_tag', 'guest_session');
      await phase3.applyRoleSnapshot('Admin');
      await expect.poll(() => sandboxPage.getLocalStorage('role_tag')).toBe('admin_session');
    });

    await test.step('form draft save -> reload -> restore', async () => {
      await sandboxPage.nameInput.fill('MultiStep Draft User');
      await phase3.saveFormDraft();
      await sandboxPage.reload();
      await expect(sandboxPage.nameInput).toHaveValue('');
      await phase3.restoreFormDraft();
      await expect(sandboxPage.nameInput).toHaveValue('MultiStep Draft User');
    });

    await test.step('snapshot diff', async () => {
      await phase3.diff('line1\noldLine', 'line1\nnewLine');
      await expect(phase3.diffOutput).toContainText('- oldLine');
      await expect(phase3.diffOutput).toContainText('+ newLine');
    });
  });

  test('TC-P3-05: configures Trello push, polishes & pushes bug with screenshot, and generates BDD tests', async ({
    sandboxPage,
    sidePanelPage,
    annotatorPage
  }) => {
    const { integrations } = sidePanelPage;
    await sandboxPage.bringToFront();
    await sidePanelPage.open();
    await integrations.open();

    await test.step('Trello config persists to storage', async () => {
      await integrations.configureTrello({
        baseUrl: SANDBOX_API.mockTrello,
        key: 'demo_key',
        token: 'demo_token',
        listId: 'list_qa'
      });
      await expect
        .poll(async () => (await sidePanelPage.hubState())?.trackerConfig?.trello?.listId)
        .toBe('list_qa');
    });

    await test.step('BDD edge-case scenarios', async () => {
      await integrations.suggestBddScenarios();
      await expect(integrations.bddOutput).toContainText('Scenario:');
    });

    await test.step('annotator AI polish + 1-click Trello push', async () => {
      await annotatorPage.open();
      await annotatorPage.drawShape('rect');
      await annotatorPage.aiPolish();
      await expect(annotatorPage.bugMarkdown).toContainText('Steps to Reproduce');

      await annotatorPage.pushToTracker('Checkout 500 Defect', 'trello');
      await expect(annotatorPage.toast).toContainText('card_999');
    });
  });
});
