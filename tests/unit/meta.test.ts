import { describe, expect, it } from "vitest";
import { metaDescription, metaTitle } from "@/lib/meta";

describe("metaTitle", () => {
  it("adds the brand only when it fits, and never cuts the title", () => {
    expect(metaTitle("Short one")).toBe("Short one — RepoRally");
    const long = "Why did our 142,000-product shop have no sitemap? How we rebuilt it in three frameworks";
    expect(metaTitle(long)).toBe(long);
  });
});

describe("metaDescription", () => {
  it("falls back to the next text when the summary is empty", () => {
    expect(metaDescription(undefined, "  ", "Opening lines of the post.")).toBe("Opening lines of the post.");
  });

  it("shortens long text at a word", () => {
    const out = metaDescription("word ".repeat(60));
    expect(out.length).toBeLessThanOrEqual(120);
    expect(out.endsWith("word…")).toBe(true);
  });
});
