import { expect, type Locator, type Page } from '@playwright/test';
import { TID, type AutofillMode } from '@app/shared/testids';
import { SidePanelTab } from './SidePanelTab';

export class ToolsTab extends SidePanelTab {
  protected readonly tabId = 'tools' as const;

  readonly auditResultsBox: Locator;
  readonly auditBrokenCount: Locator;
  readonly auditA11yCount: Locator;

  constructor(page: Page) {
    super(page);
    this.auditResultsBox = page.getByTestId(TID.sidepanel.tools.auditResultsBox);
    this.auditBrokenCount = page.getByTestId(TID.sidepanel.tools.auditBrokenCount);
    this.auditA11yCount = page.getByTestId(TID.sidepanel.tools.auditA11yCount);
  }

  async autofill(mode: AutofillMode): Promise<void> {
    await this.open();
    await this.page.getByTestId(TID.sidepanel.tools.autofillBtn(mode)).click();
  }

  /** Waits for the audit box, then returns `{ broken, a11y }` counts as numbers. */
  async readAuditCounts(): Promise<{ broken: number; a11y: number }> {
    await expect(this.auditResultsBox).toBeVisible();
    return {
      broken: Number(await this.auditBrokenCount.textContent()),
      a11y: Number(await this.auditA11yCount.textContent())
    };
  }
}
