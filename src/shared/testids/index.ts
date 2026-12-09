/**
 * Single source of truth for test hooks.
 *
 * The app renders `data-testid={TID...}` and e2e page objects locate with
 * `getByTestId(TID...)`. Renaming an id here updates both sides; removing one
 * breaks `tsc` instead of a test at runtime.
 *
 * Rule: never hand-write a test-id string in a component or a page object.
 */
import { annotatorTid } from './annotator';
import { commandPaletteTid, extensionsTid, modulesTid, recorderTid } from './common';
import { devtoolsTid } from './devtools';
import { popupTid } from './popup';
import { sidepanelTid } from './sidepanel';

export const TID = {
  modules: modulesTid,
  commandPalette: commandPaletteTid,
  extensions: extensionsTid,
  recorder: recorderTid,
  popup: popupTid,
  sidepanel: sidepanelTid,
  devtools: devtoolsTid,
  annotator: annotatorTid
} as const;

export type { AnnotatorTool } from './annotator';
export type { DevToolsSubTab } from './devtools';
export type { PopupTab } from './popup';
export type { AutofillMode, PomFramework, SideTab, ToolboxTab } from './sidepanel';
export { COLORBLIND_FILTER_ID, OVERLAY_HOST_ID, overlayAttr } from './overlay';
