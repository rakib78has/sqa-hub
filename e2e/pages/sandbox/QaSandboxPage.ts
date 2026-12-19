import { expect, type Locator, type Page } from '@playwright/test';
import { ShadowOverlay } from '@e2e/components/overlay/ShadowOverlay';
import { SANDBOX_TID as S, SANDBOX_URL, SANDBOX_URL_OTHER_HOST } from '@e2e/sandbox/testids';
import { getLocalStorage, setLocalStorage } from '@e2e/utils/storage';
import { readClipboard } from '@e2e/utils/clipboard';
import { COLORBLIND_FILTER_ID, overlayAttr } from '@app/shared/testids';

export interface ApiResult {
  status: number;
  body: string;
}

/**
 * The local QA sandbox site (e2e/sandbox). Some fields have no label or test-id on purpose
 * (a11y + "missing test-id" fixtures), so they are located by placeholder / role.
 */
export class QaSandboxPage {
  readonly overlay: ShadowOverlay;

  // Form
  readonly title: Locator;
  readonly nameInput: Locator;
  readonly emailInput: Locator;
  readonly phoneInput: Locator;
  readonly noteInput: Locator;
  readonly submitBtn: Locator;

  // Results / widgets
  readonly htmlRoot: Locator;
  readonly apiResult: Locator;
  readonly spoofResult: Locator;
  readonly mediaResult: Locator;
  readonly wsMockResult: Locator;
  readonly ccNumber: Locator;
  readonly ccExp: Locator;
  readonly ccCvv: Locator;
  readonly otpCode: Locator;
  readonly visualEmuStyle: Locator;
  readonly colorblindFilter: Locator;
  /** Div with an inline onclick and no test id ("missing test-id" fixture). */
  readonly fakeClickableDiv: Locator;
  /** Text node rendered inside the sandbox's open shadow root (#demo-shadow-host). */
  readonly shadowDomText: Locator;
  readonly demoIframe: Locator;
  /** Scrollable box inside the sandbox's open shadow root (#demo-shadow-host). */
  readonly shadowScrollBox: Locator;

  private appendCount = 0;

  constructor(public readonly page: Page) {
    this.overlay = new ShadowOverlay(page);

    this.title = page.getByRole('heading', { level: 1 });
    this.nameInput = page.getByLabel('Full Name', { exact: true });
    this.emailInput = page.getByLabel('Email', { exact: true });
    this.phoneInput = page.getByLabel('Phone', { exact: true });
    this.noteInput = page.getByPlaceholder('Unlabeled note field');
    this.submitBtn = page.getByRole('button', { name: 'Submit Form' });

    this.htmlRoot = page.locator('html');
    this.apiResult = page.getByTestId(S.apiResult);
    this.spoofResult = page.getByTestId(S.spoofResult);
    this.mediaResult = page.getByTestId(S.mediaResult);
    this.wsMockResult = page.getByTestId(S.wsMockResult);
    this.ccNumber = page.getByTestId(S.ccNumberInput);
    this.ccExp = page.getByTestId(S.ccExpInput);
    this.ccCvv = page.getByTestId(S.ccCvvInput);
    this.otpCode = page.getByTestId(S.otpCodeInput);
    this.visualEmuStyle = page.locator(`style[${overlayAttr.visualEmuStyle}="true"]`);
    this.colorblindFilter = page.locator(`filter#${COLORBLIND_FILTER_ID}`);
    this.shadowDomText = page.getByText('Open Shadow DOM Node', { exact: true });
    this.fakeClickableDiv = page.getByText('Fake Clickable Div', { exact: true });
    this.demoIframe = page.locator('iframe#demo-iframe');
    this.shadowScrollBox = page.getByTestId(S.shadowScrollBox);
  }

  // ── Viewport ──
  async setViewport(width: number, height: number): Promise<void> {
    await this.page.setViewportSize({ width, height });
  }

