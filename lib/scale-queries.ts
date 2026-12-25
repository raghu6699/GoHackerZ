/**
 * Database reads and bulk writes that stay the same size however big the event is.
 * Everything here needs Postgres; callers keep their old path for local runs without it.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { randomCode } from "./ids";
import type { HackathonCertificate, HackathonParticipant, HackathonSubmission } from "./hackathons";

export const ROSTER_PAGE_SIZE = 100;
export const SUBMISSION_PAGE_SIZE = 24;
export type RosterFilter = "all" | "solo" | "team" | "submitted";

/** An event's rows, by database id or slug. Never another event's. */
function eventWhere(slug: string) {
  const clean = slug.replace(/^gh-/, "");
  return { hackathon: { OR: [{ slug: clean }, { id: clean }, { id: `gh-${clean}` }] } };
}

const has = (q: string) => ({ contains: q, mode: "insensitive" as const });

const submitted: Prisma.HackathonParticipantWhereInput = {
  OR: [{ submissions: { some: {} } }, { team: { submission: { isNot: null } } }],
};

export async function getRosterPage(slug: string, opts: { q?: string; filter?: RosterFilter; page?: number } = {}) {
  const q = opts.q?.trim();
  const page = Math.max(1, Math.floor(opts.page || 1));
  const and: Prisma.HackathonParticipantWhereInput[] = [eventWhere(slug)];
  if (q) {
    and.push({
      OR: [{ name: has(q) }, { email: has(q) }, { ticketNumber: has(q) }, { roleTitle: has(q) }, { team: { name: has(q) } }],
    });
  }
  if (opts.filter === "solo") and.push({ teamId: null });
  if (opts.filter === "team") and.push({ teamId: { not: null } });
  if (opts.filter === "submitted") and.push(submitted);
  const where = { AND: and };

  const [rows, total] = await Promise.all([
    prisma.hackathonParticipant.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * ROSTER_PAGE_SIZE,
      take: ROSTER_PAGE_SIZE,
      include: {
        team: { include: { submission: true } },
        submissions: { take: 1, orderBy: { createdAt: "desc" } },
        certificates: { take: 1, orderBy: { issuedAt: "desc" } },
      },
    }),
    prisma.hackathonParticipant.count({ where }),
  ]);

  const participants = rows.map((p) => {
    const sub = p.submissions[0] || p.team?.submission;
    const cert = p.certificates[0];
    return {
      id: p.id,
      hackathonId: slug,
      ticketNumber: p.ticketNumber,
      name: p.name,
      email: p.email,
      roleTitle: p.roleTitle,
      themeStyle: p.themeStyle,
      isCaptain: p.isCaptain,
      teamId: p.teamId || undefined,
      teamName: p.team?.name,
      teamCode: p.team?.inviteCode,
      submission: sub ? { id: sub.id, title: sub.title, repoUrl: sub.repoUrl } : undefined,
      certificate: cert ? { certNumber: cert.certNumber, awardTitle: cert.awardTitle } : undefined,
      createdAt: p.createdAt.toISOString(),
    } as unknown as HackathonParticipant;
  });
  return { participants, total, page, pageSize: ROSTER_PAGE_SIZE };
}

export async function getRosterTotals(slug: string) {
  const event = eventWhere(slug);
  const count = (extra: Prisma.HackathonParticipantWhereInput) =>
    prisma.hackathonParticipant.count({ where: { AND: [event, extra] } });
  const [all, solo, team, done] = await Promise.all([
    count({}),
    count({ teamId: null }),
    count({ teamId: { not: null } }),
    count(submitted),
  ]);
  return { all, solo, team, submitted: done };
}

/** Every special award (there are few) plus a page of participation certificates. */
export async function getCertificateOverview(slug: string, q?: string) {
  const event = eventWhere(slug);
  const search = q?.trim();
  const match: Prisma.HackathonCertificateWhereInput = search
    ? { OR: [{ recipientName: has(search) }, { certNumber: has(search) }, { awardTitle: has(search) }, { participant: { ticketNumber: has(search) } }] }
    : {};
  const include = { participant: { select: { ticketNumber: true, roleTitle: true } } };
  const [awards, participation, total] = await Promise.all([
    prisma.hackathonCertificate.findMany({ where: { AND: [event, match, { type: { not: "PARTICIPATION" } }] }, include, orderBy: { issuedAt: "desc" }, take: 500 }),
    prisma.hackathonCertificate.findMany({ where: { AND: [event, match, { type: "PARTICIPATION" }] }, include, orderBy: { issuedAt: "desc" }, take: ROSTER_PAGE_SIZE }),
    prisma.hackathonCertificate.count({ where: event }),
  ]);
  const certificates = [...awards, ...participation].map(
    (c) =>
      ({
        id: c.id,
        certNumber: c.certNumber,
        hackathonId: slug,
        participantId: c.participantId,
        ticketNumber: c.participant.ticketNumber,
        type: c.type,
        title: c.title,
        awardTitle: c.awardTitle,
        recipientName: c.recipientName,
        roleTitle: c.participant.roleTitle,
        projectName: c.projectName || undefined,
        teamName: c.teamName || undefined,
        trackName: c.trackName || undefined,
        rank: c.rank || undefined,
        issuedAt: c.issuedAt.toISOString(),
        verificationUrl: `/verify/${c.certNumber}`,
      }) as unknown as HackathonCertificate
  );
  return { certificates, total };
}

