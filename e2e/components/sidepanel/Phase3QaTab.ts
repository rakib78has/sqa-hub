import { expect, type Locator, type Page } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { SidePanelTab } from './SidePanelTab';

export class Phase3QaTab extends SidePanelTab {
  protected readonly tabId = 'phase3-qa' as const;

  readonly seoNoindexAlert: Locator;
  readonly formDraftRestoreBtn: Locator;
  readonly diffOutput: Locator;

  constructor(page: Page) {
    super(page);
    this.seoNoindexAlert = page.getByTestId(TID.sidepanel.phase3.seoNoindexAlert);
    this.formDraftRestoreBtn = page.getByTestId(TID.sidepanel.phase3.formDraftRestoreBtn);
    this.diffOutput = page.getByTestId(TID.sidepanel.phase3.diffOutput);
  }

  async runSeoAudit(): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.phase3.runSeoAuditBtn).click();
  }

  roleRow(name: string): Locator {
    return this.page.getByTestId(TID.sidepanel.phase3.roleRow(name));
  }

  async saveRoleSnapshot(name: string): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.phase3.roleNameInput).fill(name);
    await this.page.getByTestId(TID.sidepanel.phase3.roleSaveBtn).click();
    await expect(this.roleRow(name)).toBeVisible();
  }

  async applyRoleSnapshot(name: string): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.phase3.roleApply(name)).click();
  }

  async saveFormDraft(): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.phase3.formDraftSaveBtn).click();
    await expect(this.formDraftRestoreBtn).toBeEnabled();
  }

  async restoreFormDraft(): Promise<void> {
    await this.formDraftRestoreBtn.click();
  }

  async diff(left: string, right: string): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.phase3.diffLeft).fill(left);
    await this.page.getByTestId(TID.sidepanel.phase3.diffRight).fill(right);
  }
}
