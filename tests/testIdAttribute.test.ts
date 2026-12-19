import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  generateLocators,
  getTestIdAttribute,
  setTestIdAttribute
} from '../src/shared/utils/selectorEngine';
import { normalizeTestIdAttribute, parseTestIdAttribute } from '../src/shared/utils/testIdAttribute';
import { mergeWithDefaultHubState } from '../src/shared/storage/hubStorage';
import { exportHubBundle, parseAndValidateHubBundle } from '../src/shared/utils/importExport';
import { DEFAULT_HUB_STATE } from '../src/shared/registry/builtInModules';
import { LocatorOverlayController } from '../src/content/tools/locatorOverlay';
import { overlayAttr } from '../src/shared/testids';

const $ = <T extends Element = Element>(sel: string) => document.querySelector(sel) as T;

afterEach(() => {
  setTestIdAttribute('data-testid');
  document.body.innerHTML = '';
});

describe('test id attribute name validation', () => {
  it('accepts attribute names and lower-cases them (HTML names are case-insensitive)', () => {
    expect(parseTestIdAttribute('data-qa')).toBe('data-qa');
    expect(parseTestIdAttribute('  Data-QA ')).toBe('data-qa');
    expect(parseTestIdAttribute('qa_id')).toBe('qa_id');
  });

  it.each(['', '   ', '1abc', '-x', 'data qa', 'a:b', 'data-x"]', 'x],[y', "x'", 'x\ny', 42, null, undefined])(
    'rejects %j, so nothing unescaped reaches a selector',
    (value) => {
      expect(parseTestIdAttribute(value)).toBeNull();
      expect(normalizeTestIdAttribute(value)).toBe('data-testid');
    }
  );

  it('setTestIdAttribute falls back to data-testid for an unusable name', () => {
    setTestIdAttribute('data-qa');
    expect(getTestIdAttribute()).toBe('data-qa');
    setTestIdAttribute('bad name"]');
    expect(getTestIdAttribute()).toBe('data-testid');
  });
});

describe('locators with a custom test id attribute', () => {
  it('getByTestId reads the configured attribute, with a playwright.config hint', () => {
    document.body.innerHTML = `<button data-qa="save-btn">Save</button><button>Save</button>`;
    setTestIdAttribute('data-qa');
    const loc = generateLocators($('button'), document);
    expect(loc.playwright).toBe("page.getByTestId('save-btn')");
    expect(loc.counts.playwright).toBe(1);
    expect(loc.css).toBe('[data-qa="save-btn"]');
    expect(loc.xpath).toBe('//*[@data-qa="save-btn"]');
    expect(loc.cypress).toBe(`cy.get('[data-qa="save-btn"]')`);
    expect(loc.notes.join(' ')).toContain("testIdAttribute: 'data-qa'");
  });

  it('prefers the configured attribute over data-testid when both are present', () => {
    document.body.innerHTML = `<input data-testid="old-id" data-qa="new-id" />`;
    setTestIdAttribute('data-qa');
    expect(generateLocators($('input'), document).playwright).toBe("page.getByTestId('new-id')");
  });

  it('does not emit getByTestId from data-testid when another attribute is configured', () => {
    // Playwright would read data-qa, so getByTestId('legacy') would match nothing.
    document.body.innerHTML = `<button data-testid="legacy">Go</button>`;
    setTestIdAttribute('data-qa');
    const loc = generateLocators($('button'), document);
    expect(loc.playwright).toBe("page.getByRole('button', { name: 'Go' })");
    expect(loc.counts.playwright).toBe(1);
  });

  it('skips a duplicated custom test id, like Playwright would find 2 matches', () => {
    document.body.innerHTML = `<button data-qa="dup">A</button><button data-qa="dup">B</button>`;
    setTestIdAttribute('data-qa');
    expect(generateLocators($('button'), document).playwright).toBe("page.getByRole('button', { name: 'A' })");
  });

  it('matches the test id value case-sensitively, as Playwright does', () => {
    document.body.innerHTML = `<button data-qa="Save">x</button><button data-qa="save">y</button>`;
    setTestIdAttribute('data-qa');
    expect(generateLocators($('button'), document).playwright).toBe("page.getByTestId('Save')");
  });

  it('adds no hint for the default attribute', () => {
    document.body.innerHTML = `<button data-testid="go">Go</button>`;
    const loc = generateLocators($('button'), document);
    expect(loc.playwright).toBe("page.getByTestId('go')");
    expect(loc.notes.join(' ')).not.toContain('testIdAttribute');
  });
});

