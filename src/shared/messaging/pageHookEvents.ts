/**
 * DOM events between the main-world page hooks (src/content/pageHooks.ts) and the isolated
 * content script. Events cross the two JavaScript worlds synchronously, through the shared DOM.
 */
export const PAGE_HOOK_EVENTS = {
  /** Content script → main world, on window: "report every element with a click handler". */
  listClickTargets: 'sqa-hub:list-click-targets',
  /** Main world → content script, dispatched on each such element (composed, so it reaches window). */
  clickTarget: 'sqa-hub:click-target',
  /** Content script → main world, on window: `detail` true while the highlighter wants pageChanged. */
  setActive: 'sqa-hub:page-hooks-active',
  /** Main world → content script, on window. `detail` is a PageChangeKind. */
  pageChanged: 'sqa-hub:page-changed'
} as const;

/**
 * - listeners: a click handler was added or removed (no DOM change shows that)
 * - shadow: an open shadow root was attached (attachShadow is not a DOM mutation)
 * - animation: element.animate() or animation.play()/reverse() started a Web Animation (no event fires)
 */
export type PageChangeKind = 'listeners' | 'shadow' | 'animation';
