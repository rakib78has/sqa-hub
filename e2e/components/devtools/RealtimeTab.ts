import type { Locator, Page } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { DevToolsTab } from './DevToolsTab';

export class RealtimeTab extends DevToolsTab {
  protected readonly tabId = 'realtime' as const;

  readonly wsEventRows: Locator;
  readonly analyticsEventRows: Locator;

  constructor(page: Page) {
    super(page);
    this.wsEventRows = page.getByTestId(TID.devtools.realtime.wsEventRow);
    this.analyticsEventRows = page.getByTestId(TID.devtools.realtime.analyticsEventRow);
  }
}
