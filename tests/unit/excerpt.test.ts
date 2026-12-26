import { describe, expect, it } from "vitest";
import { excerpt, forList } from "@/lib/content";

describe("excerpt", () => {
  it("takes paragraph text without formatting marks", () => {
    expect(
      excerpt([
        { type: "h2", text: "Title" },
        { type: "p", text: "A **bold** [link](https://example.com) start[^1]." },
      ])
    ).toBe("A bold link start.");
  });

  it("is empty when there is no text", () => {
    expect(excerpt(undefined)).toBe("");
  });
});

describe("forList", () => {
  it("drops the body and keeps a summary", () => {
    const content = [{ type: "p" as const, text: "Opening line." }];
    expect(forList({ dek: "", content })).toEqual({ dek: "Opening line.", content: [] });
    expect(forList({ dek: "Mine", content })).toEqual({ dek: "Mine", content: [] });
  });
});
