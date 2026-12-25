import { NextResponse } from "next/server";
import { getCurrentDbUser } from "@/lib/profile";
import { prisma } from "@/lib/prisma";
import { sendEmail, articleApprovedEmail, articleRejectedEmail } from "@/lib/mailer";
import { pingIndexNow } from "@/lib/indexnow";
import { revalidateArticlePaths } from "@/lib/revalidate";
import { isModerationConfigured, moderateArticle } from "@/lib/moderation";
import { isFlagOnly } from "@/lib/moderation-mode";

export const maxDuration = 60;

/**
 * POST /api/review/[slug] — editor decision on a submitted article.
 * Body: { action: "approve" } | { action: "reject", feedback: string }
 *     | { action: "restore" } — bring back a post the moderation agent took down
 *     | { action: "keep" } — dismiss a flag on a post that is still live
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const editor = await getCurrentDbUser();
  if (!editor) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (editor.role !== "EDITOR" && editor.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Only editors can review articles." },
      { status: 403 }
    );
  }

  let body: { action?: string; feedback?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const article = await prisma.article.findUnique({
    where: { slug },
    select: { id: true, title: true, status: true, scheduledAt: true, publishedAt: true, author: { select: { email: true } } },
  });
  if (!article) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (body.action === "restore") {
    const moderation = await prisma.articleModeration.findUnique({ where: { articleId: article.id } });
    if (article.status !== "REJECTED" || !moderation?.removedAt) {
      return NextResponse.json({ error: "This post was not taken down by the agent." }, { status: 400 });
    }
    await prisma.$transaction([
      prisma.articleModeration.update({ where: { articleId: article.id }, data: { restoredAt: new Date() } }),
      prisma.article.update({
        where: { id: article.id },
        data: { status: "PUBLISHED", publishedAt: article.publishedAt ?? new Date(), rejectionFeedback: null, updatedAt: new Date() },
      }),
    ]);
    revalidateArticlePaths(slug);
    return NextResponse.json({ ok: true, status: "PUBLISHED" });
  }

  if (body.action === "keep") {
    if (article.status !== "PUBLISHED") {
      return NextResponse.json({ error: "This post is not live." }, { status: 400 });
    }
    await prisma.articleModeration.updateMany({ where: { articleId: article.id }, data: { restoredAt: new Date() } });
    return NextResponse.json({ ok: true, status: "PUBLISHED" });
  }

  if (article.status !== "SUBMITTED") {
    return NextResponse.json(
      { error: "Article is not awaiting review." },
      { status: 400 }
    );
  }

  if (body.action === "approve") {
    // A free model only advises, so it cannot stop an editor approving.
    if (isModerationConfigured() && !isFlagOnly()) {
      try {
        const { verdict, reason } = await moderateArticle(article.id);
        if (verdict === "ai" || verdict === "off_topic") {
          return NextResponse.json({ error: `Not approved: ${reason}` }, { status: 409 });
        }
      } catch (e) {
        console.error("[review] moderation check failed:", e);
        return NextResponse.json({ error: "The automatic check failed. Please try again." }, { status: 503 });
      }
    }
    const targetPublishedAt = article.scheduledAt ?? new Date();
    await prisma.article.update({
      where: { id: article.id },
      data: { status: "PUBLISHED", publishedAt: targetPublishedAt, rejectionFeedback: null, updatedAt: new Date() },
    });

    if (article.author?.email) {
      sendEmail(articleApprovedEmail(article.author.email, article.title, slug)).catch(() => {});
    }

    revalidateArticlePaths(slug);
    if (targetPublishedAt <= new Date()) pingIndexNow([`/article/${slug}`, "/read", "/sitemap.xml"]);

    return NextResponse.json({ ok: true, status: "PUBLISHED" });
  }

  if (body.action === "reject") {
    const feedback = (body.feedback ?? "").trim();
    if (!feedback) {
      return NextResponse.json(
        { error: "Feedback is required when rejecting." },
        { status: 400 }
      );
    }
    await prisma.$transaction([
      prisma.article.update({
        where: { id: article.id },
        data: { status: "REJECTED", rejectionFeedback: feedback, updatedAt: new Date() },
      }),
      prisma.reviewComment.create({
        data: {
          body: feedback,
          editorId: editor.id,
          articleId: article.id,
        },
      }),
    ]);

    if (article.author?.email) {
      sendEmail(articleRejectedEmail(article.author.email, article.title, feedback)).catch(() => {});
    }

    return NextResponse.json({ ok: true, status: "REJECTED" });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}