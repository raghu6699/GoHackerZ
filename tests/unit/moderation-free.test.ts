import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const h = vi.hoisted(() => ({ article: null as any, saved: null as any, writes: [] as string[] }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: {
      findUnique: async () => h.article,
      updateMany: async () => (h.writes.push("takedown"), { count: 1 }),
    },
    articleModeration: { upsert: async (a: any) => void (h.saved = a.create), update: async () => {} },
  },
}));
vi.mock("@/lib/mailer", () => ({ sendEmail: async () => void h.writes.push("email"), articleRejectedEmail: () => ({}) }));
vi.mock("@/lib/revalidate", () => ({ revalidateArticlePaths: () => {} }));

import { moderateArticle, isModerationConfigured } from "@/lib/moderation";
import { isFlagOnly } from "@/lib/moderation-mode";

const answer = { relevance: "no", promotional: true, aiLikelihood: 99, reason: "Advert." };
let sent: any;

beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("OPENROUTER_API_KEY", "test-key");
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    sent = JSON.parse(init.body as string);
    const content = "```json\n" + JSON.stringify(answer) + "\n```";
    return Response.json({ choices: [{ finish_reason: "stop", message: { content } }] });
  });
  h.writes.length = 0;
  h.article = {
    id: "1", slug: "s", title: "T", dek: null, seoTitle: null, seoDescription: null, content: [],
    status: "PUBLISHED", author: { role: "WRITER", email: "a@x.com" }, topic: { name: "AI", slug: "ai" }, moderation: null,
  };
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("free model", () => {
  it("flags a post without taking it down or emailing anyone", async () => {
    expect(await moderateArticle("1")).toEqual({ verdict: "off_topic", reason: "Advert." });
    expect(h.writes).toEqual([]);
    expect(h.saved.contentHash.startsWith("free:")).toBe(true);
    expect(sent.model).toBe("z-ai/glm-5.3:free");
    expect(sent.provider.data_collection).toBe("deny");
  });
  it("is used only when there is no Claude key", () => {
    expect([isFlagOnly(), isModerationConfigured()]).toEqual([true, true]);
    vi.stubEnv("ANTHROPIC_API_KEY", "x");
    expect(isFlagOnly()).toBe(false);
  });
  it("fails loudly when the free limit is used up", async () => {
    vi.stubGlobal("fetch", async () => new Response("slow down", { status: 429 }));
    await expect(moderateArticle("1")).rejects.toThrow("OpenRouter 429");
  });
});
