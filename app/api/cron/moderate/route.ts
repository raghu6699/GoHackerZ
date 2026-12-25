import { NextResponse } from "next/server";
import { isModerationConfigured, purgeRemoved, sweep } from "@/lib/moderation";

export const maxDuration = 60;

/** GET /api/cron/moderate — daily: check new and changed posts, delete expired takedowns. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isModerationConfigured()) {
    return NextResponse.json({ error: "ANTHROPIC_API_KEY is not set." }, { status: 503 });
  }
  const deleted = await purgeRemoved();
  return NextResponse.json({ ok: true, deleted, ...(await sweep()) });
}
