/** Page title for search results. Never cut: search engines shorten it themselves, and AI tools read it whole. */
export function metaTitle(rawTitle: string): string {
  const brand = " — RepoRally";
  const clean = (rawTitle || "").trim();
  return clean.length + brand.length <= 60 ? `${clean}${brand}` : clean;
}

/** Summary for search results, taken from the first text given that is not empty. */
export function metaDescription(...candidates: (string | null | undefined)[]): string {
  const clean = (candidates.find((c) => c?.trim()) || "").trim().replace(/\s+/g, " ");
  if (!clean) return "Honest engineering blogs and articles on RepoRally.";
  if (clean.length <= 120) return clean;
  return `${clean.slice(0, 117).replace(/\s+\S*$/, "")}…`;
}
