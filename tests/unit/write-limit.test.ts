import { describe, it, expect, beforeEach } from "vitest";
import { checkWriteLimit, resetRateLimits } from "@/lib/rate-limit";

const req = (session?: string) => ({
  headers: new Headers({ "x-real-ip": "203.0.113.7" }),
  cookies: { getAll: () => (session ? [{ name: "sb-abc-auth-token", value: session }] : []) },
});
const submit = "/api/hackathons/bolo-and-build/submit";

describe("checkWriteLimit", () => {
  beforeEach(() => resetRateLimits());

  it("lets 1,000 signed-in people on one college Wi-Fi all submit in the same minute", () => {
    for (let i = 0; i < 1000; i++) {
      expect(checkWriteLimit(req(`person-${i}`), submit, 1000).ok).toBe(true);
    }
  });

  it("still stops one person hammering the API", () => {
    for (let i = 0; i < 40; i++) checkWriteLimit(req("one"), submit, 1000);
    expect(checkWriteLimit(req("one"), submit, 1000).ok).toBe(false);
  });

  it("caps an address even when the cookie keeps changing", () => {
    for (let i = 0; i < 3000; i++) checkWriteLimit(req(`fake-${i}`), submit, 1000);
    expect(checkWriteLimit(req("fake-new"), submit, 1000).ok).toBe(false);
  });

  it("keeps email-sending routes tight", () => {
    for (let i = 0; i < 30; i++) checkWriteLimit(req(), "/api/newsletter", 1000);
    expect(checkWriteLimit(req(), "/api/newsletter", 1000).ok).toBe(false);
  });
});
