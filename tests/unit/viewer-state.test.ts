import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const h = vi.hoisted(() => ({ session: null as any, user: null as any, queries: [] as any[] }));
vi.mock("@/lib/supabase-browser", () => ({ createClient: () => ({ auth: { getSession: async () => ({ data: { session: h.session } }) } }) }));
vi.mock("@/lib/profile", () => ({ getCurrentDbUser: async () => h.user }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: {
      findMany: async (q: any) => {
        h.queries.push(q);
        return [{ slug: "a", reactionCount: 3, reactions: [{ id: "r" }], bookmarks: [] }];
      },
    },
  },
}));

import { loadViewerState } from "@/lib/viewer-state";
import { POST } from "@/app/api/viewer-state/route";

const ask = (slugs: unknown) =>
  POST(new Request("http://test/api/viewer-state", { method: "POST", body: JSON.stringify({ slugs }) })).then((r) => r.json());

const slugs = Array.from({ length: 48 }, (_, i) => `post-${i}`);
let sent: string[][];

beforeEach(() => {
  sent = [];
  h.queries.length = 0;
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    sent.push(JSON.parse(init.body as string).slugs);
    return Response.json({ articles: { "post-1": { count: 2, reacted: true, saved: false } } });
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("card state on a full page", () => {
  it("sends nothing for a signed-out visitor", async () => {
    h.session = null;
    const out = await Promise.all(slugs.map(loadViewerState));
    expect(sent).toEqual([]);
    expect(out.every((s) => s === null)).toBe(true);
  });
  it("sends one request for every card when signed in", async () => {
    h.session = {};
    const out = await Promise.all([...slugs, "post-1"].map(loadViewerState));
    expect(sent).toEqual([slugs]);
    expect(out[1]).toEqual({ count: 2, reacted: true, saved: false });
    expect(out[48]).toEqual(out[1]);
  });
});

describe("POST /api/viewer-state", () => {
  it("answers for many posts with one query, limited to the viewer", async () => {
    h.user = { id: "u1" };
    expect(await ask(["a", 5, "b"])).toEqual({ articles: { a: { count: 3, reacted: true, saved: false } } });
    expect(h.queries).toHaveLength(1);
    expect(h.queries[0].where).toEqual({ slug: { in: ["a", "b"] } });
    expect(h.queries[0].select.bookmarks.where).toEqual({ userId: "u1" });
  });
  it("does not touch the database when signed out or given nothing", async () => {
    h.user = null;
    expect(await ask(["a"])).toEqual({ articles: {} });
    expect(await ask("nope")).toEqual({ articles: {} });
    expect(h.queries).toHaveLength(0);
  });
});
