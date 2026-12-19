import { PAGE_HOOK_EVENTS, type PageChangeKind } from '../shared/messaging/pageHookEvents';

/**
 * Main-world hooks for the Test-ID Highlighter. The content script runs in an isolated world:
 * it cannot see the page's event listeners or expando properties, and the page's own calls to
 * attachShadow() and animate() leave no trace in the DOM. These hooks run in the page's world
 * at document_start and answer over DOM events (see PAGE_HOOK_EVENTS).
 *
 * Cost on pages where the highlighter is off: one WeakMap entry per element with a click
 * listener (collected with the element), no events. Every hook calls the native method with the
 * page's own arguments and returns its result unchanged: listeners are never wrapped.
 */

/**
 * Listener types that make an element clickable for a user or a test. Release and touch events
 * (mouseup, pointerup, touchstart…) are left out: drag and swipe libraries put them on large
 * wrappers, which would flag whole sections of the page.
 */
const CLICK_TYPES = ['click', 'dblclick', 'auxclick', 'mousedown', 'pointerdown'];
const CLICK_TYPE_SET = new Set(CLICK_TYPES);

/** `el.onclick = fn` and friends, for the same types. */
const HANDLER_PROPS = CLICK_TYPES.map((t) => `on${t}`);

/** React (root-delegated listeners) keeps each element's props under `__reactProps$<random>`. */
const REACT_CLICK_PROPS = ['onClick', 'onDoubleClick', 'onAuxClick', 'onMouseDown', 'onPointerDown'];

/** Solid delegates too, and stores handlers on the element as `$$<type>`. */
const SOLID_CLICK_KEYS = new Set(CLICK_TYPES.map((t) => `$$${t}`));

const INSTALLED = Symbol.for('sqa-hub.pageHooks');

/**
 * One registration of a listener: `type|capture` → token. A token is new on every add, so a
 * late `once`/`abort` callback cannot drop a newer registration; `cleanup` removes those callbacks.
 */
interface Token {
  cleanup?: () => void;
}
type Registrations = Map<unknown, Map<string, Token>>;

