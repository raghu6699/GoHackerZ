import { describe, it, expect, vi, beforeEach } from "vitest";

const state: { user: any; article: any } = { user: null, article: null };
const { deleted, wipe } = vi.hoisted(() => {
  const deleted: string[] = [];
  return { deleted, wipe: (name: string) => async () => void deleted.push(name) };
});
vi.mock("@/lib/profile", () => ({ getCurrentDbUser: async () => state.user }));
vi.mock("@/lib/revalidate", () => ({ revalidateArticlePaths: () => {} }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findUnique: async () => state.article, delete: wipe("article") },
    commentLike: { deleteMany: wipe("commentLike") },
    comment: { deleteMany: wipe("comment") },
    reaction: { deleteMany: wipe("reaction") },
    bookmark: { deleteMany: wipe("bookmark") },
    reviewComment: { deleteMany: wipe("reviewComment") },
    $transaction: (ops: Promise<unknown>[]) => Promise.all(ops),
  },
}));

import { DELETE } from "@/app/api/articles/[slug]/route";

const del = async () =>
  (await DELETE(new Request("http://x/api", { method: "DELETE" }), { params: Promise.resolve({ slug: "s" }) })).status;

beforeEach(() => {
  deleted.length = 0;
  state.article = { id: "a1", authorId: "author" };
});

describe("deleting an article", () => {
  it("is refused for signed-out visitors and other writers", async () => {
    state.user = null;
    expect(await del()).toBe(401);
    state.user = { id: "someone", role: "WRITER", trustLevel: 3 };
    expect(await del()).toBe(403);
    expect(deleted).toEqual([]);
  });
  it.each([
    { id: "author", role: "WRITER" },
    { id: "someone", role: "EDITOR" },
    { id: "someone", role: "ADMIN" },
  ])("works for $id as $role, clearing what points at it first", async (user) => {
    state.user = user;
    expect(await del()).toBe(200);
    expect(deleted.indexOf("commentLike")).toBeLessThan(deleted.indexOf("comment"));
    expect(deleted.at(-1)).toBe("article");
    expect(deleted).toHaveLength(6);
  });
});
