const ACCENT_MAP: Record<string, string> = {
  a: 'á',
  e: 'é',
  i: 'í',
  o: 'ó',
  u: 'ú',
  A: 'Á',
  E: 'É',
  I: 'Í',
  O: 'Ó',
  U: 'Ú'
};

export function pseudolocalizeText(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return input;

  const leading = input.slice(0, input.indexOf(trimmed));
  const trailing = input.slice(input.indexOf(trimmed) + trimmed.length);

  let transformed = '';
  for (const ch of trimmed) {
    transformed += ACCENT_MAP[ch] ?? ch;
  }

  // Expand ~40-50% length to expose layout truncation/overflow bugs
  const padLen = Math.max(3, Math.ceil(trimmed.length * 0.45));
  const expansion = '~'.repeat(padLen);
  return `${leading}[${transformed} ${expansion}]${trailing}`;
}
