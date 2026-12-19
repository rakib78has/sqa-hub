import { describe, expect, it, vi } from 'vitest';
import {
  computeXPath,
  countXPathMatches,
  generateLocators,
  generateLocatorsBatch,
  jsString,
  xpathLiteral
} from '../src/shared/utils/selectorEngine';

const $ = <T extends Element = Element>(sel: string) => document.querySelector(sel) as T;

/** Parses a generated `page.xxx(...)` expression to prove it is a single valid JS expression. */
function assertValidJs(expr: string) {
  const page = new Proxy(
    {},
    {
      get: () =>
        function chain() {
          return page;
        }
    }
  );
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  expect(() => new Function('page', 'cy', `return ${expr};`)(page, page)).not.toThrow();
}

describe('Review #19: generated code is injection-safe', () => {
  it('ignores an unknown role attribute instead of pasting it into code', () => {
    document.body.innerHTML = `<div role="button'});alert(1);//">Pay</div>`;
    const loc = generateLocators($('div'), document);
    expect(loc.playwright).not.toContain('alert(1)');
    assertValidJs(loc.playwright);
  });

  it('reads role tokens case-insensitively and skips unknown ones', () => {
    document.body.innerHTML = `<div role="fancy BUTTON">Pay</div>`;
    expect(generateLocators($('div'), document).playwright).toBe("page.getByRole('button', { name: 'Pay' })");
  });

  it('escapes quotes, backslashes and line separators in every literal', () => {
    document.body.innerHTML = `<input data-testid="a'b\\c" />`;
    const loc = generateLocators($('input'), document);
    expect(loc.playwright).toBe("page.getByTestId('a\\'b\\\\c')");
    assertValidJs(loc.playwright);
    assertValidJs(loc.cypress);
    expect(jsString('x y\nz')).toBe("'x\\u2028y\\nz'");
  });
});

describe('Review #9/#13/#18: large pages stay fast', () => {
  /**
   * Generates the locator of the middle "Buy" button on a page of `cards` repeated cards and
   * counts the selector calls made meanwhile: matches, closest, querySelector(All), XPath.
   */
  const selectorCalls = (cards: number) => {
    document.body.innerHTML = Array.from(
      { length: cards },
      (_, i) => `<div class="card"><h3>Course ${i}</h3><p>Lorem ipsum</p><button>Buy</button></div>`
    ).join('');
    const target = document.querySelectorAll('button')[cards / 2];
    const spies = [
      vi.spyOn(Element.prototype, 'matches'),
      vi.spyOn(Element.prototype, 'closest'),
      vi.spyOn(Element.prototype, 'querySelector'),
      vi.spyOn(Element.prototype, 'querySelectorAll'),
      vi.spyOn(Document.prototype, 'querySelector'),
      vi.spyOn(Document.prototype, 'querySelectorAll'),
      vi.spyOn(DocumentFragment.prototype, 'querySelectorAll'),
      vi.spyOn(Document.prototype, 'evaluate')
    ];
    try {
      const loc = generateLocators(target, document);
      return { loc, calls: spies.map((s) => s.mock.calls.length) };
    } finally {
      for (const s of spies) s.mockRestore();
    }
  };

  it('makes the same number of selector calls however many cards repeat', () => {
    // A selector call costs up to a pass over the page, and a `:nth-of-type` match counts the
    // siblings again on every call. Calls per candidate made 12k cards take 0.5s in Chromium.
    // Counting calls, not timing them, keeps this independent of the machine (jsdom's own
    // XPath engine is quadratic, so a time limit here measured jsdom and failed on slow CI).
    const small = selectorCalls(200);
    const large = selectorCalls(1200);
    expect(small.loc.playwright).toBe("page.locator('div:nth-of-type(101) > button')");
    expect(large.loc.playwright).toBe("page.locator('div:nth-of-type(601) > button')");
    expect(large.loc.counts.playwright).toBe(1);
    expect(large.calls).toEqual(small.calls);
  });
});

