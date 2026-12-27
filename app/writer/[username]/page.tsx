import { forList } from "@/lib/content";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArticlesExplorer } from "@/components/ArticlesExplorer";
import { WriterProfileHeader } from "@/components/WriterProfileHeader";
import {
  getAuthor,
  getArticlesByAuthor,
  preloadCardData,
} from "@/lib/queries";
import { formatCount, writerLine } from "@/lib/data";
import { SITE_URL } from "@/lib/site";
import { getCurrentDbUser } from "@/lib/profile";
import { LinkBackBadge } from "@/components/LinkBackBadge";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const author = await getAuthor(username);
  if (!author) return { title: "Not found — RepoRally" };

  const writerUrl = `${SITE_URL}/writer/${author.username}`;
  const posts = await getArticlesByAuthor(author.username);
  const title = `${author.name} (${writerLine(author)}) — RepoRally`;
  const description =
    author.bio || `${posts.length} ${posts.length === 1 ? "blog" : "blogs"} by ${author.name} on RepoRally.`;

  return {
    title: { absolute: title },
    description,
    // A profile with nothing published is an empty page to a search engine.
    ...(posts.length ? {} : { robots: { index: false, follow: true } }),
    metadataBase: new URL(SITE_URL),
    alternates: { canonical: writerUrl },
    openGraph: {
      title,
      description,
      url: writerUrl,
      siteName: "RepoRally",
      type: "profile",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function WriterPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const author = await getAuthor(username);
  if (!author) notFound();

  const posts = await getArticlesByAuthor(author.username);
  const totalReactions = posts.reduce((s, a) => s + a.reactions, 0);
  const cardData = await preloadCardData(posts);
  const isSelf = (await getCurrentDbUser())?.username === author.username;

  const writerUrl = `${SITE_URL}/writer/${author.username}`;
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "ProfilePage",
      name: author.name,
      url: writerUrl,
      mainEntity: {
        "@type": "Person",
        name: author.name,
        alternateName: author.username,
        jobTitle: author.role,
        ...(author.company ? { worksFor: { "@type": "Organization", name: author.company } } : {}),
        description: author.bio,
        url: writerUrl,
        ...(author.avatarUrl ? { image: author.avatarUrl } : {}),
        knowsAbout: ["Software Engineering"],
        memberOf: { "@type": "Organization", name: "RepoRally", url: SITE_URL },
      },
    },
  ];

  return (
    <div className="wrap pt-8 pb-4">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {/* profile header with interactive follow toast */}
      <WriterProfileHeader author={author} totalReactions={totalReactions} />

      {isSelf && posts.length > 0 && (
        <LinkBackBadge kind="writer" path={`/writer/${author.username}`} title="Link to your profile" />
      )}

      <h2 className="text-[28px] font-bold mb-6">
        Blogs by {author.name.split(" ")[0]}
      </h2>
      {posts.length > 0 ? (
        <ArticlesExplorer
          articles={posts.map(forList)}
          authors={Object.fromEntries(cardData.authors)}
          topics={Object.fromEntries(cardData.topics)}
          showTopicFilter={true}
          searchPlaceholder={`Search blogs by ${author.name.split(" ")[0]}…`}
          emptyMessage={`No blogs by ${author.name.split(" ")[0]} match your filter.`}
        />
      ) : (
        <div className="card p-10 text-center text-[18px] font-semibold">
          No published blogs yet.
        </div>
      )}
    </div>
  );
}
