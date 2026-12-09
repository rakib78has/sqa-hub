import type { Locator, Page } from '@playwright/test';
import { TID } from '@app/shared/testids';
import { SidePanelTab } from './SidePanelTab';

const P = TID.sidepanel.phase5;

export class Phase5QaTab extends SidePanelTab {
  protected readonly tabId = 'phase5-qa' as const;

  readonly baselineImg: Locator;
  readonly pixelDiffCanvas: Locator;
  readonly pixelDiffSummary: Locator;
  readonly matrixCaseRows: Locator;
  readonly matrixPlaywrightOutput: Locator;
  readonly i18nIssues: Locator;
  readonly keyboardIssues: Locator;
  readonly securityGradeBadge: Locator;
  readonly idbBloatResult: Locator;

  constructor(page: Page) {
    super(page);
    this.baselineImg = page.getByTestId(P.pixeldiffBaselineImg);
    this.pixelDiffCanvas = page.getByTestId(P.pixeldiffCanvas);
    this.pixelDiffSummary = page.getByTestId(P.pixeldiffSummary);
    this.matrixCaseRows = page.getByTestId(P.matrixCaseRow);
    this.matrixPlaywrightOutput = page.getByTestId(P.matrixPlaywrightOutput);
    this.i18nIssues = page.getByTestId(P.i18nIssueItem);
    this.keyboardIssues = page.getByTestId(P.kbIssueItem);
    this.securityGradeBadge = page.getByTestId(P.secGradeBadge);
    this.idbBloatResult = page.getByTestId(P.idbBloatResult);
  }

  async captureBaseline(): Promise<void> {
    await this.page.getByTestId(P.pixeldiffBaselineBtn).click();
  }

  async comparePixelDiff(): Promise<void> {
    await this.page.getByTestId(P.pixeldiffCompareBtn).click();
  }

  async generateTestMatrix(): Promise<void> {
    await this.page.getByTestId(P.matrixGenerateBtn).click();
  }

  async scanI18n(): Promise<void> {
    await this.page.getByTestId(P.i18nScanBtn).click();
  }

  async runKeyboardAudit(): Promise<void> {
    await this.page.getByTestId(P.kbAuditBtn).click();
  }

  async gradeSecurityHeaders(): Promise<void> {
    await this.page.getByTestId(P.secGradeBtn).click();
  }

  async auditIdbAndCookies(): Promise<void> {
    await this.page.getByTestId(P.idbAuditBtn).click();
  }
}
