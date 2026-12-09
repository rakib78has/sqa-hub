import { test, expect } from '@e2e/fixtures';
import { SANDBOX_URL } from '@e2e/sandbox/testids';

test.describe('Bug Capture, Canvas Annotator & Context', { tag: '@regression' }, () => {
  test('TC-REG-14..15: captures sandbox errors into Annotator and supports canvas drawing', async ({
    sandboxPage,
    popupPage
  }) => {
    await sandboxPage.bringToFront();
    await sandboxPage.trigger500AndConsoleError();

    await popupPage.open();
    const annotator = await popupPage.captureAndAnnotate();
    expect(annotator.url()).toContain('annotator.html');

    await annotator.drawShape('rect');
    await annotator.drawShape('blur');
    await annotator.undo();

    const md = await annotator.bugMarkdownText();
    expect(md).toContain(`${SANDBOX_URL}/`);
    expect(md).toContain('/api/fail-500');
    expect(md).toContain('Intentional QA Sandbox Error');
  });
});
