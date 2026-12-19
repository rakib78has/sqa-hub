import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { installPageHooks } from '../src/content/pageHooks';
import {
  animationImpact,
  composedContains,
  requestClickTargets,
  TestIdHighlighter
} from '../src/content/tools/testIdHighlighter';
import { PAGE_HOOK_EVENTS } from '../src/shared/messaging/pageHookEvents';
import { OVERLAY_HOST_ID, overlayAttr } from '../src/shared/testids';

// jsdom has one world: the hooks patch the same prototypes the "content script" uses here.
beforeAll(() => installPageHooks(window));

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector(sel) as unknown as T;
const noop = () => {};

describe('page hooks: elements with click handlers', () => {
  it('reports addEventListener click targets and forgets them when removed', () => {
    document.body.innerHTML = `<div id="a">A</div><div id="b">B</div>`;
    $('#a').addEventListener('click', noop);
    $('#b').addEventListener('keydown', noop); // not a click type
    expect(requestClickTargets()).toEqual(new Set([$('#a')]));

    $('#a').removeEventListener('click', noop);
    expect(requestClickTargets().size).toBe(0);
  });

  it('follows native registration rules: duplicates are one, capture is separate', () => {
    document.body.innerHTML = `<div id="a"></div>`;
    const el = $('#a');
    el.addEventListener('click', noop);
    el.addEventListener('click', noop); // no-op natively
    el.removeEventListener('click', noop);
    expect(requestClickTargets().has(el)).toBe(false);

    el.addEventListener('pointerdown', noop, true);
    el.addEventListener('pointerdown', noop, { capture: false });
    el.removeEventListener('pointerdown', noop); // removes the bubbling one only
    expect(requestClickTargets().has(el)).toBe(true);
    el.removeEventListener('pointerdown', noop, { capture: true });
    expect(requestClickTargets().has(el)).toBe(false);
  });

  it('reports el.onclick = fn until it is cleared', () => {
    document.body.innerHTML = `<span id="s">x</span>`;
    const el = $('#s');
    el.onclick = noop;
    expect(el.onclick).toBe(noop); // the native property still works
    expect(requestClickTargets().has(el)).toBe(true);
    el.onclick = null;
    expect(requestClickTargets().has(el)).toBe(false);
  });

  it('reports React and Solid delegated handlers from element props', () => {
    document.body.innerHTML = `<div id="r">React</div><div id="n">React, no click</div><div id="s">Solid</div>`;
    Object.assign($('#r'), { '__reactProps$abc123': { onClick: noop, children: 'React' } });
    Object.assign($('#n'), { '__reactProps$abc123': { className: 'x' } });
    Object.assign($('#s'), { $$click: noop });
    expect(requestClickTargets()).toEqual(new Set([$('#r'), $('#s')]));
  });

  it('skips html/body (delegation roots), detached nodes and closed shadow roots', () => {
    document.body.innerHTML = `<div id="open"></div><div id="closed"></div>`;
    document.body.addEventListener('click', noop);
    document.documentElement.addEventListener('click', noop);
    const detached = document.createElement('button');
    detached.addEventListener('click', noop);

    const openBtn = document.createElement('button');
    $('#open').attachShadow({ mode: 'open' }).appendChild(openBtn);
    openBtn.addEventListener('click', noop);
    const closedBtn = document.createElement('button');
    $('#closed').attachShadow({ mode: 'closed' }).appendChild(closedBtn);
    closedBtn.addEventListener('click', noop);

    expect(requestClickTargets()).toEqual(new Set([openBtn]));
    document.body.removeEventListener('click', noop);
    document.documentElement.removeEventListener('click', noop);
  });

  it('forgets { once } listeners after they fire, and { signal } listeners on abort', () => {
    document.body.innerHTML = `<button id="o">once</button><div id="s">signal</div><div id="d">dead</div>`;
    $('#o').addEventListener('click', noop, { once: true });
    const ctrl = new AbortController();
    $('#s').addEventListener('mousedown', noop, { signal: ctrl.signal });
    $('#d').addEventListener('click', noop, { signal: AbortSignal.abort() }); // never added natively
    expect(requestClickTargets()).toEqual(new Set([$('#o'), $('#s')]));

    $('#o').click();
    ctrl.abort();
    expect(requestClickTargets().size).toBe(0);
  });

  it('a stale once-callback does not drop a newer registration of the same listener', () => {
    document.body.innerHTML = `<div id="a"></div>`;
    const el = $('#a');
    el.addEventListener('click', noop, { once: true });
    el.removeEventListener('click', noop); // removed before it fired
    el.addEventListener('click', noop); // re-added for good
    el.click();
    expect(requestClickTargets().has(el)).toBe(true);
    el.removeEventListener('click', noop);
  });

  it('ignores release and touch listeners that drag and swipe libraries put on wrappers', () => {
    document.body.innerHTML = `<div id="w"></div>`;
    for (const type of ['mouseup', 'pointerup', 'touchstart', 'touchend']) $('#w').addEventListener(type, noop);
    expect(requestClickTargets().size).toBe(0);
  });

  it('reports handler properties for every click type, on SVG elements too', () => {
    document.body.innerHTML = `<div id="p"></div><svg><circle id="c" r="2"></circle></svg>`;
    $('#p').onmousedown = noop; // jsdom has no onpointerdown; Chrome does
    const circle = $<SVGCircleElement>('#c');
    circle.onclick = noop;
    expect(requestClickTargets()).toEqual(new Set([$('#p'), circle]));
    $('#p').onmousedown = null;
    circle.onclick = null;
  });

  it('skips delegation roots: React roots and portal containers, jQuery delegated-only elements', () => {
    document.body.innerHTML = `
      <div id="root"></div><div id="portal"></div><div id="legacy"></div>
      <ul id="jq-delegated"></ul><button id="jq-direct">x</button>`;
    for (const id of ['root', 'portal', 'legacy', 'jq-delegated', 'jq-direct']) $('#' + id).addEventListener('click', noop);
    Object.assign($('#root'), { '_reactListening8xq2': true, '__reactContainer$8xq2': {} });
    Object.assign($('#portal'), { '_reactListening8xq2': true });
    Object.assign($('#legacy'), { '__reactContainer$abc': {} });
    Object.assign($('#jq-delegated'), { jQuery36100123: { events: { click: [{ selector: 'li' }] } } });
    Object.assign($('#jq-direct'), { jQuery36100123: { events: { click: [{ selector: undefined }] } } });
    expect(requestClickTargets()).toEqual(new Set([$('#jq-direct')]));
    for (const id of ['root', 'portal', 'legacy', 'jq-delegated', 'jq-direct']) $('#' + id).removeEventListener('click', noop);
  });

  it('answers only the request event: no handlers, empty set', () => {
    document.body.innerHTML = `<div>plain</div>`;
    expect(requestClickTargets().size).toBe(0);
  });
});

