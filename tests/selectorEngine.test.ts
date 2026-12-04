import { describe, expect, it } from 'vitest';
import { computeCssSelector, computeXPath, generateLocators } from '../src/shared/utils/selectorEngine';

describe('selectorEngine', () => {
  it('prefers data-testid for Playwright and CSS when unique', () => {
    document.body.innerHTML = `
      <form>
        <label for="email-field">Work Email</label>
        <input id="email-field" data-testid="input-work-email" placeholder="name@company.com" />
        <button data-cy="submit-btn">Save Profile</button>
      </form>
    `;

    const input = document.querySelector('#email-field')!;
    const loc = generateLocators(input, document);
    expect(loc.playwright).toBe("page.getByTestId('input-work-email')");
    expect(loc.css).toBe('[data-testid="input-work-email"]');
    expect(loc.xpath).toBe('//*[@data-testid="input-work-email"]');
    expect(loc.matchCount).toBe(1);

    const btn = document.querySelector('button')!;
    const btnLoc = generateLocators(btn, document);
    expect(btnLoc.cypress).toBe('cy.get(\'[data-cy="submit-btn"]\')');
    expect(btnLoc.playwright).toBe("page.getByRole('button', { name: 'Save Profile' })");
  });

  it('builds unique nth-of-type CSS and relative XPath fallback when no ID/test-id exists', () => {
    document.body.innerHTML = `
      <section>
        <ul>
          <li>First</li>
          <li>Second</li>
        </ul>
      </section>
    `;
    const secondLi = document.querySelectorAll('li')[1];
    const css = computeCssSelector(secondLi, document);
    const xpath = computeXPath(secondLi, document);

    expect(document.querySelectorAll(css)).toHaveLength(1);
    expect(xpath).toContain('li[2]');
  });
});
