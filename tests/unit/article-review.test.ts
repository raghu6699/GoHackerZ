import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect, vi, beforeEach } from "vitest";

const state: { user: any; article: any; update: any } = { user: null, article: null, update: null };
vi.mock("@/lib/profile", () => ({ getCurrentDbUser: async () => state.user }));
vi.mock("@/lib/revalidate", () => ({ revalidateArticlePaths: () => {} }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: {
      findUnique: async () => state.article,
      update: async ({ data }: any) => ((state.update = data), data),
    },
  },
}));

import { POST } from "@/app/api/articles/[slug]/submit/route";
import { ArticleBody } from "@/components/ArticleBody";

const submit = async () =>
  (await POST(new Request("http://x/api", { method: "POST" }), { params: Promise.resolve({ slug: "s" }) })).json();

beforeEach(() => {
  state.user = { id: "u1", role: "WRITER", trustLevel: 2 };
  state.article = { id: "a1", authorId: "u1", status: "DRAFT", scheduledAt: null };
  state.update = null;
});

describe("submitting a draft", () => {
  it("sends a new writer's draft to review, even when scheduled", async () => {
    expect((await submit()).status).toBe("SUBMITTED");
    state.article.scheduledAt = new Date(Date.now() + 86_400_000);
    expect((await submit()).status).toBe("SUBMITTED");
    expect(state.update.publishedAt).toBeNull();
  });
  it("publishes instantly for editors, admins and trusted writers", async () => {
    for (const who of [{ role: "EDITOR" }, { role: "ADMIN" }, { trustLevel: 3 }]) {
      state.user = { id: "u1", role: "WRITER", trustLevel: 2, ...who };
      expect((await submit()).status).toBe("PUBLISHED");
      expect(state.update.publishedAt).toBeInstanceOf(Date);
    }
  });
  it("leaves already published posts alone", async () => {
    state.article.status = "PUBLISHED";
    expect((await submit()).error).toBe("Already published.");
    expect(state.update).toBeNull();
  });
});

describe("post links", () => {
  it("are marked nofollow ugc", async () => {
    const el = await (ArticleBody as any)({ content: [{ type: "p", text: "see [site](https://x.io)" }] });
    expect(renderToStaticMarkup(createElement("div", null, el))).toContain('rel="nofollow ugc noopener noreferrer"');
  });
});
