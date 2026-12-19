import { describe, expect, it } from 'vitest';
import {
  computeCssSelector,
  computeXPath,
  countXPathMatches,
  generateLocators
} from '../src/shared/utils/selectorEngine';

const $ = <T extends Element = Element>(sel: string) => document.querySelector(sel) as T;

describe('Smart Locator: Playwright uniqueness (bug #1)', () => {
  it('does not offer a role locator that matches two buttons, even when CSS is unique', () => {
    document.body.innerHTML = `
      <button id="save-a">Save</button>
      <button>Save</button>
    `;
    const loc = generateLocators($('#save-a'), document);
    expect(loc.css).toBe('#save-a');
    expect(loc.counts.css).toBe(1);
    expect(loc.playwright).not.toBe("page.getByRole('button', { name: 'Save' })");
    expect(loc.counts.playwright).toBe(1);
  });

  it('skips a duplicated data-testid and reports it is not unique', () => {
    document.body.innerHTML = `
      <button data-testid="dup">Alpha</button>
      <button data-testid="dup">Beta</button>
    `;
    const loc = generateLocators($('button'), document);
    expect(loc.playwright).toBe("page.getByRole('button', { name: 'Alpha' })");
    expect(loc.counts.playwright).toBe(1);
  });

  it('falls back to a unique CSS locator when every getBy* strategy is ambiguous', () => {
    document.body.innerHTML = `<div><span>x</span></div><div><span>x</span></div>`;
    const second = document.querySelectorAll('span')[1];
    const loc = generateLocators(second, document);
    expect(loc.playwright).toBe(`page.locator('${loc.css}')`);
    expect(document.querySelector(loc.css)).toBe(second);
    expect(loc.counts.playwright).toBe(1);
    expect(loc.notes).toEqual([]);
  });

  it('never claims a locator is unique when its single match is a different element', () => {
    document.body.innerHTML = `
      <button style="display:none" id="hidden-save">Save</button>
      <button>Save</button>
    `;
    // getByRole skips the hidden button, so "Save" resolves to the *other* button.
    const loc = generateLocators($('#hidden-save'), document);
    expect(loc.playwright).not.toContain("getByRole('button'");
    expect(document.querySelector(loc.css)).toBe($('#hidden-save'));
  });

  it('ignores hidden duplicates for getByRole like Playwright does', () => {
    document.body.innerHTML = `
      <button>Delete</button>
      <button style="display:none">Delete</button>
      <div aria-hidden="true"><button>Delete</button></div>
    `;
    const loc = generateLocators($('button'), document);
    expect(loc.playwright).toBe("page.getByRole('button', { name: 'Delete' })");
    expect(loc.counts.playwright).toBe(1);
  });
});

describe('Smart Locator: exact name matching (bug #6)', () => {
  it('adds exact: true when the name is a substring of another button', () => {
    document.body.innerHTML = `
      <button>Save</button>
      <button>Save draft</button>
    `;
    const loc = generateLocators($('button'), document);
    expect(loc.playwright).toBe("page.getByRole('button', { name: 'Save', exact: true })");
    expect(loc.counts.playwright).toBe(1);
  });

  it('keeps the short form when the substring match is already unique', () => {
    document.body.innerHTML = `
      <button>Save draft</button>
      <button>Save</button>
    `;
    const loc = generateLocators($('button'), document);
    expect(loc.playwright).toBe("page.getByRole('button', { name: 'Save draft' })");
  });

  it('uses exact for getByLabel when labels overlap', () => {
    document.body.innerHTML = `
      <label for="a">Email</label><input id="a" type="email" />
      <label for="b">Email confirmation</label><input id="b" type="email" />
    `;
    const loc = generateLocators($('#a'), document);
    expect(loc.playwright).toBe("page.getByRole('textbox', { name: 'Email', exact: true })");
    expect(loc.counts.playwright).toBe(1);
  });

  it('does not treat non-labelable descendants of a <label> as labelled', () => {
    document.body.innerHTML = `<label>Remember me <span>tip</span><input type="checkbox" /></label>`;
    const loc = generateLocators($('span'), document);
    expect(loc.playwright).toBe("page.getByText('tip')");
  });
});

describe('Smart Locator: correct implicit roles', () => {
  it('maps number inputs to spinbutton (not textbox)', () => {
    document.body.innerHTML = `<label for="qty">Quantity</label><input id="qty" type="number" />`;
    const loc = generateLocators($('#qty'), document);
    expect(loc.playwright).toBe("page.getByRole('spinbutton', { name: 'Quantity' })");
  });

  it('maps search inputs to searchbox', () => {
    document.body.innerHTML = `<input type="search" aria-label="Search courses" />`;
    const loc = generateLocators($('input'), document);
    expect(loc.playwright).toBe("page.getByRole('searchbox', { name: 'Search courses' })");
  });
});

