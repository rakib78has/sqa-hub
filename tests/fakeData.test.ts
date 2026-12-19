import { describe, expect, it } from 'vitest';
import { EDGE_CASE_PAYLOADS, generateFakeValueForField } from '../src/shared/utils/fakeData';

describe('fakeData generator', () => {
  it('generates valid Bangladesh mobile and email in bd mode', () => {
    const phone = generateFakeValueForField({ type: 'tel', name: 'mobile' }, 'bd', 3);
    const email = generateFakeValueForField({ type: 'email', name: 'email' }, 'bd', 3);

    expect(phone).toMatch(/^017\d{8}$/);
    expect(email).toMatch(/@shopdemo\.com\.bd$/);
  });

  it('generates negative/boundary payloads in edge mode', () => {
    const email = generateFakeValueForField({ type: 'email', name: 'email' }, 'edge');
    const qty = generateFakeValueForField({ type: 'number', name: 'qty' }, 'edge');
    const note = generateFakeValueForField({ tagName: 'TEXTAREA', name: 'note' }, 'edge');
    const name = generateFakeValueForField({ type: 'text', name: 'fullname' }, 'edge');

    expect(email).toBe(EDGE_CASE_PAYLOADS.invalidEmail);
    expect(qty).toBe(EDGE_CASE_PAYLOADS.negativeNumber);
    expect(note.length).toBeGreaterThan(260);
    expect(name).toBe(EDGE_CASE_PAYLOADS.xssProbe);
  });

  it('does not read "age" inside message, page, image or language as an age field', () => {
    const numeric = /^-?\d+$/;
    for (const mode of ['valid', 'bd', 'edge'] as const) {
      expect(generateFakeValueForField({ tagName: 'TEXTAREA', name: 'message' }, mode)).not.toMatch(numeric);
      expect(generateFakeValueForField({ type: 'text', name: 'homepage' }, mode)).not.toMatch(numeric);
      expect(generateFakeValueForField({ type: 'text', name: 'image' }, mode)).not.toMatch(numeric);
      expect(generateFakeValueForField({ type: 'text', name: 'language' }, mode)).not.toMatch(numeric);
    }
    expect(generateFakeValueForField({ tagName: 'TEXTAREA', name: 'message' }, 'edge').length).toBeGreaterThan(260);
  });

  it('still treats a whole-word age field as a number', () => {
    expect(generateFakeValueForField({ type: 'text', name: 'userAge' }, 'valid')).toMatch(/^\d+$/);
    expect(generateFakeValueForField({ type: 'text', id: 'user_age' }, 'bd')).toMatch(/^\d+$/);
    expect(generateFakeValueForField({ type: 'text', placeholder: 'Your age' }, 'edge')).toBe(
      EDGE_CASE_PAYLOADS.negativeNumber
    );
  });

  it('never puts a number in a textarea, even one named qty or price', () => {
    expect(generateFakeValueForField({ tagName: 'TEXTAREA', name: 'price_notes' }, 'valid')).not.toMatch(/^\d+$/);
    expect(generateFakeValueForField({ tagName: 'TEXTAREA', name: 'qty' }, 'edge')).not.toBe(
      EDGE_CASE_PAYLOADS.negativeNumber
    );
  });
});
