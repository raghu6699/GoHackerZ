/**
 * Community partners who bring builders to a RepoRally hackathon through their own link.
 *
 * A partner gets an unlisted, co-branded landing page at /hackathons/<slug>/with/<key> and a
 * partner page at /partners/<key>. Registrations from that link land in the same
 * HackathonParticipant table as everyone else, tagged with `source = <key>`.
 */
export type Partner = {
  key: string;
  name: string;
  url: string;
  /** Wordmark on a transparent background. White text, so always show it on a dark surface. */
  logo: { src: string; width: number; height: number };
  tagline: string;
  about: string;
  /** Hackathon slugs this partner co-hosts. The partner link only works for these. */
  hackathons: string[];
  /** What this partner does for each co-hosted hackathon, shown on the landing page. */
  role: string;
};

export const PARTNERS: Record<string, Partner> = {
  syntax2code: {
    key: "syntax2code",
    name: "syntax2code",
    url: "https://syntax2code.com/",
    logo: { src: "/partners/syntax2code-logo.png", width: 850, height: 150 },
    tagline: "Learn · Practice · Assess",
    about:
      "syntax2code works with college students to learn, practise and assess their coding skills, and runs hackathons with colleges.",
    hackathons: ["bolo-and-build"],
    role: "syntax2code shortlists the students, and the top 100 build with us in person in Kurnool.",
  },
};

export function getPartner(key: string | null | undefined): Partner | null {
  if (!key) return null;
  return PARTNERS[key.toLowerCase()] ?? null;
}

/** The partner for a registration link, only if it actually co-hosts this hackathon. */
export function getPartnerForHackathon(key: unknown, slug: string): Partner | null {
  if (typeof key !== "string") return null;
  const p = getPartner(key);
  return p && p.hackathons.includes(slug) ? p : null;
}
