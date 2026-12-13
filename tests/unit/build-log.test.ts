import { describe, it, expect } from "vitest";
import { normalizeBuildLogUrl } from "@/lib/build-log";

describe("normalizeBuildLogUrl", () => {
  it("accepts a RepoRally article link and trims it", () => {
    const r = normalizeBuildLogUrl("  https://reporally.com/article/my-build-log  ");
    expect(r).toEqual({ ok: true, url: "https://reporally.com/article/my-build-log" });
    expect(normalizeBuildLogUrl("https://www.reporally.com/article/x").ok).toBe(true);
  });
  it("requires a link", () => {
    for (const v of ["", "   ", undefined, null, 42]) {
      const r = normalizeBuildLogUrl(v as any);
      expect(r.ok).toBe(false);
    }
  });
  it("rejects non-URLs, non-http schemes and other hosts", () => {
    expect(normalizeBuildLogUrl("my build log").ok).toBe(false);
    expect(normalizeBuildLogUrl("javascript:alert(1)").ok).toBe(false);
    expect(normalizeBuildLogUrl("https://medium.com/@me/post").ok).toBe(false);
    expect(normalizeBuildLogUrl("https://reporally.com.evil.com/article/x").ok).toBe(false);
  });
});