describe('Review #1/#16: hidden text is not part of the accessible name', () => {
  it('drops aria-hidden icon text from a button name', () => {
    document.body.innerHTML = `<button>Close <span aria-hidden="true">×</span></button>`;
    expect(generateLocators($('button'), document).playwright).toBe(
      "page.getByRole('button', { name: 'Close' })"
    );
  });

  it('drops display:none text from a label', () => {
    document.body.innerHTML = `<label for="e">Email <span style="display:none">*</span></label><input id="e" />`;
    expect(generateLocators($('input'), document).playwright).toBe(
      "page.getByRole('textbox', { name: 'Email' })"
    );
  });
});

describe('Review #2/#15/#14: CSS fallback counted the way Playwright pierces shadow DOM', () => {
  it('anchors a light-DOM fallback at body when the short selector also matches inside a shadow root', () => {
    document.body.innerHTML = `<p>x</p><my-w id="w"></my-w>`;
    $('#w').attachShadow({ mode: 'open' }).innerHTML = `<p>x</p>`;
    const loc = generateLocators($('p'), document);
    expect(loc.playwright).toBe("page.locator('body > p')");
    expect(loc.counts.playwright).toBe(1);
  });

  it('makes every host selector in the chain unique across shadow roots', () => {
    document.body.innerHTML = `<div></div><div></div>`;
    for (const host of Array.from(document.querySelectorAll('body > div'))) {
      host.attachShadow({ mode: 'open' }).innerHTML = `<div><b></b></div>`;
    }
    const firstHost = document.querySelectorAll('body > div')[0];
    const loc = generateLocators(firstHost.shadowRoot!.querySelector('b')!, document);
    expect(loc.playwright).toBe("page.locator('body > div:nth-of-type(1)').locator('b')");
    expect(loc.counts.playwright).toBe(1);
  });

  it('chains a shadow-DOM fallback through the host instead of a fragile page-wide selector', () => {
    document.body.innerHTML = `<my-widget id="widget"></my-widget>`;
    const root = $('#widget').attachShadow({ mode: 'open' });
    root.innerHTML = `<i></i><i></i>`;
    const loc = generateLocators(root.querySelectorAll('i')[1], document);
    expect(loc.playwright).toBe("page.locator('#widget').locator('i:nth-of-type(2)')");
    expect(loc.counts.playwright).toBe(1);
  });
});

describe('Review #3: multiple labels', () => {
  it('joins every <label> into the role name', () => {
    document.body.innerHTML = `<label for="x">First</label><label for="x">Name</label><input id="x" />`;
    expect(generateLocators($('input'), document).playwright).toBe(
      "page.getByRole('textbox', { name: 'First Name' })"
    );
  });
});

describe('Review #4/#17: role table matches Playwright', () => {
  const role = (html: string) => {
    document.body.innerHTML = html;
    return generateLocators(document.body.firstElementChild!, document).playwright;
  };

  it('keeps the native role when role="none" is on a focusable element', () => {
    expect(role(`<button role="none">Go</button>`)).toBe("page.getByRole('button', { name: 'Go' })");
  });

  it.each([
    ['password', 'textbox'],
    ['date', 'textbox'],
    ['color', 'textbox'],
    ['file', 'button']
  ])('maps input[type=%s] to %s', (type, expected) => {
    expect(role(`<input type="${type}" aria-label="Field" />`)).toBe(`page.getByRole('${expected}', { name: 'Field' })`);
  });

  it('uses combobox only when list points at a real <datalist>', () => {
    expect(role(`<input list="nope" aria-label="City" />`)).toBe("page.getByRole('textbox', { name: 'City' })");
    expect(role(`<input list="cities" aria-label="City" /><datalist id="cities"></datalist>`)).toBe(
      "page.getByRole('combobox', { name: 'City' })"
    );
  });

  it('gives a value-less submit button its default name', () => {
    expect(role(`<input type="submit" />`)).toBe("page.getByRole('button', { name: 'Submit' })");
  });

  it('treats img alt="" as presentational', () => {
    expect(role(`<img alt="" src="x.png" />`)).not.toContain("getByRole('img'");
  });
});

