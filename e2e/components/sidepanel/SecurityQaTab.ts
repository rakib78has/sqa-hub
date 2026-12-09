import { expect, type Download, type Locator, type Page } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { readClipboard } from '@e2e/utils/clipboard';
import { SidePanelTab } from './SidePanelTab';

export class SecurityQaTab extends SidePanelTab {
  protected readonly tabId = 'security-qa' as const;

  readonly securityAuditResults: Locator;
  readonly webVitalsResults: Locator;
  readonly checklistItems: Locator;

  constructor(page: Page) {
    super(page);
    this.securityAuditResults = page.getByTestId(TID.sidepanel.securityQa.securityAuditResults);
    this.webVitalsResults = page.getByTestId(TID.sidepanel.securityQa.webVitalsResults);
    this.checklistItems = page.getByTestId(TID.sidepanel.securityQa.checklistItem);
  }

  /** Runs the secret/cookie scan and returns the detected secrets count. */
  async runSecurityAudit(): Promise<number> {
    await this.page.getByTestId(TID.sidepanel.securityQa.runSecurityAuditBtn).click();
    await expect(this.securityAuditResults).toBeVisible();
    return Number(await this.page.getByTestId(TID.sidepanel.securityQa.secretsCount).textContent());
  }

  async measureWebVitals(): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.securityQa.measureVitalsBtn).click();
  }

  async downloadDummyFile(kind: string): Promise<Download> {
    const download = this.page.waitForEvent('download');
    await this.page.getByTestId(TID.sidepanel.securityQa.dummyFile(kind)).click();
    return download;
  }

  async addChecklistItem(text: string): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.securityQa.checklistInput).fill(text);
    await this.page.getByTestId(TID.sidepanel.securityQa.checklistAddBtn).click();
  }

  /** Types notes, clicks "export" and returns the markdown it copied. */
  async exportNotes(notes: string): Promise<string> {
    await this.page.getByTestId(TID.sidepanel.securityQa.notesTextarea).fill(notes);
    await this.page.getByTestId(TID.sidepanel.securityQa.notesExportBtn).click();
    return readClipboard(this.page);
  }
}
