import { forList } from "@/lib/content";
import type { Metadata } from "next";
import { ArticlesExplorer } from "@/components/ArticlesExplorer";
import { getLatest, getAllTopics, preloadCardData } from "@/lib/queries";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Deep Dives",
  alternates: { canonical: "/deep-dives" },
  description: "Long-form blogs on systems, architecture, distributed work, and engineering craft.",
  openGraph: {
    title: "Deep Dives — Long-Form Blogs on RepoRally",
    description: "Long-form blogs on systems, architecture, distributed work, and engineering craft.",
    url: `${SITE_URL}/deep-dives`,
    siteName: "RepoRally",
    images: [
      {
        url: `${SITE_URL}/api/og?title=Deep%20Dives%20%E2%80%94%20Long-Form%20Blogs&topic=Blogs&author=RepoRally`,
        width: 1200,
        height: 630,
        alt: "Deep Dives — Long-Form Blogs on RepoRally",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Deep Dives — Long-Form Blogs on RepoRally",
    description: "Long-form blogs on systems, architecture, distributed work, and engineering craft.",
    images: [`${SITE_URL}/api/og?title=Deep%20Dives%20%E2%80%94%20Long-Form%20Blogs&topic=Blogs&author=RepoRally`],
  },
};

export default async function DeepDivesPage() {
  const [allLatest, allTopics] = await Promise.all([
    getLatest(50),
    getAllTopics(),
  ]);
  const posts = allLatest.filter((article) => article.readingTime >= 5);
  const cardData = posts.length > 0 ? await preloadCardData(posts) : { authors: new Map(), topics: new Map() };

  return (
    <div className="wrap py-10 sm:py-14">
      <header className="mb-8 rounded-3xl border-2 border-ink bg-card p-6 shadow-pop-lg sm:p-10">
        <div className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-purple">Deep dives</div>
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-6xl">Long-form engineering thinking.</h1>
        <p className="mt-3 max-w-2xl text-lg text-muted">Blogs with 5+ minutes reading time that reward close reading.</p>
      </header>

      {posts.length > 0 ? (
        <ArticlesExplorer
          articles={posts.map(forList)}
          authors={Object.fromEntries(cardData.authors)}
          topics={Object.fromEntries(cardData.topics)}
          showTopicFilter={true}
          allTopicsList={allTopics}
          defaultSort="readingTime"
          searchPlaceholder="Search deep dives by title, topic, or keyword…"
          emptyMessage="No deep dives found matching your filter."
        />
      ) : (
        <div className="rounded-3xl border-2 border-ink bg-card p-8 sm:p-12 text-center shadow-pop-lg max-w-2xl mx-auto my-8">
          <div className="text-[56px] mb-4">📖</div>
          <h2 className="text-2xl font-bold tracking-tight mb-2">No Long-Form Deep Dives Yet</h2>
          <p className="text-muted text-base mb-6">
            Articles with a calculated reading time of 5+ minutes appear here automatically, keeping this section true to its long-form promise.
          </p>
          <a href="/write" className="btn btn-purple font-bold">
            Write a Deep Dive Blog ✦
          </a>
        </div>
      )}
    </div>
  );
}
