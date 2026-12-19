import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestIdHighlighter } from '../src/content/tools/testIdHighlighter';
import { OVERLAY_HOST_ID, overlayAttr } from '../src/shared/testids';

/** Element → rect; elements not listed get a default 50x20 box at (0,0). */
const rects = new Map<Element, DOMRect>();
let overlay: ShadowRoot;
let host: HTMLElement;
let hl: TestIdHighlighter;

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return rects.get(this) ?? new DOMRect(0, 0, 50, 20);
  });
  host = document.createElement('div');
  host.id = OVERLAY_HOST_ID;
  document.documentElement.appendChild(host);
  overlay = host.attachShadow({ mode: 'open' });
  hl = new TestIdHighlighter(overlay);
});

afterEach(() => {
  hl.destroy();
  host.remove();
  rects.clear();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const badges = (kind?: 'present' | 'missing') =>
  Array.from(
    overlay.querySelectorAll<HTMLElement>(kind ? `[${overlayAttr.testIdBadge}="${kind}"]` : `[${overlayAttr.testIdBadge}]`)
  );
const labels = (kind: 'present' | 'missing') => badges(kind).map((b) => b.textContent);

describe('what gets marked', () => {
  it('marks test ids as present and interactive elements without one as missing', () => {
    document.body.innerHTML = `
      <button data-testid="save">Save</button>
      <a href="/x">Link</a>
      <input type="text" />
      <input type="hidden" name="csrf" />
      <a>no href</a>
      <div>plain</div>`;
    hl.setState(true, 'data-testid');
    expect(labels('present')).toEqual(['save']);
    expect(badges('missing')).toHaveLength(2); // the link and the text input
  });

  it('flags role widgets, inline onclick, contenteditable and summary', () => {
    document.body.innerHTML = `
      <div role="button">A</div>
      <span role="tab">B</span>
      <div role="presentation">not interactive</div>
      <div onclick="void 0">C</div>
      <div contenteditable="true">D</div>
      <div contenteditable="false">not editable</div>
      <details><summary>E</summary></details>`;
    hl.setState(true, 'data-testid');
    expect(badges('missing')).toHaveLength(5);
  });

  it('looks inside open shadow roots, but not inside SQA Hub’s own overlay', () => {
    document.body.innerHTML = `<div id="widget"></div>`;
    const root = document.getElementById('widget')!.attachShadow({ mode: 'open' });
    root.innerHTML = `<button data-testid="inner-btn">In</button><button>No id</button>`;
    overlay.appendChild(document.createElement('button')); // the hub's own UI
    hl.setState(true, 'data-testid');
    expect(labels('present')).toEqual(['inner-btn']);
    expect(badges('missing')).toHaveLength(1);
  });

  it('uses the configured attribute first and switches when it changes', () => {
    document.body.innerHTML = `<button data-qa="qa-save" data-testid="old">Save</button><button data-qa="only-qa">X</button>`;
    hl.setState(true, 'data-testid');
    expect(labels('present')).toEqual(['old']);
    expect(badges('missing')).toHaveLength(1);

    hl.setState(true, 'data-qa');
    expect(labels('present')).toEqual(['qa-save', 'only-qa']);
    expect(badges('missing')).toHaveLength(0);
  });

  it('skips elements with no box (display:none)', () => {
    document.body.innerHTML = `<button id="b">Hidden</button>`;
    rects.set(document.getElementById('b')!, new DOMRect(0, 0, 0, 0));
    hl.setState(true, 'data-testid');
    expect(badges('missing')[0].style.display).toBe('none');
  });
});

describe('boxes follow the page', () => {
  it('repositions boxes when the page scrolls', async () => {
    document.body.innerHTML = `<button data-testid="go">Go</button>`;
    const btn = document.querySelector('button')!;
    rects.set(btn, new DOMRect(10, 300, 80, 30));
    hl.setState(true, 'data-testid');
    const box = badges('present')[0];
    expect(box.style.top).toBe('300px');

    rects.set(btn, new DOMRect(10, 100, 80, 30)); // scrolled by 200px
    window.dispatchEvent(new Event('scroll'));
    await vi.waitFor(() => expect(box.style.top).toBe('100px'));
    expect(badges('present')[0]).toBe(box); // same node, moved rather than rebuilt
  });

  it('repositions on a scroll inside a shadow root (not composed, never reaches window)', async () => {
    document.body.innerHTML = `<div id="w"></div>`;
    const root = document.getElementById('w')!.attachShadow({ mode: 'open' });
    root.innerHTML = `<div id="scroller"><button data-testid="in">In</button></div>`;
    const btn = root.querySelector('button')!;
    rects.set(btn, new DOMRect(0, 200, 40, 20));
    hl.setState(true, 'data-testid');

    rects.set(btn, new DOMRect(0, 50, 40, 20));
    root.getElementById('scroller')!.dispatchEvent(new Event('scroll'));
    await vi.waitFor(() => expect(badges('present')[0].style.top).toBe('50px'));
  });

  it('marks elements a SPA adds later and drops removed ones', async () => {
    document.body.innerHTML = `<button data-testid="a">A</button>`;
    hl.setState(true, 'data-testid');
    expect(badges()).toHaveLength(1);

    const added = document.createElement('div');
    added.setAttribute('role', 'button');
    document.body.appendChild(added);
    await vi.waitFor(() => expect(badges('missing')).toHaveLength(1));

    document.querySelector('[data-testid="a"]')!.remove();
    await vi.waitFor(() => expect(badges('present')).toHaveLength(0));
  });

  it('turns missing into present when a test id attribute is added', async () => {
    document.body.innerHTML = `<button>Pay</button>`;
    hl.setState(true, 'data-testid');
    expect(badges('missing')).toHaveLength(1);

    document.querySelector('button')!.setAttribute('data-testid', 'pay');
    await vi.waitFor(() => expect(labels('present')).toEqual(['pay']));
    expect(badges('missing')).toHaveLength(0);
  });

  it('watches shadow roots created after the first scan', async () => {
    document.body.innerHTML = `<div id="late"></div>`;
    hl.setState(true, 'data-testid');
    const root = document.getElementById('late')!.attachShadow({ mode: 'open' });
    // attachShadow itself is not a DOM mutation: a later light-DOM change triggers the rescan.
    document.body.appendChild(document.createElement('span'));
    await vi.waitFor(() => expect(badges()).toHaveLength(0));
    root.innerHTML = `<button>Inside</button>`;
    await vi.waitFor(() => expect(badges('missing')).toHaveLength(1));
  });

  it('stops listening and removes its layer when turned off', async () => {
    document.body.innerHTML = `<button>X</button>`;
    hl.setState(true, 'data-testid');
    expect(overlay.querySelector(`[${overlayAttr.testIdLayer}]`)).not.toBeNull();

    hl.setState(false, 'data-testid');
    expect(overlay.querySelector(`[${overlayAttr.testIdLayer}]`)).toBeNull();
    document.body.appendChild(document.createElement('button'));
    window.dispatchEvent(new Event('scroll'));
    await new Promise((r) => setTimeout(r, 300));
    expect(badges()).toHaveLength(0);
  });
});

describe('animation loop cost', () => {
  /** A running transform animation on `target`, shaped like what getAnimations() returns. */
  const spin = (target: Element) =>
    ({
      playState: 'running',
      effect: { target, getKeyframes: () => [{ offset: 0, transform: 'rotate(0deg)' }] }
    }) as unknown as Animation;

  async function framesChecked(withMarkInsideSpinner: boolean): Promise<number> {
    document.body.innerHTML = `<div id="spinner">${withMarkInsideSpinner ? '<button>in</button>' : ''}</div><button>out</button>`;
    let calls = 0;
    // jsdom has no getAnimations(): define one on this document only.
    Object.defineProperty(document, 'getAnimations', {
      configurable: true,
      value: () => {
        calls++;
        return [spin(document.getElementById('spinner')!)];
      }
    });
    try {
      hl.setState(true, 'data-testid'); // mount checks for running animations once
      window.dispatchEvent(new Event('animationstart'));
      await new Promise((r) => setTimeout(r, 200));
      return calls;
    } finally {
      Reflect.deleteProperty(document, 'getAnimations');
    }
  }

  it('stops after one check when the spinning element holds no marked element', async () => {
    expect(await framesChecked(false)).toBeLessThanOrEqual(2);
  });

  it('keeps running while the animation moves a marked element', async () => {
    expect(await framesChecked(true)).toBeGreaterThan(5);
  });
});
