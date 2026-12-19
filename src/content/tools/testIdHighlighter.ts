import { OVERLAY_HOST_ID, overlayAttr } from '../../shared/testids';
import { DEFAULT_TEST_ID_ATTRIBUTE } from '../../shared/utils/testIdAttribute';
import { PAGE_HOOK_EVENTS, type PageChangeKind } from '../../shared/messaging/pageHookEvents';

/** Test id attributes always recognised, besides the configured one. */
const KNOWN_TEST_ID_ATTRIBUTES = ['data-testid', 'data-cy', 'data-test'];

const INTERACTIVE_ROLES = [
  'button',
  'link',
  'checkbox',
  'radio',
  'switch',
  'tab',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'option',
  'combobox',
  'textbox',
  'searchbox',
  'slider',
  'spinbutton',
  'treeitem'
];

/**
 * Elements a test is likely to click or type into, by markup. Elements that are clickable only
 * through JavaScript (addEventListener, el.onclick, React/Solid handlers) are reported by the
 * main-world page hooks: see requestClickTargets().
 */
export const INTERACTIVE_SELECTOR = [
  'button',
  'a[href]',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  'summary',
  '[contenteditable]:not([contenteditable="false"])',
  '[onclick]',
  ...INTERACTIVE_ROLES.map((role) => `[role~="${role}"]`)
].join(', ');

/**
 * A burst of DOM changes (SPA render, animation) triggers at most one rescan per interval. The
 * interval grows with the cost of a rescan, so a huge, busy page never spends more than about a
 * fifth of the main thread on it.
 */
const MIN_RESCAN_INTERVAL_MS = 250;
const RESCAN_COST_FACTOR = 4;

const ANIMATION_START_EVENTS = ['animationstart', 'transitionrun'];
const ANIMATION_END_EVENTS = ['animationend', 'animationcancel', 'transitionend', 'transitioncancel'];

/** Attributes that decide whether an element is marked, besides the test id attributes. */
const MATCH_ATTRIBUTES = ['role', 'href', 'type', 'contenteditable', 'onclick'];

type QueryRoot = Document | ShadowRoot;

// ─────────────────────────────────────────────────────────────────────────────
// Clickable-by-script elements (from the main-world page hooks)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Elements the page made clickable from JavaScript. The page hooks answer synchronously by
 * dispatching an event on each element; without them (tests, restricted pages) the set is empty.
 */
export function requestClickTargets(): Set<Element> {
  const found = new Set<Element>();
  const onTarget = (ev: Event) => {
    const target = ev.composedPath()[0];
    if (target instanceof Element) found.add(target);
  };
  window.addEventListener(PAGE_HOOK_EVENTS.clickTarget, onTarget, true);
  try {
    window.dispatchEvent(new CustomEvent(PAGE_HOOK_EVENTS.listClickTargets));
  } finally {
    window.removeEventListener(PAGE_HOOK_EVENTS.clickTarget, onTarget, true);
  }
  return found;
}

/** True if `el` is inside SQA Hub's own overlay (the page can add listeners to it, too). */
function inHubOverlay(el: Element): boolean {
  for (let root = el.getRootNode(); root instanceof ShadowRoot; root = root.host.getRootNode()) {
    if (root.host.id === OVERLAY_HOST_ID) return true;
  }
  return false;
}

/**
 * `node` is `ancestor` or inside it in the flat tree (what is rendered): a slotted element is
 * inside its <slot>'s shadow-root ancestors, and a shadow root's content is inside its host.
 */
export function composedContains(ancestor: Element, node: Element): boolean {
  for (let n: Element | null = node; n; ) {
    if (n === ancestor) return true;
    const slot: Element | null = n.assignedSlot;
    if (slot) {
      n = slot;
      continue;
    }
    const root: Node | null = n.parentElement ? null : n.getRootNode();
    n = n.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  }
  return false;
}

