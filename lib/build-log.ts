/**
 * Build log link validation for hackathon submissions.
 * The build log must be published on RepoRally so organizers can read it and see its upvotes.
 */
const ALLOWED_HOSTS = new Set(["reporally.com", "www.reporally.com"]);

export function normalizeBuildLogUrl(raw: unknown): { ok: true; url: string } | { ok: false; error: string } {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return { ok: false, error: "Add your build log link. Publish it on RepoRally first, then paste the link here." };
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    return { ok: false, error: "The build log link is not a valid URL. Paste the full link, starting with https://" };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") {
    return { ok: false, error: "The build log link must start with https://" };
  }
  if (!ALLOWED_HOSTS.has(u.hostname.toLowerCase())) {
    return { ok: false, error: "Your build log must be published on RepoRally. Paste the reporally.com link of your build log." };
  }
  return { ok: true, url: u.toString() };
}
