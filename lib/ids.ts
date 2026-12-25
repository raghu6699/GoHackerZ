/**
 * Collision-safe identifiers. Records are upserted by ticket and certificate
 * number, so a repeat would silently overwrite somebody else's row.
 */

// No 0/O or 1/I: these get read aloud and typed by hand.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function randomCode(length: number): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(length));
  // 256 is a multiple of 32, so the modulo is unbiased.
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

/** Primary key for rows we create ourselves; time-based ids collide under load. */
export function newId(prefix: "part" | "team" | "sub" | "cert"): string {
  return `${prefix}-${globalThis.crypto.randomUUID()}`;
}
