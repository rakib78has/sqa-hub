import type { Locator, Page } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { DevToolsTab } from './DevToolsTab';

const F = TID.devtools.securityFuzz;

export class SecurityFuzzTab extends DevToolsTab {
  protected readonly tabId = 'security-fuzz' as const;

  readonly crashCount: Locator;
  readonly caseRows: Locator;
  readonly tamperedJwt: Locator;
  readonly jwtReplayStatus: Locator;

  constructor(page: Page) {
    super(page);
    this.crashCount = page.getByTestId(F.crashCount);
    this.caseRows = page.getByTestId(F.caseRow);
    this.tamperedJwt = page.getByTestId(F.jwtTamperedOutput);
    this.jwtReplayStatus = page.getByTestId(F.jwtReplayStatus);
  }

  async setTargetUrl(url: string): Promise<void> {
    await this.page.getByTestId(F.urlInput).fill(url);
  }

  async runFuzzer(url: string): Promise<void> {
    await this.setTargetUrl(url);
    await this.page.getByTestId(F.runBtn).click();
  }

  async forgeJwt(patchJson: string): Promise<void> {
    await this.page.getByTestId(F.jwtPatchInput).fill(patchJson);
    await this.page.getByTestId(F.jwtForgeBtn).click();
  }

  async replayForgedJwt(): Promise<void> {
    await this.page.getByTestId(F.jwtReplayBtn).click();
  }
}
