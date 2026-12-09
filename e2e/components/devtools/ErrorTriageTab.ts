import type { Locator, Page } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { DevToolsTab } from './DevToolsTab';

export class ErrorTriageTab extends DevToolsTab {
  protected readonly tabId = 'error-triage' as const;

  readonly groupRows: Locator;

  constructor(page: Page) {
    super(page);
    this.groupRows = page.getByTestId(TID.devtools.errorTriage.groupRow);
  }
}
