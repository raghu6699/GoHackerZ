import type { HackathonSubmission } from "./hackathons";

type Contact = { email?: string; memberEmails?: string[]; name?: string; teamName?: string };

/** A submission as the organizer studio and its CSV export show it. */
export function toProjectRow(sub: HackathonSubmission, contact?: Contact) {
  return {
    id: sub.id,
    title: sub.title,
    tagline: sub.tagline,
    repoUrl: sub.repoUrl,
    demoUrl: sub.demoUrl,
    videoUrl: sub.videoUrl,
    pitchDeckUrl: sub.pitchDeckUrl || sub.gammaUrl,
    buildLogUrl: sub.buildLogUrl,
    trackId: sub.trackId,
    teamName: sub.teamName || contact?.teamName,
    createdAt: sub.createdAt,
    ticketNumber: sub.ticketNumber,
    submitterName: contact?.name || sub.authorName,
    email: contact?.email,
    memberEmails: (contact?.memberEmails ?? []).filter(Boolean),
    linked: !!contact,
  };
}
