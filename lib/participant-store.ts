import fs from "fs";
import { getCuratedEvent } from "./curated-events";
import path from "path";
import { randomCode, newId } from "./ids";
import { issueParticipationCertificates } from "./scale-queries";
import { prisma, isDbAvailable } from "./prisma";
export { isDbAvailable };
import type {
  HackathonParticipant,
  HackathonTeam,
  HackathonSubmission,
  HackathonTheme,
  HackathonCertificate,
  CertificateType,
} from "./hackathons";

const DATA_DIR = path.join(process.cwd(), "data");
const PARTICIPANTS_FILE = path.join(DATA_DIR, "participants.json");
const TEAMS_FILE = path.join(DATA_DIR, "teams.json");
const CERTIFICATES_FILE = path.join(DATA_DIR, "certificates.json");
const SUBMISSIONS_FILE = path.join(DATA_DIR, "submissions.json");
const STATUS_FILE = path.join(DATA_DIR, "hackathon-status.json");

// Fallback hackathon ID used when DB is not seeded
const FALLBACK_HACKATHON_ID = "gh-shipathon-2026";

function ensureDirectoryExists() {
  if (!fs.existsSync(DATA_DIR)) {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    } catch (e) {
      console.warn("Could not create data directory:", e);
    }
  }
}

// Global in-memory singleton for fast cross-request access in single process
export const memoryStore =
  (globalThis as unknown as {
    _ghMemStore?: {
      participants: Map<string, HackathonParticipant>;
      teams: Map<string, HackathonTeam>;
      certificates: Map<string, HackathonCertificate>;
      statuses?: Map<string, string>;
    };
  })._ghMemStore ||
  (() => {
    const store = {
      participants: new Map<string, HackathonParticipant>(),
      teams: new Map<string, HackathonTeam>(),
      certificates: new Map<string, HackathonCertificate>(),
      statuses: new Map<string, string>(),
    };
    (
      globalThis as unknown as {
        _ghMemStore?: typeof store;
      }
    )._ghMemStore = store;
    return store;
  })();

export function getPersistedHackathonStatus(hackathonSlug = "shipathon-2026"): string | null {
  const clean = hackathonSlug.replace(/^gh-/, "");
  if (memoryStore.statuses?.has(clean)) {
    return memoryStore.statuses.get(clean)!;
  }
  try {
    ensureDirectoryExists();
    if (fs.existsSync(STATUS_FILE)) {
      const raw = fs.readFileSync(STATUS_FILE, "utf-8");
      if (raw.trim()) {
        const parsed = JSON.parse(raw);
        const val = parsed[clean] || parsed[hackathonSlug];
        if (val) {
          if (!memoryStore.statuses) memoryStore.statuses = new Map();
          memoryStore.statuses.set(clean, val);
          return val;
        }
      }
    }
  } catch (e) {
    console.warn("[getPersistedHackathonStatus] Disk read error:", e);
  }
  return null;
}

