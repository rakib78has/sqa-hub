import { expect, type Page } from '@playwright/test';
import { ShadowOverlay } from '../components/ShadowOverlay';

export class QaSandboxPage {
  readonly overlay: ShadowOverlay;

  constructor(public readonly page: Page) {
    this.overlay = new ShadowOverlay(page);
  }

  async goto(): Promise<void> {
    await this.page.goto('http://127.0.0.1:4173/');
    await expect(this.page.locator('#sandbox-title')).toBeVisible();
  }

  async hoverElement(selector: string): Promise<void> {
    const loc = this.page.locator(selector);
    await loc.hover();
  }

  async triggerProfileFetch(): Promise<{ status: number; body: string }> {
    await this.page.getByTestId('btn-fetch-profile').click();
    const resultEl = this.page.getByTestId('api-result');
    await expect(resultEl).not.toBeEmpty();
    const raw = (await resultEl.textContent()) || '{}';
    return JSON.parse(raw) as { status: number; body: string };
  }

  async triggerOrdersXhr(): Promise<{ status: number; body: string }> {
    await this.page.getByTestId('btn-xhr-orders').click();
    const resultEl = this.page.getByTestId('api-result');
    await expect(resultEl).not.toBeEmpty();
    const raw = (await resultEl.textContent()) || '{}';
    return JSON.parse(raw) as { status: number; body: string };
  }

  async trigger500AndConsoleError(): Promise<void> {
    await this.page.getByTestId('btn-fetch-500').click();
    await this.page.getByTestId('btn-trigger-error').click();
  }

  async readFormValues(): Promise<{ name: string; email: string; phone: string; note: string }> {
    return {
      name: await this.page.locator('#field-name').inputValue(),
      email: await this.page.locator('#field-email').inputValue(),
      phone: await this.page.locator('#field-phone').inputValue(),
      note: await this.page.locator('#unlabeled-note').inputValue()
    };
  }
}
