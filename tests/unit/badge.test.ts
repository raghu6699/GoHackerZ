import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { badgeSnippets } from "@/lib/badge";

describe("badgeSnippets", () => {
  it("links back to the page with an image that exists", () => {
    for (const kind of ["post", "writer", "event"] as const) {
      const badge = badgeSnippets(kind, "/x/y");
      expect(badge.link.endsWith("/x/y")).toBe(true);
      expect(badge.html).toContain(`href="${badge.link}"`);
      expect(badge.markdown.endsWith(`(${badge.link})`)).toBe(true);
      expect(existsSync(`public${badge.preview}`)).toBe(true);
    }
  });
});
