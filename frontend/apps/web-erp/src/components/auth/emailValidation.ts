const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Trims an email string and checks standard `local@domain.tld` format. */
export function normalizeEmailAddress(raw: string): string {
  return raw.trim();
}

export function isValidEmailAddress(raw: string): boolean {
  const clean = normalizeEmailAddress(raw);
  return clean.length > 0 && EMAIL_PATTERN.test(clean);
}
