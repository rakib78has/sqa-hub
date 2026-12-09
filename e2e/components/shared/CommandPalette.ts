import type { Locator, Page } from '@playwright/test';
import { TID } from '@app/shared/testids';

/** Ctrl+Shift+K fuzzy command palette (popup + sidepanel). */
export class CommandPalette {
  readonly modal: Locator;
  readonly input: Locator;

  constructor(private readonly page: Page) {
    this.modal = page.getByTestId(TID.commandPalette.modal);
    this.input = page.getByTestId(TID.commandPalette.input);
  }

  item(moduleId: string): Locator {
    return this.page.getByTestId(TID.commandPalette.item(moduleId));
  }

  async open(): Promise<void> {
    await this.page.keyboard.press('Control+Shift+KeyK');
  }

  async close(): Promise<void> {
    await this.page.keyboard.press('Escape');
  }

  async toggleModule(moduleId: string): Promise<void> {
    await this.input.fill(moduleId);
    await this.item(moduleId).click();
  }
}
