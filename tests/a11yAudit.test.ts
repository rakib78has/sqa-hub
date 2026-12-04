import { describe, expect, it } from 'vitest';
import { contrastRatio, parseCssColor, runDomA11yAudit } from '../src/shared/utils/a11yAudit';

describe('a11yAudit', () => {
  it('computes WCAG contrast ratios accurately', () => {
    const black = parseCssColor('#000000')!;
    const white = parseCssColor('rgb(255, 255, 255)')!;
    const muted = parseCssColor('#999999')!;

    expect(contrastRatio(black, white)).toBe(21);
    expect(contrastRatio(muted, white)).toBeLessThan(4.5);
  });

  it('flags missing lang, missing alt, unlabeled inputs, and heading skips', () => {
    document.documentElement.removeAttribute('lang');
    document.body.innerHTML = `
      <h1>Title</h1>
      <h3>Skipped heading</h3>
      <img src="/broken.png" />
      <input type="text" placeholder="No label" />
    `;

    const issues = runDomA11yAudit(document, window);
    const kinds = issues.map((i) => i.kind);
    expect(kinds).toContain('missing-lang');
    expect(kinds).toContain('missing-alt');
    expect(kinds).toContain('unlabeled-input');
    expect(kinds).toContain('heading-skip');
  });
});
