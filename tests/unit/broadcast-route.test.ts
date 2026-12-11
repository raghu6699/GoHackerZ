import { describe, it, expect, vi, beforeEach } from "vitest";

const state: { user: any; hackathon: any; participants: any[] } = { user: null, hackathon: null, participants: [] };
const sent: any[] = [];
vi.mock("@/lib/profile", () => ({ getCurrentDbUser: async () => state.user }));
vi.mock("@/lib/hackathons", () => ({ getHackathonBySlug: async () => state.hackathon }));
vi.mock("@/lib/participant-store", () => ({ getParticipantsForHackathon: async () => state.participants }));
vi.mock("@/lib/mailer", async () => {
  const real = await vi.importActual<typeof import("@/lib/mailer")>("@/lib/mailer");
  return { ...real, sendEmail: async (m: any) => (sent.push(m), { delivered: true, provider: "console" }) };
});

import { POST } from "@/app/api/hackathons/[slug]/broadcast/route";

const call = (body: any, slug = "bolo-and-build") =>
  POST(new Request("http://x/api", { method: "POST", body: JSON.stringify(body) }), { params: Promise.resolve({ slug }) });
const FORM = "https://forms.gle/abc123";

beforeEach(() => {
  sent.length = 0;
  state.user = { email: "org@example.com", name: "Org", role: "ADMIN" };
  state.hackathon = { slug: "bolo-and-build", id: "gh-bolo-and-build" };
  state.participants = [
    { name: "A", email: "a@x.com" }, { name: "A again", email: "A@x.com" },
    { name: "B", email: "b@x.com" }, { name: "Bad", email: "not-an-email" }, { name: "C", email: "c@x.com" },
  ];
});

describe("broadcast route", () => {
  it("refuses non-organizers and other events", async () => {
    state.user = { email: "s@x.com", role: "WRITER" };
    expect((await call({ mode: "all", formUrl: FORM })).status).toBe(403);
    state.user = { email: "org@example.com", role: "ADMIN" };
    state.hackathon = { slug: "other" };
    expect((await call({ mode: "count" }, "other")).status).toBe(400);
    expect(sent).toHaveLength(0);
  });
  it("counts unique valid emails without sending", async () => {
    const d = await (await call({ mode: "count" })).json();
    expect(d.total).toBe(3);
    expect(sent).toHaveLength(0);
  });
  it("refuses to send without a Google Form link", async () => {
    expect((await call({ mode: "all", formUrl: "https://evil.com" })).status).toBe(400);
    expect((await call({ mode: "test" })).status).toBe(400);
    expect(sent).toHaveLength(0);
  });
  it("test mode sends only to the signed-in organizer", async () => {
    const d = await (await call({ mode: "test", formUrl: FORM, testTo: "someone-else@x.com" })).json();
    expect(d.success).toBe(true);
    expect(sent.map((m) => m.to)).toEqual(["org@example.com"]);
  });
  it("sends the lunch update by default and the welcome email on request", async () => {
    await call({ mode: "test", formUrl: FORM });
    await call({ mode: "test", formUrl: FORM, template: "welcome" });
    expect(sent[0].subject).toMatch(/^Lunch is provided/);
    expect(sent[1].subject).toMatch(/^Congratulations/);
  });
  it("sends once per unique address, in batches, and reports done", async () => {
    const b1 = await (await call({ mode: "all", formUrl: FORM, offset: 0, limit: 2 })).json();
    expect(b1).toMatchObject({ sent: 2, total: 3, nextOffset: 2, done: false });
    const b2 = await (await call({ mode: "all", formUrl: FORM, offset: 2, limit: 2 })).json();
    expect(b2).toMatchObject({ sent: 1, nextOffset: 3, done: true });
    expect(sent.map((m) => m.to)).toEqual(["a@x.com", "b@x.com", "c@x.com"]);
  }, 20000);
});
