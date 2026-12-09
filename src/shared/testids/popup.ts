export type PopupTab = 'modules' | 'extensions';

export const popupTid = {
  tab: (tab: PopupTab) => `popup-tab-${tab}`,
  activeModulesBadge: 'active-modules-badge',
  captureBtn: 'popup-capture-btn',
  copyBugMdBtn: 'popup-copy-bug-md-btn'
} as const;
