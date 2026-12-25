import { NextResponse } from "next/server";
import { getHackathonBySlug } from "@/lib/hackathons";
import { getCurrentDbUser } from "@/lib/profile";
import { canUserManageHackathon } from "@/lib/admin-auth";
import { getSubmissionPage } from "@/lib/scale-queries";
import { toProjectRow } from "@/lib/project-row";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// A leading =, +, - or @ would run as a formula when an organizer opens the file.
const cell = (v: unknown) => {
  const text = String(v ?? "");
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

/** GET  (organizer only) every submitted project as CSV, read in chunks. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const hackathon = await getHackathonBySlug(slug);
  if (!hackathon) return NextResponse.json({ error: "Hackathon not found" }, { status: 404 });
  const key = new URL(req.url).searchParams.get("key") || undefined;
  if (!canUserManageHackathon(await getCurrentDbUser(), hackathon, key)) {
    return NextResponse.json({ error: "Unauthorized organizer access." }, { status: 403 });
  }

  const lines = [["Project", "Track", "Submitter", "Email", "Squad", "Squad emails", "Ticket", "Repo", "Demo", "Video", "Deck", "Build log", "Submitted"].map(cell).join(",")];
  for (let page = 1; ; page++) {
    const { submissions, contacts, total, pageSize } = await getSubmissionPage(slug, page, 1000);
    for (const sub of submissions) {
      const r = toProjectRow(sub, contacts.get(sub.id));
      lines.push([r.title, r.trackId, r.submitterName, r.email, r.teamName, r.memberEmails.join("; "), r.ticketNumber, r.repoUrl, r.demoUrl, r.videoUrl, r.pitchDeckUrl, r.buildLogUrl, r.createdAt].map(cell).join(","));
    }
    if (page * pageSize >= total) break;
  }
  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${hackathon.slug}-projects.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
