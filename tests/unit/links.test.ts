import { describe, expect, it } from "vitest";
import { isOwnSiteLink } from "@/lib/links";

describe("isOwnSiteLink", () => {
  it("accepts links to RepoRally pages", () => {
    for (const href of [
      "https://reporally.com/article/a",
      "https://www.reporally.com/hackathons",
      "/topics",
      "#fn-1",
    ]) expect(isOwnSiteLink(href), href).toBe(true);
  });

  it("treats everything else as outside", () => {
    for (const href of [
      "https://example.com",
      "https://reporally.com.example.com/a",
      "https://example.com/?u=https://reporally.com",
      "//example.com/a",
      "/\\example.com/a",
      "https://reporally.com/go/sponsor",
      "mailto:someone@reporally.com",
      "javascript:alert(1)",
    ]) expect(isOwnSiteLink(href), href).toBe(false);
  });
});
