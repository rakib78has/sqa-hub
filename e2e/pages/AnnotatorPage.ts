import { expect } from '@playwright/test';
import { BaseExtensionPage } from './BaseExtensionPage';

export class AnnotatorPage extends BaseExtensionPage {
  async open(): Promise<void> {
    await this.openExtensionRoute('src/pages/annotator/annotator.html');
  }

  async drawShape(tool: 'rect' | 'arrow' | 'blur'): Promise<void> {
    await this.page.getByTestId(`annotator-tool-${tool}`).click();
    const canvas = this.page.getByTestId('annotator-canvas');
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas bounding box unavailable');
    await this.page.mouse.move(box.x + 60, box.y + 60);
    await this.page.mouse.down();
    await this.page.mouse.move(box.x + 180, box.y + 140);
    await this.page.mouse.up();
  }

  async undo(): Promise<void> {
    await this.page.getByTestId('annotator-undo-btn').click();
  }

  async bugMarkdownText(): Promise<string> {
    return (await this.page.getByTestId('annotator-bug-markdown').textContent()) ?? '';
  }
}
