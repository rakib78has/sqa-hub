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
});
