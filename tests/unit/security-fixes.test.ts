import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const h = vi.hoisted(() => ({ existing: null as any, saved: [] as any[], cover: "" }));
vi.mock("@/lib/profile", () => ({ getCurrentDbUser: async () => ({ email: "me@x.com" }) }));
vi.mock("@/lib/hackathons", () => ({ getParticipantByTicket: async () => h.existing }));
vi.mock("@/lib/participant-store", () => ({
  persistParticipant: (p: any) => void h.saved.push(["cache", p]),
  persistParticipantToDb: async (p: any) => void h.saved.push(["db", p]),
}));
vi.mock("@/lib/supabase-server", () => ({
  createClient: async () => ({ auth: { exchangeCodeForSession: async () => ({ error: null }) } }),
}));
vi.mock("@/lib/queries", () => ({
  getArticle: async () => ({ title: "T", authorUsername: "a", topicSlug: "ai", readingTime: 1, coverImage: h.cover }),
}));
vi.mock("@/app/api/og/route", () => ({ generateSatoriOGCard: () => new Response("card") }));

import { POST as sync } from "@/app/api/hackathons/[slug]/sync/route";
import { GET as callback } from "@/app/api/auth/callback/route";
import { GET as cover } from "@/app/api/og/cover/route";
import { hostKeyFor } from "@/lib/host-key";

beforeEach(() => {
  h.saved.length = 0;
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://ours.supabase.co");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("passport sync", () => {
  it("saves profile details but never a project from the browser", async () => {
    h.existing = { email: "me@x.com", submission: { id: "s", title: "On time" } };
    const participant = { ticketNumber: "GH-1", name: "Me", email: "me@x.com", themeStyle: "pink", submission: { id: "s", title: "Late change" } };
    const res = await sync(new Request("http://x", { method: "POST", body: JSON.stringify({ participant }) }), {
      params: Promise.resolve({ slug: "e" }),
    });
    expect(res.status).toBe(200);
    expect(h.saved[0][1]).toMatchObject({ themeStyle: "pink", submission: { title: "On time" } });
    expect(h.saved[1][1].submission).toBeUndefined();
  });
});

describe("organizer keys", () => {
  it("are long, stable, different per event and depend on the secret", () => {
    vi.stubEnv("HOST_KEY_SECRET", "one");
    const key = hostKeyFor("p1");
    expect(key).toMatch(/^GH-HOST-[0-9A-F]{32}$/);
    expect(hostKeyFor("p1")).toBe(key);
    expect(hostKeyFor("p2")).not.toBe(key);
    vi.stubEnv("HOST_KEY_SECRET", "two");
    expect(hostKeyFor("p1")).not.toBe(key);
  });
});

describe("cover images", () => {
  const fetched = async (query: string) => {
    const spy = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null, { status: 404 }));
    vi.stubGlobal("fetch", spy);
    expect(await (await cover(new Request(`http://x/api/og/cover${query}`))).text()).toBe("card");
    return spy.mock.calls.map((c) => c[0]);
  };
  it("are only fetched from our own storage", async () => {
    for (const bad of [
      "http://169.254.169.254/latest",
      "https://ours.supabase.co.evil.com/storage/v1/object/public/a.jpg",
      "https://ours.supabase.co@evil.com/storage/v1/object/public/a.jpg",
      "https://ours.supabase.co/storage/v1/object/public/../../../../rest/v1/User",
      "/local",
    ]) {
      h.cover = bad;
      expect(await fetched("?slug=s")).toEqual([]);
    }
    expect(await fetched("?url=http://127.0.0.1/")).toEqual([]);
    h.cover = "https://ours.supabase.co/storage/v1/object/public/avatars/a.jpg";
    expect(await fetched("?slug=s")).toEqual([h.cover]);
  });
});

describe("old sign-in callback", () => {
  const go = async (next: string) =>
    (await callback(new Request(`https://reporally.com/api/auth/callback?code=1&next=${encodeURIComponent(next)}`))).headers.get("location");
  it("stays on the site", async () => {
    for (const bad of ["@evil.com", ".evil.com", "//evil.com", "https://evil.com"]) {
      expect(new URL((await go(bad))!).host).toBe("reporally.com");
    }
    expect(await go("/write")).toBe("https://reporally.com/write");
  });
});