  async scrollBy(dy: number): Promise<number> {
    await this.page.mouse.wheel(0, dy);
    await expect.poll(() => this.page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    return this.page.evaluate(() => window.scrollY);
  }

  /** A row inside the shadow-root scroll box. */
  shadowScrollRow(n: number): Locator {
    return this.shadowScrollBox.getByText(`Shadow row ${n}`, { exact: true });
  }

  /** Scrolls the shadow-root box by `dy` pixels and waits until it has moved. */
  async scrollShadowBox(dy: number): Promise<void> {
    await this.shadowScrollBox.evaluate((el, d) => el.scrollBy(0, d), dy);
    await expect.poll(() => this.shadowScrollBox.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  }

  /** Sets an attribute on an element, e.g. a custom test id the sandbox markup does not have. */
  async setAttribute(target: Locator, name: string, value: string): Promise<void> {
    await target.evaluate((el, [n, v]) => el.setAttribute(n, v), [name, value] as const);
  }

  /** Adds an element at the end of <body>, as a SPA render would, and returns it. */
  async appendElement(tag: string, attrs: Record<string, string>, text: string): Promise<Locator> {
    // A counter, not the clock: two calls in the same millisecond must not share a marker.
    const marker = `sqa-e2e-${++this.appendCount}`;
    await this.page.evaluate(
      ([t, a, txt, m]) => {
        const el = document.createElement(t);
        for (const [k, v] of Object.entries(a)) el.setAttribute(k, v);
        el.setAttribute('data-e2e-marker', m);
        el.textContent = txt;
        el.style.cssText = 'display:inline-block;padding:6px 10px;margin:8px;';
        document.body.appendChild(el);
      },
      [tag, attrs, text, marker] as const
    );
    return this.page.locator(`[data-e2e-marker="${marker}"]`);
  }

  /** Makes `target` clickable from the page's own JavaScript (no attribute, no DOM change). */
  async addClickListener(target: Locator): Promise<void> {
    await target.evaluate((el) => el.addEventListener('click', () => {}));
  }

  /** Attaches an open shadow root to `host` holding one button, as a web component would. */
  async attachShadowButton(host: Locator, label: string): Promise<Locator> {
    await host.evaluate((el, text) => {
      const button = document.createElement('button');
      button.textContent = text;
      button.style.cssText = 'padding:6px 10px;';
      el.attachShadow({ mode: 'open' }).appendChild(button);
    }, label);
    return host.getByRole('button', { name: label, exact: true });
  }

  /**
   * Adds a box holding a button with `testId`, ready to animate `property` with a 1.5s linear
   * CSS transition. Returns the box and the button.
   */
  async appendAnimatedBox(testId: string, property: 'transform' | 'margin-left'): Promise<{ box: Locator; button: Locator }> {
    const box = await this.appendElement('div', {}, '');
    await box.evaluate(
      (el, [id, prop]) => {
        el.style.cssText = `display:block;width:200px;margin:8px;transition:${prop} 1500ms linear;`;
        const button = document.createElement('button');
        button.setAttribute('data-testid', id);
        button.textContent = id;
        el.appendChild(button);
      },
      [testId, property] as const
    );
    await box.scrollIntoViewIfNeeded();
    return { box, button: box.getByRole('button') };
  }

  /** Starts the box's transition by moving it 300px to the right. */
  async startSlide(box: Locator, property: 'transform' | 'margin-left'): Promise<void> {
    await box.evaluate((el, prop) => {
      if (prop === 'transform') el.style.transform = 'translateX(300px)';
      else el.style.marginLeft = '300px';
    }, property);
  }

  /** Makes `target` look like a React root or portal container, which delegates every click. */
  async markAsReactRoot(target: Locator): Promise<void> {
    await target.evaluate((el) => {
      Object.assign(el, { _reactListeningE2e: true }); // React's marker: _reactListening<random>
      el.addEventListener('click', () => {});
    });
  }

  /** Adds a click listener that is removed when the returned function aborts its signal. */
  async addAbortableClickListener(target: Locator): Promise<() => Promise<void>> {
    await target.evaluate((el) => {
      const ctrl = new AbortController();
      (window as unknown as { __sqaAbort?: () => void }).__sqaAbort = () => ctrl.abort();
      el.addEventListener('click', () => {}, { signal: ctrl.signal });
    });
    return () => this.page.evaluate(() => (window as unknown as { __sqaAbort?: () => void }).__sqaAbort?.());
  }

  /** Starts an endless Web Animation sliding `target` 300px back and forth every `ms`. */
  async startEndlessSlide(target: Locator, ms: number): Promise<void> {
    await target.evaluate((el, duration) => {
      el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(300px)' }], {
        duration,
        iterations: Infinity,
        direction: 'alternate'
      });
    }, ms);
  }

  /** Sets one inline CSS property, as page CSS (or CSS a user may submit) could. */
  async setStyle(target: Locator, property: string, value: string): Promise<void> {
    await target.evaluate((el, [p, v]) => (el as HTMLElement).style.setProperty(p, v), [property, value] as const);
  }

  /** A global of the page's own window, e.g. one an injected event handler would set. */
  async readGlobal(name: string): Promise<unknown> {
    return this.page.evaluate((n) => (window as unknown as Record<string, unknown>)[n], name);
  }

