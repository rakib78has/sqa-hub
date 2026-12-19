import { expect, type Locator, type Page } from '@playwright/test';
import { TID, type AutofillMode } from '@app/shared/testids';
import { SidePanelTab } from './SidePanelTab';

export class ToolsTab extends SidePanelTab {
  protected readonly tabId = 'tools' as const;

  readonly auditResultsBox: Locator;
  readonly auditBrokenCount: Locator;
  readonly auditA11yCount: Locator;
  readonly testIdAttributeInput: Locator;
  readonly testIdAttributeError: Locator;

  constructor(page: Page) {
    super(page);
    this.auditResultsBox = page.getByTestId(TID.sidepanel.tools.auditResultsBox);
    this.auditBrokenCount = page.getByTestId(TID.sidepanel.tools.auditBrokenCount);
    this.auditA11yCount = page.getByTestId(TID.sidepanel.tools.auditA11yCount);
    this.testIdAttributeInput = page.getByTestId(TID.sidepanel.tools.testIdAttributeInput);
    this.testIdAttributeError = page.getByTestId(TID.sidepanel.tools.testIdAttributeError);
  }

  /** Types the attribute getByTestId() should read (Playwright's testIdAttribute). */
  async setTestIdAttribute(name: string): Promise<void> {
    await this.open();
    await this.testIdAttributeInput.fill(name);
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