export function persistHackathonStatus(hackathonSlug: string, newStatus: string): void {
  const clean = hackathonSlug.replace(/^gh-/, "");
  if (!memoryStore.statuses) memoryStore.statuses = new Map();
  memoryStore.statuses.set(clean, newStatus);
  memoryStore.statuses.set(hackathonSlug, newStatus);
  try {
    ensureDirectoryExists();
    let data: Record<string, string> = {};
    if (fs.existsSync(STATUS_FILE)) {
      try {
        data = JSON.parse(fs.readFileSync(STATUS_FILE, "utf-8"));
      } catch {}
    }
    data[clean] = newStatus;
    data[hackathonSlug] = newStatus;
    fs.writeFileSync(STATUS_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (e) {
    console.warn("[persistHackathonStatus] Disk write error:", e);
  }
}

let _tablesEnsured = false;
export async function ensureTablesExist(): Promise<void> {
  if (_tablesEnsured || !isDbAvailable()) return;
  // Production tables are managed by migrations. Running DDL on every cold start
  // burns CPU and takes locks just when traffic spikes.
  if (process.env.NODE_ENV === "production" && process.env.DB_AUTO_BOOTSTRAP !== "1") return;
  try {
    await prisma.$executeRawUnsafe(`
      DO $$ BEGIN
        CREATE TYPE "HackathonStatus" AS ENUM ('UPCOMING', 'ACTIVE', 'JUDGING', 'COMPLETED');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;

      CREATE TABLE IF NOT EXISTS "Hackathon" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "slug" TEXT NOT NULL UNIQUE,
        "title" TEXT NOT NULL,
        "tagline" TEXT NOT NULL,
        "description" TEXT NOT NULL,
        "coverImage" TEXT,
        "status" "HackathonStatus" NOT NULL DEFAULT 'ACTIVE',
        "startDate" TIMESTAMP(3) NOT NULL,
        "endDate" TIMESTAMP(3) NOT NULL,
        "submissionDeadline" TIMESTAMP(3) NOT NULL,
        "prizePool" TEXT NOT NULL,
        "tracks" JSONB NOT NULL,
        "rules" JSONB NOT NULL,
        "faqs" JSONB,
        "sponsors" JSONB,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS "HackathonTeam" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "hackathonId" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "tagline" TEXT,
        "inviteCode" TEXT NOT NULL UNIQUE,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS "HackathonParticipant" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "hackathonId" TEXT NOT NULL,
        "teamId" TEXT,
        "userId" TEXT,
        "name" TEXT NOT NULL,
        "email" TEXT NOT NULL,
        "roleTitle" TEXT NOT NULL,
        "bio" TEXT,
        "discordHandle" TEXT,
        "twitterHandle" TEXT,
        "avatarUrl" TEXT,
        "ticketNumber" TEXT NOT NULL UNIQUE,
        "themeStyle" TEXT NOT NULL DEFAULT 'lime',
        "isCaptain" BOOLEAN NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      ALTER TABLE "HackathonParticipant" ADD COLUMN IF NOT EXISTS "source" TEXT;
      CREATE INDEX IF NOT EXISTS "HackathonParticipant_hackathonId_source_idx" ON "HackathonParticipant"("hackathonId", "source");

      CREATE TABLE IF NOT EXISTS "HackathonSubmission" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "hackathonId" TEXT NOT NULL,
        "teamId" TEXT UNIQUE,
        "participantId" TEXT NOT NULL,
        "trackId" TEXT,
        "title" TEXT NOT NULL,
        "tagline" TEXT NOT NULL,
        "description" TEXT NOT NULL,
        "repoUrl" TEXT NOT NULL,
        "demoUrl" TEXT,
        "pitchDeckUrl" TEXT,
        "videoUrl" TEXT,
        "gammaUrl" TEXT,
        "buildLogUrl" TEXT,
        "techStack" TEXT[] NOT NULL DEFAULT '{}',
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      ALTER TABLE "HackathonSubmission" ADD COLUMN IF NOT EXISTS "buildLogUrl" TEXT;

      DO $$ BEGIN
        -- If techStack column in HackathonSubmission is not text array, safely drop and re-add as TEXT[]
        IF EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE lower(table_name) = 'hackathonsubmission' 
          AND lower(column_name) = 'techstack' 
          AND data_type != 'ARRAY'
        ) THEN
          ALTER TABLE "HackathonSubmission" DROP COLUMN "techStack";
          ALTER TABLE "HackathonSubmission" ADD COLUMN "techStack" TEXT[] NOT NULL DEFAULT '{}';
        END IF;
      EXCEPTION WHEN OTHERS THEN NULL;
      END $$;

      DO $$ BEGIN
        CREATE TYPE "CertificateType" AS ENUM ('PARTICIPATION', 'WINNER_FIRST', 'WINNER_SECOND', 'WINNER_THIRD', 'TRACK_WINNER', 'HONORABLE_MENTION');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;

      CREATE TABLE IF NOT EXISTS "HackathonCertificate" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "certNumber" TEXT NOT NULL UNIQUE,
        "hackathonId" TEXT NOT NULL,
        "participantId" TEXT NOT NULL,
        "userId" TEXT,
        "type" "CertificateType" NOT NULL DEFAULT 'PARTICIPATION',
        "title" TEXT NOT NULL,
        "awardTitle" TEXT NOT NULL,
        "recipientName" TEXT NOT NULL,
        "projectName" TEXT,
        "teamName" TEXT,
        "trackName" TEXT,
        "rank" INTEGER,
        "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    _tablesEnsured = true;
  } catch (e) {
    console.warn("[ensureTablesExist] Self-healing notice:", e);
  }
}

/** Ensure the hackathon row exists in DB. Returns the real DB cuid. */
export async function ensureHackathonInDb(hackathonIdOrSlug?: string): Promise<string> {
  if (!isDbAvailable()) return FALLBACK_HACKATHON_ID;
  try {
    await ensureTablesExist();
    const target = (hackathonIdOrSlug || "shipathon-2026").trim();
    const cleanSlug = target.replace(/^gh-/, "");
    const isFlagship = cleanSlug === "shipathon-2026" || cleanSlug === "shipathon" || target === "active" || target === "current";

    // 1. Try finding by id or slug
    const existing = await prisma.hackathon.findFirst({
      where: isFlagship
        ? {
            OR: [
              { id: target },
              { slug: target },
              { slug: cleanSlug },
              { slug: "shipathon-2026" },
              { id: "gh-shipathon-2026" },
            ],
          }
        : {
            OR: [
              { id: target },
              { slug: target },
              { slug: cleanSlug },
              { id: `gh-${cleanSlug}` },
            ],
          },
      select: { id: true, slug: true },
    });
    if (existing) return existing.id;

    // 2. If it's flagship and any flagship exists, use it
    if (isFlagship) {
      const anyHackathon = await prisma.hackathon.findFirst({
        where: { OR: [{ slug: "shipathon-2026" }, { id: "gh-shipathon-2026" }] },
        select: { id: true },
      });
      if (anyHackathon) return anyHackathon.id;
    }

    // 3. Create hackathon if doesn't exist
    const title = isFlagship
      ? "RepoRally Global Shipathon 2026"
      : cleanSlug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

    const curated = getCuratedEvent(cleanSlug);
    if (curated) {
      const createdCurated = await prisma.hackathon.create({
        data: {
          id: curated.id,
          slug: curated.slug,
          title: curated.title,
          tagline: curated.tagline,
          description: curated.description,
          status: curated.status,
          startDate: new Date(curated.startDate),
          endDate: new Date(curated.endDate),
          submissionDeadline: new Date(curated.submissionDeadline),
          prizePool: curated.prizePool,
          tracks: curated.tracks as any,
          rules: curated.rules as any,
          faqs: curated.faqs as any,
          sponsors: curated.sponsors as any,
        },
      });
      return createdCurated.id;
    }

    const created = await prisma.hackathon.create({
      data: {
        slug: cleanSlug || "shipathon-2026",
        title: title || "RepoRally Hackathon",
        tagline: isFlagship ? "Build with Edge & AI. Ship in 48 hours." : "Official RepoRally Hackathon Arena",
        description: isFlagship ? "The premier hackathon for the builders who ship." : "Official event instance.",
        status: "ACTIVE",
        startDate: new Date(),
        endDate: new Date(Date.now() + 48 * 3600 * 1000),
        submissionDeadline: new Date(Date.now() + 48 * 3600 * 1000),
        prizePool: "$10,000 Cash Grants",
        tracks: [],
        rules: [],
      },
    });
    return created.id;
  } catch (e) {
    console.error("[ensureHackathonInDb] Error:", e);
    try {
      const fallback = await prisma.hackathon.findFirst({ select: { id: true } });
      if (fallback) return fallback.id;
    } catch {}
    return FALLBACK_HACKATHON_ID;
  }
}

export async function getHackathonDbId(hackathonIdOrSlug?: string): Promise<string> {
  const id = await ensureHackathonInDb(hackathonIdOrSlug);
  return id;
}

/**
 * Load all persisted participants from disk.
 */
export function loadPersistedParticipants(): HackathonParticipant[] {
  try {
    ensureDirectoryExists();
    if (!fs.existsSync(PARTICIPANTS_FILE)) return [];
    const data = fs.readFileSync(PARTICIPANTS_FILE, "utf-8");
    if (!data.trim()) return [];
    return JSON.parse(data) as HackathonParticipant[];
  } catch (error) {
    console.error("Failed to read participants from disk:", error);
    return [];
  }
}

/**
 * Get all participants associated with an email address.
 */
export function getUserParticipantsByEmail(email: string): HackathonParticipant[] {
  if (!email) return [];
  const cleanEmail = email.trim().toLowerCase();
  const list = loadPersistedParticipants();
  return list.filter((p) => p.email && p.email.trim().toLowerCase() === cleanEmail);
}

/**
 * Write a participant to disk JSON (sync, always works).
 */
function writeToDisk(participant: HackathonParticipant): void {
  try {
    ensureDirectoryExists();
    if (participant.teamCode && !participant.teamId) {
      const team = getPersistedTeamByCode(participant.teamCode);
      if (team) {
        participant.teamId = team.id;
        participant.teamName = team.name;
      }
    }
    const current = loadPersistedParticipants();
    const index = current.findIndex(
      (p) =>
        p.ticketNumber.toUpperCase() === participant.ticketNumber.toUpperCase() ||
        p.id === participant.id
    );
    if (index >= 0) {
      const existing = current[index];
      current[index] = {
        ...existing,
        ...participant,
        teamId: participant.teamId || existing.teamId,
        teamName: participant.teamName || existing.teamName,
        teamCode: participant.teamCode || existing.teamCode,
        isCaptain: participant.isCaptain ?? existing.isCaptain,
        teammates:
          participant.teammates && participant.teammates.length > 0
            ? participant.teammates
            : existing.teammates,
        submission:
          participant.submission !== undefined
            ? participant.submission
            : existing.submission,
        certificate:
          participant.certificate !== undefined
            ? participant.certificate
            : existing.certificate,
        badges:
          participant.badges && participant.badges.length > 0
            ? participant.badges
            : existing.badges,
        themeStyle:
          participant.themeStyle && participant.themeStyle !== "lime"
            ? participant.themeStyle
            : existing.themeStyle || participant.themeStyle || "lime",
      };
    } else {
      current.push(participant);
    }
    fs.writeFileSync(PARTICIPANTS_FILE, JSON.stringify(current, null, 2), "utf-8");
  } catch (error) {
    // Vercel's filesystem is read-only; Postgres is the source of truth there,
    // so the disk cache failing is expected and not worth an error log.
    if ((error as NodeJS.ErrnoException)?.code !== "EROFS") {
      console.error("Failed to write participant to disk:", error);
    }
  }
}

/**
 * Persist a participant to disk (sync) and DB (async fire-and-forget).
 * Use persistParticipantToDb() when you need to await the DB write.
 */
export function cacheParticipant(participant: HackathonParticipant): void {
  writeToDisk(participant);
  memoryStore.participants.set(participant.ticketNumber.toUpperCase(), participant);
}

export function persistParticipant(participant: HackathonParticipant): void {
  cacheParticipant(participant);
  // Fire-and-forget DB sync
  persistParticipantToDb(participant).catch(() => {});
}

/**
 * Persist a participant to Postgres (awaitable).
 * Safe to call even if the hackathon row doesn't exist yet — it upserts the hackathon first.
 */
export async function persistParticipantToDb(
  participant: HackathonParticipant,
  opts: { strict?: boolean } = {}
): Promise<void> {
  if (!isDbAvailable() || !participant.ticketNumber || !participant.name) return;
  try {
    const hackathonId = await getHackathonDbId(participant.hackathonId);

    // Get the real team DB id if we only have a teamCode
    let resolvedTeamId: string | null = participant.teamId || null;
    if (!resolvedTeamId && participant.teamCode) {
      const team = await prisma.hackathonTeam.findFirst({
        where: {
          inviteCode: { equals: participant.teamCode.trim().replace(/^#/, ""), mode: "insensitive" },
        },
        select: { id: true },
      });
      resolvedTeamId = team?.id || null;
    }

    await prisma.hackathonParticipant.upsert({
      where: { ticketNumber: participant.ticketNumber.trim().toUpperCase() },
      update: {
        name: participant.name.trim(),
        email: participant.email?.trim() || "",
        roleTitle: participant.roleTitle?.trim() || "Fullstack & AI Engineer",
        bio: participant.bio?.trim() || null,
        discordHandle: participant.discordHandle?.trim() || null,
        twitterHandle: participant.twitterHandle?.trim() || null,
        avatarUrl: participant.avatarUrl || null,
        themeStyle: participant.themeStyle || "lime",
        isCaptain: participant.isCaptain ?? false,
        teamId: resolvedTeamId,
        hackathonId,
        // keep the first known source; a later sync without one never clears it
        ...(participant.source ? { source: participant.source } : {}),
      },
      create: {
        id: participant.id || newId("part"),
        hackathonId,
        ticketNumber: participant.ticketNumber.trim().toUpperCase(),
        name: participant.name.trim(),
        email: participant.email?.trim() || "",
        roleTitle: participant.roleTitle?.trim() || "Fullstack & AI Engineer",
        bio: participant.bio?.trim() || null,
        discordHandle: participant.discordHandle?.trim() || null,
        twitterHandle: participant.twitterHandle?.trim() || null,
        avatarUrl: participant.avatarUrl || null,
        themeStyle: participant.themeStyle || "lime",
        isCaptain: participant.isCaptain ?? false,
        teamId: resolvedTeamId,
        source: participant.source || null,
      },
    });

    // If a submission is attached to this participant, persist it directly to DB as well!
    if (participant.submission) {
      await persistSubmission({
        ...participant.submission,
        ticketNumber: participant.ticketNumber,
        hackathonId: participant.hackathonId || hackathonId,
      });
    }
  } catch (err) {
    console.warn("[persistParticipantToDb] DB upsert error:", err);
    // The person is waiting on this write: never report success if it was lost.
    if (opts.strict) throw new Error("We couldn't save your registration. Please try again.");
  }
}

/**
 * Find a participant by ticket number from disk storage.
 */
export function getPersistedParticipantByTicket(ticketNumber: string): HackathonParticipant | null {
  if (!ticketNumber) return null;
  const clean = ticketNumber.trim().replace(/^#/, "").toUpperCase();
  const list = loadPersistedParticipants();
  const participant = list.find((p) => p.ticketNumber.toUpperCase() === clean);
  if (!participant) return null;

  if (participant.teamCode || participant.teamId) {
    const team = participant.teamCode
      ? getPersistedTeamByCode(participant.teamCode)
      : loadPersistedTeams().find((t) => t.id === participant.teamId);

    if (team) {
      participant.teamId = team.id;
      participant.teamName = team.name;
      participant.teamCode = team.inviteCode.toUpperCase();
      participant.isCaptain = team.captainId?.toUpperCase() === participant.ticketNumber.toUpperCase();
      participant.teammates = team.members.map((m) => ({
        name: m.name,
        roleTitle: m.roleTitle,
        avatarUrl: m.avatarUrl,
      }));
    }
  }

  // Resolve submission from persisted submissions if not yet attached
  if (!participant.submission) {
    const subs = loadPersistedSubmissions();
    const sub = subs.find(
      (s) =>
        s.ticketNumber?.toUpperCase() === clean ||
        (participant.teamName && s.teamName && s.teamName.toLowerCase() === participant.teamName.toLowerCase())
    );
    if (sub) {
      participant.submission = sub;
    }
  }

  return participant;
}

export async function getParticipantByTicket(ticketNumber: string): Promise<HackathonParticipant | null> {
  if (!ticketNumber) return null;
  const clean = ticketNumber.trim().replace(/^#/, "").toUpperCase();

  // 1. Try Memory Store
  const mem = memoryStore.participants.get(clean);
  if (mem) return mem;

  // 2. Try Postgres DB
  if (isDbAvailable()) {
    try {
      const dbRow = await prisma.hackathonParticipant.findUnique({
        where: { ticketNumber: clean },
        include: {
          team: {
            include: {
              participants: true,
            },
          },
          submissions: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
          certificates: {
            orderBy: { issuedAt: "desc" },
            take: 1,
          },
          hackathon: true,
        },
      });

      if (dbRow) {
        let submission: HackathonSubmission | undefined = undefined;
        const sub = dbRow.submissions?.[0];
        if (sub) {
          submission = {
            id: sub.id,
            hackathonId: dbRow.hackathon?.slug || dbRow.hackathonId,
            ticketNumber: dbRow.ticketNumber,
            teamName: dbRow.team?.name || undefined,
            trackId: sub.trackId || "general",
            title: sub.title,
            tagline: sub.tagline,
            description: sub.description,
            repoUrl: sub.repoUrl,
            demoUrl: sub.demoUrl || undefined,
            pitchDeckUrl: sub.pitchDeckUrl || undefined,
            videoUrl: sub.videoUrl || undefined,
            gammaUrl: sub.gammaUrl || undefined,
            buildLogUrl: sub.buildLogUrl || undefined,
            techStack: (sub.techStack as string[]) || [],
            authorName: dbRow.name,
            createdAt: sub.createdAt.toISOString(),
          };
        }

        const cert = dbRow.certificates?.[0];
        let certTitle = cert?.title;
        if (cert) {
          const resolvedHackId = dbRow.hackathon?.slug || dbRow.hackathonId;
          certTitle = await resolveDynamicCertTitle(cert.title, resolvedHackId, dbRow.hackathon?.title);
        }
        const certificate: HackathonCertificate | undefined = cert
          ? {
              id: cert.id,
              certNumber: cert.certNumber,
              hackathonId: dbRow.hackathon?.slug || dbRow.hackathonId,
              participantId: dbRow.id,
              ticketNumber: dbRow.ticketNumber,
              type: cert.type as CertificateType,
              title: certTitle || cert.title,
              awardTitle: cert.awardTitle,
              recipientName: cert.recipientName,
              projectName: cert.projectName || undefined,
              teamName: cert.teamName || undefined,
              trackName: cert.trackName || undefined,
              rank: cert.rank || undefined,
              issuedAt: cert.issuedAt.toISOString(),
              verificationUrl: `/verify/${cert.certNumber}`,
            }
          : undefined;

        const participant: HackathonParticipant = {
          id: dbRow.id,
          hackathonId: dbRow.hackathon?.slug || dbRow.hackathonId,
          ticketNumber: dbRow.ticketNumber,
          name: dbRow.name,
          email: dbRow.email,
          roleTitle: dbRow.roleTitle,
          bio: dbRow.bio || undefined,
          discordHandle: dbRow.discordHandle || undefined,
          twitterHandle: dbRow.twitterHandle || undefined,
          avatarUrl: dbRow.avatarUrl || undefined,
          themeStyle: (dbRow.themeStyle || "lime") as any,
          isCaptain: dbRow.isCaptain,
          teamId: dbRow.teamId || undefined,
          teamName: dbRow.team?.name || undefined,
          teamCode: dbRow.team?.inviteCode || undefined,
          teammates: dbRow.team?.participants.map((m) => ({
            name: m.name,
            roleTitle: m.roleTitle,
            avatarUrl: m.avatarUrl || undefined,
          })),
          submission,
          certificate,
          createdAt: dbRow.createdAt.toISOString(),
        };

        memoryStore.participants.set(clean, participant);
        return participant;
      }
    } catch (e) {
      console.warn("[getParticipantByTicket] DB query error:", e);
    }
  }

  // 3. Fallback to Disk
  return getPersistedParticipantByTicket(ticketNumber);
}

/**
 * Get all registered participants for a given hackathon.
 * Queries Postgres/Supabase DB first and merges with disk and in-memory caches,
 * strictly filtering so only participants of the requested hackathon are returned.
 */
export async function getParticipantsForHackathon(hackathonIdOrSlug?: string): Promise<HackathonParticipant[]> {
  const map = new Map<string, HackathonParticipant>();
  const allSubsMap = new Map<string, HackathonSubmission>();

  const target = (hackathonIdOrSlug || "shipathon-2026").trim();
  const cleanSlug = target.replace(/^gh-/, "");
  const isFlagship = cleanSlug === "shipathon-2026" || cleanSlug === "shipathon" || target === "active" || target === "current";

  function matchesHackathon(pHackId?: string | null): boolean {
    if (!pHackId) return isFlagship;
    const cleanP = pHackId.replace(/^gh-/, "").toLowerCase();
    if (isFlagship) {
      return cleanP === "shipathon-2026" || cleanP === "shipathon" || cleanP === "active" || cleanP === "current";
    }
    return cleanP === cleanSlug.toLowerCase();
  }

  // 1. Fetch from Postgres DB first if available
  if (isDbAvailable()) {
    try {
      await ensureTablesExist();
      const realHackathonId = await getHackathonDbId(hackathonIdOrSlug);

      // 1a. Query participants for THIS hackathon only
      const dbParts = await prisma.hackathonParticipant.findMany({
        where: isFlagship
          ? {
              OR: [
                { hackathonId: realHackathonId },
                { hackathon: { slug: cleanSlug } },
                { hackathon: { slug: "shipathon-2026" } },
                { hackathonId: "gh-shipathon-2026" },
                { hackathonId: "shipathon-2026" },
              ],
            }
          : {
              OR: [
                { hackathonId: realHackathonId },
                { hackathon: { slug: cleanSlug } },
                { hackathonId: cleanSlug },
                { hackathonId: `gh-${cleanSlug}` },
              ],
            },
        include: {
          team: {
            include: {
              participants: true,
            },
          },
          submissions: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
          certificates: {
            orderBy: { issuedAt: "desc" },
            take: 1,
          },
          hackathon: true,
        },
        orderBy: { createdAt: "desc" },
      });

      // 1b. Query submissions for THIS hackathon only
      try {
        const dbAllSubs = await prisma.hackathonSubmission.findMany({
          where: isFlagship
            ? {
                OR: [
                  { hackathonId: realHackathonId },
                  { hackathon: { slug: cleanSlug } },
                  { hackathon: { slug: "shipathon-2026" } },
                  { hackathonId: "gh-shipathon-2026" },
                  { hackathonId: "shipathon-2026" },
                ],
              }
            : {
                OR: [
                  { hackathonId: realHackathonId },
                  { hackathon: { slug: cleanSlug } },
                  { hackathonId: cleanSlug },
                  { hackathonId: `gh-${cleanSlug}` },
                ],
              },
          include: {
            participant: true,
            team: true,
            hackathon: true,
          },
          orderBy: { createdAt: "desc" },
        });

        for (const s of dbAllSubs) {
          const parsed: HackathonSubmission = {
            id: s.id,
            hackathonId: s.hackathon?.slug || s.hackathonId,
            ticketNumber: s.participant?.ticketNumber || undefined,
            teamName: s.team?.name || undefined,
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
            techStack: (s.techStack as string[]) || [],
            authorName: s.participant?.name || "RepoRally Builder",
            createdAt: s.createdAt.toISOString(),
          };

          if (s.id) allSubsMap.set(s.id, parsed);
          if (s.participant?.ticketNumber) {
            allSubsMap.set(`ticket:${s.participant.ticketNumber.toUpperCase()}`, parsed);
          }
          if (s.teamId) {
            allSubsMap.set(`teamId:${s.teamId}`, parsed);
          }
          if (s.team?.name) {
            allSubsMap.set(`teamName:${s.team.name.toLowerCase()}`, parsed);
          }
        }
      } catch (subErr) {
        console.warn("[getParticipantsForHackathon] Submissions query notice:", subErr);
      }

      for (const p of dbParts) {
        const teamCode = p.team?.inviteCode || undefined;
        const teamName = p.team?.name || undefined;
        const teammates = p.team?.participants
          ? p.team.participants.map((m) => ({
              name: m.name,
              roleTitle: m.roleTitle,
              avatarUrl: m.avatarUrl || undefined,
            }))
          : undefined;

        // Try direct relation, then by ticket, teamId, or teamName
        const sub = p.submissions && p.submissions.length > 0 ? p.submissions[0] : undefined;
        const cert = p.certificates && p.certificates.length > 0 ? p.certificates[0] : undefined;

        let parsedSub: HackathonSubmission | undefined = sub
          ? {
              id: sub.id,
              hackathonId: p.hackathon?.slug || p.hackathonId,
              ticketNumber: p.ticketNumber,
              teamName: teamName,
              trackId: sub.trackId || "general",
              title: sub.title,
              tagline: sub.tagline,
              description: sub.description,
              repoUrl: sub.repoUrl,
              demoUrl: sub.demoUrl || undefined,
              pitchDeckUrl: sub.pitchDeckUrl || undefined,
              videoUrl: sub.videoUrl || undefined,
              gammaUrl: sub.gammaUrl || undefined,
              buildLogUrl: sub.buildLogUrl || undefined,
              techStack: (sub.techStack as string[]) || [],
              authorName: p.name,
              createdAt: sub.createdAt.toISOString(),
            }
          : undefined;

        if (!parsedSub) {
          parsedSub =
            allSubsMap.get(`ticket:${p.ticketNumber.toUpperCase()}`) ||
            (p.teamId ? allSubsMap.get(`teamId:${p.teamId}`) : undefined) ||
            (teamName ? allSubsMap.get(`teamName:${teamName.toLowerCase()}`) : undefined);
        }

        let certTitle = cert?.title;
        if (cert) {
          const resolvedHackId = p.hackathon?.slug || p.hackathonId;
          certTitle = await resolveDynamicCertTitle(cert.title, resolvedHackId, p.hackathon?.title);
        }

        const parsedCert: HackathonCertificate | undefined = cert
          ? {
              id: cert.id,
              certNumber: cert.certNumber,
              hackathonId: p.hackathon?.slug || p.hackathonId,
              participantId: p.id,
              ticketNumber: p.ticketNumber,
              type: cert.type as CertificateType,
              title: certTitle || cert.title,
              awardTitle: cert.awardTitle,
              recipientName: cert.recipientName,
              projectName: cert.projectName || parsedSub?.title || undefined,
              teamName: cert.teamName || teamName || undefined,
              trackName: cert.trackName || parsedSub?.trackId || undefined,
              rank: cert.rank || undefined,
              issuedAt: cert.issuedAt.toISOString(),
              verificationUrl: `/verify/${cert.certNumber}`,
            }
          : undefined;

        const mapped: HackathonParticipant = {
          id: p.id,
          hackathonId: p.hackathon?.slug || p.hackathonId,
          ticketNumber: p.ticketNumber,
          name: p.name,
          email: p.email,
          roleTitle: p.roleTitle,
          bio: p.bio || undefined,
          discordHandle: p.discordHandle || undefined,
          twitterHandle: p.twitterHandle || undefined,
          avatarUrl: p.avatarUrl || undefined,
          themeStyle: (p.themeStyle || "lime") as any,
          isCaptain: p.isCaptain,
          teamId: p.teamId || undefined,
          teamName,
          teamCode,
          teammates,
          submission: parsedSub,
          certificate: parsedCert,
          createdAt: p.createdAt.toISOString(),
        };

        map.set(p.ticketNumber.toUpperCase(), mapped);
      }
    } catch (e) {
      console.warn("[getParticipantsForHackathon] DB query notice:", e);
    }
  }

  // 2. Merge with disk participants (strictly for this specific hackathon only)
  const diskList = loadPersistedParticipants();
  for (const p of diskList) {
    if (matchesHackathon(p.hackathonId) && !map.has(p.ticketNumber.toUpperCase())) {
      map.set(p.ticketNumber.toUpperCase(), p);
    }
  }

  // 3. Merge with in-memory store (strictly for this specific hackathon only)
  for (const p of memoryStore.participants.values()) {
    if (matchesHackathon(p.hackathonId) && !map.has(p.ticketNumber.toUpperCase())) {
      map.set(p.ticketNumber.toUpperCase(), p);
    }
  }

  // 4. Ensure all participants have their submission mapped from disk/allSubs
  const allSubs = loadPersistedSubmissions();
  for (const p of map.values()) {
    if (!p.submission) {
      const match =
        allSubs.find(
          (s) =>
            matchesHackathon(s.hackathonId) &&
            (s.ticketNumber?.toUpperCase() === p.ticketNumber.toUpperCase() ||
              (p.teamName && s.teamName && s.teamName.toLowerCase() === p.teamName.toLowerCase()))
        ) ||
        allSubsMap.get(`ticket:${p.ticketNumber.toUpperCase()}`) ||
        (p.teamId ? allSubsMap.get(`teamId:${p.teamId}`) : undefined) ||
        (p.teamName ? allSubsMap.get(`teamName:${p.teamName.toLowerCase()}`) : undefined);

      if (match) {
        p.submission = match;
      }
    }
  }

  return Array.from(map.values());
}

/**
 * Load persisted teams from disk.
 */
export function loadPersistedTeams(): HackathonTeam[] {
  try {
    ensureDirectoryExists();
    if (!fs.existsSync(TEAMS_FILE)) return [];
    const raw = fs.readFileSync(TEAMS_FILE, "utf-8");
    if (!raw.trim()) return [];
    return JSON.parse(raw) as HackathonTeam[];
  } catch {
    return [];
  }
}

/**
 * Persist a team to disk and DB.
 */
export function persistTeam(team: HackathonTeam): void {
  // 1. Update memory store
  memoryStore.teams.set(team.inviteCode.toUpperCase(), team);

  // 2. Disk write (sync)
  try {
    ensureDirectoryExists();
    const current = loadPersistedTeams();
    const idx = current.findIndex(
      (t) => t.inviteCode.toUpperCase() === team.inviteCode.toUpperCase() || t.id === team.id
    );
    if (idx >= 0) {
      current[idx] = team;
    } else {
      current.push(team);
    }
    fs.writeFileSync(TEAMS_FILE, JSON.stringify(current, null, 2), "utf-8");
  } catch (error) {
    console.error("Failed to save team to disk:", error);
  }

  // 3. Fire-and-forget DB sync
  persistTeamToDb(team).catch(() => {});
}

/**
 * Persist a team to Postgres (awaitable).
 */
export async function persistTeamToDb(team: HackathonTeam): Promise<void> {
  if (!isDbAvailable() || !team.inviteCode || !team.name) return;
  try {
    const hackathonId = await getHackathonDbId(team.hackathonId);
    await prisma.hackathonTeam.upsert({
      where: { inviteCode: team.inviteCode.trim().replace(/^#/, "").toUpperCase() },
      update: { name: team.name.trim(), tagline: team.tagline || null, hackathonId },
      create: {
        id: team.id || newId("team"),
        hackathonId,
        name: team.name.trim(),
        tagline: team.tagline || null,
        inviteCode: team.inviteCode.trim().replace(/^#/, "").toUpperCase(),
      },
    });
  } catch (err) {
    console.warn("[persistTeamToDb] DB upsert error:", err);
  }
}

/**
 * Find a team by its unique invite code (disk fallback only).
 */
export function getPersistedTeamByCode(code: string): HackathonTeam | null {
  if (!code) return null;
  const clean = code.trim().replace(/^#/, "").toUpperCase();
  const teams = loadPersistedTeams();
  return teams.find((t) => t.inviteCode && t.inviteCode.toUpperCase() === clean) || null;
}

/**
 * Find a team by invite code — tries Postgres first (case-insensitive), falls back to memory, then disk.
 */
export async function getTeamByCode(code: string, _hackathonIdOrSlug?: string): Promise<HackathonTeam | null> {
  if (!code) return null;
  const clean = code.trim().replace(/^#/, "").toUpperCase();
  if (!clean) return null;

  // 1. Try Postgres DB first (case-insensitive query, source of truth)
  if (isDbAvailable()) {
    try {
      await ensureTablesExist();
      const dbTeam = await prisma.hackathonTeam.findFirst({
        where: {
          inviteCode: { equals: clean, mode: "insensitive" },
        },
        include: {
          hackathon: true,
          participants: {
            orderBy: { createdAt: "asc" },
          },
        },
      });

      if (dbTeam) {
        const captain = dbTeam.participants.find((p) => p.isCaptain) || dbTeam.participants[0];
        const teamObj: HackathonTeam = {
          id: dbTeam.id,
          hackathonId: dbTeam.hackathonId,
          name: dbTeam.name,
          inviteCode: dbTeam.inviteCode.toUpperCase(),
          captainId: captain?.ticketNumber || "",
          members: dbTeam.participants.map((p) => ({
            id: p.id,
            hackathonId: p.hackathonId,
            ticketNumber: p.ticketNumber,
            name: p.name,
            email: p.email,
            roleTitle: p.roleTitle,
            bio: p.bio ?? undefined,
            discordHandle: p.discordHandle ?? undefined,
            twitterHandle: p.twitterHandle ?? undefined,
            avatarUrl: p.avatarUrl ?? undefined,
            themeStyle: (p.themeStyle as HackathonTheme) || "lime",
            isCaptain: p.isCaptain,
            teamId: dbTeam.id,
            teamName: dbTeam.name,
            teamCode: dbTeam.inviteCode.toUpperCase(),
            createdAt: p.createdAt.toISOString(),
          })),
          createdAt: dbTeam.createdAt.toISOString(),
        };

        // Cache into memory & disk
        memoryStore.teams.set(clean, teamObj);
        memoryStore.teams.set(dbTeam.inviteCode.toUpperCase(), teamObj);
        writeToDiskTeam(teamObj);
        return teamObj;
      }
    } catch (e) {
      console.error("[getTeamByCode] DB error querying team:", e);
    }
  }

  // 2. Check memory store
  for (const [k, v] of memoryStore.teams.entries()) {
    if (k.toUpperCase() === clean || v.inviteCode.toUpperCase() === clean) {
      return v;
    }
  }

  // 3. Disk fallback
  const diskTeams = loadPersistedTeams();
  const diskTeam = diskTeams.find((t) => t.inviteCode && t.inviteCode.toUpperCase() === clean);
  if (diskTeam) {
    memoryStore.teams.set(clean, diskTeam);
    return diskTeam;
  }

  return null;
}

function writeToDiskTeam(team: HackathonTeam) {
  try {
    ensureDirectoryExists();
    const current = loadPersistedTeams();
    const idx = current.findIndex(
      (t) => t.inviteCode.toUpperCase() === team.inviteCode.toUpperCase() || t.id === team.id
    );
    if (idx >= 0) {
      current[idx] = team;
    } else {
      current.push(team);
    }
    fs.writeFileSync(TEAMS_FILE, JSON.stringify(current, null, 2), "utf-8");
  } catch (e) {
    console.warn("writeToDiskTeam error:", e);
  }
}

/**
 * Add a participant to a team. Works with both in-memory participant objects
 * (during registration) and ticket-number lookups (post-registration joins).
 */
const MAX_TEAM_SIZE = 4;
const TEAM_FULL = "This squad has reached the maximum number of members (4).";

export async function addMemberToTeam(params: {
  teamCode: string;
  participantTicket?: string;
  participantObj?: HackathonParticipant;
  hackathonId?: string;
}): Promise<{ success: boolean; team?: HackathonTeam; participant?: HackathonParticipant; error?: string }> {
  const rawCode = params.teamCode || "";
  const code = rawCode.trim().replace(/^#/, "").toUpperCase();
  if (!code) {
    return { success: false, error: "Please enter a valid team invite code." };
  }

  // Look up team from DB first, then memory & disk
  const team = await getTeamByCode(code, params.hackathonId);
  if (!team) {
    return {
      success: false,
      error: `Team with invite code "${code}" was not found. Please check the code and try again.`,
    };
  }

  let participant = params.participantObj;
  if (!participant && params.participantTicket) {
    const cleanTicket = params.participantTicket.trim().replace(/^#/, "").toUpperCase();
    participant =
      memoryStore.participants.get(cleanTicket) ||
      getPersistedParticipantByTicket(cleanTicket) ||
      undefined;

    if (!participant && isDbAvailable()) {
      try {
        const dbP = await prisma.hackathonParticipant.findFirst({
          where: {
            ticketNumber: { equals: cleanTicket, mode: "insensitive" },
          },
        });
        if (dbP) {
          participant = {
            id: dbP.id,
            hackathonId: dbP.hackathonId,
            ticketNumber: dbP.ticketNumber,
            name: dbP.name,
            email: dbP.email,
            roleTitle: dbP.roleTitle,
            bio: dbP.bio ?? undefined,
            discordHandle: dbP.discordHandle ?? undefined,
            twitterHandle: dbP.twitterHandle ?? undefined,
            avatarUrl: dbP.avatarUrl ?? undefined,
            themeStyle: (dbP.themeStyle as HackathonTheme) || "lime",
            isCaptain: dbP.isCaptain,
            teamId: dbP.teamId ?? undefined,
            createdAt: dbP.createdAt.toISOString(),
          };
        }
      } catch (e) {
        console.warn("Could not find participant in DB:", e);
      }
    }
  }

  if (!participant) {
    return { success: false, error: "Participant not found." };
  }

  // Check if already a member
  const alreadyMember = team.members.some(
    (m) =>
      m.ticketNumber.toUpperCase() === participant!.ticketNumber.toUpperCase() ||
      (participant!.email && m.email && m.email.trim().toLowerCase() === participant!.email.trim().toLowerCase())
  );

  // Check capacity (max 4 builders per squad)
  if (!alreadyMember && team.members.length >= MAX_TEAM_SIZE) {
    return { success: false, error: TEAM_FULL };
  }

  // Update participant squad fields
  participant.teamId = team.id;
  participant.teamName = team.name;
  participant.teamCode = team.inviteCode.toUpperCase();
  participant.isCaptain = !!(
    team.captainId && team.captainId.toUpperCase() === participant.ticketNumber.toUpperCase()
  );

  // Add to team members list if not already present
  if (!alreadyMember) {
    team.members.push({ ...participant, isCaptain: participant.isCaptain });
  }

  // DB: persist team and participant link in PostgreSQL (awaited)
  if (isDbAvailable()) {
    try {
      const hackathonDbId = await getHackathonDbId(params.hackathonId || team.hackathonId);

      // Ensure team exists in DB
      const dbTeam = await prisma.hackathonTeam.upsert({
        where: { inviteCode: team.inviteCode.toUpperCase() },
        update: {
          name: team.name,
          hackathonId: hackathonDbId,
        },
        create: {
          hackathonId: hackathonDbId,
          name: team.name,
          inviteCode: team.inviteCode.toUpperCase(),
        },
      });

      team.id = dbTeam.id;
      participant.teamId = dbTeam.id;

      // Update participant's teamId in DB
      const ticket = participant.ticketNumber.trim().toUpperCase();
      const joiner = participant;
      const joined = await prisma.$transaction(async (tx) => {
        // Joins to the same squad queue up here.
        await tx.$queryRaw`SELECT "id" FROM "HackathonTeam" WHERE "id" = ${dbTeam.id} FOR UPDATE`;
        const others = await tx.hackathonParticipant.count({ where: { teamId: dbTeam.id, ticketNumber: { not: ticket } } });
        if (others >= MAX_TEAM_SIZE) return false;
        await tx.hackathonParticipant.upsert({
        where: { ticketNumber: participant.ticketNumber.trim().toUpperCase() },
        update: {
          teamId: dbTeam.id,
          isCaptain: participant.isCaptain,
          hackathonId: hackathonDbId,
        },
        create: {
          id: participant.id || newId("part"),
          hackathonId: hackathonDbId,
          ticketNumber: participant.ticketNumber.trim().toUpperCase(),
          name: participant.name.trim(),
          email: participant.email?.trim() || "",
          roleTitle: participant.roleTitle?.trim() || "Fullstack & AI Engineer",
          bio: participant.bio?.trim() || null,
          discordHandle: participant.discordHandle?.trim() || null,
          twitterHandle: participant.twitterHandle?.trim() || null,
          avatarUrl: participant.avatarUrl || null,
          themeStyle: participant.themeStyle || "lime",
          isCaptain: participant.isCaptain,
          teamId: dbTeam.id,
        },
      });
        return true;
      });
      if (!joined) return { success: false, error: TEAM_FULL };

      // Refetch full roster from DB
      const dbMembers = await prisma.hackathonParticipant.findMany({
        where: { teamId: dbTeam.id },
        orderBy: { createdAt: "asc" },
      });

      if (dbMembers.length > 0) {
        team.members = dbMembers.map((p) => ({
          id: p.id,
          hackathonId: p.hackathonId,
          ticketNumber: p.ticketNumber,
          name: p.name,
          email: p.email,
          roleTitle: p.roleTitle,
          bio: p.bio ?? undefined,
          discordHandle: p.discordHandle ?? undefined,
          twitterHandle: p.twitterHandle ?? undefined,
          avatarUrl: p.avatarUrl ?? undefined,
          themeStyle: (p.themeStyle as HackathonTheme) || "lime",
          isCaptain: p.isCaptain,
          teamId: dbTeam.id,
          teamName: dbTeam.name,
          teamCode: dbTeam.inviteCode.toUpperCase(),
          createdAt: p.createdAt.toISOString(),
        }));
      }
      console.info(`[addMemberToTeam] Successfully added ${participant.name} to team "${dbTeam.name}" in DB.`);
    } catch (e: any) {
      console.error("[addMemberToTeam] DB error:", e);
      return { success: false, error: "Failed to join team in database: " + (e?.message || "Unknown error") };
    }
  }

  const squadRoster = team.members.map((m) => ({
    name: m.name,
    roleTitle: m.roleTitle,
    avatarUrl: m.avatarUrl,
  }));
  participant.teammates = squadRoster;

  // Persist everywhere
  persistTeam(team);
  persistParticipant(participant);
  syncTeamParticipants(team);

  return { success: true, team, participant };
}

/**
 * Create a new team and assign the creator as Captain.
 */
export async function createNewTeam(params: {
  teamName: string;
  creatorTicket?: string;
  creatorParticipant?: HackathonParticipant;
  hackathonId?: string;
}): Promise<{ success: boolean; team?: HackathonTeam; participant?: HackathonParticipant; error?: string }> {
  const name = params.teamName?.trim();
  if (!name) return { success: false, error: "Team name is required." };

  let creator = params.creatorParticipant;
  if (!creator && params.creatorTicket) {
    const cleanTicket = params.creatorTicket.trim().replace(/^#/, "").toUpperCase();
    creator =
      memoryStore.participants.get(cleanTicket) ||
      getPersistedParticipantByTicket(cleanTicket) ||
      undefined;

    if (!creator && isDbAvailable()) {
      try {
        const dbP = await prisma.hackathonParticipant.findFirst({
          where: {
            ticketNumber: { equals: cleanTicket, mode: "insensitive" },
          },
        });
        if (dbP) {
          creator = {
            id: dbP.id,
            hackathonId: dbP.hackathonId,
            ticketNumber: dbP.ticketNumber,
            name: dbP.name,
            email: dbP.email,
            roleTitle: dbP.roleTitle,
            bio: dbP.bio ?? undefined,
            discordHandle: dbP.discordHandle ?? undefined,
            twitterHandle: dbP.twitterHandle ?? undefined,
            avatarUrl: dbP.avatarUrl ?? undefined,
            themeStyle: (dbP.themeStyle as HackathonTheme) || "lime",
            isCaptain: dbP.isCaptain,
            teamId: dbP.teamId ?? undefined,
            createdAt: dbP.createdAt.toISOString(),
          };
        }
      } catch (e) {
        console.warn("Could not find creator in DB:", e);
      }
    }
  }

  if (!creator) return { success: false, error: "Creator participant not found." };

  // Generate unique invite code (e.g. TEAM-3508 or HACK-8921)
  const prefix = name.replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase() || "TEAM";
  let inviteCode = `${prefix}-${randomCode(6)}`;

  // Ensure uniqueness in DB
  if (isDbAvailable()) {
    try {
      let attempts = 0;
      while (attempts < 5) {
        const exists = await prisma.hackathonTeam.findFirst({
          where: { inviteCode: { equals: inviteCode, mode: "insensitive" } },
        });
        if (!exists) break;
        inviteCode = `${prefix}-${randomCode(6)}`;
        attempts++;
      }
    } catch {}
  }

  const teamId = newId("team");

  // Update creator
  creator.teamId = teamId;
  creator.teamName = name;
  creator.teamCode = inviteCode;
  creator.isCaptain = true;
  creator.teammates = [{ name: creator.name, roleTitle: creator.roleTitle, avatarUrl: creator.avatarUrl }];

  const newTeam: HackathonTeam = {
    id: teamId,
    hackathonId: params.hackathonId || creator.hackathonId || FALLBACK_HACKATHON_ID,
    name,
    inviteCode,
    captainId: creator.ticketNumber,
    members: [{ ...creator }],
    createdAt: new Date().toISOString(),
  };

  // DB: upsert hackathon → team → participant (sequential, all awaited)
  if (isDbAvailable()) {
    try {
      const hackathonDbId = await getHackathonDbId(params.hackathonId || creator.hackathonId);

      const dbTeam = await prisma.hackathonTeam.upsert({
        where: { inviteCode: inviteCode.toUpperCase() },
        update: {
          name: name.trim(),
          hackathonId: hackathonDbId,
        },
        create: {
          hackathonId: hackathonDbId,
          name: name.trim(),
          inviteCode: inviteCode.toUpperCase(),
        },
      });

      newTeam.id = dbTeam.id;
      creator.teamId = dbTeam.id;

      await prisma.hackathonParticipant.upsert({
        where: { ticketNumber: creator.ticketNumber.trim().toUpperCase() },
        update: {
          teamId: dbTeam.id,
          isCaptain: true,
          hackathonId: hackathonDbId,
        },
        create: {
          id: creator.id || newId("part"),
          hackathonId: hackathonDbId,
          ticketNumber: creator.ticketNumber.trim().toUpperCase(),
          name: creator.name.trim(),
          email: creator.email?.trim() || "",
          roleTitle: creator.roleTitle?.trim() || "Fullstack & AI Engineer",
          bio: creator.bio?.trim() || null,
          discordHandle: creator.discordHandle?.trim() || null,
          twitterHandle: creator.twitterHandle?.trim() || null,
          avatarUrl: creator.avatarUrl || null,
          themeStyle: creator.themeStyle || "lime",
          isCaptain: true,
          teamId: dbTeam.id,
        },
      });
      console.info(`[createNewTeam] Successfully created team "${dbTeam.name}" (${dbTeam.inviteCode}) in DB.`);
    } catch (e: any) {
      console.error("[createNewTeam] DB persistence error:", e);
      return { success: false, error: "Failed to create team in database: " + (e?.message || "Unknown error") };
    }
  }

  // Memory & Disk cache
  persistTeam(newTeam);
  persistParticipant(creator);

  return { success: true, team: newTeam, participant: creator };
}

/**
 * Leave current team and revert to Solo Builder.
 */
export async function leaveCurrentTeam(participantTicket: string): Promise<{ success: boolean; error?: string }> {
  const clean = participantTicket.trim().replace(/^#/, "").toUpperCase();
  const participant =
    memoryStore.participants.get(clean) ||
    getPersistedParticipantByTicket(clean);

  if (!participant || (!participant.teamCode && !participant.teamId)) {
    return { success: false, error: "Participant is not currently in a team." };
  }

  const oldCode = participant.teamCode;
  const oldTeamId = participant.teamId;

  if (isDbAvailable()) {
    try {
      await prisma.hackathonParticipant.update({
        where: { ticketNumber: clean },
        data: { teamId: null, isCaptain: false },
      });
    } catch (e) {
      console.warn("[leaveCurrentTeam] DB error:", e);
    }
  }

  if (oldCode || oldTeamId) {
    const team =
      (oldCode ? await getTeamByCode(oldCode) : null) ||
      loadPersistedTeams().find((t) => t.id === oldTeamId) ||
      null;

    if (team) {
      team.members = team.members.filter((m) => m.ticketNumber.toUpperCase() !== clean);
      if (team.captainId?.toUpperCase() === clean && team.members.length > 0) {
        team.captainId = team.members[0].ticketNumber;
        team.members[0].isCaptain = true;
      }
      persistTeam(team);
      syncTeamParticipants(team);
    }
  }

  participant.teamId = undefined;
  participant.teamName = undefined;
  participant.teamCode = undefined;
  participant.isCaptain = false;
  participant.teammates = undefined;
  persistParticipant(participant);

  return { success: true };
}

/**
 * Synchronize teammates list across all participants belonging to a team.
 */
export function syncTeamParticipants(team: HackathonTeam) {
  try {
    const squadRoster = team.members.map((m) => ({
      name: m.name,
      roleTitle: m.roleTitle,
      avatarUrl: m.avatarUrl,
    }));

    // Update memoryStore
    for (const p of memoryStore.participants.values()) {
      if (p.teamCode && p.teamCode.toUpperCase() === team.inviteCode.toUpperCase()) {
        p.teamName = team.name;
        p.teamId = team.id;
        p.teammates = squadRoster;
      }
    }

    // Update disk JSON
    const participants = loadPersistedParticipants();
    let changed = false;
    for (const p of participants) {
      if (p.teamCode && p.teamCode.toUpperCase() === team.inviteCode.toUpperCase()) {
        p.teamName = team.name;
        p.teamId = team.id;
        p.teammates = squadRoster;
        changed = true;
      }
    }

    if (changed) {
      fs.writeFileSync(PARTICIPANTS_FILE, JSON.stringify(participants, null, 2), "utf-8");
    }
  } catch (e) {
    console.warn("[syncTeamParticipants] error:", e);
  }
}

// ── Certificates Store ──────────────────────────────────────────

/**
 * Load all persisted certificates from disk.
 */
export function loadPersistedCertificates(): HackathonCertificate[] {
  try {
    ensureDirectoryExists();
    if (!fs.existsSync(CERTIFICATES_FILE)) return [];
    const data = fs.readFileSync(CERTIFICATES_FILE, "utf-8");
    if (!data.trim()) return [];
    return JSON.parse(data);
  } catch (e) {
    console.warn("[loadPersistedCertificates] Error:", e);
    return [];
  }
}

/**
 * Persist a certificate to memory, disk JSON, and Prisma DB.
 */
export async function persistCertificate(cert: HackathonCertificate): Promise<HackathonCertificate> {
  // 1. Update in-memory map
  memoryStore.certificates.set(cert.certNumber.toUpperCase(), cert);
  memoryStore.certificates.set(cert.ticketNumber.toUpperCase(), cert);

  // 2. Persist to disk JSON
  try {
    ensureDirectoryExists();
    const list = loadPersistedCertificates();
    const idx = list.findIndex(
      (c) =>
        c.certNumber.toUpperCase() === cert.certNumber.toUpperCase() ||
        c.ticketNumber.toUpperCase() === cert.ticketNumber.toUpperCase()
    );
    if (idx >= 0) {
      list[idx] = cert;
    } else {
      list.push(cert);
    }
    fs.writeFileSync(CERTIFICATES_FILE, JSON.stringify(list, null, 2), "utf-8");
  } catch (e) {
    console.warn("[persistCertificate] Disk write error:", e);
  }

  // 3. Persist to Prisma DB
  if (isDbAvailable()) {
    try {
      await ensureTablesExist();
      const realHackathonId = await getHackathonDbId(cert.hackathonId);
      await prisma.hackathonCertificate.upsert({
        where: { certNumber: cert.certNumber },
        update: {
          type: cert.type as any,
          title: cert.title,
          awardTitle: cert.awardTitle,
          recipientName: cert.recipientName,
          projectName: cert.projectName || null,
          teamName: cert.teamName || null,
          trackName: cert.trackName || null,
          rank: cert.rank || null,
          issuedAt: new Date(cert.issuedAt),
        },
        create: {
          certNumber: cert.certNumber,
          hackathonId: realHackathonId,
          participantId: cert.participantId,
          userId: cert.userId || null,
          type: cert.type as any,
          title: cert.title,
          awardTitle: cert.awardTitle,
          recipientName: cert.recipientName,
          projectName: cert.projectName || null,
          teamName: cert.teamName || null,
          trackName: cert.trackName || null,
          rank: cert.rank || null,
          issuedAt: new Date(cert.issuedAt),
        },
      });
    } catch (e) {
      console.warn("[persistCertificate] DB write error:", e);
    }
  }

  return cert;
}

/**
 * Resolve and dynamically correct certificate titles for non-flagship hackathons.
 */
export async function resolveDynamicCertTitle(
  rawCertTitle: string,
  hackathonSlugOrId?: string,
  dbHackathonTitle?: string | null
): Promise<string> {
  const clean = (hackathonSlugOrId || "").trim().toLowerCase().replace(/^gh-/, "");
  const isFlagship =
    !clean ||
    clean === "shipathon-2026" ||
    clean === "shipathon" ||
    clean === "active" ||
    clean === "current";

  if (isFlagship) {
    return "RepoRally Global Shipathon 2026";
  }

  if (dbHackathonTitle && !dbHackathonTitle.toLowerCase().includes("global shipathon")) {
    return dbHackathonTitle;
  }

  if (rawCertTitle && !rawCertTitle.toLowerCase().includes("global shipathon")) {
    return rawCertTitle;
  }

  return await getHackathonTitle(hackathonSlugOrId);
}

/**
 * Retrieve a certificate by its unique certNumber (e.g. "GH-2026-PART-8F92").
 */
export async function getCertificateByNumber(certNumber: string): Promise<HackathonCertificate | null> {
  const clean = certNumber.trim().toUpperCase();
  // 1. Check memory
  const fromMem = memoryStore.certificates.get(clean);
  if (fromMem) {
    const resolvedTitle = await resolveDynamicCertTitle(fromMem.title, fromMem.hackathonId);
    return { ...fromMem, title: resolvedTitle };
  }

  // 2. Check disk
  const fromDisk = loadPersistedCertificates().find((c) => c.certNumber.toUpperCase() === clean);
  if (fromDisk) {
    const resolvedTitle = await resolveDynamicCertTitle(fromDisk.title, fromDisk.hackathonId);
    const updated = { ...fromDisk, title: resolvedTitle };
    memoryStore.certificates.set(clean, updated);
    return updated;
  }

  // 3. Check DB
  if (isDbAvailable()) {
    try {
      await ensureTablesExist();
      const fromDb = await prisma.hackathonCertificate.findUnique({
        where: { certNumber: clean },
        include: { participant: true, hackathon: true },
      });
      if (fromDb) {
        const resolvedHackId = fromDb.hackathon?.slug || fromDb.hackathonId;
        const resolvedTitle = await resolveDynamicCertTitle(
          fromDb.title,
          resolvedHackId,
          fromDb.hackathon?.title
        );

        // Self-heal DB row if title was previously stored as generic flagship name
        if (fromDb.title !== resolvedTitle && isDbAvailable()) {
          prisma.hackathonCertificate
            .update({
              where: { id: fromDb.id },
              data: { title: resolvedTitle },
            })
            .catch(() => {});
        }

        const cert: HackathonCertificate = {
          id: fromDb.id,
          certNumber: fromDb.certNumber,
          hackathonId: resolvedHackId,
          participantId: fromDb.participantId,
          ticketNumber: fromDb.participant?.ticketNumber || "",
          userId: fromDb.userId || undefined,
          type: fromDb.type as CertificateType,
          title: resolvedTitle,
          awardTitle: fromDb.awardTitle,
          recipientName: fromDb.recipientName,
          roleTitle: fromDb.participant?.roleTitle || undefined,
          projectName: fromDb.projectName || undefined,
          teamName: fromDb.teamName || undefined,
          trackName: fromDb.trackName || undefined,
          rank: fromDb.rank || undefined,
          issuedAt: fromDb.issuedAt.toISOString(),
          verificationUrl: `/verify/${fromDb.certNumber}`,
        };
        memoryStore.certificates.set(clean, cert);
        return cert;
      }
    } catch (e) {
      console.warn("[getCertificateByNumber] DB fetch error:", e);
    }
  }

  return null;
}

/**
 * Retrieve a certificate for a participant by ticket number.
 */
export async function getCertificateByTicket(ticketNumber: string): Promise<HackathonCertificate | null> {
  const clean = ticketNumber.trim().toUpperCase();
  // 1. Check memory
  const fromMem = memoryStore.certificates.get(clean);
  if (fromMem) {
    const resolvedTitle = await resolveDynamicCertTitle(fromMem.title, fromMem.hackathonId);
    return { ...fromMem, title: resolvedTitle };
  }

  // 2. Check DB directly
  if (isDbAvailable()) {
    try {
      await ensureTablesExist();
      const fromDb = await prisma.hackathonCertificate.findFirst({
        where: {
          OR: [
            { participant: { ticketNumber: clean } },
            { certNumber: clean },
            { participantId: clean },
          ],
        },
        include: {
          participant: true,
          hackathon: true,
        },
        orderBy: { issuedAt: "desc" },
      });

      if (fromDb) {
        const resolvedHackId = fromDb.hackathon?.slug || fromDb.hackathonId;
        const resolvedTitle = await resolveDynamicCertTitle(
          fromDb.title,
          resolvedHackId,
          fromDb.hackathon?.title
        );

        // Self-heal DB row if title was previously stored as generic flagship name
        if (fromDb.title !== resolvedTitle && isDbAvailable()) {
          prisma.hackathonCertificate
            .update({
              where: { id: fromDb.id },
              data: { title: resolvedTitle },
            })
            .catch(() => {});
        }

        const cert: HackathonCertificate = {
          id: fromDb.id,
          certNumber: fromDb.certNumber,
          hackathonId: resolvedHackId,
          participantId: fromDb.participantId,
          ticketNumber: fromDb.participant?.ticketNumber || clean,
          userId: fromDb.userId || undefined,
          type: fromDb.type as CertificateType,
          title: resolvedTitle,
          awardTitle: fromDb.awardTitle,
          recipientName: fromDb.recipientName,
          roleTitle: fromDb.participant?.roleTitle || undefined,
          projectName: fromDb.projectName || undefined,
          teamName: fromDb.teamName || undefined,
          trackName: fromDb.trackName || undefined,
          rank: fromDb.rank || undefined,
          issuedAt: fromDb.issuedAt.toISOString(),
          verificationUrl: `/verify/${fromDb.certNumber}`,
        };
        memoryStore.certificates.set(clean, cert);
        memoryStore.certificates.set(fromDb.certNumber.toUpperCase(), cert);
        return cert;
      }
    } catch (e) {
      console.warn("[getCertificateByTicket] DB fetch error:", e);
    }
  }

  // 3. Check disk
  const fromDisk = loadPersistedCertificates().find(
    (c) => c.ticketNumber.toUpperCase() === clean || c.certNumber.toUpperCase() === clean
  );
  if (fromDisk) {
    const resolvedTitle = await resolveDynamicCertTitle(fromDisk.title, fromDisk.hackathonId);
    const updated = { ...fromDisk, title: resolvedTitle };
    memoryStore.certificates.set(clean, updated);
    return updated;
  }

  return null;
}

/**
 * Get all certificates issued for a hackathon.
 */
export async function getCertificatesForHackathon(hackathonIdOrSlug: string): Promise<HackathonCertificate[]> {
  const target = (hackathonIdOrSlug || "shipathon-2026").trim();
  const cleanSlug = target.replace(/^gh-/, "");
  const isFlagship = cleanSlug === "shipathon-2026" || cleanSlug === "shipathon" || target === "active" || target === "current";

  function matchesHackathon(cHackId?: string | null): boolean {
    if (!cHackId) return isFlagship;
    const cleanC = cHackId.replace(/^gh-/, "").toLowerCase();
    if (isFlagship) {
      return cleanC === "shipathon-2026" || cleanC === "shipathon" || cleanC === "active" || cleanC === "current";
    }
    return cleanC === cleanSlug.toLowerCase();
  }

  const map = new Map<string, HackathonCertificate>();

  if (isDbAvailable()) {
    try {
      await ensureTablesExist();
      const realHackathonId = await getHackathonDbId(hackathonIdOrSlug);
      const dbCerts = await prisma.hackathonCertificate.findMany({
        where: isFlagship
          ? {
              OR: [
                { hackathonId: realHackathonId },
                { hackathon: { slug: cleanSlug } },
                { hackathon: { slug: "shipathon-2026" } },
              ],
            }
          : {
              OR: [
                { hackathonId: realHackathonId },
                { hackathon: { slug: cleanSlug } },
                { hackathonId: cleanSlug },
                { hackathonId: `gh-${cleanSlug}` },
              ],
            },
        include: { participant: true, hackathon: true },
        orderBy: { issuedAt: "desc" },
      });

      for (const c of dbCerts) {
        const resolvedHackId = c.hackathon?.slug || c.hackathonId;
        const resolvedTitle = await resolveDynamicCertTitle(
          c.title,
          resolvedHackId,
          c.hackathon?.title
        );

        if (c.title !== resolvedTitle && isDbAvailable()) {
          prisma.hackathonCertificate
            .update({
              where: { id: c.id },
              data: { title: resolvedTitle },
            })
            .catch(() => {});
        }

        map.set(c.certNumber, {
          id: c.id,
          certNumber: c.certNumber,
          hackathonId: resolvedHackId,
          participantId: c.participantId,
          ticketNumber: c.participant?.ticketNumber || "",
          userId: c.userId || undefined,
          type: c.type as CertificateType,
          title: resolvedTitle,
          awardTitle: c.awardTitle,
          recipientName: c.recipientName,
          roleTitle: c.participant?.roleTitle || undefined,
          projectName: c.projectName || undefined,
          teamName: c.teamName || undefined,
          trackName: c.trackName || undefined,
          rank: c.rank || undefined,
          issuedAt: c.issuedAt.toISOString(),
          verificationUrl: `/verify/${c.certNumber}`,
        });
      }
    } catch (e) {
      console.warn("[getCertificatesForHackathon] DB error:", e);
    }
  }

  const diskList = loadPersistedCertificates();
  for (const c of diskList) {
    if (matchesHackathon(c.hackathonId) && !map.has(c.certNumber)) {
      const resolvedTitle = await resolveDynamicCertTitle(c.title, c.hackathonId);
      map.set(c.certNumber, { ...c, title: resolvedTitle });
    }
  }

  for (const c of memoryStore.certificates.values()) {
    if (matchesHackathon(c.hackathonId) && !map.has(c.certNumber)) {
      const resolvedTitle = await resolveDynamicCertTitle(c.title, c.hackathonId);
      map.set(c.certNumber, { ...c, title: resolvedTitle });
    }
  }

  return Array.from(map.values());
}

/**
 * Resolve the dynamic display title for a hackathon.
 */
export async function getHackathonTitle(hackathonIdOrSlug?: string): Promise<string> {
  if (!hackathonIdOrSlug) return "RepoRally Global Shipathon 2026";
  const cleanSlug = hackathonIdOrSlug.trim().toLowerCase().replace(/^gh-/, "");
  const isFlagship =
    cleanSlug === "shipathon-2026" ||
    cleanSlug === "shipathon" ||
    hackathonIdOrSlug === "active" ||
    hackathonIdOrSlug === "current";
  if (isFlagship) return "RepoRally Global Shipathon 2026";

  // 1. Check PostgreSQL database
  if (isDbAvailable()) {
    try {
      const h = await prisma.hackathon.findFirst({
        where: {
          OR: [
            { slug: cleanSlug },
            { id: hackathonIdOrSlug },
            { id: `gh-${cleanSlug}` },
          ],
        },
        select: { title: true },
      });
      if (h?.title) return h.title;
    } catch {}
  }

  // 2. Check custom hackathons file
  try {
    const hackathonsFile = path.join(DATA_DIR, "hackathons.json");
    if (fs.existsSync(hackathonsFile)) {
      const raw = fs.readFileSync(hackathonsFile, "utf-8");
      if (raw.trim()) {
        const list = JSON.parse(raw);
        const match = list.find((h: any) => h.slug === cleanSlug || h.id === hackathonIdOrSlug || h.slug === hackathonIdOrSlug || h.id === `gh-${cleanSlug}`);
        if (match?.title) return match.title;
      }
    }
  } catch {}

  // 3. Check host proposals file
  try {
    const proposalsFile = path.join(DATA_DIR, "host-proposals.json");
    if (fs.existsSync(proposalsFile)) {
      const raw = fs.readFileSync(proposalsFile, "utf-8");
      if (raw.trim()) {
        const list = JSON.parse(raw);
        const match = list.find((p: any) => {
          if (p.status !== "APPROVED") return false;
          const pSlug = (p.hackathonTitle || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-");
          return pSlug === cleanSlug || p.id === hackathonIdOrSlug || p.refNumber === hackathonIdOrSlug;
        });
        if (match?.hackathonTitle) return match.hackathonTitle;
      }
    }
  } catch {}

  // 4. Fallback: Format from slug
  return cleanSlug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

/**
 * Auto-generate Participation Certificates for all registered participants of a hackathon.
 * Runs with ZERO manual admin intervention when a hackathon is closed/completed.
 */
export async function autoGenerateParticipationCertificates(
  hackathonIdOrSlug: string
): Promise<{ generated: number; total: number }> {
  if (isDbAvailable()) {
    return issueParticipationCertificates(hackathonIdOrSlug, await getHackathonTitle(hackathonIdOrSlug));
  }
  const participants = await getParticipantsForHackathon(hackathonIdOrSlug);
  const hackathonTitle = await getHackathonTitle(hackathonIdOrSlug);
  let generated = 0;

  for (const p of participants) {
    const existing = await getCertificateByTicket(p.ticketNumber);
    if (existing) continue;

    const eventTitle = p.hackathonId ? await getHackathonTitle(p.hackathonId) : hackathonTitle;

    // Generate unique verifiable certificate number
    const randomHex = randomCode(10);
    const certNumber = `GH-${new Date().getFullYear()}-PART-${randomHex}`;

    const cert: HackathonCertificate = {
      id: newId("cert"),
      certNumber,
      hackathonId: p.hackathonId || hackathonIdOrSlug,
      participantId: p.id,
      ticketNumber: p.ticketNumber,
      userId: p.id,
      type: "PARTICIPATION",
      title: eventTitle,
      awardTitle: "Certificate of Participation",
      recipientName: p.name || "RepoRally Builder",
      roleTitle: p.roleTitle || "Builder",
      projectName: p.submission?.title || undefined,
      teamName: p.teamName || undefined,
      trackName: p.submission?.trackId || undefined,
      issuedAt: new Date().toISOString(),
      verificationUrl: `/verify/${certNumber}`,
    };

    await persistCertificate(cert);
    p.certificate = cert;
    p.badges = Array.from(new Set([...(p.badges || []), "PARTICIPATION_2026"]));
    persistParticipant(p);
    generated++;
  }

  return { generated, total: participants.length };
}

/**
 * Admin Action: Issue or upgrade a special award certificate (1st place, 2nd, 3rd, track winner).
 */
export async function issueSpecialAward(params: {
  hackathonIdOrSlug: string;
  ticketNumber: string;
  type: CertificateType;
  awardTitle: string;
  rank?: number;
  trackName?: string;
}): Promise<HackathonCertificate> {
  const participant = await getParticipantByTicket(params.ticketNumber);
  if (!participant) {
    throw new Error(`Participant with ticket ${params.ticketNumber} not found.`);
  }

  const eventTitle = await getHackathonTitle(params.hackathonIdOrSlug || participant.hackathonId);

  const randomHex = randomCode(10);
  const typeCode =
    params.type === "WINNER_FIRST"
      ? "GOLD"
      : params.type === "WINNER_SECOND"
      ? "SILVER"
      : params.type === "WINNER_THIRD"
      ? "BRONZE"
      : params.type === "TRACK_WINNER"
      ? "TRACK"
      : "HONOR";

  const certNumber = `GH-${new Date().getFullYear()}-${typeCode}-${randomHex}`;

  const cert: HackathonCertificate = {
    id: newId("cert"),
    certNumber,
    hackathonId: participant.hackathonId || params.hackathonIdOrSlug,
    participantId: participant.id,
    ticketNumber: participant.ticketNumber,
    userId: participant.id,
    type: params.type,
    title: eventTitle,
    awardTitle: params.awardTitle,
    recipientName: participant.name || "RepoRally Winner",
    roleTitle: participant.roleTitle || "Lead Builder",
    projectName: participant.submission?.title || undefined,
    teamName: participant.teamName || undefined,
    trackName: params.trackName || participant.submission?.trackId || undefined,
    rank: params.rank,
    issuedAt: new Date().toISOString(),
    verificationUrl: `/verify/${certNumber}`,
  };

  await persistCertificate(cert);

  // Update participant passport badges
  const newBadge =
    params.type === "WINNER_FIRST"
      ? "GRAND_CHAMPION_2026"
      : params.type === "WINNER_SECOND"
      ? "FIRST_RUNNER_UP_2026"
      : params.type === "WINNER_THIRD"
      ? "SECOND_RUNNER_UP_2026"
      : params.type === "TRACK_WINNER"
      ? `TRACK_WINNER_${(params.trackName || "").toUpperCase().replace(/\s+/g, "_")}`
      : "HONORABLE_MENTION_2026";

  participant.certificate = cert;
  participant.badges = Array.from(new Set([...(participant.badges || []), newBadge, "PARTICIPATION_2026"]));
  persistParticipant(participant);

  return cert;
}

/**
 * Admin Action: Update Hackathon Status (UPCOMING -> ACTIVE -> JUDGING -> COMPLETED).
 * Automatically triggers participation certificate generation when marked COMPLETED!
 */
export async function updateHackathonStatus(
  hackathonIdOrSlug: string,
  newStatus: "UPCOMING" | "ACTIVE" | "JUDGING" | "COMPLETED"
): Promise<{ status: string; autoIssuedCount?: number }> {
  let autoIssuedCount = 0;

  // 1. Immediately persist to disk JSON and memory store
  persistHackathonStatus(hackathonIdOrSlug, newStatus);

  // 2. Persist to PostgreSQL database if available
  if (isDbAvailable()) {
    try {
      await ensureTablesExist();
      const realHackathonId = await getHackathonDbId(hackathonIdOrSlug);
      await prisma.hackathon.update({
        where: { id: realHackathonId },
        data: { status: newStatus as any },
      });
    } catch (e) {
      console.warn("[updateHackathonStatus] DB update error:", e);
    }
  }

  if (newStatus === "COMPLETED") {
    const result = await autoGenerateParticipationCertificates(hackathonIdOrSlug);
    autoIssuedCount = result.generated;
  }

  return { status: newStatus, autoIssuedCount };
}

// ── Submissions Store ──────────────────────────────────────────

/**
 * Load all persisted submissions from disk.
 */
export function loadPersistedSubmissions(): HackathonSubmission[] {
  try {
    ensureDirectoryExists();
    if (!fs.existsSync(SUBMISSIONS_FILE)) return [];
    const raw = fs.readFileSync(SUBMISSIONS_FILE, "utf-8");
    if (!raw.trim()) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

/**
 * Persist a project submission to disk JSON, in-memory cache, and Postgres DB.
 * Automatically synchronizes submission across all teammates in a squad!
 */
export async function persistSubmission(
  submission: HackathonSubmission,
  opts: { strict?: boolean } = {}
): Promise<HackathonSubmission> {
  // 1. Save to disk submissions list
  try {
    ensureDirectoryExists();
    const list = loadPersistedSubmissions();
    const idx = list.findIndex(
      (s) =>
        s.id === submission.id ||
        (s.ticketNumber &&
          submission.ticketNumber &&
          s.ticketNumber.toUpperCase() === submission.ticketNumber.toUpperCase())
    );
    if (idx >= 0) {
      list[idx] = submission;
    } else {
      list.push(submission);
    }
    fs.writeFileSync(SUBMISSIONS_FILE, JSON.stringify(list, null, 2), "utf-8");
  } catch (e) {
    console.warn("[persistSubmission] Disk write error:", e);
  }

  // 2. Update participant on disk & memory
  if (submission.ticketNumber) {
    const participant = getPersistedParticipantByTicket(submission.ticketNumber);
    if (participant) {
      participant.submission = submission;
      writeToDisk(participant);
      memoryStore.participants.set(participant.ticketNumber.toUpperCase(), participant);

      // If in team squad, sync to all squad members!
      if (participant.teamCode) {
        const team = getPersistedTeamByCode(participant.teamCode);
        if (team) {
          for (const member of team.members) {
            const mPart = getPersistedParticipantByTicket(member.ticketNumber);
            if (mPart) {
              mPart.submission = submission;
              writeToDisk(mPart);
              memoryStore.participants.set(mPart.ticketNumber.toUpperCase(), mPart);
            }
          }
        }
      }
    }
  }

  // Also sync with all matching participants on disk
  try {
    const allParts = loadPersistedParticipants();
    let updatedAny = false;
    for (const p of allParts) {
      if (
        (submission.ticketNumber && p.ticketNumber.toUpperCase() === submission.ticketNumber.toUpperCase()) ||
        (submission.teamName && p.teamName && p.teamName.toLowerCase() === submission.teamName.toLowerCase())
      ) {
        p.submission = submission;
        updatedAny = true;
        memoryStore.participants.set(p.ticketNumber.toUpperCase(), p);
      }
    }
    if (updatedAny) {
      fs.writeFileSync(PARTICIPANTS_FILE, JSON.stringify(allParts, null, 2), "utf-8");
    }
  } catch {}

  // 3. Save to Postgres DB safely (ensuring participant and submission always write to DB)
  if (isDbAvailable()) {
    try {
      await ensureTablesExist();
      const realHackathonId = await getHackathonDbId(submission.hackathonId);
      let participantDbId: string | null = null;
      let teamDbId: string | null = null;

      if (submission.ticketNumber) {
        const cleanTicket = submission.ticketNumber.trim().toUpperCase();

        // 1. Try finding participant in DB
        let pDb = await prisma.hackathonParticipant.findUnique({
          where: { ticketNumber: cleanTicket },
          select: { id: true, teamId: true },
        });

        // 2. If not found in DB, sync from disk or memory
        let persistedPart: HackathonParticipant | null = null;
        if (!pDb) {
          persistedPart = getPersistedParticipantByTicket(cleanTicket);
          if (persistedPart) {
            await persistParticipantToDb(persistedPart);
            pDb = await prisma.hackathonParticipant.findUnique({
              where: { ticketNumber: cleanTicket },
              select: { id: true, teamId: true },
            });
          }
        }

        // 3. If still not found, upsert participant row directly in Postgres
        if (!pDb) {
          try {
            const fallbackEmail =
              persistedPart?.email?.trim().toLowerCase() ||
              `${cleanTicket.toLowerCase()}@reporally.dev`;

            pDb = await prisma.hackathonParticipant.upsert({
              where: { ticketNumber: cleanTicket },
              update: {
                name: submission.authorName || "Builder",
                hackathonId: realHackathonId,
              },
              create: {
                id: newId("part"),
                hackathonId: realHackathonId,
                ticketNumber: cleanTicket,
                name: submission.authorName || "Builder",
                email: fallbackEmail,
                roleTitle: "Fullstack & AI Engineer",
                themeStyle: "lime",
              },
              select: { id: true, teamId: true },
            });
          } catch (err) {
            console.warn("[persistSubmission] Fallback participant create notice:", err);
          }
        }

        if (pDb) {
          participantDbId = pDb.id;
          teamDbId = pDb.teamId;
        }
      }

      // If teamDbId is not set, attempt to resolve team from teamName
      if (!teamDbId && submission.teamName) {
        try {
          const teamRow = await prisma.hackathonTeam.findFirst({
            where: { name: { equals: submission.teamName.trim(), mode: "insensitive" } },
            select: { id: true },
          });
          if (teamRow) teamDbId = teamRow.id;
        } catch {}
      }

      // If participantDbId is still null, guarantee a participant row exists in DB
      if (!participantDbId) {
        const cleanTicket = (submission.ticketNumber || `GH-2026-${randomCode(8)}`).toUpperCase();
        participantDbId = `part-${cleanTicket.toLowerCase().replace(/[^a-z0-9]/g, "-")}`;
        try {
          await prisma.$executeRawUnsafe(
            `INSERT INTO "HackathonParticipant" 
              ("id", "hackathonId", "ticketNumber", "name", "email", "roleTitle", "themeStyle", "isCaptain")
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             ON CONFLICT ("ticketNumber") DO UPDATE SET "name" = EXCLUDED."name"`,
            participantDbId,
            realHackathonId,
            cleanTicket,
            submission.authorName || "RepoRally Builder",
            `${cleanTicket.toLowerCase()}@reporally.dev`,
            "Fullstack & AI Engineer",
            "lime",
            false
          );
        } catch (rawPartErr) {
          console.warn("[persistSubmission] Fallback participant insert notice:", rawPartErr);
        }
      }

      if (participantDbId) {
        try {
          // 1. Try Prisma Client write
          const existingSub = await prisma.hackathonSubmission.findFirst({
            where: {
              OR: [
                { id: submission.id },
                { participantId: participantDbId },
                ...(teamDbId ? [{ teamId: teamDbId }] : []),
              ],
            },
          });

          if (existingSub) {
            submission.id = existingSub.id;
            await prisma.hackathonSubmission.update({
              where: { id: existingSub.id },
              data: {
                hackathonId: realHackathonId,
                participantId: participantDbId,
                teamId: teamDbId || existingSub.teamId,
                title: submission.title,
                tagline: submission.tagline,
                description: submission.description,
                repoUrl: submission.repoUrl,
                demoUrl: submission.demoUrl || null,
                pitchDeckUrl: submission.pitchDeckUrl || null,
                videoUrl: submission.videoUrl || null,
                gammaUrl: submission.gammaUrl || null,
                buildLogUrl: submission.buildLogUrl || null,
                techStack: submission.techStack || [],
                trackId: submission.trackId || null,
              },
            });
          } else {
            await prisma.hackathonSubmission.create({
              data: {
                id: submission.id,
                hackathonId: realHackathonId,
                participantId: participantDbId,
                teamId: teamDbId,
                title: submission.title,
                tagline: submission.tagline,
                description: submission.description,
                repoUrl: submission.repoUrl,
                demoUrl: submission.demoUrl || null,
                pitchDeckUrl: submission.pitchDeckUrl || null,
                videoUrl: submission.videoUrl || null,
                gammaUrl: submission.gammaUrl || null,
                buildLogUrl: submission.buildLogUrl || null,
                techStack: submission.techStack || [],
                trackId: submission.trackId || null,
              },
            });
          }
        } catch (prismaWriteErr) {
          console.warn("[persistSubmission] Prisma write warning, executing raw SQL fallback:", prismaWriteErr);
          // 2. Direct Raw SQL Fallback
          await prisma.$executeRawUnsafe(
            `INSERT INTO "HackathonSubmission" 
              ("id", "hackathonId", "participantId", "teamId", "title", "tagline", "description", "repoUrl", "demoUrl", "pitchDeckUrl", "videoUrl", "gammaUrl", "buildLogUrl", "techStack", "updatedAt")
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW())
             ON CONFLICT ("id") DO UPDATE SET
              "title" = EXCLUDED."title",
              "tagline" = EXCLUDED."tagline",
              "description" = EXCLUDED."description",
              "repoUrl" = EXCLUDED."repoUrl",
              "demoUrl" = EXCLUDED."demoUrl",
              "pitchDeckUrl" = EXCLUDED."pitchDeckUrl",
              "videoUrl" = EXCLUDED."videoUrl",
              "gammaUrl" = EXCLUDED."gammaUrl",
              "buildLogUrl" = EXCLUDED."buildLogUrl",
              "techStack" = EXCLUDED."techStack",
              "updatedAt" = NOW();`,
            submission.id,
            realHackathonId,
            participantDbId,
            teamDbId,
            submission.title,
            submission.tagline,
            submission.description,
            submission.repoUrl,
            submission.demoUrl || null,
            submission.pitchDeckUrl || null,
            submission.videoUrl || null,
            submission.gammaUrl || null,
            submission.buildLogUrl || null,
            submission.techStack || []
          );
        }
      }
    } catch (e) {
      console.error("[persistSubmission] DB write error:", e);
      if (opts.strict) throw new Error("We couldn't save your submission. Please try again.");
    }
  }

  return submission;
}




/**
 * Organizer action: revoke a wrongly issued award certificate (e.g. issued to the wrong
 * person in a hurry). Automatic participation certificates cannot be revoked here.
 * The certificate's verification link stops working immediately.
 */
export async function revokeCertificate(
  hackathonIdOrSlug: string,
  certNumber: string
): Promise<{ revoked: boolean; certificate?: HackathonCertificate; error?: string }> {
  const certs = await getCertificatesForHackathon(hackathonIdOrSlug);
  const cert = certs.find((c) => c.certNumber.toUpperCase() === certNumber.trim().toUpperCase());
  if (!cert) return { revoked: false, error: "Certificate not found in this hackathon." };
  if (cert.type === "PARTICIPATION") {
    return { revoked: false, error: "Participation certificates are automatic and can't be revoked here." };
  }

  // Database (source of truth)
  if (isDbAvailable()) {
    try {
      await prisma.hackathonCertificate.delete({ where: { certNumber: cert.certNumber } });
    } catch (e) {
      console.warn("[revokeCertificate] DB delete error:", e);
      return { revoked: false, error: "Could not delete the certificate. Please try again." };
    }
  }

  // Memory + disk caches
  memoryStore.certificates.delete(cert.certNumber.toUpperCase());
  const holder = memoryStore.certificates.get(cert.ticketNumber.toUpperCase());
  if (holder && holder.certNumber === cert.certNumber) memoryStore.certificates.delete(cert.ticketNumber.toUpperCase());
  try {
    const list = loadPersistedCertificates().filter((c) => c.certNumber.toUpperCase() !== cert.certNumber.toUpperCase());
    fs.writeFileSync(CERTIFICATES_FILE, JSON.stringify(list, null, 2), "utf-8");
  } catch {
    // read-only filesystem in production: the database delete above is what matters
  }

  // Passport: drop the badge that came with this award
  try {
    const participant = await getParticipantByTicket(cert.ticketNumber);
    if (participant) {
      const badge =
        cert.type === "WINNER_FIRST"
          ? "GRAND_CHAMPION_2026"
          : cert.type === "WINNER_SECOND"
          ? "FIRST_RUNNER_UP_2026"
          : cert.type === "WINNER_THIRD"
          ? "SECOND_RUNNER_UP_2026"
          : cert.type === "TRACK_WINNER"
          ? `TRACK_WINNER_${(cert.trackName || "").toUpperCase().replace(/\s+/g, "_")}`
          : "HONORABLE_MENTION_2026";
      participant.badges = (participant.badges || []).filter((b) => b !== badge);
      if (participant.certificate?.certNumber === cert.certNumber) participant.certificate = undefined;
      persistParticipant(participant);
    }
  } catch (e) {
    console.warn("[revokeCertificate] passport cleanup notice:", e);
  }

  return { revoked: true, certificate: cert };
}
