import { BaseExtensionPage } from './BaseExtensionPage';
import { ModuleToggleList } from '../components/ModuleToggleList';

export class PopupPage extends BaseExtensionPage {
  readonly toggles = new ModuleToggleList(this.page);

  async open(): Promise<void> {
    await this.openExtensionRoute('src/pages/popup/popup.html');
  }

  async switchTab(tab: 'modules' | 'extensions'): Promise<void> {
    await this.page.getByTestId(`popup-tab-${tab}`).click();
  }

  async activeBadgeText(): Promise<string> {
    return (await this.page.getByTestId('active-modules-badge').textContent()) ?? '';
  }

  async clickCaptureAndAnnotate(): Promise<void> {
    await this.page.getByTestId('popup-capture-btn').click();
  }

  async clickCopyBugMarkdown(): Promise<void> {
    await this.page.getByTestId('popup-copy-bug-md-btn').click();
  }
}