describe('Review #5: name from content', () => {
  it('separates <br> and block children with spaces', () => {
    document.body.innerHTML = `<button>Line1<br>Line2</button>`;
    expect(generateLocators($('button'), document).playwright).toBe(
      "page.getByRole('button', { name: 'Line1 Line2' })"
    );
  });

  it('uses a child image alt for a link name', () => {
    document.body.innerHTML = `<a href="/"><img alt="Logo" src="l.png" /></a>`;
    expect(generateLocators($('a'), document).playwright).toBe("page.getByRole('link', { name: 'Logo' })");
  });

  it('does not take select options into a wrapping label', () => {
    document.body.innerHTML = `<label>Country <select><option>Bangladesh</option></select></label>`;
    expect(generateLocators($('select'), document).playwright).toBe(
      "page.getByRole('combobox', { name: 'Country' })"
    );
  });
});

describe('Review #6: getByText sees button values and shadow content', () => {
  it('counts an input[type=submit] value as text', () => {
    document.body.innerHTML = `<span>Send</span><input type="submit" value="Send" />`;
    const loc = generateLocators($('span'), document);
    expect(loc.playwright).not.toBe("page.getByText('Send')");
    expect(loc.playwright).not.toBe("page.getByText('Send', { exact: true })");
    expect(loc.counts.playwright).toBe(1);
  });

  // Verified against real Playwright: a host's text is its light text followed by its shadow
  // root's text, and the host is skipped when the shadow root's own text already matches.
  it('counts a host whose light + shadow text matches', () => {
    document.body.innerHTML = `<p>lightHello</p><my-w id="w">light</my-w>`;
    $('#w').attachShadow({ mode: 'open' }).innerHTML = `Hello`;
    const loc = generateLocators($('p'), document);
    expect(loc.playwright).not.toContain('getByText');
    expect(loc.counts.playwright).toBe(1);
  });

  it('does not count a host whose shadow root alone holds the matching text', () => {
    document.body.innerHTML = `<p>Hello</p><my-w id="w"></my-w>`;
    $('#w').attachShadow({ mode: 'open' }).innerHTML = `Hello`;
    expect(generateLocators($('p'), document).playwright).toBe("page.getByText('Hello')");
  });
});

describe('Review #7: placeholder', () => {
  it('uses the raw placeholder when role and label are ambiguous', () => {
    document.body.innerHTML = `<input aria-label="X" placeholder="Type here" /><input aria-label="X" placeholder="Other" />`;
    expect(generateLocators($('input'), document).playwright).toBe("page.getByPlaceholder('Type here')");
  });
});

describe('Review #8: a locator is unique only if its match is the element itself', () => {
  it('does not offer getByText for a wrapper whose text lives in a child', () => {
    document.body.innerHTML = `<div id="w"><span>Unique text</span></div>`;
    const loc = generateLocators($('#w'), document);
    expect(loc.playwright).not.toContain('getByText');
    expect(loc.counts.playwright).toBe(1);
  });
});

describe('Review #21: XPath literals', () => {
  it('quotes values that contain quotes', () => {
    expect(xpathLiteral('plain')).toBe('"plain"');
    expect(xpathLiteral('a"b')).toBe(`'a"b'`);
    expect(xpathLiteral(`a"b'c`)).toBe(`concat("a", '"', "b'c")`);
  });

  it('produces a working XPath for an id with both quote kinds', () => {
    document.body.innerHTML = `<div></div>`;
    const div = $('div');
    div.id = `a"b'c`;
    const xp = computeXPath(div, document);
    expect(xp).toBe(`//*[@id=concat("a", '"', "b'c")]`);
    expect(countXPathMatches(document, xp)).toBe(1);
  });
});

describe('Batch generation (page-object generator)', () => {
  it('returns the same locators as one call per element', () => {
    document.body.innerHTML = `
      <button>Save</button><button>Save draft</button>
      <label for="e">Email</label><input id="e" />
      <a href="/x">Docs</a><a href="/y">Docs</a>`;
    const els = Array.from(document.querySelectorAll('button, input, a'));
    expect(generateLocatorsBatch(els, document)).toEqual(els.map((el) => generateLocators(el, document)));
  });
});

