import { NextResponse } from "next/server";
import { getCurrentDbUser } from "@/lib/profile";
import { isModerationConfigured, sweep } from "@/lib/moderation";

export const maxDuration = 60;

/** POST /api/review/scan — editors run the moderation agent over live and waiting posts now. */
export async function POST() {
  const user = await getCurrentDbUser();
  if (user?.role !== "EDITOR" && user?.role !== "ADMIN") {
    return NextResponse.json({ error: "Only editors can run the check." }, { status: 403 });
  }
  if (!isModerationConfigured()) {
    return NextResponse.json({ error: "Set ANTHROPIC_API_KEY to turn on automatic checks." }, { status: 503 });
  }
  return NextResponse.json({ ok: true, ...(await sweep()) });
}
