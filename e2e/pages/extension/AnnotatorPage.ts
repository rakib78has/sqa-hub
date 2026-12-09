import { expect, type Locator, type Page } from '@playwright/test';
import { TID, type AnnotatorTool } from '@app/shared/testids';
import { BaseExtensionPage } from '@e2e/pages/base/BaseExtensionPage';

const A = TID.annotator;

export class AnnotatorPage extends BaseExtensionPage {
  protected readonly route = 'src/pages/annotator/annotator.html';

  readonly canvas: Locator;
  readonly bugMarkdown: Locator;
  readonly toast: Locator;

  constructor(page: Page, extensionId: string) {
    super(page, extensionId);
    this.canvas = page.getByTestId(A.canvas);
    this.bugMarkdown = page.getByTestId(A.bugMarkdown);
    this.toast = page.getByTestId(A.toast);
  }

  url(): string {
    return this.page.url();
  }

  async drawShape(tool: AnnotatorTool): Promise<void> {
    await this.page.getByTestId(A.tool(tool)).click();
    await expect(this.canvas).toBeVisible();
    const box = await this.canvas.boundingBox();
    if (!box) throw new Error('Canvas bounding box unavailable');
    await this.page.mouse.move(box.x + 60, box.y + 60);
    await this.page.mouse.down();
    await this.page.mouse.move(box.x + 180, box.y + 140);
    await this.page.mouse.up();
  }

  async undo(): Promise<void> {
    await this.page.getByTestId(A.undoBtn).click();
  }

  async bugMarkdownText(): Promise<string> {
    return (await this.bugMarkdown.textContent()) ?? '';
  }

  async aiPolish(): Promise<void> {
    await this.page.getByTestId(A.aiPolishBtn).click();
  }

  async pushToTracker(title: string, tracker: string): Promise<void> {
    await this.page.getByTestId(A.bugTitleInput).fill(title);
    await this.page.getByTestId(A.trackerSelect).selectOption(tracker);
    await this.page.getByTestId(A.pushTrackerBtn).click();
  }
}
