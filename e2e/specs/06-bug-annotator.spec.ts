import { test, expect } from '../fixtures/extensionFixture';
import { AnnotatorPage } from '../pages/AnnotatorPage';

test.describe('Bug Capture, Canvas Annotator & Context @regression', () => {
  test('TC-REG-14..15: captures sandbox errors into Annotator and supports canvas drawing', async ({
    context,
    extensionId,
    sandboxPage,
    popupPage
  }) => {
    await sandboxPage.page.bringToFront();
    await sandboxPage.trigger500AndConsoleError();

    await popupPage.open();
    const newPagePromise = context.waitForEvent('page');
    await popupPage.clickCaptureAndAnnotate();
    const tabPage = await newPagePromise;
    await tabPage.waitForLoadState('domcontentloaded');
    expect(tabPage.url()).toContain('annotator.html');

    const annotator = new AnnotatorPage(tabPage, extensionId);
    await annotator.drawShape('rect');
    await annotator.drawShape('blur');
    await annotator.undo();

    const md = await annotator.bugMarkdownText();
    expect(md).toContain('http://127.0.0.1:4173/');
    expect(md).toContain('/api/fail-500');
    expect(md).toContain('Intentional QA Sandbox Error');
  });
});
