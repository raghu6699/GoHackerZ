import { describe, it, expect, vi } from "vitest";

const h = vi.hoisted(() => ({ row: null as any, email: "a@x.com", writes: [] as any[] }));
vi.mock("@/lib/supabase-server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "auth1", email: h.email, user_metadata: { full_name: "Google Name" } } } }) },
  }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: async () => h.row, update: async (a: any) => (h.writes.push(a.data), { ...h.row, ...a.data }) } },
}));

import { getCurrentDbUser } from "@/lib/profile";

describe("saved profile name", () => {
  it("is not replaced by the sign-in name", async () => {
    h.row = { id: "1", name: "Chosen", email: "a@x.com", avatarUrl: null };
    expect((await getCurrentDbUser())!.name).toBe("Chosen");
    expect(h.writes).toEqual([]);
    h.email = "new@x.com";
    expect((await getCurrentDbUser())!.name).toBe("Chosen");
    expect(h.writes[0]).toEqual({ email: "new@x.com", avatarUrl: null });
  });
  it("is filled in when missing", async () => {
    h.row = { id: "1", name: null, email: "a@x.com", avatarUrl: null };
    expect((await getCurrentDbUser())!.name).toBe("Google Name");
  });
});
