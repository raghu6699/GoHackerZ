import { beforeEach, describe, expect, it, vi } from "vitest";

const update = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: {
      findUnique: vi.fn(async () => ({
        id: "a1",
        authorId: "u1",
        topic: { slug: "ai" },
        author: { username: "writer" },
      })),
      update: (args: unknown) => update(args),
    },
    topic: {
      findUnique: vi.fn(async ({ where }: { where: { slug: string } }) => (where.slug === "rust" ? { id: "t-rust" } : null)),
    },
  },
}));
vi.mock("@/lib/profile", () => ({ getCurrentDbUser: vi.fn(async () => ({ id: "u1" })) }));
vi.mock("@/lib/revalidate", () => ({ revalidateArticlePaths: vi.fn() }));

import { PATCH } from "@/app/api/articles/[slug]/route";

const patch = (body: unknown) =>
  PATCH(new Request("http://localhost/api/articles/x", { method: "PATCH", body: JSON.stringify(body) }), {
    params: Promise.resolve({ slug: "x" }),
  });

describe("PATCH /api/articles/[slug]", () => {
  beforeEach(() => update.mockClear());

  it("saves edited text and pictures sent by the editor", async () => {
    const res = await patch({
      body: 'New paragraph.\n\n![a chart](https://example.com/c.png "Chart")',
      draft: false,
    });
    expect(res.status).toBe(200);
    expect(update.mock.calls[0][0].data.content).toEqual([
      { type: "p", text: "New paragraph." },
      { type: "img", alt: "a chart", src: "https://example.com/c.png", caption: "Chart" },
    ]);
  });

  it("saves a changed topic and ignores an unchanged one", async () => {
    await patch({ topicSlug: "rust" });
    expect(update.mock.calls[0][0].data.topicId).toBe("t-rust");
    await patch({ topicSlug: "ai" });
    expect(update.mock.calls[1][0].data).not.toHaveProperty("topicId");
  });

  it("refuses a topic that does not exist", async () => {
    const res = await patch({ topicSlug: "nonsense" });
    expect(res.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it("leaves the text alone when none is sent", async () => {
    await patch({ title: "New title" });
    expect(update.mock.calls[0][0].data).not.toHaveProperty("content");
  });

  it("refuses to publish an emptied article", async () => {
    const res = await patch({ body: "  ", draft: false });
    expect(res.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });
});
