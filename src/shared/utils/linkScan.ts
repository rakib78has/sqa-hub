/** Most links one broken-link scan requests. The report says how many it left out. */
export const MAX_LINKS_PER_SCAN = 100;

/**
 * The URL a link check requests, or null for links it skips (mailto:, tel:, javascript:, …).
 * The #fragment is dropped: the server never sees it, so /docs#a and /docs#b are one check.
 */
export function normalizeScanUrl(href: string): string | null {
  if (!/^https?:\/\//i.test(href)) return null;
  try {
    const url = new URL(href);
    url.hash = '';
    return url.href;
  } catch {
    return null;
  }
}

/** Unique checkable links in page order, and the first `max` of them that a scan requests. */
export function pickLinksToCheck(
  hrefs: string[],
  max = MAX_LINKS_PER_SCAN
): { unique: string[]; toCheck: string[] } {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const href of hrefs) {
    const url = normalizeScanUrl(href);
    if (url && !seen.has(url)) {
      seen.add(url);
      unique.push(url);
    }
  }
  return { unique, toCheck: unique.slice(0, max) };
}
