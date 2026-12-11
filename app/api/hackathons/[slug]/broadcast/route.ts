import { NextResponse } from "next/server";
import { getHackathonBySlug } from "@/lib/hackathons";
import { getCurrentDbUser } from "@/lib/profile";
import { canUserManageHackathon } from "@/lib/admin-auth";
import { getParticipantsForHackathon } from "@/lib/participant-store";
import { sendEmail, boloUpdateEmail, boloLunchEmail } from "@/lib/mailer";
import { BOLO_SLUG } from "@/lib/curated-events";
import { isAllowedFormUrl } from "@/lib/broadcast";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 60;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * POST /api/hackathons/bolo-and-build/broadcast  (organizer only)
 * Body: { formUrl, template?: "lunch" (default) | "welcome", mode: "count" | "test" | "all", offset?, limit? }
 *  - count: how many unique registrants would get it (sends nothing)
 *  - test:  sends one copy to the signed-in organizer's own address
 *  - all:   sends one batch to registrants (deduplicated by email); the studio loops until done
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const hackathon = await getHackathonBySlug(slug);
    if (!hackathon) return NextResponse.json({ success: false, error: "Hackathon not found" }, { status: 404 });
    if (hackathon.slug !== BOLO_SLUG) {
      return NextResponse.json({ success: false, error: "This email is only for Bolo & Build." }, { status: 400 });
    }
    const user = await getCurrentDbUser();
    if (!canUserManageHackathon(user, hackathon)) {
      return NextResponse.json({ success: false, error: "Unauthorized organizer access." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const mode = body.mode === "test" || body.mode === "all" ? body.mode : "count";

    const seen = new Set<string>();
    const people = (await getParticipantsForHackathon(slug))
      .map((p) => ({ name: p.name, email: (p.email || "").trim() }))
      .filter((p) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email))
      .filter((p) => (seen.has(p.email.toLowerCase()) ? false : (seen.add(p.email.toLowerCase()), true)))
      .sort((a, b) => a.email.toLowerCase().localeCompare(b.email.toLowerCase()));

    if (mode === "count") return NextResponse.json({ success: true, total: people.length });

    if (!isAllowedFormUrl(body.formUrl)) {
      return NextResponse.json({ success: false, error: "Add the Google Form link first (https://forms.gle/… or docs.google.com/forms/…)." }, { status: 400 });
    }
    const formUrl = body.formUrl.trim();
    const build = body.template === "welcome" ? boloUpdateEmail : boloLunchEmail;

    if (mode === "test") {
      if (!user?.email) return NextResponse.json({ success: false, error: "No email on your account." }, { status: 400 });
      const res = await sendEmail(build({ to: user.email, name: user.name || "there", formUrl }));
      return NextResponse.json({ success: res.delivered, sent: res.delivered ? 1 : 0, to: user.email, error: res.delivered ? undefined : res.error || `Not delivered (${res.provider})` });
    }

    const offset = Math.max(0, Number(body.offset) || 0);
    const limit = Math.min(6, Math.max(1, Number(body.limit) || 4));
    const batch = people.slice(offset, offset + limit);
    let sent = 0;
    const failed: { email: string; reason: string }[] = [];
    for (let i = 0; i < batch.length; i++) {
      const p = batch[i];
      try {
        const res = await Promise.race([
          sendEmail(build({ to: p.email, name: p.name, formUrl })),
          new Promise<{ delivered: false; provider: string; error: string }>((resolve) =>
            setTimeout(() => resolve({ delivered: false, provider: "timeout", error: "Email provider timed out" }), 12000)
          ),
        ]);
        if (res.delivered) sent++;
        else failed.push({ email: p.email, reason: res.error || `Not delivered (${res.provider})` });
        console.info(`[broadcast] ${slug} ${p.email} -> ${res.delivered ? "sent" : "FAILED: " + (res.error || res.provider)}`);
      } catch (err: any) {
        failed.push({ email: p.email, reason: err?.message || "Send error" });
      }
      if (i < batch.length - 1) await sleep(600);
    }
    const nextOffset = offset + batch.length;
    return NextResponse.json({ success: true, sent, failed, total: people.length, nextOffset, done: nextOffset >= people.length });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || "Failed to send emails" }, { status: 500 });
  }
}
