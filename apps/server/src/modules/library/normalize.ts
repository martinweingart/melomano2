/**
 * Key used to decide whether two names refer to the same entity:
 * "Pink Floyd" and " pink  floyd" match. Accents are kept ("Björk" ≠ "Bjork").
 */
export function normalizeKey(value: string): string {
  return value.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Key used for alphabetical ordering, since SQLite compares bytes:
 * accents and case are ignored so "Ángel" sorts next to "Angel", not after "Zoe".
 */
export function sortKey(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").trim().replace(/\s+/g, " ").toLowerCase();
}
