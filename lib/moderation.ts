/**
 * The moderation agent. It reads each post from a non-staff writer and takes
 * down two kinds: posts written entirely by AI, and posts unrelated to software.
 *
 * A takedown hides the post (status REJECTED) and tells the writer why. Off-topic
 * posts are deleted for good after GRACE_DAYS unless an editor restores them.
 * Anything less certain is left for a person in the review queue.
 *
 * With a free model (see isFlagOnly) it only records its verdict, and an editor
 * decides what happens.
 */
import { createHash } from "node:crypto";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { blocksToText } from "@/lib/content";
import type { Block } from "@/lib/data";
import { deleteArticleCompletely } from "@/lib/delete-article";
import { sendEmail, articleRejectedEmail } from "@/lib/mailer";
import { judgePost, type Judgement } from "@/lib/moderation-judge";
import { isFlagOnly } from "@/lib/moderation-mode";
import { revalidateArticlePaths } from "@/lib/revalidate";

export const AI_REJECT_AT = 95;
export const GRACE_DAYS = 14;
const MAX_CHARS = 100_000;
const DAY = 86_400_000;

export type Verdict = "clear" | "ai" | "off_topic";
/** "skipped": staff writer, or a post too long to check automatically. */
export type Outcome = { verdict: Verdict | "skipped"; reason: string };

export function isModerationConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY) || isFlagOnly();
}

export function decide(j: Judgement): Verdict {
  if (j.relevance === "no") return "off_topic";
  if (j.aiLikelihood >= AI_REJECT_AT) return "ai";
  return "clear";
}

type Checkable = { title: string; dek: string | null; seoTitle: string | null; seoDescription: string | null; content: unknown };

export function postText(a: Checkable): string {
  const body = Array.isArray(a.content) ? blocksToText(a.content as Block[]) : "";
  return [a.title, a.dek, a.seoTitle, a.seoDescription, body].filter(Boolean).join("\n\n");
}

const hashOf = (text: string) => createHash("sha256").update(text).digest("hex");

/** Check one article and take it down if needed. Throws if the check could not run. */
export async function moderateArticle(articleId: string): Promise<Outcome> {
  const article = await prisma.article.findUnique({
    where: { id: articleId },
    include: { author: true, topic: true, moderation: true },
  });
  if (!article || !["SUBMITTED", "PUBLISHED"].includes(article.status)) return { verdict: "skipped", reason: "" };
  if (article.author.role === "ADMIN" || article.author.role === "EDITOR") return { verdict: "skipped", reason: "" };

  const text = postText(article);
  if (text.length > MAX_CHARS) return { verdict: "skipped", reason: "Too long to check automatically." };

  // A free model's opinion is never reused to take a post down after switching to Claude.
  const contentHash = isFlagOnly() ? `free:${hashOf(text)}` : hashOf(text);
  const known = article.moderation?.contentHash === contentHash ? article.moderation : null;
  let verdict: Verdict;
  let reason: string;
  if (known) {
    // Same words as last time: no need to ask again. An editor's restore wins.
    verdict = known.restoredAt ? "clear" : (known.verdict as Verdict);
    reason = known.reason;
    await prisma.articleModeration.update({ where: { articleId }, data: { checkedAt: new Date() } });
  } else {
    const j = await judgePost({ topic: article.topic.name, text });
    verdict = decide(j);
    reason = j.reason;
    const row = { contentHash, verdict, ...j, checkedAt: new Date(), removedAt: null, restoredAt: null };
    await prisma.articleModeration.upsert({ where: { articleId }, create: { articleId, ...row }, update: row });
  }
  if (verdict === "clear" || isFlagOnly()) return { verdict, reason };

  const feedback =
    verdict === "ai"
      ? `This post looks fully AI-generated, so we can't publish it. ${reason} Rewrite it with your own experience and submit it again.`
      : `This post isn't about building software, so it doesn't fit RepoRally. ${reason} It will be deleted in ${GRACE_DAYS} days.`;
  // Only if it has not been edited or decided on while we were reading it.
  const { count } = await prisma.article.updateMany({
    where: { id: articleId, status: article.status, content: { equals: article.content as object }, title: article.title },
    data: { status: "REJECTED", rejectionFeedback: feedback, updatedAt: new Date() },
  });
  if (count) {
    await prisma.articleModeration.update({ where: { articleId }, data: { removedAt: new Date() } });
    revalidateArticlePaths(article.slug, article.topic.slug, article.author.username);
    await sendEmail(articleRejectedEmail(article.author.email, article.title, feedback)).catch(() => {});
  }
  return { verdict, reason };
}