describe('page hooks: change notifications', () => {
  const setActive = (on: boolean) =>
    window.dispatchEvent(new CustomEvent(PAGE_HOOK_EVENTS.setActive, { detail: on }));
  const collect = () => {
    const kinds: string[] = [];
    const on = (ev: Event) => kinds.push((ev as CustomEvent<string>).detail);
    setActive(true);
    window.addEventListener(PAGE_HOOK_EVENTS.pageChanged, on);
    return {
      kinds,
      stop: () => {
        window.removeEventListener(PAGE_HOOK_EVENTS.pageChanged, on);
        setActive(false);
      }
    };
  };

  it('sends nothing while the highlighter is off (no cost on ordinary pages)', async () => {
    document.body.innerHTML = `<div id="a"></div>`;
    const kinds: string[] = [];
    const on = (ev: Event) => kinds.push((ev as CustomEvent<string>).detail);
    window.addEventListener(PAGE_HOOK_EVENTS.pageChanged, on);
    $('#a').addEventListener('click', noop);
    $('#a').attachShadow({ mode: 'open' });
    await Promise.resolve();
    window.removeEventListener(PAGE_HOOK_EVENTS.pageChanged, on);
    expect(kinds).toEqual([]);
    // ...but the registration is still known when the highlighter asks later.
    expect(requestClickTargets().has($('#a'))).toBe(true);
    $('#a').removeEventListener('click', noop);
  });

  it('coalesces many listener changes into one event per microtask', async () => {
    document.body.innerHTML = `<div id="a"></div>`;
    const { kinds, stop } = collect();
    for (let i = 0; i < 50; i++) $('#a').addEventListener('click', () => {});
    await Promise.resolve();
    stop();
    expect(kinds).toEqual(['listeners']);
  });

  it('announces open shadow roots only', async () => {
    document.body.innerHTML = `<div id="o"></div><div id="c"></div>`;
    const { kinds, stop } = collect();
    $('#c').attachShadow({ mode: 'closed' });
    await Promise.resolve();
    $('#o').attachShadow({ mode: 'open' });
    await Promise.resolve();
    stop();
    expect(kinds).toEqual(['shadow']);
  });
});