/** One send batch, in a stable order, without loading the other certificates. */
export async function getDeliveryBatch(slug: string, opts: { offset: number; limit: number; certNumber?: string }) {
  const where = { AND: [eventWhere(slug), opts.certNumber ? { certNumber: opts.certNumber } : {}] };
  const [rows, total] = await Promise.all([
    prisma.hackathonCertificate.findMany({
      where,
      orderBy: { certNumber: "asc" },
      skip: opts.offset,
      take: opts.limit,
      include: { participant: { select: { email: true, ticketNumber: true } } },
    }),
    prisma.hackathonCertificate.count({ where }),
  ]);
  return {
    total,
    batch: rows.map((c) => ({
      certNumber: c.certNumber,
      recipientName: c.recipientName,
      awardTitle: c.awardTitle,
      ticketNumber: c.participant.ticketNumber,
      email: c.participant.email,
    })),
  };
}

/** Participation certificates for everyone who has none, a thousand per insert. */
export async function issueParticipationCertificates(slug: string, title: string) {
  const event = eventWhere(slug);
  const year = new Date().getFullYear();
  let generated = 0;
  for (;;) {
    const people = await prisma.hackathonParticipant.findMany({
      where: { AND: [event, { certificates: { none: {} } }] },
      take: 1000,
      select: {
        id: true,
        hackathonId: true,
        name: true,
        team: { select: { name: true } },
        submissions: { take: 1, orderBy: { createdAt: "desc" }, select: { title: true, trackId: true } },
      },
    });
    if (!people.length) break;
    const { count } = await prisma.hackathonCertificate.createMany({
      data: people.map((p) => ({
        certNumber: `GH-${year}-PART-${randomCode(10)}`,
        hackathonId: p.hackathonId,
        participantId: p.id,
        type: "PARTICIPATION" as const,
        title,
        awardTitle: "Certificate of Participation",
        recipientName: p.name || "RepoRally Builder",
        projectName: p.submissions[0]?.title ?? null,
        teamName: p.team?.name ?? null,
        trackName: p.submissions[0]?.trackId ?? null,
      })),
    });
    generated += count;
    if (count === 0) break;
  }
  return { generated, total: await prisma.hackathonParticipant.count({ where: event }) };
}

export async function getSubmissionPage(slug: string, page = 1, pageSize = SUBMISSION_PAGE_SIZE) {
  const where = eventWhere(slug);
  const current = Math.max(1, Math.floor(page || 1));
  const [rows, total] = await Promise.all([
    prisma.hackathonSubmission.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (current - 1) * pageSize,
      take: pageSize,
      include: {
        participant: { select: { ticketNumber: true, name: true, email: true } },
        team: { select: { name: true, inviteCode: true, participants: { select: { email: true } } } },
      },
    }),
    prisma.hackathonSubmission.count({ where }),
  ]);
  const submissions = rows.map((s) => ({
    id: s.id,
    hackathonId: s.hackathonId,
    ticketNumber: s.participant.ticketNumber,
    teamName: s.team?.name,
    trackId: s.trackId || "general",
    title: s.title,
    tagline: s.tagline,
    description: s.description,
    repoUrl: s.repoUrl,
    demoUrl: s.demoUrl || undefined,
    pitchDeckUrl: s.pitchDeckUrl || undefined,
    videoUrl: s.videoUrl || undefined,
    gammaUrl: s.gammaUrl || undefined,
    buildLogUrl: s.buildLogUrl || undefined,
    techStack: s.techStack,
    authorName: s.participant.name,
    createdAt: s.createdAt.toISOString(),
    upvotes: 1,
  })) as HackathonSubmission[];
  // Organizer-only contact details, kept apart so public pages can't leak them.
  const contacts = new Map(
    rows.map((s) => [s.id, { email: s.participant.email, memberEmails: s.team?.participants.map((m) => m.email) ?? [s.participant.email] }])
  );
  return { submissions, contacts, total, page: current, pageSize };
}
