import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/queries", () => ({
  getLatest: async () => [{ slug: "post", authorUsername: "ada", publishedAt: "2026-12-01" }],
  getAllTopics: async () => [],
  getAllAuthors: async () => [{ username: "ada" }, { username: "nobody" }],
}));
vi.mock("@/lib/hackathons", () => ({
  getAllHackathons: async () => [
    { slug: "done", status: "COMPLETED" },
    { slug: "open", status: "ACTIVE" },
  ],
}));

import sitemap from "@/app/sitemap";
import { writerLine } from "@/lib/data";

describe("sitemap", () => {
  it("lists only pages worth indexing", async () => {
    const paths = (await sitemap()).map((e) => new URL(e.url).pathname);
    expect(paths).toContain("/writer/ada");
    expect(paths).not.toContain("/writer/nobody");
    expect(paths).toContain("/hackathons/open/register");
    expect(paths).not.toContain("/hackathons/done/register");
    expect(paths).not.toContain("/feed");
    expect(paths).not.toContain("/search");
  });
});

describe("writerLine", () => {
  it("leaves out the company when there is none", () => {
    expect(writerLine({ role: "Writer", company: "" })).toBe("Writer");
    expect(writerLine({ role: "Writer", company: "Acme" })).toBe("Writer @ Acme");
  });
});
