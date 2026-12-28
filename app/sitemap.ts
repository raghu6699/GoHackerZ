import type { MetadataRoute } from "next";
import { getLatest, getAllTopics, getAllAuthors } from "@/lib/queries";
import { SITE_URL } from "@/lib/site";
import { getAllHackathons } from "@/lib/hackathons";

// Built on each request: the hourly cached copy went on leaving out newly
// published posts on the live site.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Degrade gracefully when the DB is unreachable (e.g. Docker image builds
  // without a database) — an empty sitemap beats a failed build.
  try {
    const [articles, topics, authors, hackathons] = await Promise.all([
      getLatest(500),
      getAllTopics(),
      getAllAuthors(),
      getAllHackathons().catch(() => []),
    ]);

    const writersWithPosts = new Set(articles.map((a) => a.authorUsername));

    return [
      { url: SITE_URL, changeFrequency: "hourly", priority: 1 },
      { url: `${SITE_URL}/read`, changeFrequency: "daily", priority: 0.9 },
      { url: `${SITE_URL}/hackathons`, changeFrequency: "daily", priority: 0.9 },
      { url: `${SITE_URL}/topics`, changeFrequency: "weekly", priority: 0.8 },
      { url: `${SITE_URL}/deep-dives`, changeFrequency: "weekly", priority: 0.8 },
      { url: `${SITE_URL}/about`, changeFrequency: "monthly", priority: 0.6 },
      { url: `${SITE_URL}/manifesto`, changeFrequency: "monthly", priority: 0.6 },
      { url: `${SITE_URL}/guidelines`, changeFrequency: "monthly", priority: 0.5 },
      { url: `${SITE_URL}/guestbook`, changeFrequency: "weekly", priority: 0.5 },
      { url: `${SITE_URL}/privacy`, changeFrequency: "monthly", priority: 0.4 },
      { url: `${SITE_URL}/terms`, changeFrequency: "monthly", priority: 0.4 },
      { url: `${SITE_URL}/contact`, changeFrequency: "monthly", priority: 0.4 },
      { url: `${SITE_URL}/advertise`, changeFrequency: "monthly", priority: 0.4 },
      ...hackathons.flatMap((h) => [
        {
          url: `${SITE_URL}/hackathons/${h.slug}`,
          changeFrequency: "daily" as const,
          priority: 0.9,
        },
        // A closed event's sign-up page has nothing to offer a searcher.
        ...(h.status === "COMPLETED" || h.status === "JUDGING"
          ? []
          : [
              {
                url: `${SITE_URL}/hackathons/${h.slug}/register`,
                changeFrequency: "weekly" as const,
                priority: 0.6,
              },
            ]),
      ]),
      ...topics.map((t) => ({
        url: `${SITE_URL}/topic/${t.slug}`,
        changeFrequency: "daily" as const,
        priority: 0.7,
      })),
      // Only writers with something published; the other profiles are empty.
      ...authors.filter((a) => writersWithPosts.has(a.username)).map((a) => ({
        url: `${SITE_URL}/writer/${a.username}`,
        changeFrequency: "daily" as const,
        priority: 0.6,
      })),
      ...articles.map((a) => ({
        url: `${SITE_URL}/article/${a.slug}`,
        lastModified: new Date(a.publishedAt),
        changeFrequency: "weekly" as const,
        priority: 0.8,
      })),
    ];
  } catch {
    return [{ url: SITE_URL, changeFrequency: "hourly", priority: 1 }];
  }
}