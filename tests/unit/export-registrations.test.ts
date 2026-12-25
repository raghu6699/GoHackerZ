import { describe, it, expect, vi, beforeEach } from "vitest";
import ExcelJS from "exceljs";

const state: { user: any; hackathon: any; participants: any[] } = { user: null, hackathon: null, participants: [] };

vi.mock("@/lib/profile", () => ({ getCurrentDbUser: async () => state.user }));
vi.mock("@/lib/hackathons", () => ({ getHackathonBySlug: async () => state.hackathon }));
vi.mock("@/lib/participant-store", () => ({ getParticipantsForHackathon: async () => state.participants }));

import { GET } from "@/app/api/hackathons/[slug]/participants/export/route";

const call = (qs = "") =>
  GET(new Request(`http://localhost/api/hackathons/bolo-and-build/participants/export${qs}`), {
    params: Promise.resolve({ slug: "bolo-and-build" }),
  });

const people = [
  { name: "Zara", email: "z@example.com", ticketNumber: "GH-1", roleTitle: "Dev", teamName: "Alpha", teamCode: "AL1", isCaptain: true, source: "syntax2code", submission: { id: "s" }, createdAt: "2026-12-03T10:00:00.000Z" },
  { name: "=SUM(1+1)", email: "evil@example.com", ticketNumber: "GH-2", roleTitle: "Dev", createdAt: "2026-12-04T10:00:00.000Z" },
  { name: "Aman", email: "a@example.com", ticketNumber: "GH-3", roleTitle: "Designer", discordHandle: "aman#1", createdAt: "2026-12-05T10:00:00.000Z" },
];

beforeEach(() => {
  state.user = null;
  state.hackathon = { id: "gh-bolo-and-build", slug: "bolo-and-build", hostEmail: undefined, hostKey: undefined };
  state.participants = people;
});

describe("participants Excel export", () => {
  it("404s for an unknown hackathon", async () => {
    state.hackathon = null;
    expect((await call()).status).toBe(404);
  });

  it("refuses signed-out visitors and ordinary users", async () => {
    expect((await call()).status).toBe(403);
    state.user = { email: "student@example.com", role: "WRITER" };
    expect((await call()).status).toBe(403);
  });

  it("refuses a wrong host key", async () => {
    state.hackathon.hostKey = "GH-HOST-0123456789ABCDEF0123456789ABCDEF";
    expect((await call("?key=nope")).status).toBe(403);
  });

  it("refuses an old four-character host key, even the right one", async () => {
    state.hackathon.hostKey = "GH-HOST-ABCD";
    expect((await call("?key=GH-HOST-ABCD")).status).toBe(403);
  });

  it("gives an admin a real .xlsx with every registrant, sorted by name, with source and a blank check-in column", async () => {
    state.user = { email: "x@example.com", role: "ADMIN" };
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("spreadsheetml.sheet");
    expect(res.headers.get("content-disposition")).toMatch(/bolo-and-build-registrations-\d{4}-\d{2}-\d{2}\.xlsx/);
    expect(res.headers.get("cache-control")).toBe("no-store");

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await res.arrayBuffer()) as any);
    const ws = wb.getWorksheet("Registrations")!;
    expect(ws.rowCount).toBe(4); // header + 3
    const header = (ws.getRow(1).values as any[]).slice(1);
    expect(header).toEqual(expect.arrayContaining(["Name", "Email", "Ticket", "Source", "Checked In", "Registered At"]));
    const col = (name: string) => header.indexOf(name) + 1;
    const names = [2, 3, 4].map((r) => ws.getRow(r).getCell(col("Name")).value);
    expect(names).toEqual(["=SUM(1+1)", "Aman", "Zara"]); // localeCompare order
    const zara = ws.getRow(4);
    expect(zara.getCell(col("Source")).value).toBe("syntax2code");
    expect(zara.getCell(col("Captain")).value).toBe("Yes");
    expect(zara.getCell(col("Project Submitted")).value).toBe("Yes");
    expect(ws.getRow(3).getCell(col("Source")).value).toBe("Direct");
    expect(ws.getRow(3).getCell(col("Team")).value).toBe("Solo");
    expect(ws.getRow(3).getCell(col("Checked In")).value ?? "").toBe("");
  });

  it("writes a name that looks like a formula as plain text, not a formula", async () => {
    state.user = { email: "x@example.com", role: "ADMIN" };
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await (await call()).arrayBuffer()) as any);
    const cell = wb.getWorksheet("Registrations")!.getRow(2).getCell(2);
    expect(typeof cell.value).toBe("string");
    expect((cell as any).formula).toBeUndefined();
  });

  it("works with the organizer's host key and exports an empty event as just the header", async () => {
    state.hackathon.hostKey = "GH-HOST-0123456789ABCDEF0123456789ABCDEF";
    state.participants = [];
    const res = await call("?key=GH-HOST-0123456789ABCDEF0123456789ABCDEF");
    expect(res.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await res.arrayBuffer()) as any);
    expect(wb.getWorksheet("Registrations")!.rowCount).toBe(1);
  });
});
