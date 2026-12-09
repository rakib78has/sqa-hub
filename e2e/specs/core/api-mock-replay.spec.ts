import { test, expect } from '@e2e/fixtures';
import { buildUnsignedJwt, PROFILE_500_MOCK, SANDBOX_API } from '@e2e/data/mocks';

test.describe('API Mock, Network Watch, Replay & JWT', { tag: '@regression' }, () => {
  test(
    'TC-REG-10..11: intercepts fetch with mocked 500 + delay and restores when toggled OFF',
    { tag: '@smoke' },
    async ({ sandboxPage, devtoolsPanelPage }) => {
      await devtoolsPanelPage.open();
      await devtoolsPanelPage.mocks.addMock(PROFILE_500_MOCK);

      await test.step('mock ON returns the mocked 500', async () => {
        await sandboxPage.bringToFront();
        const mocked = await sandboxPage.fetchProfile();
        expect(mocked.status).toBe(500);
        expect(mocked.body).toContain('Mocked Failure');
      });

      await test.step('mock OFF returns the real 200', async () => {
        await devtoolsPanelPage.bringToFront();
        await devtoolsPanelPage.mocks.toggleMock(PROFILE_500_MOCK.name);

        await sandboxPage.bringToFront();
        await expect.poll(async () => (await sandboxPage.fetchProfile()).status).toBe(200);
        const real = await sandboxPage.fetchProfile();
        expect(real.status).toBe(200);
        expect(real.body).toContain('real-server');
      });
    }
  );

  test('TC-REG-12..13: replays HTTP requests and decodes JWT payloads', async ({
    sandboxPage,
    devtoolsPanelPage
  }) => {
    await sandboxPage.bringToFront();
    await sandboxPage.fetchOrdersXhr();

    await devtoolsPanelPage.open();
    await devtoolsPanelPage.replay.replay('GET', SANDBOX_API.orders);
    await expect(devtoolsPanelPage.replay.statusBadge).toContainText('200');
    await expect(devtoolsPanelPage.replay.responseBody).toContainText('101');

    const decoded = await devtoolsPanelPage.storage.decodeJwt(
      buildUnsignedJwt({ sub: 'sqa_user', exp: 4102444800 })
    );
    expect(decoded).toContain('sqa_user');
    expect(decoded).toContain('Valid');
  });
});
