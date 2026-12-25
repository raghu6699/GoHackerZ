import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";

const h = vi.hoisted(() => ({ rows: [] as any[], events: [] as any[], upserts: [] as any[] }));
vi.mock("@/lib/prisma", () => ({
  isDbAvailable: () => true,
  prisma: {
    $executeRawUnsafe: async (sql: string, status: string, id: string) => {
      if (sql.startsWith("UPDATE")) h.rows.find((r) => r.id === id).status = status;
    },
    $queryRawUnsafe: async () => h.rows.map((r) => ({ ...r })),
    hackathon: {
      findFirst: async ({ where }: any) => h.events.find((e) => where.OR.some((o: any) => o.slug === e.slug)) ?? null,
      findMany: async () => h.events.map((e) => ({ slug: e.slug })),
      upsert: async (a: any) => void h.upserts.push(a.where.slug),
    },
  },
}));
vi.mock("@/lib/mailer", () => ({ sendEmail: async () => ({ delivered: true }), hostProposalApprovedEmail: (p: any) => p }));
vi.mock("@/lib/cache", () => ({ cached: (...args: any[]) => args.find((a) => typeof a === "function")() }));

const row = (id: string, title: string, email: string, status: string, day: number) => ({
  id, refNumber: `GH-HOST-${id}`, orgName: "Org", contactName: "C", contactEmail: email,
  hackathonTitle: title, status, createdAt: new Date(Date.UTC(2026, 0, day)).toISOString(),
});
const event = (slug: string) => ({
  id: `gh-${slug}`, slug, title: slug, tagline: "", description: "", status: "ACTIVE", prizePool: "",
  startDate: new Date(), endDate: new Date(), submissionDeadline: new Date(), tracks: [], rules: [], sponsors: [], faqs: [],
});

// Loaded once, with the on-disk store pointed at an empty temporary folder.
let dir: string;
let hackathons: typeof import("@/lib/hackathons");
let proposals: typeof import("@/lib/host-proposals");
let auth: typeof import("@/lib/admin-auth");
beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "host-takeover-"));
  vi.spyOn(process, "cwd").mockReturnValue(dir);
  vi.stubEnv("HOST_KEY_SECRET", "test");
  hackathons = await import("@/lib/hackathons");
  proposals = await import("@/lib/host-proposals");
  auth = await import("@/lib/admin-auth");
}, 30_000);
afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true, force: true });
});
beforeEach(() => {
  h.rows = [row("real", "City Hack", "owner@x.com", "APPROVED", 1)];
  h.events = [event("city-hack"), event("solo-event")];
  h.upserts = [];
});

const manages = async (email: string, slug: string) => {
  return auth.canUserManageHackathon({ email, role: "WRITER" }, await hackathons.getHackathonBySlug(slug));
};

describe("who organizes an event", () => {
  it("is the contact on the approved proposal", async () => {
    for (const slug of ["city-hack", "gh-city-hack"]) expect(await manages("owner@x.com", slug)).toBe(true);
    expect(await manages("other@x.com", "city-hack")).toBe(false);
  });

  it.each(["PENDING", "REVIEWED", "DECLINED"])("is never someone with a %s proposal", async (status) => {
    h.rows.unshift(row("evil", "City Hack", "evil@x.com", status, 9), row("evil2", "Solo Event", "evil@x.com", status, 9));
    expect(await manages("evil@x.com", "city-hack")).toBe(false);
    expect(await manages("evil@x.com", "solo-event")).toBe(false);
    expect(await manages("owner@x.com", "city-hack")).toBe(true);
  });

  it("is not matched by a similar title, even when approved", async () => {
    h.rows.unshift(row("evil", "Solo", "evil@x.com", "APPROVED", 9), row("evil2", "Hack", "evil@x.com", "APPROVED", 9));
    expect(await manages("evil@x.com", "city-hack")).toBe(false);
    expect(await manages("evil@x.com", "solo-event")).toBe(false);
  });

  it("does not list an event nobody approved", async () => {
    h.rows.push(row("new", "Not Yet", "n@x.com", "PENDING", 5));
      const slugs = (await hackathons.getAllHackathons()).map((e) => e.slug);
    expect(slugs).toContain("city-hack");
    expect(slugs).not.toContain("not-yet");
  });
});

describe("approving a proposal", () => {
  it("launches it and gives its contact access", async () => {
    h.rows.push(row("new", "Brand New", "n@x.com", "PENDING", 5));
      await proposals.createHackathonFromProposal("new");
    expect(h.upserts).toEqual(["brand-new"]);
    expect(await manages("n@x.com", "brand-new")).toBe(true);
  });

  it("refuses a title another event already uses", async () => {
    h.rows.push(
      row("dup", "city hack!", "evil@x.com", "PENDING", 5),
      row("gh", "GH City Hack", "evil@x.com", "PENDING", 5),
      row("bolo", "Bolo and Build", "evil@x.com", "PENDING", 5)
    );
      for (const id of ["dup", "gh", "bolo"]) await expect(proposals.createHackathonFromProposal(id)).rejects.toThrow("already uses");
    expect(h.upserts).toEqual([]);
    expect(h.rows.find((r) => r.id === "dup").status).toBe("PENDING");
    expect(await manages("owner@x.com", "city-hack")).toBe(true);
  });
});
