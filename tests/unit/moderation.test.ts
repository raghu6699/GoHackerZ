import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  article: null as any,
  row: null as any,
  user: null as any,
  judge: vi.fn(),
  emails: [] as any[],
  deleted: [] as string[],
}));

vi.mock("@/lib/moderation-judge", () => ({ judgePost: h.judge }));
vi.mock("@/lib/revalidate", () => ({ revalidateArticlePaths: () => {} }));
vi.mock("@/lib/indexnow", () => ({ pingIndexNow: () => {} }));
vi.mock("@/lib/profile", () => ({ getCurrentDbUser: async () => h.user }));
vi.mock("@/lib/delete-article", () => ({ deleteArticleCompletely: async (id: string) => void h.deleted.push(id) }));
vi.mock("@/lib/mailer", async () => ({
  ...(await vi.importActual<typeof import("@/lib/mailer")>("@/lib/mailer")),
  sendEmail: async (m: any) => (h.emails.push(m), { delivered: true }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: (ops: Promise<unknown>[]) => Promise.all(ops),
    article: {
      findUnique: async () => h.article && { ...h.article, moderation: h.row },
      update: async ({ data }: any) => Object.assign(h.article, data),
      updateMany: async ({ where, data }: any) => {
        if (h.article.status !== where.status) return { count: 0 };
        Object.assign(h.article, data);
        return { count: 1 };
      },
    },
    articleModeration: {
      findUnique: async () => h.row,
      upsert: async ({ create }: any) => (h.row = { ...create }),
      update: async ({ data }: any) => Object.assign(h.row, data),
      findMany: async () => (h.row ? [{ ...h.row, article: h.article }] : []),
    },
  },
}));

import { decide, moderateArticle, purgeRemoved } from "@/lib/moderation";
import { POST as review } from "@/app/api/review/[slug]/route";
import { GET as cron } from "@/app/api/cron/moderate/route";
import { POST as scan } from "@/app/api/review/scan/route";
import { articleRejectedEmail } from "@/lib/mailer";

const good = { relevance: "yes", promotional: false, aiLikelihood: 30, reason: "Real build notes." };
const ai = { ...good, aiLikelihood: 99, reason: "Generic throughout." };
const spam = { relevance: "no", promotional: true, aiLikelihood: 60, reason: "It advertises a divorce lawyer." };
const act = (action: string) =>
  review(new Request("http://x", { method: "POST", body: JSON.stringify({ action }) }), { params: Promise.resolve({ slug: "s" }) });

beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test");
  h.article = {
    id: "a1", slug: "s", status: "SUBMITTED", title: "T", dek: null, seoTitle: null, seoDescription: null,
    content: [{ type: "p", text: "hello" }], scheduledAt: null, publishedAt: null,
    author: { role: "WRITER", email: "w@x.com", username: "w" }, topic: { name: "Culture", slug: "culture" },
  };
  h.row = null;
  h.user = { id: "e", role: "ADMIN" };
  h.judge.mockReset().mockResolvedValue(good);
  h.emails.length = 0;
  h.deleted.length = 0;
});

describe("the decision", () => {
  it("only acts on clear cases", () => {
    expect(decide(good as any)).toBe("clear");
    expect(decide({ ...good, aiLikelihood: 94 } as any)).toBe("clear");
    expect(decide({ ...good, relevance: "unsure", promotional: true } as any)).toBe("clear");
    expect(decide(ai as any)).toBe("ai");
    expect(decide(spam as any)).toBe("off_topic");
  });
});

describe("moderating an article", () => {
  it("leaves a good post waiting and does not ask twice about the same text", async () => {
    await moderateArticle("a1");
    await moderateArticle("a1");
    expect(h.article.status).toBe("SUBMITTED");
    expect(h.judge).toHaveBeenCalledTimes(1);
  });
  it("takes down a live off-topic post, tells the writer, and re-checks edits", async () => {
    h.article.status = "PUBLISHED";
    await moderateArticle("a1");
    h.article.content = [{ type: "p", text: "call our law firm" }];
    h.judge.mockResolvedValue(spam);
    await moderateArticle("a1");
    expect(h.article.status).toBe("REJECTED");
    expect(h.article.rejectionFeedback).toContain("deleted in 14 days");
    expect(h.emails).toHaveLength(1);
  });
  it("skips staff posts", async () => {
    h.article.author.role = "ADMIN";
    expect((await moderateArticle("a1")).verdict).toBe("skipped");
    expect(h.judge).not.toHaveBeenCalled();
  });
});

describe("editor review", () => {
  it("cannot approve a fully AI-written post", async () => {
    h.judge.mockResolvedValue(ai);
    expect((await act("approve")).status).toBe(409);
    expect(h.article.status).toBe("REJECTED");
  });
  it("does not approve when the check fails", async () => {
    h.judge.mockRejectedValue(new Error("down"));
    expect((await act("approve")).status).toBe(503);
    expect(h.article.status).toBe("SUBMITTED");
  });
  it("approves a good post", async () => {
    expect((await act("approve")).status).toBe(200);
    expect(h.article.status).toBe("PUBLISHED");
  });
  it("restores a takedown, and the agent respects that", async () => {
    h.judge.mockResolvedValue(spam);
    await moderateArticle("a1");
    expect((await act("restore")).status).toBe(200);
    await moderateArticle("a1");
    expect(h.article.status).toBe("PUBLISHED");
  });
});

describe("deleting expired takedowns", () => {
  it("deletes unchanged posts but keeps ones the writer has rewritten", async () => {
    h.judge.mockResolvedValue(spam);
    await moderateArticle("a1");
    h.article.title = "Rewritten";
    expect(await purgeRemoved()).toBe(0);
    h.article.title = "T";
    expect(await purgeRemoved()).toBe(1);
    expect(h.deleted).toEqual(["a1"]);
  });
});

describe("access", () => {
  it("keeps the sweep to cron and editors", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect((await cron(new Request("http://x"))).status).toBe(401);
    h.user = { role: "WRITER" };
    expect((await scan()).status).toBe(403);
  });
});

it("escapes post text in the rejection email", () => {
  expect(articleRejectedEmail("a@b.c", "<img src=x>", "<b>hi</b>").html).not.toMatch(/<img src=x>|<b>hi/);
});
