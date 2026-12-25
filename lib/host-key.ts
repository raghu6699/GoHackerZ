import { createHmac } from "node:crypto";

/**
 * Organizer key for a hosted event. Derived from a server secret, so it is the
 * same on every request without being stored, and cannot be guessed or worked
 * out from the public reference number. No secret configured means no key:
 * organizers then sign in with their host email.
 */
export function hostKeyFor(proposalId: string): string | undefined {
  const secret = process.env.HOST_KEY_SECRET || process.env.CRON_SECRET || process.env.DATABASE_URL;
  if (!secret) return undefined;
  const code = createHmac("sha256", secret).update(`host-key:${proposalId}`).digest("hex").slice(0, 32);
  return `GH-HOST-${code.toUpperCase()}`;
}
