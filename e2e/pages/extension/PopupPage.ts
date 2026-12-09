import type { Locator, Page } from '@playwright/test';
import { TID, type PopupTab } from '@app/shared/testids';
import { BaseExtensionPage } from '@e2e/pages/base/BaseExtensionPage';
import { CommandPalette } from '@e2e/components/shared/CommandPalette';
import { ModuleToggleList } from '@e2e/components/shared/ModuleToggleList';
import { AnnotatorPage } from './AnnotatorPage';

export class PopupPage extends BaseExtensionPage {
  protected readonly route = 'src/pages/popup/popup.html';

  readonly heading: Locator;
  readonly activeModulesBadge: Locator;
  readonly toggles: ModuleToggleList;
  readonly commandPalette: CommandPalette;

  constructor(page: Page, extensionId: string) {
    super(page, extensionId);
    this.heading = page.getByText('SQA Hub');
    this.activeModulesBadge = page.getByTestId(TID.popup.activeModulesBadge);
    this.toggles = new ModuleToggleList(page);
    this.commandPalette = new CommandPalette(page);
  }

  async switchTab(tab: PopupTab): Promise<void> {
    await this.page.getByTestId(TID.popup.tab(tab)).click();
  }

  /** Clicks "Capture & Annotate" and returns the annotator tab it opens. */
  async captureAndAnnotate(): Promise<AnnotatorPage> {
    const newPage = this.page.context().waitForEvent('page');
    await this.page.getByTestId(TID.popup.captureBtn).click();
    const tab = await newPage;
    await tab.waitForLoadState('domcontentloaded');
    return new AnnotatorPage(tab, this.extensionId);
  }

  async copyBugMarkdown(): Promise<void> {
    await this.page.getByTestId(TID.popup.copyBugMdBtn).click();
  }
}