/** Check an article once the response has been sent. Failures wait for the daily sweep. */
export function moderateLater(articleId: string): void {
  if (!isModerationConfigured()) return;
  after(async () => {
    try {
      await moderateArticle(articleId);
    } catch (e) {
      console.error("[moderation] check failed, the daily sweep will retry:", articleId, e);
    }
  });
}

/** Check every post that is new or changed since its last check, within a time budget. */
export async function sweep(budgetMs = 15_000) {
  const stopAt = Date.now() + budgetMs;
  const rows = await prisma.article.findMany({
    where: { status: { in: ["SUBMITTED", "PUBLISHED"] }, author: { role: { notIn: ["ADMIN", "EDITOR"] } } },
    select: { id: true, updatedAt: true, moderation: { select: { checkedAt: true } } },
    orderBy: { createdAt: "desc" },
  });
  const queue = rows
    .filter((r) => !r.moderation || r.updatedAt > r.moderation.checkedAt)
    .sort((a, b) => Number(Boolean(a.moderation)) - Number(Boolean(b.moderation)));

  const result = { checked: 0, removed: 0, flagged: 0, failed: 0, remaining: 0 };
  let limited = false;
  const worker = async () => {
    while (!limited && queue.length && Date.now() < stopAt) {
      const { id } = queue.shift()!;
      try {
        const { verdict } = await moderateArticle(id);
        result.checked++;
        if (verdict === "ai" || verdict === "off_topic") result[isFlagOnly() ? "flagged" : "removed"]++;
      } catch (e) {
        result.failed++;
        console.error("[moderation] sweep check failed:", id, e);
        limited ||= String(e).includes("OpenRouter 429"); // out of free requests: stop asking
      }
    }
  };
  // Free models allow only 20 requests a minute.
  await Promise.all(Array.from({ length: isFlagOnly() ? 2 : 5 }, worker));
  result.remaining = queue.length;
  return result;
}

/** Permanently delete off-topic posts nobody restored or rewrote within the grace period. */
export async function purgeRemoved(now = Date.now()): Promise<number> {
  const rows = await prisma.articleModeration.findMany({
    where: {
      verdict: "off_topic",
      restoredAt: null,
      removedAt: { lt: new Date(now - GRACE_DAYS * DAY) },
      article: { status: "REJECTED" },
    },
    include: { article: true },
  });
  let deleted = 0;
  for (const row of rows) {
    if (hashOf(postText(row.article)) !== row.contentHash) continue; // rewritten since
    await deleteArticleCompletely(row.articleId);
    deleted++;
  }
  return deleted;
}

/** What the review page shows. Empty when the table is not there yet. */
export async function getModerationNotes() {
  try {
    const rows = await prisma.articleModeration.findMany({
      where: {
        OR: [
          { article: { status: "SUBMITTED" } },
          { article: { status: "REJECTED" }, removedAt: { not: null }, restoredAt: null },
          { article: { status: "PUBLISHED" }, verdict: { not: "clear" }, removedAt: null, restoredAt: null },
        ],
      },
      include: { article: { select: { slug: true, title: true, status: true } } },
      orderBy: { checkedAt: "desc" },
    });
    return {
      waiting: new Map(rows.filter((r) => r.article.status === "SUBMITTED").map((r) => [r.article.slug, r])),
      removed: rows.filter((r) => r.article.status === "REJECTED"),
      flagged: rows.filter((r) => r.article.status === "PUBLISHED"),
    };
  } catch (e) {
    console.error("[moderation] notes unavailable:", e);
    return { waiting: new Map(), removed: [], flagged: [] };
  }
}
