import { describe, expect, it } from "vitest";
import { excerpt } from "@/lib/content";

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
