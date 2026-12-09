import type { Locator, Page } from '@playwright/test';
import { TID, type ToolboxTab } from '@app/shared/testids';
import { SidePanelTab } from './SidePanelTab';

export type Phase4Tool =
  | 'media-mocker'
  | 'overflow-zindex-finder'
  | 'visual-emulation'
  | 'dead-click-detector'
  | 'third-party-blocker';

const L = TID.sidepanel.phase4Layout;

export class Phase4LayoutToolboxTab extends SidePanelTab {
  protected readonly tabId = 'phase4-layout-toolbox' as const;

  readonly overflowCountBadge: Locator;
  readonly deadClickItems: Locator;
  readonly spaLeakOutput: Locator;
  readonly swCacheStatus: Locator;
  readonly consentAuditBadge: Locator;
  readonly consentAuditResult: Locator;
  readonly toolbox: {
    jsonOutput: Locator;
    epochOutput: Locator;
    b64Output: Locator;
    uuidOutput: Locator;
    shaOutput: Locator;
    regexOutput: Locator;
  };

  constructor(page: Page) {
    super(page);
    this.overflowCountBadge = page.getByTestId(L.overflowCountBadge);
    this.deadClickItems = page.getByTestId(L.deadClickItem);
    this.spaLeakOutput = page.getByTestId(L.spaLeakOutput);
    this.swCacheStatus = page.getByTestId(L.swCacheStatus);
    this.consentAuditBadge = page.getByTestId(L.consentAuditBadge);
    this.consentAuditResult = page.getByTestId(L.consentAuditResult);
    this.toolbox = {
      jsonOutput: page.getByTestId(L.toolboxJsonOutput),
      epochOutput: page.getByTestId(L.toolboxEpochOutput),
      b64Output: page.getByTestId(L.toolboxB64Output),
      uuidOutput: page.getByTestId(L.toolboxUuidOutput),
      shaOutput: page.getByTestId(L.toolboxShaOutput),
      regexOutput: page.getByTestId(L.toolboxRegexOutput)
    };
  }

  async toggleTool(tool: Phase4Tool): Promise<void> {
    await this.page.getByTestId(TID.sidepanel.phase4Toggle(tool)).click();
  }

  async scanLayout(): Promise<void> {
    await this.page.getByTestId(L.layoutScanBtn).click();
  }

  async emulateColorblind(mode: string): Promise<void> {
    await this.page.getByTestId(L.colorblindSelect).selectOption(mode);
  }

  async enableReducedMotion(): Promise<void> {
    await this.page.getByTestId(L.reduceMotionCheckbox).check();
  }

  /** Clicks refresh and returns the dead-click count (use inside `expect.poll`). */
  async refreshDeadClickCount(): Promise<number> {
    await this.page.getByTestId(L.deadClickRefreshBtn).click();
    return this.deadClickItems.count();
  }

  async addBlockerPattern(pattern: string): Promise<void> {
    await this.page.getByTestId(L.blockerPatternInput).fill(pattern);
    await this.page.getByTestId(L.blockerAddBtn).click();
  }

  blockerRule(pattern: string): Locator {
    return this.page.getByText(pattern, { exact: true });
  }

  async takeSpaSnapshot(): Promise<void> {
    await this.page.getByTestId(L.spaSnapshotBtn).click();
  }

  async inspectServiceWorkers(): Promise<void> {
    await this.page.getByTestId(L.swInspectBtn).click();
  }

  async runConsentAudit(): Promise<void> {
    await this.page.getByTestId(L.consentAuditBtn).click();
  }

  // ── QA micro-toolbox ──
  async openToolbox(tab: ToolboxTab): Promise<void> {
    await this.page.getByTestId(L.toolboxTab(tab)).click();
  }

  async formatJson(json: string): Promise<void> {
    await this.openToolbox('json');
    await this.page.getByTestId(L.toolboxJsonInput).fill(json);
    await this.page.getByTestId(L.toolboxJsonBtn).click();
  }

  async convertEpoch(epoch: string): Promise<void> {
    await this.openToolbox('epoch');
    await this.page.getByTestId(L.toolboxEpochInput).fill(epoch);
  }

  async encodeBase64(text: string): Promise<void> {
    await this.openToolbox('base64');
    await this.page.getByTestId(L.toolboxB64Input).fill(text);
    await this.page.getByTestId(L.toolboxB64EncodeBtn).click();
  }

  async generateUuid(): Promise<void> {
    await this.openToolbox('uuid');
    await this.page.getByTestId(L.toolboxUuidBtn).click();
  }

  /** SHA lives on the uuid toolbox tab. */
  async sha256(text: string): Promise<void> {
    await this.page.getByTestId(L.toolboxShaInput).fill(text);
    await this.page.getByTestId(L.toolboxShaBtn).click();
  }

  async runRegex(): Promise<void> {
    await this.openToolbox('regex');
    await this.page.getByTestId(L.toolboxRegexBtn).click();
  }
}
