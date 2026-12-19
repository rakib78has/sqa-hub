import { test, expect } from '@e2e/fixtures';

test.describe('Test-ID Highlighter: coverage, shadow DOM, scroll & SPA changes', { tag: '@regression' }, () => {
  test.beforeEach(async ({ popupPage, sandboxPage }) => {
    await popupPage.open();
    await popupPage.toggles.setModule('testid-highlighter', true);
    await sandboxPage.bringToFront();
    await expect(sandboxPage.overlay.testIdPresentBadges.first()).toBeAttached();
  });

  test('TC-TID-01: marks test ids inside open shadow DOM and flags an onclick div', async ({ sandboxPage }) => {
    const { overlay } = sandboxPage;
    await overlay.expectBadgeOver(overlay.testIdBadge('shadow-scroll-box'), sandboxPage.shadowScrollBox);

    // The div starts inside a display:none box: revealing it (a style change) must show its box.
    await sandboxPage.injectPhase5Defects();
    await sandboxPage.fakeClickableDiv.scrollIntoViewIfNeeded();
    await overlay.expectBadgeOver(overlay.testIdMissingBadges, sandboxPage.fakeClickableDiv);
  });

  test('TC-TID-02: boxes stay on their elements while the page scrolls', async ({ sandboxPage }) => {
    const { overlay } = sandboxPage;
    await sandboxPage.setViewport(1000, 420);
    const badge = overlay.testIdBadge('input-email');
    await overlay.expectBadgeOver(badge, sandboxPage.emailInput);

    await sandboxPage.scrollBy(150);
    await overlay.expectBadgeOver(badge, sandboxPage.emailInput);
  });

  test('TC-TID-03: elements a SPA adds later are marked, and update when they get a test id', async ({
    sandboxPage
  }) => {
    const { overlay } = sandboxPage;
    const missingBefore = await overlay.testIdMissingBadges.count();

    const fakeButton = await sandboxPage.appendElement('div', { role: 'button' }, 'Late Role Button');
    await expect(overlay.testIdMissingBadges).toHaveCount(missingBefore + 1);

    await sandboxPage.setAttribute(fakeButton, 'data-testid', 'late-btn');
    await overlay.expectBadgeOver(overlay.testIdBadge('late-btn'), fakeButton);
    await expect(overlay.testIdMissingBadges).toHaveCount(missingBefore);
  });

  test('TC-TID-04: flags an element made clickable by addEventListener only', async ({ sandboxPage }) => {
    const { overlay } = sandboxPage;
    const card = await sandboxPage.appendElement('div', {}, 'Script-only clickable card');
    await expect(overlay.testIdMissingBadges).not.toHaveCount(0);
    const before = await overlay.testIdMissingBadges.count();

    await sandboxPage.addClickListener(card); // page JS, no attribute, no DOM change
    await expect(overlay.testIdMissingBadges).toHaveCount(before + 1);
    await overlay.expectBadgeOver(overlay.testIdMissingBadges, card);
  });

  test('TC-TID-05: marks a button in a shadow root attached after the page loaded', async ({ sandboxPage }) => {
    const { overlay } = sandboxPage;
    // Let the rescan for the new host finish first, so only attachShadow can reveal the button.
    const host = await sandboxPage.appendElement('div', { 'data-testid': 'late-shadow-host' }, '');
    await overlay.expectBadgeOver(overlay.testIdBadge('late-shadow-host'), host);
    const inner = await sandboxPage.attachShadowButton(host, 'Late Shadow Button');
    await overlay.expectBadgeOver(overlay.testIdMissingBadges, inner);
  });

  for (const property of ['transform', 'margin-left'] as const) {
    test(`TC-TID-06 (${property}): boxes follow a CSS transition while it runs`, async ({ sandboxPage }) => {
      const { overlay } = sandboxPage;
      const testId = `slide-${property}`;
      const { box, button } = await sandboxPage.appendAnimatedBox(testId, property);
      await overlay.expectBadgeOver(overlay.testIdBadge(testId), button);

      await sandboxPage.startSlide(box, property);
      // The button moves 300px in 1.5s; a box that only updated at the end would trail by up to ~300px.
      expect(await overlay.maxBadgeLag(testId, button, 1200)).toBeLessThan(12);
      await overlay.expectBadgeOver(overlay.testIdBadge(testId), button);
    });
  }

  test('TC-TID-07: a React root (delegates every click) is not flagged, its buttons are', async ({ sandboxPage }) => {
    const { overlay } = sandboxPage;
    const before = await overlay.testIdMissingBadges.count();
    const root = await sandboxPage.appendElement('div', {}, '');
    await sandboxPage.markAsReactRoot(root);
    const inner = await sandboxPage.attachShadowButton(root, 'Inside React Root');
    await overlay.expectBadgeOver(overlay.testIdMissingBadges, inner);
    await expect(overlay.testIdMissingBadges).toHaveCount(before + 1); // the button only
  });

  test('TC-TID-08: an element stops being flagged when its listener is aborted', async ({ sandboxPage }) => {
    const { overlay } = sandboxPage;
    const before = await overlay.testIdMissingBadges.count();
    const card = await sandboxPage.appendElement('div', {}, 'Abortable card');
    const abort = await sandboxPage.addAbortableClickListener(card);
    await expect(overlay.testIdMissingBadges).toHaveCount(before + 1);

    await abort(); // the browser drops the listener without removeEventListener
    await expect(overlay.testIdMissingBadges).toHaveCount(before);
  });
});

test.describe('Test-ID Highlighter turned on during an animation', { tag: '@regression' }, () => {
  test('TC-TID-09: follows an animation that was already running', async ({ popupPage, sandboxPage }) => {
    const { overlay } = sandboxPage;
    const { box, button } = await sandboxPage.appendAnimatedBox('running-before', 'transform');
    await sandboxPage.startEndlessSlide(box, 1500);

    await popupPage.open();
    await popupPage.toggles.setModule('testid-highlighter', true);
    await sandboxPage.bringToFront();
    await expect(overlay.testIdBadge('running-before')).toBeAttached();

    // No start event fires after the highlighter turns on: only the check on mount can catch it.
    expect(await overlay.maxBadgeLag('running-before', button, 1200)).toBeLessThan(12);
  });
});
