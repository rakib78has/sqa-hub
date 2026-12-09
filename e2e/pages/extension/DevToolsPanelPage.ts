import type { Locator, Page } from '@playwright/test';
import { BaseExtensionPage } from '@e2e/pages/base/BaseExtensionPage';
import {
  ChaosTab,
  ContractsTab,
  ErrorTriageTab,
  MocksTab,
  NetworkTab,
  RealtimeTab,
  ReplayTab,
  SecurityFuzzTab,
  StorageTab,
  WsMockTab
} from '@e2e/components/devtools';

export class DevToolsPanelPage extends BaseExtensionPage {
  protected readonly route = 'src/pages/devtools/panel.html';

  readonly heading: Locator;

  readonly network: NetworkTab;
  readonly mocks: MocksTab;
  readonly replay: ReplayTab;
  readonly storage: StorageTab;
  readonly contracts: ContractsTab;
  readonly realtime: RealtimeTab;
  readonly chaos: ChaosTab;
  readonly securityFuzz: SecurityFuzzTab;
  readonly wsMock: WsMockTab;
  readonly errorTriage: ErrorTriageTab;

  constructor(page: Page, extensionId: string) {
    super(page, extensionId);
    this.heading = page.getByText('SQA Hub DevTools');

    this.network = new NetworkTab(page);
    this.mocks = new MocksTab(page);
    this.replay = new ReplayTab(page);
    this.storage = new StorageTab(page);
    this.contracts = new ContractsTab(page);
    this.realtime = new RealtimeTab(page);
    this.chaos = new ChaosTab(page);
    this.securityFuzz = new SecurityFuzzTab(page);
    this.wsMock = new WsMockTab(page);
    this.errorTriage = new ErrorTriageTab(page);
  }
}
