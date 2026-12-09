import type { Locator, Page } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { DevToolsTab } from './DevToolsTab';

export class ContractsTab extends DevToolsTab {
  protected readonly tabId = 'contracts' as const;

  readonly openapiResultRows: Locator;
  readonly graphqlOpRows: Locator;

  constructor(page: Page) {
    super(page);
    this.openapiResultRows = page.getByTestId(TID.devtools.contracts.openapiResultRow);
    this.graphqlOpRows = page.getByTestId(TID.devtools.contracts.graphqlOpRow);
  }

  async validateOpenApi(specJson: string): Promise<void> {
    await this.page.getByTestId(TID.devtools.contracts.openapiSpecTextarea).fill(specJson);
    await this.page.getByTestId(TID.devtools.contracts.openapiValidateBtn).click();
  }
}