describe('Smart Locator: XPath uniqueness (bug #3)', () => {
  it('does not return an id XPath when the id is duplicated', () => {
    document.body.innerHTML = `<div id="dup"></div><div id="dup"></div>`;
    const second = document.querySelectorAll('div')[1];
    const xp = computeXPath(second, document);
    expect(xp).not.toBe('//*[@id="dup"]');
    expect(countXPathMatches(document, xp)).toBe(1);
    expect(document.evaluate(xp, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue).toBe(second);
  });

  it('does not return a test-id XPath when the test-id is duplicated', () => {
    document.body.innerHTML = `<i data-testid="t"></i><i data-testid="t"></i>`;
    const loc = generateLocators(document.querySelectorAll('i')[0], document);
    expect(loc.counts.xpath).toBe(1);
  });

  it('reports XPath count for light-DOM elements', () => {
    document.body.innerHTML = `<input data-testid="only" />`;
    const loc = generateLocators($('input'), document);
    expect(loc.xpath).toBe('//*[@data-testid="only"]');
    expect(loc.counts.xpath).toBe(1);
  });
});

describe('Smart Locator: CSS path with duplicated ancestor id', () => {
  it('keeps walking up instead of anchoring on a non-unique ancestor id', () => {
    document.body.innerHTML = `
      <section id="card"><p>a</p><p>b</p></section>
      <section id="card"><p>a</p><p>b</p></section>
    `;
    const target = document.querySelectorAll('section')[1].querySelectorAll('p')[1];
    const css = computeCssSelector(target, document);
    expect(document.querySelectorAll(css)).toHaveLength(1);
    expect(document.querySelector(css)).toBe(target);
  });
});

describe('Smart Locator: shadow DOM (bug #4)', () => {
  function mountShadow(html: string): ShadowRoot {
    document.body.innerHTML = `<my-widget id="widget"></my-widget>`;
    const root = $('#widget').attachShadow({ mode: 'open' });
    root.innerHTML = html;
    return root;
  }

  it('finds unique test-id inside a shadow root (Playwright pierces open shadow DOM)', () => {
    const root = mountShadow(`<button data-testid="inner-btn">Go</button>`);
    const loc = generateLocators(root.querySelector('button')!, document);
    expect(loc.inShadowDom).toBe(true);
    expect(loc.playwright).toBe("page.getByTestId('inner-btn')");
    expect(loc.counts.playwright).toBe(1);
    expect(loc.css).toBe('[data-testid="inner-btn"]');
    expect(loc.counts.css).toBe(1);
  });

  it('counts light-DOM and shadow-DOM duplicates together for Playwright', () => {
    const root = mountShadow(`<button data-testid="x">Shadow</button>`);
    document.body.insertAdjacentHTML('beforeend', `<button data-testid="x">Light</button>`);
    const loc = generateLocators(root.querySelector('button')!, document);
    expect(loc.playwright).toBe("page.getByRole('button', { name: 'Shadow' })");
    expect(loc.counts.playwright).toBe(1);
  });

  it('chains Cypress through .shadow() and marks XPath as not applicable', () => {
    const root = mountShadow(`<span data-cy="msg">hello</span>`);
    const loc = generateLocators(root.querySelector('span')!, document);
    expect(loc.cypress).toBe(`cy.get('#widget').shadow().find('[data-cy="msg"]')`);
    expect(loc.counts.cypress).toBe(1);
    expect(loc.counts.xpath).toBeNull();
    expect(loc.notes.join(' ')).toContain('shadow root');
  });

  it('chains a Playwright CSS fallback through the shadow host', () => {
    const root = mountShadow(`<i></i><i></i>`);
    const loc = generateLocators(root.querySelectorAll('i')[1], document);
    expect(loc.playwright).toBe("page.locator('#widget').locator('i:nth-of-type(2)')");
  });
});

describe('Smart Locator: text matching ignores non-rendered text', () => {
  it('does not let <body> match text that only appears inside a <script>', () => {
    document.body.innerHTML = `<span>Checkout now</span><script>var label = 'Checkout now';</script>`;
    const loc = generateLocators($('span'), document);
    expect(loc.playwright).toBe("page.getByText('Checkout now')");
    expect(loc.counts.playwright).toBe(1);
  });

  it('does not count SQA Hub\'s own overlay as part of the page', () => {
    document.body.innerHTML = `<span>Order total</span><div id="sqa-hub-shadow-root"></div>`;
    const hub = $('#sqa-hub-shadow-root').attachShadow({ mode: 'open' });
    hub.innerHTML = `<div>Playwright: page.getByText('Order total')</div>`;
    const loc = generateLocators($('span'), document);
    expect(loc.playwright).toBe("page.getByText('Order total')");
  });
});

describe('Smart Locator: iframe note (bug #4)', () => {
  it('suggests frameLocator when hovering an iframe element', () => {
    document.body.innerHTML = `<iframe id="pay-frame"></iframe>`;
    const loc = generateLocators($('#pay-frame'), document);
    expect(loc.notes.join(' ')).toContain("page.frameLocator('#pay-frame')");
  });
});