// ─────────────────────────────────────────────────────────────────────────────
// Animations
// ─────────────────────────────────────────────────────────────────────────────

/** Properties that move an element and its subtree without changing layout. */
const MOVE_PROPERTIES = new Set(['transform', 'translate', 'rotate', 'scale', 'offsetpath', 'offsetdistance', 'offsetrotate', 'perspective']);

/** Properties that change neither position nor size. */
const PAINT_PROPERTIES = new Set([
  'opacity',
  'background',
  'backgroundimage',
  'backgroundposition',
  'backgroundsize',
  'boxshadow',
  'textshadow',
  'filter',
  'backdropfilter',
  'clippath',
  'mask',
  'visibility',
  'fill',
  'stroke',
  'strokedashoffset',
  'zindex',
  'cursor'
]);

const KEYFRAME_META = new Set(['offset', 'computedOffset', 'easing', 'composite']);

export type AnimationImpact = 'none' | 'subtree' | 'layout';

/**
 * What animating these properties does to element boxes: nothing (colours, opacity), moves the
 * animated element's subtree (transforms), or may move anything on the page (layout: size,
 * margins, positions…).
 */
export function animationImpact(properties: string[]): AnimationImpact {
  let impact: AnimationImpact = 'none';
  for (const raw of properties) {
    const p = raw.replace(/-/g, '').toLowerCase();
    if (PAINT_PROPERTIES.has(p) || p.includes('color')) continue;
    if (MOVE_PROPERTIES.has(p)) impact = 'subtree';
    else return 'layout';
  }
  return impact;
}

const impactCache = new WeakMap<Animation, { impact: AnimationImpact; target: Element | null }>();

function describeAnimation(animation: Animation): { impact: AnimationImpact; target: Element | null } {
  let info = impactCache.get(animation);
  if (!info) {
    const effect = animation.effect as KeyframeEffect | null;
    const target = effect?.target ?? null;
    let properties: string[] = [];
    try {
      properties = (effect?.getKeyframes() ?? []).flatMap((k) => Object.keys(k).filter((p) => !KEYFRAME_META.has(p)));
    } catch {
      properties = ['unknown']; // treat as layout
    }
    info = { impact: target ? animationImpact(properties) : 'none', target };
    impactCache.set(animation, info);
  }
  return info;
}
type MarkKind = 'present' | 'missing';

interface Mark {
  box: HTMLDivElement;
  tag: HTMLSpanElement;
  kind: MarkKind | null;
}

const COLORS: Record<MarkKind, string> = { present: '#22c55e', missing: '#f59e0b' };

/**
 * Test-ID Highlighter: outlines elements that carry a test id (green) and interactive elements
 * that do not (amber, dashed), in the light DOM and in open shadow roots.
 *
 * Boxes follow their elements: scrolling and resizing reposition them, and DOM changes
 * (SPA routes, modals, attribute edits) rescan the page.
 */
export class TestIdHighlighter {
  private enabled = false;
  private attribute = DEFAULT_TEST_ID_ATTRIBUTE;
  private layer: HTMLDivElement | null = null;
  private readonly marks = new Map<Element, Mark>();
  private mutationObserver: MutationObserver | null = null;
  private resizeObserver: ResizeObserver | null = null;
  /** Open shadow roots of the page: their scroll events do not reach window (not composed). */
  private shadowRoots: ShadowRoot[] = [];
  private positionFrame = 0;
  private rescanTimer = 0;
  private lastRescanAt = 0;
  private rescanInterval = MIN_RESCAN_INTERVAL_MS;
  private animationFrame = 0;
  /** True while the animation loop is moving boxes (so it settles them once when it stops). */
  private animating = false;
  /** Marked elements inside each transform-animated element; reset by every rescan. */
  private readonly marksUnder = new Map<Element, Element[]>();

  constructor(private readonly overlayRoot: ShadowRoot) {}

