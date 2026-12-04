export function rgbStringToHex(color: string): string {
  const match = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(color.trim());
  if (!match) return color.trim();
  const toHex = (n: string) =>
    Math.min(255, Math.max(0, Number(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(match[1])}${toHex(match[2])}${toHex(match[3])}`.toUpperCase();
}
