import type { SeoAuditReport } from '../types/module';

function getMetaContent(doc: Document, selector: string): string {
  return doc.querySelector(selector)?.getAttribute('content')?.trim() || '';
}

export function auditDocumentSeo(doc: Document, pageUrl: string): SeoAuditReport {
  const title = doc.title?.trim() || '';
  const description = getMetaContent(doc, 'meta[name="description"]');
  const robots = getMetaContent(doc, 'meta[name="robots"]');
  const canonical =
    doc.querySelector('link[rel="canonical"]')?.getAttribute('href')?.trim() || '';
  const h1Count = doc.querySelectorAll('h1').length;

  const ogTitle = getMetaContent(doc, 'meta[property="og:title"]');
  const ogDescription = getMetaContent(doc, 'meta[property="og:description"]');
  const ogImage = getMetaContent(doc, 'meta[property="og:image"]');
  const twitterCard = getMetaContent(doc, 'meta[name="twitter:card"]');

  const hasNoIndex = robots.toLowerCase().includes('noindex');
  const issues: string[] = [];

  if (!title) {
    issues.push('Missing <title> tag');
  } else if (title.length < 15 || title.length > 65) {
    issues.push(`Title length (${title.length}) outside optimal 15-65 chars`);
  }
  if (!description) {
    issues.push('Missing <meta name="description">');
  }
  if (hasNoIndex) {
    issues.push('CRITICAL: Page contains robots noindex directive');
  }
  if (!canonical) {
    issues.push('Missing <link rel="canonical">');
  }
  if (h1Count !== 1) {
    issues.push(`Expected exactly 1 <h1> heading, found ${h1Count}`);
  }
  if (!ogTitle || !ogImage) {
    issues.push('Missing Open Graph tags (og:title or og:image) for social share previews');
  }

  return {
    url: pageUrl,
    title,
    titleLength: title.length,
    description,
    descriptionLength: description.length,
    robots,
    hasNoIndex,
    canonical,
    h1Count,
    ogTitle,
    ogDescription,
    ogImage,
    twitterCard,
    issues
  };
}
