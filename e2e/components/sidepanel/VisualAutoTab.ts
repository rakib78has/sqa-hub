import type { Locator, Page } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { SidePanelTab } from './SidePanelTab';

export class VisualAutoTab extends SidePanelTab {
  protected readonly tabId = 'visual-auto' as const;

  readonly boundaryScanResult: Locator;
  readonly recordedCodePreview: Locator;

  constructor(page: Page) {
    super(page);
    this.boundaryScanResult = page.getByTestId(TID.sidepanel.visualAuto.boundaryScanResult);
    this.recordedCodePreview = page.getByTestId(TID.sidepanel.visualAuto.recordedCodePreview);
  }

  async pseudoExpandText(): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.visualAuto.pseudoExpandBtn).click();
  }

  async pseudoRtl(): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.visualAuto.pseudoRtlBtn).click();
  }

  async scanBoundaries(): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.visualAuto.scanBoundariesBtn).click();
  }
}
