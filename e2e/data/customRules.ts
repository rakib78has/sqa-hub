import type { CustomRuleInput } from '@e2e/components/sidepanel';

export const RED_OUTLINE_RULE = {
  name: 'QA Red Outline',
  type: 'css',
  matches: '*://*/*',
  code: 'body { outline: 5px solid rgb(239, 68, 68) !important; }'
} as const satisfies CustomRuleInput;

export const RED_OUTLINE_COLOR = 'rgb(239, 68, 68)';
