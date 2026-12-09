import type { Locator, Page } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { BaseExtensionPage } from '@e2e/pages/base/BaseExtensionPage';
import {
  CustomRulesTab,
  EnvTab,
  ExtensionsTab,
  IntegrationsTab,
  ModulesTab,
  Phase3QaTab,
  Phase4DataAutoTab,
  Phase4LayoutToolboxTab,
  Phase5QaTab,
  SecurityQaTab,
  SyncTab,
  ToolsTab,
  VisualAutoTab
} from '@e2e/components/sidepanel';

export class SidePanelPage extends BaseExtensionPage {
  protected readonly route = 'src/pages/sidepanel/sidepanel.html';

  readonly heading: Locator;

  readonly tools: ToolsTab;
  readonly env: EnvTab;
  readonly visualAuto: VisualAutoTab;
  readonly securityQa: SecurityQaTab;
  readonly phase3: Phase3QaTab;
  readonly integrations: IntegrationsTab;
  readonly phase4Data: Phase4DataAutoTab;
  readonly phase4Layout: Phase4LayoutToolboxTab;
  readonly phase5: Phase5QaTab;
  readonly modules: ModulesTab;
  readonly customRules: CustomRulesTab;
  readonly extensions: ExtensionsTab;
  readonly sync: SyncTab;

  constructor(page: Page, extensionId: string) {
    super(page, extensionId);
    this.heading = page.getByText('SQA Hub Workspace');

    this.tools = new ToolsTab(page);
    this.env = new EnvTab(page);
    this.visualAuto = new VisualAutoTab(page);
    this.securityQa = new SecurityQaTab(page);
    this.phase3 = new Phase3QaTab(page);
    this.integrations = new IntegrationsTab(page);
    this.phase4Data = new Phase4DataAutoTab(page);
    this.phase4Layout = new Phase4LayoutToolboxTab(page);
    this.phase5 = new Phase5QaTab(page);
    this.modules = new ModulesTab(page);
    this.customRules = new CustomRulesTab(page);
    this.extensions = new ExtensionsTab(page);
    this.sync = new SyncTab(page);
  }

  /** Header "scan" button: runs the broken-asset + a11y audit on the active tab. */
  async runPageAudit(): Promise<{ broken: number; a11y: number }> {
    await this.page.getByTestId(TID.sidepanel.headerScanBtn).click();
    return this.tools.readAuditCounts();
  }
}
