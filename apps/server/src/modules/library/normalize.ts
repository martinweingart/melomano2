/**
 * Key used to decide whether two names refer to the same entity:
 * "Pink Floyd" and " pink  floyd" match. Accents are kept ("Björk" ≠ "Bjork").
 */
export function normalizeKey(value: string): string {
  return value.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}