  /** Removes an element from the page, as a SPA re-render would. */
  async removeFromPage(target: Locator): Promise<void> {
    await target.evaluate((el) => el.remove());
    await expect(target).toHaveCount(0);
  }

  // ── Navigation ──
  async goto(path = '/', origin = SANDBOX_URL): Promise<void> {
    await this.page.goto(`${origin}${path}`);
    await expect(this.title).toBeVisible();
  }

  async bringToFront(): Promise<void> {
    await this.page.bringToFront();
  }

  /** Opens the sandbox in a new tab under a second hostname (localhost), in front. */
  async openOnOtherHost(): Promise<QaSandboxPage> {
    const other = new QaSandboxPage(await this.page.context().newPage());
    await other.goto('/', SANDBOX_URL_OTHER_HOST);
    await other.bringToFront();
    return other;
  }

  async expectUrl(url: string): Promise<void> {
    await expect(this.page).toHaveURL(url);
  }

  async reload(): Promise<void> {
    await this.page.reload();
  }

  // ── Form ──
  /** Types into a field and fires `change` so recorders/listeners see it. */
  async typeAndCommit(field: Locator, value: string): Promise<void> {
    await field.fill(value);
    await field.dispatchEvent('change', { bubbles: true });
  }

  async submit(): Promise<void> {
    await this.submitBtn.click();
  }

  async readFormValues(): Promise<{ name: string; email: string; phone: string; note: string }> {
    return {
      name: await this.nameInput.inputValue(),
      email: await this.emailInput.inputValue(),
      phone: await this.phoneInput.inputValue(),
      note: await this.noteInput.inputValue()
    };
  }

  // ── Network triggers ──
  private async clickAndReadResult(testId: string): Promise<ApiResult> {
    await this.page.getByTestId(testId).click();
    await expect(this.apiResult).not.toBeEmpty();
    const raw = (await this.apiResult.textContent()) || '{}';
    return JSON.parse(raw) as ApiResult;
  }

  async fetchProfile(): Promise<ApiResult> {
    return this.clickAndReadResult(S.fetchProfileBtn);
  }

  async fetchOrdersXhr(): Promise<ApiResult> {
    return this.clickAndReadResult(S.xhrOrdersBtn);
  }

  async callGraphql(): Promise<void> {
    await this.page.getByTestId(S.graphqlCallBtn).click();
  }

  async connectSseAndPushAnalytics(): Promise<void> {
    await this.page.getByTestId(S.sseConnectBtn).click();
    await this.page.getByTestId(S.analyticsPushBtn).click();
  }

  async trigger500AndConsoleError(): Promise<void> {
    await this.page.getByTestId(S.fetch500Btn).click();
    await this.triggerConsoleError();
  }

  async triggerConsoleError(): Promise<void> {
    await this.page.getByTestId(S.triggerErrorBtn).click();
  }

  async testWsMock(): Promise<void> {
    await this.page.getByTestId(S.wsMockTestBtn).click();
  }

  // ── Widgets ──
  async readSpoofedEnv(): Promise<void> {
    await this.page.getByTestId(S.readSpoofBtn).click();
  }

  async testMedia(): Promise<void> {
    await this.page.getByTestId(S.testMediaBtn).click();
  }

  async toggleOverflowBox(): Promise<void> {
    await this.page.getByTestId(S.toggleOverflowBtn).click();
  }

  async clickDeadButton(): Promise<void> {
    await this.page.getByTestId(S.deadClickBtn).click();
  }

  async setGaCookie(): Promise<void> {
    await this.page.getByTestId(S.setGaCookieBtn).click();
  }

  async injectPhase5Defects(): Promise<void> {
    await this.page.getByTestId(S.injectP5DefectsBtn).click();
  }

  // ── State ──
  async setLocalStorage(key: string, value: string): Promise<void> {
    await setLocalStorage(this.page, key, value);
  }

  /** Returns null if the page is mid-navigation (e.g. right after a role snapshot reload). */
  async getLocalStorage(key: string): Promise<string | null> {
    try {
      return await getLocalStorage(this.page, key);
    } catch {
      return null;
    }
  }

  /** CSS injected by Visual Emulation. A <style> has no rendered text, so read textContent (use with expect.poll). */
  async visualEmulationCss(): Promise<string> {
    return (await this.visualEmuStyle.textContent()) ?? '';
  }

  async readClipboard(): Promise<string> {
    return readClipboard(this.page);
  }

  async bodyOutline(): Promise<{ color: string; style: string }> {
    return this.page.evaluate(() => {
      const s = getComputedStyle(document.body);
      return { color: s.outlineColor, style: s.outlineStyle };
    });
  }
}
