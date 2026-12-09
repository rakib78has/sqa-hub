import type { Locator, Page } from '@playwright/test';
import { TID, type PomFramework } from '@app/shared/testids';
import { SidePanelTab } from './SidePanelTab';

export class Phase4DataAutoTab extends SidePanelTab {
  protected readonly tabId = 'phase4-data-auto' as const;

  readonly tempEmailAlias: Locator;
  readonly pomCodeOutput: Locator;
  readonly flightSteps: Locator;

  constructor(page: Page) {
    super(page);
    const t = TID.sidepanel.phase4Data;
    this.tempEmailAlias = page.getByTestId(t.tempEmailAliasInput);
    this.pomCodeOutput = page.getByTestId(t.pomCodeOutput);
    this.flightSteps = page.getByTestId(t.flightStepItem);
  }

  async autofillSandboxCard(card: string): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.phase4Data.sandboxCardSelect).selectOption(card);
    await this.page.getByTestId(TID.sidepanel.phase4Data.sandboxAutofillBtn).click();
  }

  /** Generates a temp inbox alias and returns it. */
  async generateTempEmail(): Promise<string> {
    await this.page.getByTestId(TID.sidepanel.phase4Data.tempEmailGenerateBtn).click();
    return this.tempEmailAlias.inputValue();
  }

  async pasteOtpFrom(message: string): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.phase4Data.otpMessageInput).fill(message);
    await this.page.getByTestId(TID.sidepanel.phase4Data.otpPasteBtn).click();
  }

  async generatePom(framework: PomFramework): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.phase4Data.pomFramework(framework)).click();
    await this.page.getByTestId(TID.sidepanel.phase4Data.pomGenerateBtn).click();
  }

  async runNextCsvRow(csv: string): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.phase4Data.csvDatasetInput).fill(csv);
    await this.page.getByTestId(TID.sidepanel.phase4Data.csvRunNextBtn).click();
  }

  async toggleFlightRecorder(): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.phase4Toggle('flight-recorder')).click();
  }

  /** Clicks refresh and returns the recorded step count (use inside `expect.poll`). */
  async refreshFlightStepCount(): Promise<number> {
    await this.page.getByTestId(TID.sidepanel.phase4Data.flightRefreshBtn).click();
    return this.flightSteps.count();
  }
}
