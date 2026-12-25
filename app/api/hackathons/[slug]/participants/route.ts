import { NextResponse } from "next/server";
import { getParticipantsForHackathon } from "@/lib/participant-store";
import { publicParticipant } from "@/lib/ticket-auth";
import { getHackathonBySlug } from "@/lib/hackathons";
import { getCurrentDbUser } from "@/lib/profile";
import { canUserManageHackathon } from "@/lib/admin-auth";
import { isDbAvailable } from "@/lib/prisma";
import { getRosterPage, getRosterTotals, type RosterFilter } from "@/lib/scale-queries";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  try {
    const query = new URL(request.url).searchParams;
    const [user, hackathon] = await Promise.all([getCurrentDbUser(), getHackathonBySlug(slug)]);
    const isManager = canUserManageHackathon(user, hackathon, query.get("key") || undefined);

    // Organizers/admins (the studio) read a page at a time, searched in the database.
    if (isManager && isDbAvailable() && query.has("page")) {
      const page = await getRosterPage(slug, {
        q: query.get("q") || undefined,
        filter: (query.get("filter") || "all") as RosterFilter,
        page: Number(query.get("page")),
      });
      return NextResponse.json({ success: true, ...page, totals: await getRosterTotals(slug) });
    }

    const participants = await getParticipantsForHackathon(slug);
    return NextResponse.json({
      success: true,
      // The public only ever gets a sample, without emails.
      participants: isManager ? participants : participants.slice(0, 200).map(publicParticipant),
      total: participants.length,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch participants" },
      { status: 500 }
    );
  }
}
