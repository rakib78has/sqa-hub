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

// jsdom does not implement pseudo-element styles; browsers report `content: none` when unset.
const realGetComputedStyle = window.getComputedStyle.bind(window);
window.getComputedStyle = ((elt: Element, pseudoElt?: string | null) =>
  pseudoElt
    ? ({ content: 'none', getPropertyValue: () => '' } as unknown as CSSStyleDeclaration)
    : realGetComputedStyle(elt)) as typeof window.getComputedStyle;

Object.defineProperty(globalThis, 'chrome', {
  value: mockChrome,
  writable: true
});
