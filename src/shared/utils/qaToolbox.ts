export function formatJsonPretty(raw: string): { ok: boolean; output: string; error?: string } {
  try {
    const parsed = JSON.parse(raw);
    return { ok: true, output: JSON.stringify(parsed, null, 2) };
  } catch (err) {
    return {
      ok: false,
      output: raw,
      error: err instanceof Error ? err.message : 'Invalid JSON'
    };
  }
}

export function epochToReadable(epochInput: string): {
  utc: string;
  bdt: string;
  iso: string;
} | null {
  const num = Number(epochInput.trim());
  if (!epochInput.trim() || Number.isNaN(num)) return null;
  const ms = Math.abs(num) < 1e12 ? num * 1000 : num;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;

  const bdt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(d);

  return {
    iso: d.toISOString(),
    utc: d.toUTCString(),
    bdt: `${bdt} +06:00 (BDT)`
  };
}

export function encodeBase64Utf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function decodeBase64Utf8(b64: string): string {
  const bin = atob(b64.trim());
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function runRegexOnText(
  pattern: string,
  flags: string,
  text: string
): { ok: boolean; matches: string[]; error?: string } {
  if (!pattern) return { ok: true, matches: [] };
  try {
    const safeFlags = flags.includes('g') ? flags : `${flags}g`;
    const rx = new RegExp(pattern, safeFlags);
    const matches: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = rx.exec(text)) !== null) {
      matches.push(m[0]);
      if (m[0] === '') rx.lastIndex++;
      if (matches.length >= 100) break;
    }
    return { ok: true, matches };
  } catch (err) {
    return {
      ok: false,
      matches: [],
      error: err instanceof Error ? err.message : 'Invalid regex'
    };
  }
}
