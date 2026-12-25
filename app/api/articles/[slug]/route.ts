import { NextResponse } from "next/server";
import { topics } from "@/lib/data";
import { parseBlocks } from "@/lib/content";
import { getCurrentDbUser } from "@/lib/profile";
import { prisma } from "@/lib/prisma";
import { revalidateArticlePaths } from "@/lib/revalidate";
import { deleteArticleCompletely } from "@/lib/delete-article";
import { moderateLater } from "@/lib/moderation";

export const maxDuration = 60;

/**
 * PATCH /api/articles/[slug] — update your own article
 * (draft edits, metadata changes). Only the author can do this.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await getCurrentDbUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const existing = await prisma.article.findUnique({
    where: { slug },
    select: {
      id: true,
      authorId: true,
      status: true,
      publishedAt: true,
      topic: { select: { slug: true } },
      author: { select: { username: true } },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (existing.authorId !== user.id) {
    return NextResponse.json({ error: "Not your article." }, { status: 403 });
  }

  let body: {
    title?: string; dek?: string; content?: unknown;
    body?: string; draft?: boolean;
    topicSlug?: string;
    coverImage?: string | null; seoTitle?: string | null; seoDescription?: string | null;
    scheduledAt?: string | null; readingTime?: number;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const data: Record<string, unknown> = {};
  if (body.title !== undefined) {
    const t = body.title.trim();
    if (!t || t.length > 200) {
      return NextResponse.json({ error: "Title must be 1–200 characters." }, { status: 400 });
    }
    data.title = t;
  }
  if (body.dek !== undefined) data.dek = body.dek?.trim() || null;
  let newTopic: string | undefined;
  const topicSlug = body.topicSlug?.trim();
  if (topicSlug && topicSlug !== existing.topic?.slug) {
    const meta = topics.find((t) => t.slug === topicSlug);
    const topic =
      (await prisma.topic.findUnique({ where: { slug: topicSlug }, select: { id: true } })) ??
      (meta &&
        (await prisma.topic.create({
          data: { slug: meta.slug, name: meta.name, emoji: meta.emoji, color: meta.color, description: meta.description },
          select: { id: true },
        })));
    if (!topic) return NextResponse.json({ error: "Unknown topic." }, { status: 400 });
    data.topicId = topic.id;
    newTopic = topicSlug;
  }
  if (body.content !== undefined) data.content = body.content;
  // The editor sends the article text as `body`, the same as POST.
  if (typeof body.body === "string") {
    const text = body.body.trim();
    if (!text && body.draft === false) {
      return NextResponse.json({ error: "Body is required." }, { status: 400 });
    }
    data.content = parseBlocks(text);
  }
  if (body.coverImage !== undefined) data.coverImage = body.coverImage || null;
  if (body.seoTitle !== undefined) data.seoTitle = body.seoTitle?.trim() || null;
  if (body.seoDescription !== undefined) data.seoDescription = body.seoDescription?.trim() || null;
  if (body.scheduledAt !== undefined) {
    const sched = body.scheduledAt ? new Date(body.scheduledAt) : null;
    if (body.scheduledAt && isNaN(sched!.getTime())) {
      return NextResponse.json({ error: "Invalid schedule date." }, { status: 400 });
    }
    data.scheduledAt = sched;
    // Saving must not move a live post to the top of the feed. The date changes only
    // when a published post is scheduled for later, or a scheduled one goes out now.
    // Unpublished posts get their date when they are submitted or approved.
    if (existing.status === "PUBLISHED") {
      const now = new Date();
      if (sched && sched > now) data.publishedAt = sched;
      else if (existing.publishedAt && existing.publishedAt > now) data.publishedAt = now;
    }
  }
  if (typeof body.readingTime === "number") data.readingTime = body.readingTime;

  data.updatedAt = new Date(); // only real edits move the "Updated" date
  await prisma.article.update({ where: { id: existing.id }, data });
  moderateLater(existing.id); // an edit can turn an approved post into spam
  revalidateArticlePaths(slug, existing.topic?.slug, existing.author?.username);
  if (newTopic) revalidateArticlePaths(slug, newTopic);
  return NextResponse.json({ ok: true });
}

/** DELETE /api/articles/[slug] — authors delete their own; editors and admins delete any. */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await getCurrentDbUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const existing = await prisma.article.findUnique({
    where: { slug },
    select: {
      id: true,
      authorId: true,
      topic: { select: { slug: true } },
      author: { select: { username: true } },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const isEditor = user.role === "EDITOR" || user.role === "ADMIN";
  if (existing.authorId !== user.id && !isEditor) {
    return NextResponse.json({ error: "Not your article." }, { status: 403 });
  }

  await deleteArticleCompletely(existing.id);
  revalidateArticlePaths(slug, existing.topic?.slug, existing.author?.username);
  return NextResponse.json({ ok: true });
}
