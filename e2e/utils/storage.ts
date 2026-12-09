import type { Page } from '@playwright/test';
import { HUB_STORAGE_KEY } from '@app/shared/storage/hubStorage';
import type { HubState } from '@app/shared/types/module';

/** Reads the persisted hub state from chrome.storage.local. Call it on an extension page. */
export async function readHubState(page: Page): Promise<HubState | undefined> {
  return page.evaluate(async (key) => {
    const res = await chrome.storage.local.get(key);
    return res[key] as HubState | undefined;
  }, HUB_STORAGE_KEY);
}

/** localStorage helpers for a regular web page (the sandbox). */
export async function setLocalStorage(page: Page, key: string, value: string): Promise<void> {
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, value] as const);
}

export async function getLocalStorage(page: Page, key: string): Promise<string | null> {
  return page.evaluate((k) => localStorage.getItem(k), key);
}