  public setState(enabled: boolean, attribute: string): void {
    const attributeChanged = attribute !== this.attribute;
    this.attribute = attribute;
    if (enabled !== this.enabled) {
      this.enabled = enabled;
      if (enabled) this.mount();
      else this.unmount();
    } else if (enabled && attributeChanged) {
      this.rescan();
    }
  }

  public destroy(): void {
    this.enabled = false;
    this.unmount();
  }

  private mount(): void {
    this.layer = document.createElement('div');
    this.layer.setAttribute(overlayAttr.testIdLayer, 'true');
    Object.assign(this.layer.style, {
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      zIndex: '2147483644'
    });
    this.overlayRoot.appendChild(this.layer);

    window.addEventListener('scroll', this.schedulePosition, { capture: true, passive: true });
    window.addEventListener('resize', this.schedulePosition, { passive: true });
    window.addEventListener(PAGE_HOOK_EVENTS.pageChanged, this.onPageChanged);
    for (const type of ANIMATION_START_EVENTS) {
      window.addEventListener(type, this.startAnimationLoop, { capture: true, passive: true });
    }
    for (const type of ANIMATION_END_EVENTS) {
      window.addEventListener(type, this.schedulePosition, { capture: true, passive: true });
    }
    window.dispatchEvent(new CustomEvent(PAGE_HOOK_EVENTS.setActive, { detail: true }));
    this.mutationObserver = new MutationObserver(this.onMutations);
    // Layout can move without a DOM change (images, fonts loading): follow the page's size.
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.schedulePosition);
      this.resizeObserver.observe(document.documentElement);
      if (document.body) this.resizeObserver.observe(document.body);
    }
    this.rescan();
  }

  private unmount(): void {
    window.removeEventListener('scroll', this.schedulePosition, true);
    window.removeEventListener('resize', this.schedulePosition);
    window.removeEventListener(PAGE_HOOK_EVENTS.pageChanged, this.onPageChanged);
    if (this.layer) window.dispatchEvent(new CustomEvent(PAGE_HOOK_EVENTS.setActive, { detail: false }));
    for (const type of ANIMATION_START_EVENTS) window.removeEventListener(type, this.startAnimationLoop, true);
    for (const type of ANIMATION_END_EVENTS) window.removeEventListener(type, this.schedulePosition, true);
    this.mutationObserver?.disconnect();
    this.mutationObserver = null;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.bindShadowRoots([]);
    cancelAnimationFrame(this.positionFrame);
    cancelAnimationFrame(this.animationFrame);
    clearTimeout(this.rescanTimer);
    this.positionFrame = 0;
    this.animationFrame = 0;
    this.animating = false;
    this.rescanTimer = 0;
    this.marks.clear();
    this.marksUnder.clear();
    this.layer?.remove();
    this.layer = null;
  }

  private schedulePosition = (): void => {
    if (!this.layer || this.positionFrame) return;
    this.positionFrame = requestAnimationFrame(() => {
      this.positionFrame = 0;
      this.position();
    });
  };

  /** Signals from the main-world page hooks: changes no DOM mutation or event reveals. */
  private onPageChanged = (ev: Event): void => {
    const kind = (ev as CustomEvent<PageChangeKind>).detail;
    if (kind === 'animation') this.startAnimationLoop();
    else this.scheduleRescan();
  };

  /**
   * While CSS or Web Animations run, repositions every frame the boxes they can move. Stops by
   * itself when no running animation can move a box: an opacity pulse, or a spinning icon with
   * no marked element inside it, costs one check and then nothing.
   */
  private startAnimationLoop = (): void => {
    if (!this.layer || this.animationFrame) return;
    this.animationFrame = requestAnimationFrame(this.animationTick);
  };

  private animationTick = (): void => {
    this.animationFrame = 0;
    const roots: QueryRoot[] = [document, ...this.shadowRoots];
    const running = new Set<Animation>();
    for (const root of roots) {
      for (const a of root.getAnimations?.() ?? []) if (a.playState === 'running') running.add(a);
    }

    let layout = false;
    const moved = new Set<Element>();
    for (const a of running) {
      const { impact, target } = describeAnimation(a);
      if (impact === 'layout') {
        layout = true;
        break;
      }
      if (impact === 'subtree' && target) for (const el of this.marksInside(target)) moved.add(el);
    }
    if (!layout && !moved.size) {
      if (this.animating) this.position(); // settle on the final state once, then stop
      this.animating = false;
      return;
    }
    this.animating = true;
    this.position(layout ? undefined : moved);
    this.animationFrame = requestAnimationFrame(this.animationTick);
  };

  /** Marked elements a transform on `target` moves, cached until the next rescan. */
  private marksInside(target: Element): Element[] {
    let inside = this.marksUnder.get(target);
    if (!inside) {
      inside = Array.from(this.marks.keys()).filter((el) => composedContains(target, el));
      this.marksUnder.set(target, inside);
    }
    return inside;
  }

  /**
   * Added or removed nodes and changes to matching attributes need a rescan. Anything else
   * (style, class) can only move or show/hide elements already tracked, so repositioning is enough.
   */
  private onMutations = (records: MutationRecord[]): void => {
    const matchAttrs = new Set([this.attribute, ...KNOWN_TEST_ID_ATTRIBUTES, ...MATCH_ATTRIBUTES]);
    const needsRescan = records.some(
      (r) => r.type === 'childList' || (r.attributeName !== null && matchAttrs.has(r.attributeName))
    );
    if (needsRescan) {
      this.scheduleRescan();
    } else {
      this.schedulePosition();
      // A class or style change can start a CSS animation or resume a paused one.
      this.startAnimationLoop();
    }
  };

  private scheduleRescan(): void {
    if (!this.layer || this.rescanTimer) return;
    const wait = Math.max(0, this.lastRescanAt + this.rescanInterval - Date.now());
    this.rescanTimer = window.setTimeout(() => {
      this.rescanTimer = 0;
      this.rescan();
    }, wait);
  }

  /** Document plus every open shadow root, except SQA Hub's own overlay. */
  private collectRoots(): QueryRoot[] {
    const roots: QueryRoot[] = [document];
    for (let i = 0; i < roots.length; i++) {
      for (const el of Array.from(roots[i].querySelectorAll('*'))) {
        if (el.shadowRoot && el.id !== OVERLAY_HOST_ID) roots.push(el.shadowRoot);
      }
    }
    return roots;
  }

  private bindShadowRoots(roots: ShadowRoot[]): void {
    // scroll and animation events are not composed: inside a shadow root they never reach window.
    for (const root of this.shadowRoots) {
      root.removeEventListener('scroll', this.schedulePosition, true);
      for (const type of ANIMATION_START_EVENTS) root.removeEventListener(type, this.startAnimationLoop, true);
      for (const type of ANIMATION_END_EVENTS) root.removeEventListener(type, this.schedulePosition, true);
    }
    this.shadowRoots = roots;
    for (const root of roots) {
      root.addEventListener('scroll', this.schedulePosition, { capture: true, passive: true });
      for (const type of ANIMATION_START_EVENTS) {
        root.addEventListener(type, this.startAnimationLoop, { capture: true, passive: true });
      }
      for (const type of ANIMATION_END_EVENTS) {
        root.addEventListener(type, this.schedulePosition, { capture: true, passive: true });
      }
    }
  }

  /** Finds the elements to mark, then adds, updates or removes their boxes. */
  private rescan(): void {
    if (!this.layer) return;
    const startedAt = performance.now();
    this.lastRescanAt = Date.now();

    const roots = this.collectRoots();
    const shadowRoots = roots.filter((r): r is ShadowRoot => r !== document);
    this.bindShadowRoots(shadowRoots);
    if (this.mutationObserver) {
      this.mutationObserver.disconnect();
      for (const root of roots) {
        this.mutationObserver.observe(root, { childList: true, subtree: true, attributes: true });
      }
    }

    // The configured attribute first, so its value is the label shown.
    const attrs = Array.from(new Set([this.attribute, ...KNOWN_TEST_ID_ATTRIBUTES]));
    const testIdSelector = attrs.map((a) => `[${a}]`).join(', ');
    const found = new Map<Element, { kind: MarkKind; label: string }>();
    for (const root of roots) {
      for (const el of Array.from(root.querySelectorAll(testIdSelector))) {
        const value = attrs.map((a) => el.getAttribute(a)).find(Boolean);
        found.set(el, { kind: 'present', label: value ?? '(empty test-id)' });
      }
      for (const el of Array.from(root.querySelectorAll(INTERACTIVE_SELECTOR))) {
        if (!found.has(el)) found.set(el, { kind: 'missing', label: 'missing test-id' });
      }
    }
    for (const el of requestClickTargets()) {
      if (!found.has(el) && !inHubOverlay(el)) found.set(el, { kind: 'missing', label: 'missing test-id' });
    }

    for (const [el, mark] of this.marks) {
      if (!found.has(el)) {
        mark.box.remove();
        this.marks.delete(el);
      }
    }
    for (const [el, info] of found) {
      let mark = this.marks.get(el);
      if (!mark) {
        mark = this.createMark();
        this.marks.set(el, mark);
        this.layer.appendChild(mark.box);
      }
      this.applyKind(mark, info.kind, info.label);
    }

    this.marksUnder.clear();
    this.position();
    this.rescanInterval = Math.max(MIN_RESCAN_INTERVAL_MS, (performance.now() - startedAt) * RESCAN_COST_FACTOR);
    // Animations already running (a carousel when the highlighter is turned on) fire no start event.
    this.startAnimationLoop();
  }

  private createMark(): Mark {
    const box = document.createElement('div');
    Object.assign(box.style, {
      position: 'fixed',
      borderRadius: '3px',
      boxSizing: 'border-box',
      display: 'none'
    });
    const tag = document.createElement('span');
    Object.assign(tag.style, {
      position: 'absolute',
      top: '-16px',
      left: '0',
      color: '#0f172a',
      fontSize: '10px',
      fontWeight: '700',
      fontFamily: 'monospace',
      padding: '1px 4px',
      borderRadius: '2px',
      whiteSpace: 'nowrap'
    });
    box.appendChild(tag);
    return { box, tag, kind: null };
  }

  private applyKind(mark: Mark, kind: MarkKind, label: string): void {
    if (mark.kind !== kind) {
      mark.kind = kind;
      mark.box.setAttribute(overlayAttr.testIdBadge, kind);
      mark.box.style.border = `1.5px ${kind === 'present' ? 'solid' : 'dashed'} ${COLORS[kind]}`;
      mark.tag.style.backgroundColor = COLORS[kind];
    }
    if (mark.tag.textContent !== label) mark.tag.textContent = label;
  }

  /**
   * Moves boxes onto their elements (all, or only `subset`). Reads all rects first, then writes,
   * to avoid layout thrashing.
   */
  private position(subset?: Iterable<Element>): void {
    const entries: Array<[Element, Mark]> = [];
    if (subset) {
      for (const el of subset) {
        const mark = this.marks.get(el);
        if (mark) entries.push([el, mark]);
      }
    } else {
      entries.push(...this.marks);
    }
    const rects = entries.map(([el]) => (el.isConnected ? el.getBoundingClientRect() : null));
    entries.forEach(([, mark], i) => {
      const r = rects[i];
      // Hidden elements (display:none, removed) have no box. Off-screen boxes cost nothing to keep.
      if (!r || r.width === 0 || r.height === 0) {
        mark.box.style.display = 'none';
        return;
      }
      Object.assign(mark.box.style, {
        display: 'block',
        left: `${r.left}px`,
        top: `${r.top}px`,
        width: `${r.width}px`,
        height: `${r.height}px`
      });
    });
  }
}
