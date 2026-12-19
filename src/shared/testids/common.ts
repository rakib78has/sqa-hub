/**
 * Test-ids for components shared by more than one surface
 * (popup + sidepanel module list, command palette, extension manager, recorder).
 */
export const modulesTid = {
  searchInput: 'module-search-input',
  row: (moduleId: string) => `module-row-${moduleId}`,
  toggle: (moduleId: string) => `module-toggle-${moduleId}`,
  /** "Scope: Global / Domain (host)" switch, sidepanel only. */
  scope: (moduleId: string) => `module-scope-${moduleId}`,
  preset: (presetId: string) => `preset-btn-${presetId}`
} as const;

export const commandPaletteTid = {
  modal: 'command-palette-modal',
  input: 'command-palette-input',
  closeBtn: 'command-palette-close-btn',
  item: (moduleId: string) => `cmd-item-${moduleId}`
} as const;

export const extensionsTid = {
  row: (extId: string) => `ext-row-${extId}`,
  toggle: (extName: string) => `ext-toggle-${extName}`
} as const;

export const recorderTid = {
  startBtn: 'recorder-start-btn'
} as const;
