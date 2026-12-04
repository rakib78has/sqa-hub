export function switchEnvironmentUrl(currentUrl: string, targetBaseUrl: string): string | null {
  try {
    const current = new URL(currentUrl);
    const target = new URL(targetBaseUrl.trim());
    const basePrefix = target.pathname === '/' ? '' : target.pathname.replace(/\/$/, '');
    return `${target.origin}${basePrefix}${current.pathname}${current.search}${current.hash}`;
  } catch {
    return null;
  }
}
