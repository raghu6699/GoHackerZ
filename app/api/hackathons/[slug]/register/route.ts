import { NextResponse } from "next/server";
import { registerBuilder, getHackathonBySlug, getParticipantByEmail } from "@/lib/hackathons";
import { sendEmail, builderPassportEmail } from "@/lib/mailer";
import { getCurrentDbUser } from "@/lib/profile";
import { getPartnerForHackathon } from "@/lib/partners";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const hackathon = await getHackathonBySlug(slug);
    if (!hackathon) {
      return NextResponse.json({ error: "Hackathon not found" }, { status: 404 });
    }

    if (hackathon.status === "COMPLETED" || hackathon.status === "JUDGING") {
      return NextResponse.json(
        {
          error: `Registrations are closed for this hackathon (${
            hackathon.status === "COMPLETED" ? "Hackathon Concluded" : "Judging in Progress"
          }).`,
        },
        { status: 400 }
      );
    }

    const user = await getCurrentDbUser();
    if (!user || !user.email) {
      return NextResponse.json(
        { error: "Authentication required. Please sign in to register for hackathons." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const {
      name,
      roleTitle,
      bio,
      discordHandle,
      twitterHandle,
      avatarUrl,
      themeStyle,
      teamOption,
      teamName,
      teamInviteCode,
      source,
    } = body;
    // Only accept a partner tag that really co-hosts this hackathon.
    const partner = getPartnerForHackathon(source, hackathon.slug);

    const builderName = name?.trim() || user.name || "Anonymous Builder";
    const cleanEmail = user.email.trim().toLowerCase();

    const participant = await registerBuilder({
      hackathonId: hackathon.id,
      name: builderName,
      email: cleanEmail,
      roleTitle: roleTitle || "Fullstack Builder",
      bio,
      discordHandle,
      twitterHandle,
      avatarUrl: avatarUrl || user.avatarUrl || undefined,
      themeStyle: themeStyle || "lime",
      teamOption: teamOption || "solo",
      teamName,
      teamInviteCode,
      source: partner?.key,
    });

    // Send the official Builder Passport confirmation email
    try {
      const emailMsg = builderPassportEmail({
        to: participant.email,
        name: participant.name,
        ticketNumber: participant.ticketNumber,
        roleTitle: participant.roleTitle,
        teamName: participant.teamName,
        teamCode: participant.teamCode,
        hackathonSlug: hackathon.slug,
        hackathonTitle: hackathon.title,
      });
      const result = await sendEmail(emailMsg);
      console.info(
        `[Register] Passport email dispatched to ${participant.email}, delivered: ${result.delivered}, provider: ${result.provider}`
      );
    } catch (mailErr) {
      console.warn("Could not dispatch passport email:", mailErr);
    }

    return NextResponse.json({ success: true, participant });
  } catch (error: any) {
    console.error("Hackathon registration error:", error);
    const msg = error?.message || "Failed to process hackathon registration";
    return NextResponse.json(
      { error: msg },
      { status: 400 }
    );
  }
}
