import { NextResponse } from "next/server";
import { getCurrentDbUser } from "@/lib/profile";
import { prisma } from "@/lib/prisma";

const MAX_SLUGS = 100;

/**
 * POST { slugs } — what the signed-in viewer has reacted to and saved, for every
 * card on a page at once. One request per page keeps a full feed from opening a
 * database connection per card.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const slugs: string[] = Array.isArray(body?.slugs)
    ? body.slugs.filter((s: unknown): s is string => typeof s === "string").slice(0, MAX_SLUGS)
    : [];

  const user = slugs.length ? await getCurrentDbUser() : null;
  if (!user) return NextResponse.json({ articles: {} });

  const rows = await prisma.article.findMany({
    where: { slug: { in: slugs } },
    select: {
      slug: true,
      reactionCount: true,
      reactions: { where: { userId: user.id }, select: { id: true } },
      bookmarks: { where: { userId: user.id }, select: { id: true } },
    },
  });

  return NextResponse.json({
    articles: Object.fromEntries(
      rows.map((a) => [
        a.slug,
        { count: Math.max(0, a.reactionCount), reacted: a.reactions.length > 0, saved: a.bookmarks.length > 0 },
      ])
    ),
  });
}
