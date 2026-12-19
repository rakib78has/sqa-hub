import { describe, expect, it } from 'vitest';
import { MAX_LINKS_PER_SCAN, normalizeScanUrl, pickLinksToCheck } from '../src/shared/utils/linkScan';

describe('linkScan', () => {
  it('drops the #fragment and skips links that are not http(s)', () => {
    expect(normalizeScanUrl('https://a.test/docs#intro')).toBe('https://a.test/docs');
    expect(normalizeScanUrl('HTTP://a.test/x')).toBe('http://a.test/x');
    expect(normalizeScanUrl('mailto:qa@a.test')).toBeNull();
    expect(normalizeScanUrl('tel:+8801700000000')).toBeNull();
    expect(normalizeScanUrl('javascript:void(0)')).toBeNull();
  });

  it('counts /docs#a and /docs#b as one link, keeping page order', () => {
    const { unique, toCheck } = pickLinksToCheck([
      'https://a.test/docs#a',
      'mailto:qa@a.test',
      'https://a.test/pricing',
      'https://a.test/docs#b'
    ]);
    expect(unique).toEqual(['https://a.test/docs', 'https://a.test/pricing']);
    expect(toCheck).toEqual(unique);
  });

  it('checks only the first MAX_LINKS_PER_SCAN links and reports them all', () => {
    const hrefs = Array.from({ length: MAX_LINKS_PER_SCAN + 25 }, (_, i) => `https://a.test/p/${i}`);
    const { unique, toCheck } = pickLinksToCheck(hrefs);
    expect(unique).toHaveLength(MAX_LINKS_PER_SCAN + 25);
    expect(toCheck).toHaveLength(MAX_LINKS_PER_SCAN);
    expect(toCheck[0]).toBe('https://a.test/p/0');
  });
});
