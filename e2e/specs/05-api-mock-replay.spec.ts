import { test, expect } from '../fixtures/extensionFixture';

test.describe('API Mock, Network Watch, Replay & JWT @regression', () => {
  test('TC-REG-10..11 @smoke: intercepts fetch with mocked 500 + delay and restores when toggled OFF', async ({
    sandboxPage,
    devtoolsPanelPage
  }) => {
    await devtoolsPanelPage.open();
    await devtoolsPanelPage.addApiMock({
      name: 'Mock Profile 500',
      method: 'GET',
      urlPattern: '/api/profile',
      statusCode: 500,
      delayMs: 150,
      body: '{"error":"Mocked Failure"}'
    });

    await sandboxPage.page.bringToFront();
    const mockedResp = await sandboxPage.triggerProfileFetch();
    expect(mockedResp.status).toBe(500);
    expect(mockedResp.body).toContain('Mocked Failure');

    // Toggle mock OFF and verify real 200 response returns
    await devtoolsPanelPage.page.bringToFront();
    await devtoolsPanelPage.toggleMock('Mock Profile 500');

    await sandboxPage.page.bringToFront();
    await expect
      .poll(async () => (await sandboxPage.triggerProfileFetch()).status)
      .toBe(200);
    const realResp = await sandboxPage.triggerProfileFetch();
    expect(realResp.status).toBe(200);
    expect(realResp.body).toContain('real-server');
  });

  test('TC-REG-12..13: replays HTTP requests and decodes JWT payloads', async ({
    sandboxPage,
    devtoolsPanelPage
  }) => {
    await sandboxPage.page.bringToFront();
    await sandboxPage.triggerOrdersXhr();

    await devtoolsPanelPage.open();
    await devtoolsPanelPage.replayRequest('GET', 'http://127.0.0.1:4173/api/orders');
    await expect(devtoolsPanelPage.page.getByTestId('replay-status-badge')).toContainText('200');
    await expect(devtoolsPanelPage.page.getByTestId('replay-response-body')).toContainText('101');

    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: 'sqa_user', exp: 4102444800 })).toString(
      'base64url'
    );
    const decoded = await devtoolsPanelPage.decodeJwt(`${header}.${payload}.sig`);
    expect(decoded).toContain('sqa_user');
    expect(decoded).toContain('Valid');
  });
});
