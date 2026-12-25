import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({ user: null as any, article: null as any, data: null as any, wheres: [] as any[], mail: [] as string[] }));
vi.mock("@/lib/profile", () => ({ getCurrentDbUser: async () => h.user }));
vi.mock("@/lib/prisma", () => ({
  isDbAvailable: () => true,
  prisma: {
    article: {
      findUnique: async () => h.article,
      findMany: async (a: any) => (h.wheres.push(a.where), []),
      update: async (a: any) => void (h.data = a.data),
    },
    user: { findFirst: async (a: any) => (h.wheres.push(a.where), null) },
  },
}));
vi.mock("@/lib/moderation", () => ({ moderateLater: () => {} }));
vi.mock("@/lib/revalidate", () => ({ revalidateArticlePaths: () => {} }));
vi.mock("@/lib/supabase-admin", () => ({
  createAdminClient: () => ({ auth: { admin: { generateLink: async () => ({ data: null, error: { message: "User not found" } }) } } }),
}));
vi.mock("@/lib/mailer", () => ({ sendEmail: async () => void h.mail.push("x"), passwordResetEmail: () => ({}) }));

import { getLatest, getAuthor } from "@/lib/queries";
import { isLive } from "@/lib/live";
import { PATCH } from "@/app/api/articles/[slug]/route";
import { POST as react } from "@/app/api/articles/[slug]/react/route";
import { POST as bookmark } from "@/app/api/articles/[slug]/bookmark/route";
import { POST as comment } from "@/app/api/articles/[slug]/comments/route";
import { POST as forgot } from "@/app/api/auth/forgot-password/route";

const day = 86_400_000;
const past = new Date(Date.now() - day);
const future = new Date(Date.now() + day);
const later = new Date(Date.now() + 2 * day);
const ctx = { params: Promise.resolve({ slug: "s" }) };
const req = (body: unknown) => new Request("http://x", { method: "POST", body: JSON.stringify(body) });

beforeEach(() => {
  h.user = { id: "u", email: "a@x.com" };
  h.data = null;
  h.wheres.length = 0;
  h.mail.length = 0;
});

describe("scheduled posts", () => {
  it("are hidden until their time", async () => {
    expect(isLive({ status: "PUBLISHED", publishedAt: future })).toBe(false);
    expect(isLive({ status: "PUBLISHED", publishedAt: past })).toBe(true);
    expect(isLive({ status: "PUBLISHED", publishedAt: null })).toBe(true);
    expect(isLive({ status: "SUBMITTED", publishedAt: past })).toBe(false);
    await getLatest();
    expect(h.wheres[0].AND[0].OR[1].publishedAt.lte.getTime()).toBeLessThanOrEqual(Date.now());
  });
});

describe("saving an edit", () => {
  const save = async (publishedAt: Date | null, scheduledAt: Date | null, status = "PUBLISHED") => {
    h.article = { id: "1", authorId: "u", status, publishedAt, topic: null, author: null };
    expect((await PATCH(req({ title: "T", scheduledAt: scheduledAt?.toISOString() ?? null }), ctx)).status).toBe(200);
    return h.data;
  };
  it("keeps a live post's date", async () => {
    expect((await save(past, null)).publishedAt).toBeUndefined();
    expect((await save(past, past)).publishedAt).toBeUndefined();
    expect((await save(past, null)).updatedAt).toBeInstanceOf(Date);
  });
  it("still lets the author reschedule or release a scheduled post", async () => {
    expect((await save(future, later)).publishedAt).toEqual(later);
    expect((await save(future, null)).publishedAt.getTime()).toBeLessThanOrEqual(Date.now());
    expect((await save(null, future, "DRAFT")).publishedAt).toBeUndefined();
  });
});

describe("hidden posts", () => {
  it.each([
    ["awaiting review", "SUBMITTED", null],
    ["scheduled", "PUBLISHED", future],
  ])("take no reactions, saves or comments when %s", async (_n, status, publishedAt) => {
    h.article = { id: "1", status, publishedAt };
    for (const post of [react, bookmark, comment]) expect((await post(req({ body: "hi" }), ctx)).status).toBe(404);
  });
});

describe("emails stay private", () => {
  it("finds writers by username only", async () => {
    await getAuthor("jane");
    expect(h.wheres[0]).toEqual({ username: "jane" });
  });
  it("answers forgot-password the same for an unknown address", async () => {
    const res = await forgot(req({ email: "nobody@x.com" }));
    expect([res.status, await res.json()]).toEqual([200, { ok: true }]);
    expect(h.mail).toEqual([]);
  });
});
