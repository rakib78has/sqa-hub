import type { Page } from '@playwright/test';

/** Reads the system clipboard from inside a page (the context grants clipboard-read). */
export async function readClipboard(page: Page): Promise<string> {
  return page.evaluate(() => navigator.clipboard.readText());
}