describe('Re-verify #5: only display:inline children join without a space (Playwright rule)', () => {
  it.each(['inline-block', 'inline-flex', 'contents'])('pads %s children', (display) => {
    document.body.innerHTML = `<a href="/"><span style="display:${display}">Read</span><span style="display:${display}">more</span></a>`;
    expect(generateLocators($('a'), document).playwright).toBe("page.getByRole('link', { name: 'Read more' })");
  });

  it('keeps plain inline children glued together', () => {
    document.body.innerHTML = `<button><span>Add</span><span>item</span></button>`;
    expect(generateLocators($('button'), document).playwright).toBe("page.getByRole('button', { name: 'Additem' })");
  });
});

describe('Re-verify #3: every element counts once in a name', () => {
  it('ignores a repeated aria-labelledby id', () => {
    document.body.innerHTML = `<span id="a">Name</span><input id="x" aria-labelledby="a a" /><input aria-label="Other" />`;
    expect(generateLocators($('#x'), document).playwright).toBe("page.getByRole('textbox', { name: 'Name' })");
  });

  it('does not read a nested label twice', () => {
    document.body.innerHTML = `<label>Outer <label>Inner <input /></label></label>`;
    expect(generateLocators($('input'), document).playwright).toBe(
      "page.getByRole('textbox', { name: 'Outer Inner' })"
    );
  });
});

describe('Playwright parity (differential fuzzing against real Playwright)', () => {
  const pw = (html: string, sel = '[data-target]') => {
    document.body.innerHTML = html;
    return generateLocators($(sel), document);
  };

  it('treats aria-hidden case-insensitively, like Playwright', () => {
    const loc = pw(`<div aria-hidden="TRUE"><button data-target>Pay</button></div><button>Other</button>`);
    expect(loc.playwright).not.toContain("getByRole('button'");
  });

  it.each(['range', 'checkbox', 'radio', 'date', 'color'])('ignores the placeholder of input[type=%s] in the name', (type) => {
    const loc = pw(`<input type="${type}" placeholder="Hint" data-target />`);
    expect(loc.playwright).not.toContain("name: 'Hint'");
  });

  it('names an image input from alt or title, never from value', () => {
    expect(pw(`<input type="image" value="Go" data-target />`).playwright).toBe(
      "page.getByRole('button', { name: 'Submit' })"
    );
  });

  it('gives no name to roles that prohibit naming (generic)', () => {
    expect(pw(`<div role="generic" title="Tip" data-target></div>`).playwright).not.toContain('getByRole');
  });

  it('includes an embedded text field value in a link name', () => {
    expect(pw(`<a href="/" title="Close" data-target><input value="Email" /></a>`).playwright).toBe(
      "page.getByRole('link', { name: 'Email' })"
    );
  });

  // Real Playwright: `section > button` matches the light child AND the shadow child of the host.
  it('counts a shadow child as a child of its host for `>` (Playwright CSS)', () => {
    document.body.innerHTML = `<section id="s"><button data-target></button></section>`;
    $('#s').attachShadow({ mode: 'open' }).innerHTML = `<button></button>`;
    const loc = generateLocators($('[data-target]'), document);
    expect(loc.counts.playwright).toBe(2);
    expect(loc.notes.join(' ')).toContain('No unique Playwright locator');
  });

  it('anchors past a host whose shadow child would otherwise match', () => {
    document.body.innerHTML = `<div><img data-target /></div><div><div id="h"></div></div>`;
    $('#h').attachShadow({ mode: 'open' }).innerHTML = `<img />`;
    const loc = generateLocators($('[data-target]'), document);
    expect(loc.counts.playwright).toBe(1);
    expect(loc.playwright).toBe("page.locator('body > div:nth-of-type(1) > img')");
  });

  it('escapes tag names that are not CSS identifiers (Word o:p)', () => {
    document.body.innerHTML = `<p><o:p></o:p></p><p><o:p></o:p></p>`;
    const target = document.querySelectorAll('p')[1].firstElementChild!;
    const loc = generateLocators(target, document);
    expect(document.querySelectorAll(loc.css)).toHaveLength(1);
    expect(document.querySelector(loc.css)).toBe(target);
    // jsdom's XPath engine crashes on local-name() comparisons; the XPath side is checked in Chromium.
    expect(loc.xpath).toContain('local-name()="o:p"');
  });
});
