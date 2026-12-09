import type { Locator, Page } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { SidePanelTab } from './SidePanelTab';

export interface TrelloConfig {
  baseUrl: string;
  key: string;
  token: string;
  listId: string;
}

export class IntegrationsTab extends SidePanelTab {
  protected readonly tabId = 'integrations' as const;

  readonly bddOutput: Locator;

  constructor(page: Page) {
    super(page);
    this.bddOutput = page.getByTestId(TID.sidepanel.integrations.aiBddOutput);
  }

  async configureTrello(cfg: TrelloConfig): Promise<void> {
    const t = TID.sidepanel.integrations;
    await this.page.getByTestId(t.trelloBaseUrlInput).fill(cfg.baseUrl);
    await this.page.getByTestId(t.trelloKeyInput).fill(cfg.key);
    await this.page.getByTestId(t.trelloTokenInput).fill(cfg.token);
    await this.page.getByTestId(t.trelloListIdInput).fill(cfg.listId);
  }

  async suggestBddScenarios(): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.integrations.aiSuggestBddBtn).click();
  }
}
