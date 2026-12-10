import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { getParticipantsForHackathon } from "@/lib/participant-store";
import { getHackathonBySlug } from "@/lib/hackathons";
import { getCurrentDbUser } from "@/lib/profile";
import { canUserManageHackathon } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

/**
 * Organizer/admin-only Excel export of everyone registered in a hackathon,
 * ready to hand to volunteers and coordinators on the day.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const key = new URL(request.url).searchParams.get("key");

  try {
    const [user, hackathon] = await Promise.all([getCurrentDbUser(), getHackathonBySlug(slug)]);
    if (!hackathon) {
      return NextResponse.json({ success: false, error: "Hackathon not found" }, { status: 404 });
    }
    if (!canUserManageHackathon(user, hackathon, key)) {
      return NextResponse.json({ success: false, error: "Organizer access required" }, { status: 403 });
    }

    const participants = await getParticipantsForHackathon(slug);

    const wb = new ExcelJS.Workbook();
    wb.creator = "RepoRally";
    wb.created = new Date();
    const ws = wb.addWorksheet("Registrations", { views: [{ state: "frozen", ySplit: 1 }] });

    ws.columns = [
      { header: "#", key: "n", width: 5 },
      { header: "Name", key: "name", width: 28 },
      { header: "Email", key: "email", width: 34 },
      { header: "Ticket", key: "ticket", width: 18 },
      { header: "Role / Title", key: "role", width: 24 },
      { header: "Team", key: "team", width: 24 },
      { header: "Team Code", key: "teamCode", width: 14 },
      { header: "Captain", key: "captain", width: 10 },
      { header: "Source", key: "source", width: 14 },
      { header: "Discord", key: "discord", width: 18 },
      { header: "Twitter / X", key: "twitter", width: 18 },
      { header: "Project Submitted", key: "submitted", width: 18 },
      { header: "Registered At", key: "createdAt", width: 20 },
      { header: "Checked In", key: "checkedIn", width: 12 },
    ];

    const sorted = [...participants].sort((a, b) => a.name.localeCompare(b.name));
    sorted.forEach((p, i) => {
      ws.addRow({
        n: i + 1,
        name: p.name,
        email: p.email,
        ticket: p.ticketNumber,
        role: p.roleTitle,
        team: p.teamName || "Solo",
        teamCode: p.teamCode || "",
        captain: p.isCaptain ? "Yes" : "",
        source: p.source || "Direct",
        discord: p.discordHandle || "",
        twitter: p.twitterHandle || "",
        submitted: p.submission ? "Yes" : "No",
        createdAt: p.createdAt ? new Date(p.createdAt) : "",
        checkedIn: "", // blank column for volunteers to tick off at the venue
      });
    });

    const header = ws.getRow(1);
    header.font = { bold: true, color: { argb: "FFFFFFFF" } };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4B2FBF" } };
    header.alignment = { vertical: "middle" };
    ws.getColumn("createdAt").numFmt = "dd-mmm-yyyy hh:mm";
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columns.length } };

    const buffer = await wb.xlsx.writeBuffer();
    const date = new Date().toISOString().slice(0, 10);
    return new NextResponse(buffer as ArrayBuffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${slug}-registrations-${date}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to export participants" },
      { status: 500 }
    );
  }
}
