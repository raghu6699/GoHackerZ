export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "https://reporally.com");

/** RepoRally's official social profiles. Shown in the footer and used for entity linking (sameAs). */
export const SOCIAL_PROFILES: { label: string; href: string }[] = [
  { label: "X", href: "https://x.com/reporally" },
  { label: "Instagram", href: "https://www.instagram.com/reporally/" },
  { label: "Facebook", href: "https://www.facebook.com/profile.php?id=61597906883044" },
];

/** Profile URLs for sameAs. NEXT_PUBLIC_SOCIAL_LINKS (comma-separated full URLs) adds extras on top of the defaults. */
export const SOCIAL_LINKS: string[] = Array.from(
  new Set([
    ...SOCIAL_PROFILES.map((p) => p.href),
    ...(process.env.NEXT_PUBLIC_SOCIAL_LINKS || "")
      .split(",")
      .map((u) => u.trim())
      .filter((u) => /^https:\/\//.test(u)),
  ]),
);
