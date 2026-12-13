import { describe, it, expect } from "vitest";
import { resolveHackathonStatus } from "@/lib/submission-window";

const DEADLINE = "2026-12-13T10:00:00.000Z"; // 15:30 IST
const at = (iso: string) => new Date(iso).getTime();

describe("resolveHackathonStatus", () => {
  it("stays open before the deadline", () => {
    expect(resolveHackathonStatus("UPCOMING", DEADLINE, at("2026-12-13T09:59:59Z"))).toBe("UPCOMING");
    expect(resolveHackathonStatus("ACTIVE", DEADLINE, at("2026-12-13T05:00:00Z"))).toBe("ACTIVE");
  });
  it("flips to JUDGING exactly at the deadline", () => {
    expect(resolveHackathonStatus("UPCOMING", DEADLINE, at("2026-12-13T10:00:00Z"))).toBe("JUDGING");
    expect(resolveHackathonStatus("ACTIVE", DEADLINE, at("2026-12-13T11:00:00Z"))).toBe("JUDGING");
  });
  it("never changes an organizer-set JUDGING or COMPLETED status", () => {
    expect(resolveHackathonStatus("JUDGING", DEADLINE, at("2026-12-13T05:00:00Z"))).toBe("JUDGING");
    expect(resolveHackathonStatus("COMPLETED", DEADLINE, at("2026-12-14T05:00:00Z"))).toBe("COMPLETED");
  });
  it("ignores a missing or invalid deadline", () => {
    expect(resolveHackathonStatus("UPCOMING", undefined, at("2030-01-01T00:00:00Z"))).toBe("UPCOMING");
    expect(resolveHackathonStatus("UPCOMING", "not-a-date", at("2030-01-01T00:00:00Z"))).toBe("UPCOMING");
  });
});