describe('highlighter uses the page hooks', () => {
  function mount() {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 50, 20));
    const host = document.createElement('div');
    host.id = OVERLAY_HOST_ID;
    document.documentElement.appendChild(host);
    const overlay = host.attachShadow({ mode: 'open' });
    const hl = new TestIdHighlighter(overlay);
    const missing = () => overlay.querySelectorAll(`[${overlayAttr.testIdBadge}="missing"]`).length;
    return { hl, host, overlay, missing };
  }

  it('flags a div that is clickable only through addEventListener, even when added later', async () => {
    document.body.innerHTML = `<div id="card">Card</div><div id="late">Late</div>`;
    $('#card').addEventListener('click', noop);
    const { hl, host, missing } = mount();
    try {
      hl.setState(true, 'data-testid');
      expect(missing()).toBe(1);

      $('#late').addEventListener('mousedown', noop); // no DOM change: only the hook can tell
      await vi.waitFor(() => expect(missing()).toBe(2));
    } finally {
      hl.destroy();
      host.remove();
      $('#card').removeEventListener('click', noop);
      $('#late').removeEventListener('mousedown', noop);
    }
  });

  it('picks up a shadow root attached after the scan, with no other DOM change', async () => {
    document.body.innerHTML = `<div id="w"></div>`;
    const { hl, host, missing } = mount();
    try {
      hl.setState(true, 'data-testid');
      expect(missing()).toBe(0);
      const root = $('#w').attachShadow({ mode: 'open' });
      root.innerHTML = `<button>Inside</button>`;
      await vi.waitFor(() => expect(missing()).toBe(1));
    } finally {
      hl.destroy();
      host.remove();
    }
  });

  it('ignores listeners on SQA Hub’s own overlay', () => {
    const { hl, host, overlay, missing } = mount();
    try {
      const hubButton = document.createElement('span');
      overlay.appendChild(hubButton);
      hubButton.addEventListener('click', noop);
      hl.setState(true, 'data-testid');
      expect(missing()).toBe(0);
    } finally {
      hl.destroy();
      host.remove();
    }
  });
});

describe('flat-tree containment (which boxes a transform moves)', () => {
  it('follows slotted elements to their slot, and shadow content to its host', () => {
    document.body.innerHTML = `<div id="host"><button id="slotted">x</button></div>`;
    const root = $('#host').attachShadow({ mode: 'open' });
    root.innerHTML = `<div id="panel"><slot></slot></div><div id="other"></div><span id="inner"></span>`;
    const panel = root.getElementById('panel')!;
    expect(composedContains(panel, $('#slotted'))).toBe(true); // rendered inside the panel
    expect(composedContains(root.getElementById('other')!, $('#slotted'))).toBe(false);
    expect(composedContains($('#host'), root.getElementById('inner')!)).toBe(true);
    expect(composedContains(panel, $('#host'))).toBe(false);
  });
});

describe('animation impact', () => {
  it.each([
    [['opacity'], 'none'],
    [['color', 'backgroundColor', 'border-top-color', 'boxShadow'], 'none'],
    [['transform'], 'subtree'],
    [['opacity', 'translate'], 'subtree'],
    [['height'], 'layout'],
    [['transform', 'margin-left'], 'layout'],
    [['unknown'], 'layout'],
    [[], 'none']
  ] as const)('%j → %s', (props, expected) => {
    expect(animationImpact([...props])).toBe(expected);
  });
});