describe('stored and imported setting', () => {
  it('defaults to data-testid and repairs a bad stored value', () => {
    expect(DEFAULT_HUB_STATE.testIdAttribute).toBe('data-testid');
    expect(mergeWithDefaultHubState({}).testIdAttribute).toBe('data-testid');
    expect(mergeWithDefaultHubState({ testIdAttribute: 'x"]' }).testIdAttribute).toBe('data-testid');
    expect(mergeWithDefaultHubState({ testIdAttribute: 'Data-QA' }).testIdAttribute).toBe('data-qa');
  });

  it('round-trips through export/import and ignores an unusable imported value', () => {
    const bundle = exportHubBundle({ ...DEFAULT_HUB_STATE, testIdAttribute: 'data-qa' });
    expect(bundle.state.testIdAttribute).toBe('data-qa');
    expect(parseAndValidateHubBundle(JSON.stringify(bundle)).bundle?.state.testIdAttribute).toBe('data-qa');

    const bad = { ...bundle, state: { ...bundle.state, testIdAttribute: 'a"],*' } };
    const parsed = parseAndValidateHubBundle(JSON.stringify(bad));
    expect(parsed.ok).toBe(true);
    expect(parsed.bundle?.state).not.toHaveProperty('testIdAttribute');
  });
});

describe('locator overlay', () => {
  function mountOverlay() {
    const host = document.createElement('div');
    host.id = 'sqa-hub-shadow-root';
    document.documentElement.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    return { shadow, ctrl: new LocatorOverlayController(shadow), host };
  }
  const q = (root: ShadowRoot, attr: string, value = 'true') => root.querySelector(`[${attr}="${value}"]`);
  const altClick = (el: Element) =>
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, altKey: true }));

  it('shows "✓ Unique" instead of "1 of 1", and re-inspects when the attribute changes', () => {
    document.body.innerHTML = `<button data-testid="old" data-qa="new">Go</button>`;
    const { shadow, ctrl, host } = mountOverlay();
    try {
      ctrl.setState(true, false);
      altClick($('button'));

      const badge = q(shadow, overlayAttr.locatorUnique)!;
      expect(badge.textContent).toBe('✓ Unique');
      expect(q(shadow, overlayAttr.locatorText('Playwright'))!.textContent).toContain("getByTestId('old')");

      setTestIdAttribute('data-qa'); // the content script sets the engine first
      ctrl.setState(true, false, 'data-qa');
      expect(q(shadow, overlayAttr.locatorText('Playwright'))!.textContent).toContain("getByTestId('new')");
      expect(shadow.textContent).toContain('[LOCKED]');
    } finally {
      ctrl.destroy();
      host.remove();
    }
  });

  it('Test-ID Highlighter counts the configured attribute as present', () => {
    document.body.innerHTML = `<button data-qa="a">A</button><button>B</button>`;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 50, 20));
    const { shadow, ctrl, host } = mountOverlay();
    try {
      ctrl.setState(false, true);
      expect(shadow.querySelectorAll(`[${overlayAttr.testIdBadge}="missing"]`)).toHaveLength(2);

      ctrl.setState(false, true, 'data-qa');
      const present = shadow.querySelectorAll(`[${overlayAttr.testIdBadge}="present"]`);
      expect(present).toHaveLength(1);
      expect(present[0].textContent).toBe('a');
      expect(shadow.querySelectorAll(`[${overlayAttr.testIdBadge}="missing"]`)).toHaveLength(1);
    } finally {
      ctrl.destroy();
      host.remove();
      vi.restoreAllMocks();
    }
  });
});