export function installPageHooks(win: Window & typeof globalThis = window): void {
  const w = win as typeof win & { [INSTALLED]?: boolean };
  if (w[INSTALLED]) return;
  w[INSTALLED] = true;

  const { Element, EventTarget, CustomEvent, ShadowRoot } = win;

  // ── Change notifications: only while the highlighter listens, coalesced per microtask ──
  let active = false;
  win.addEventListener(PAGE_HOOK_EVENTS.setActive, (ev) => {
    active = (ev as CustomEvent<unknown>).detail === true;
  });

  const pending = new Set<PageChangeKind>();
  const notify = (kind: PageChangeKind): void => {
    if (!active || pending.has(kind)) return;
    pending.add(kind);
    queueMicrotask(() => {
      pending.delete(kind);
      win.dispatchEvent(new CustomEvent(PAGE_HOOK_EVENTS.pageChanged, { detail: kind }));
    });
  };

  // ── Elements with click listeners (weakly held: a removed element is simply collected) ──
  const registrations = new WeakMap<Element, Registrations>();

  const forget = (el: Element, listener: unknown, key: string, token?: Token): void => {
    const byListener = registrations.get(el);
    const keys = byListener?.get(listener);
    const current = keys?.get(key);
    if (!byListener || !keys || !current || (token && current !== token)) return;
    current.cleanup?.();
    keys.delete(key);
    if (!keys.size) byListener.delete(listener);
    if (!byListener.size) registrations.delete(el);
    notify('listeners');
  };

  const nativeAdd = EventTarget.prototype.addEventListener;
  const nativeRemove = EventTarget.prototype.removeEventListener;

  EventTarget.prototype.addEventListener = function (
    this: EventTarget,
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions
  ): void {
    nativeAdd.call(this, type, listener, options);
    if (!listener || !CLICK_TYPE_SET.has(type) || !(this instanceof Element)) return;
    const opts = typeof options === 'object' && options !== null ? options : {};
    const capture = typeof options === 'boolean' ? options : Boolean(opts.capture);
    const signal = opts.signal;
    if (signal?.aborted) return; // the browser did not add it either

    const el = this;
    let byListener = registrations.get(el);
    if (!byListener) registrations.set(el, (byListener = new Map()));
    let keys = byListener.get(listener);
    if (!keys) byListener.set(listener, (keys = new Map()));
    const key = `${type}|${capture}`;
    if (keys.has(key)) return; // a duplicate registration is a no-op natively, options included

    const token: Token = {};
    keys.set(key, token);
    notify('listeners');

    // The browser drops these without calling removeEventListener: follow it.
    const dropped = () => forget(el, listener, key, token);
    if (opts.once || signal) {
      if (opts.once) nativeAdd.call(el, type, dropped, { capture, once: true });
      if (signal) nativeAdd.call(signal, 'abort', dropped, { once: true });
      token.cleanup = () => {
        if (opts.once) nativeRemove.call(el, type, dropped, { capture });
        if (signal) nativeRemove.call(signal, 'abort', dropped);
      };
    }
  };

  EventTarget.prototype.removeEventListener = function (
    this: EventTarget,
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions
  ): void {
    nativeRemove.call(this, type, listener, options);
    if (!listener || !CLICK_TYPE_SET.has(type) || !(this instanceof Element)) return;
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
    forget(this, listener, `${type}|${capture}`);
  };

  // el.onclick = fn sets no attribute and calls no addEventListener. HTML, SVG and MathML
  // elements each define these handlers on their own prototype.
  const handlerOwners = [win.HTMLElement, win.SVGElement, (win as { MathMLElement?: typeof Element }).MathMLElement];
  for (const owner of handlerOwners) {
    if (!owner) continue;
    for (const prop of HANDLER_PROPS) {
      const desc = Object.getOwnPropertyDescriptor(owner.prototype, prop);
      if (!desc?.set || !desc.get) continue;
      const nativeSet = desc.set;
      Object.defineProperty(owner.prototype, prop, {
        ...desc,
        set(this: Element, value: unknown) {
          nativeSet.call(this, value);
          if (typeof value === 'function') {
            let byListener = registrations.get(this);
            if (!byListener) registrations.set(this, (byListener = new Map()));
            byListener.set(prop, new Map([[prop, {} as Token]]));
            notify('listeners');
          } else {
            forget(this, prop, prop);
          }
        }
      });
    }
  }

  // ── Which tracked elements to report ──
  const ownKeys = (el: Element): string[] => Object.keys(el);
  const propOf = (el: Element, key: string): unknown => (el as unknown as Record<string, unknown>)[key];

  /** Handlers React or Solid attached through root delegation, read from the element's own props. */
  const hasFrameworkClickProp = (keys: string[], el: Element): boolean =>
    keys.some((key) => {
      if (SOLID_CLICK_KEYS.has(key)) return true;
      if (!key.startsWith('__reactProps$')) return false;
      const props = propOf(el, key) as Record<string, unknown> | null;
      return Boolean(props && REACT_CLICK_PROPS.some((p) => typeof props[p] === 'function'));
    });

  /**
   * Elements whose click listeners serve their descendants, not themselves: React roots and
   * portal containers (marked `_reactListening<random>`), and elements whose only jQuery click
   * handlers are delegated (`$(el).on('click', selector, fn)`).
   */
  const isDelegationRoot = (keys: string[], el: Element): boolean =>
    keys.some((key) => {
      if (key.startsWith('_reactListening') || key.startsWith('__reactContainer$')) return true;
      if (!/^jQuery\d+$/.test(key)) return false;
      const events = (propOf(el, key) as { events?: Record<string, Array<{ selector?: string }>> } | null)?.events;
      if (!events) return false;
      const handlers = CLICK_TYPES.flatMap((t) => events[t] ?? []);
      return handlers.length > 0 && handlers.every((h) => Boolean(h?.selector));
    });

  /** Not inside a closed shadow root (the content script cannot reach it). */
  const inOpenTree = (el: Element): boolean => {
    for (let root = el.getRootNode(); root instanceof ShadowRoot; root = root.host.getRootNode()) {
      if (root.mode !== 'open') return false;
    }
    return true;
  };

  win.addEventListener(PAGE_HOOK_EVENTS.listClickTargets, () => {
    const found: Element[] = [];
    const doc = win.document;
    const roots: ParentNode[] = [doc];
    for (let i = 0; i < roots.length; i++) {
      for (const el of Array.from(roots[i].querySelectorAll('*'))) {
        if (el.shadowRoot?.mode === 'open') roots.push(el.shadowRoot);
        if (el === doc.documentElement || el === doc.body) continue; // classic delegation roots
        const keys = ownKeys(el);
        if (!registrations.has(el) && !hasFrameworkClickProp(keys, el)) continue;
        if (isDelegationRoot(keys, el) || !inOpenTree(el)) continue;
        found.push(el);
      }
    }
    for (const el of found) {
      el.dispatchEvent(new CustomEvent(PAGE_HOOK_EVENTS.clickTarget, { composed: true }));
    }
  });

  // ── attachShadow / animations leave nothing a MutationObserver or event listener can see ──
  const nativeAttachShadow = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (this: Element, init: ShadowRootInit): ShadowRoot {
    const root = nativeAttachShadow.call(this, init);
    if (init.mode === 'open') notify('shadow');
    return root;
  };

  const nativeAnimate = Element.prototype.animate as Element['animate'] | undefined;
  if (typeof nativeAnimate === 'function') {
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element['animate']>): Animation {
      const animation = nativeAnimate.apply(this, args);
      notify('animation');
      return animation;
    };
  }

  // new Animation(effect).play(), and resuming or reversing a paused animation.
  const AnimationCtor = (win as { Animation?: typeof Animation }).Animation;
  for (const method of ['play', 'reverse'] as const) {
    const native = AnimationCtor?.prototype[method];
    if (typeof native !== 'function') continue;
    AnimationCtor!.prototype[method] = function (this: Animation): void {
      native.call(this);
      notify('animation');
    };
  }
}
