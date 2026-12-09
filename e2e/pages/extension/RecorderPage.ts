import type { Locator, Page } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { BaseExtensionPage } from '@e2e/pages/base/BaseExtensionPage';

export class RecorderPage extends BaseExtensionPage {
  protected readonly route = 'src/pages/recorder/recorder.html';

  readonly startBtn: Locator;

  constructor(page: Page, extensionId: string) {
    super(page, extensionId);
    this.startBtn = page.getByTestId(TID.recorder.startBtn);
  }
}
