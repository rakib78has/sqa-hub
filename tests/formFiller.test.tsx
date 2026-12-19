import { useState } from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { fillFormsOnPage } from '../src/content/tools/formFiller';

function ReactSignupForm() {
  const [agree, setAgree] = useState(false);
  const [plan, setPlan] = useState('');
  return (
    <form>
      <input
        type="checkbox"
        aria-label="agree"
        checked={agree}
        onChange={(e) => setAgree(e.target.checked)}
      />
      <input
        type="radio"
        name="plan"
        value="basic"
        aria-label="basic"
        checked={plan === 'basic'}
        onChange={() => setPlan('basic')}
      />
      <input
        type="radio"
        name="plan"
        value="pro"
        aria-label="pro"
        checked={plan === 'pro'}
        onChange={() => setPlan('pro')}
      />
      <output data-testid="state">{`${agree}|${plan}`}</output>
    </form>
  );
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('fillFormsOnPage: checkboxes and radios', () => {
  it('updates React state for a controlled checkbox and radio group', () => {
    render(<ReactSignupForm />);

    let result = { filledCount: 0 };
    act(() => {
      result = fillFormsOnPage('valid');
    });

    expect(screen.getByTestId('state')).toHaveTextContent('true|basic');
    expect(screen.getByLabelText('basic')).toBeChecked();
    expect(screen.getByLabelText('pro')).not.toBeChecked();
    // One checkbox and one radio group.
    expect(result.filledCount).toBe(2);
  });

  it('unticks a React checkbox in edge mode', () => {
    render(<ReactSignupForm />);
    act(() => {
      fillFormsOnPage('valid');
    });
    act(() => {
      fillFormsOnPage('edge');
    });

    expect(screen.getByTestId('state')).toHaveTextContent(/^false\|/);
    expect(screen.getByLabelText('agree')).not.toBeChecked();
  });

  it('answers each radio group once, per form, skipping disabled and hidden radios', () => {
    document.body.innerHTML = `
      <form id="a">
        <input type="radio" name="size" value="s" disabled />
        <input type="radio" name="size" value="m" />
        <input type="radio" name="size" value="l" />
      </form>
      <form id="b">
        <input type="radio" name="size" value="s" style="display:none" />
        <input type="radio" name="size" value="m" />
      </form>
      <input type="radio" value="solo" />
    `;

    const { filledCount } = fillFormsOnPage('valid');

    const checked = Array.from(document.querySelectorAll<HTMLInputElement>('input:checked')).map(
      (el) => `${el.form?.id ?? '-'}:${el.value}`
    );
    expect(checked).toEqual(['a:m', 'b:m', '-:solo']);
    expect(filledCount).toBe(3);
  });

  it('clears a checked radio in edge mode', () => {
    document.body.innerHTML = `
      <form>
        <input type="radio" name="size" value="s" />
        <input type="radio" name="size" value="m" checked />
      </form>
    `;

    const { filledCount } = fillFormsOnPage('edge');

    expect(document.querySelectorAll('input:checked')).toHaveLength(0);
    expect(filledCount).toBe(1);
  });
});
