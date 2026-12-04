import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

const memoryStore: Record<string, unknown> = {};

// Provide lightweight chrome.* mock for Vitest jsdom unit & component tests
const mockChrome = {
  runtime: {
    id: 'test-sqa-hub-id',
    sendMessage: vi.fn().mockResolvedValue({ ok: true }),
    getURL: (p: string) => `chrome-extension://test-sqa-hub-id/${p}`,
    onMessage: { addListener: vi.fn(), removeListener: vi.fn() }
  },
  storage: {
    local: {
      get: vi.fn(async (key: string) => ({ [key]: memoryStore[key] })),
      set: vi.fn(async (obj: Record<string, unknown>) => {
        Object.assign(memoryStore, obj);
      }),
      clear: vi.fn(async () => {
        for (const k of Object.keys(memoryStore)) delete memoryStore[k];
      })
    },
    session: {
      get: vi.fn(async () => ({})),
      set: vi.fn(async () => {}),
      remove: vi.fn(async () => {})
    },
    onChanged: {
      addListener: vi.fn(),
      removeListener: vi.fn()
    }
  }
};

Object.defineProperty(globalThis, 'chrome', {
  value: mockChrome,
  writable: true
});
