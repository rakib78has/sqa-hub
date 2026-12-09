export type AnnotatorTool = 'rect' | 'arrow' | 'pen' | 'blur' | 'text';

export const annotatorTid = {
  tool: (tool: AnnotatorTool) => `annotator-tool-${tool}`,
  canvas: 'annotator-canvas',
  undoBtn: 'annotator-undo-btn',
  bugMarkdown: 'annotator-bug-markdown',
  aiPolishBtn: 'annotator-ai-polish-btn',
  bugTitleInput: 'annotator-bug-title-input',
  trackerSelect: 'annotator-tracker-select',
  pushTrackerBtn: 'annotator-push-tracker-btn',
  toast: 'annotator-toast'
} as const;
