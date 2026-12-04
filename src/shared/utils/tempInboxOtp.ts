export function generateDisposableAlias(domain = 'mail.tm'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36).slice(-4);
  return `sqa.${rand}${ts}@${domain}`;
}

export function extractOtpFromMessage(messageText: string): string | null {
  if (!messageText) return null;

  // Prefer explicit OTP/code/PIN contextual matches first
  const contextual =
    /(?:otp|code|pin|verification|verify|passcode)\s*(?:is|:|-|#)?\s*([0-9]{4,8})\b/i.exec(
      messageText
    );
  if (contextual?.[1]) {
    return contextual[1];
  }

  // Fallback to standalone 4-8 digit numeric token (prefer 6-digit OTP)
  const sixDigit = /\b([0-9]{6})\b/.exec(messageText);
  if (sixDigit?.[1]) return sixDigit[1];

  const anyOtp = /\b([0-9]{4,8})\b/.exec(messageText);
  return anyOtp?.[1] ?? null;
}
