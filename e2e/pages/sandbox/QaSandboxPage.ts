import { expect, type Locator, type Page } from '@playwright/test';
import { ShadowOverlay } from '@e2e/components/overlay/ShadowOverlay';
import { SANDBOX_TID as S, SANDBOX_URL } from '@e2e/sandbox/testids';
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
  /** Text node rendered inside the sandbox's open shadow root (#demo-shadow-host). */
  readonly shadowDomText: Locator;
  readonly demoIframe: Locator;
  /** Scrollable box inside the sandbox's open shadow root (#demo-shadow-host). */
  readonly shadowScrollBox: Locator;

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

  /** Removes an element from the page, as a SPA re-render would. */
  async removeFromPage(target: Locator): Promise<void> {
    await target.evaluate((el) => el.remove());
    await expect(target).toHaveCount(0);
  }

  // ── Navigation ──
  async goto(path = '/'): Promise<void> {
    await this.page.goto(`${SANDBOX_URL}${path}`);
    await expect(this.title).toBeVisible();
  }

  async bringToFront(): Promise<void> {
    await this.page.bringToFront();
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
