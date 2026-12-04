import type { PseudoL10nConfig } from '../../shared/types/module';
import { pseudolocalizeText } from '../../shared/utils/pseudoL10n';

export class PseudoL10nController {
  private originalTexts = new Map<Text, string>();
  private textApplied = false;
  private rtlApplied = false;
  private prevDir: string | null = null;

  public apply(enabled: boolean, cfg: PseudoL10nConfig): void {
    const wantExpand = enabled && cfg.expandText;
    const wantRtl = enabled && cfg.rtl;

    if (wantExpand !== this.textApplied) {
      if (wantExpand) {
        this.enablePseudoText();
      } else {
        this.restorePseudoText();
      }
    }

    if (wantRtl !== this.rtlApplied) {
      if (wantRtl) {
        this.prevDir = document.documentElement.getAttribute('dir');
        document.documentElement.setAttribute('dir', 'rtl');
        this.rtlApplied = true;
      } else {
        if (this.prevDir === null) {
          document.documentElement.removeAttribute('dir');
        } else {
          document.documentElement.setAttribute('dir', this.prevDir);
        }
        this.rtlApplied = false;
      }
    }
  }

  private enablePseudoText(): void {
    if (!document.body) return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode()) !== null) {
      const textNode = node as Text;
      const parent = textNode.parentElement;
      if (!parent) continue;
      if (
        parent.closest('#sqa-hub-shadow-root') ||
        ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA'].includes(parent.tagName)
      ) {
        continue;
      }
      const raw = textNode.nodeValue ?? '';
      if (!raw.trim()) continue;
      if (!this.originalTexts.has(textNode)) {
        this.originalTexts.set(textNode, raw);
      }
      textNode.nodeValue = pseudolocalizeText(this.originalTexts.get(textNode)!);
    }
    this.textApplied = true;
  }

  private restorePseudoText(): void {
    for (const [textNode, orig] of this.originalTexts.entries()) {
      if (textNode.isConnected) {
        textNode.nodeValue = orig;
      }
    }
    this.originalTexts.clear();
    this.textApplied = false;
  }
}
