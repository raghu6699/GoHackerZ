import { isDbAvailable } from "@/lib/prisma";
import { getRosterPage, getRosterTotals, getCertificateOverview, getSubmissionPage } from "@/lib/scale-queries";
import { toProjectRow } from "@/lib/project-row";
import React from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getHackathonBySlug, getAllSubmissions } from "@/lib/hackathons";
import { getParticipantsForHackathon, getCertificatesForHackathon } from "@/lib/participant-store";
import { getCurrentDbUser } from "@/lib/profile";
import { isUserAdmin, canUserManageHackathon } from "@/lib/admin-auth";
import { AdminControlClient } from "./AdminControlClient";
import { ShieldAlert, ArrowLeft, LogIn } from "lucide-react";

interface AdminPageProps {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ key?: string }>;
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata = {
  title: "Hackathon Admin Control & Awards Studio | RepoRally",
};

/** The first page of each list. The studio fetches the rest as the organizer searches. */
async function loadStudio(slug: string, hackathonId: string) {
  if (isDbAvailable()) {
    const [roster, counts, certs, projects] = await Promise.all([
      getRosterPage(slug),
      getRosterTotals(slug),
      getCertificateOverview(slug),
      getSubmissionPage(slug, 1, 200),
    ]);
    return {
      participants: roster.participants,
      certificates: certs.certificates,
      projectRows: projects.submissions.map((sub) => toProjectRow(sub, projects.contacts.get(sub.id))),
      totals: { ...counts, certificates: certs.total, projects: projects.total },
    };
  }

  // Local runs without a database.
  const participants = await getParticipantsForHackathon(slug);
  const certificates = await getCertificatesForHackathon(slug);
  const submissions = await getAllSubmissions(hackathonId);
  const byTicket = new Map(participants.map((p) => [p.ticketNumber, p]));
  const projectRows = submissions.map((sub) => {
    const owner = sub.ticketNumber ? byTicket.get(sub.ticketNumber) : undefined;
    const squad = owner?.teamCode ? participants.filter((p) => p.teamCode === owner.teamCode) : owner ? [owner] : [];
    return toProjectRow(sub, owner && { email: owner.email, memberEmails: squad.map((m) => m.email), name: owner.name, teamName: owner.teamName });
  });
  const inTeam = participants.filter((p) => !!p.teamCode || !!p.teamName).length;
  return {
    participants,
    certificates,
    projectRows,
    totals: {
      all: participants.length,
      solo: participants.length - inTeam,
      team: inTeam,
      submitted: participants.filter((p) => !!p.submission).length,
      certificates: certificates.length,
      projects: projectRows.length,
    },
  };
}

export default async function HackathonAdminPage({ params, searchParams }: AdminPageProps) {
  const { slug } = await params;
  const { key } = (await searchParams) || {};

  // 1. Verify Hackathon exists
  const hackathon = await getHackathonBySlug(slug);
  if (!hackathon) {
    notFound();
  }

  // 2. Scoped Role & Super Admin Verification
  const user = await getCurrentDbUser();
  const isSuper = isUserAdmin(user);
  const isAuthorized = canUserManageHackathon(user, hackathon, key);

  if (!isAuthorized) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-pink/15 border-2 border-pink flex items-center justify-center mb-5 shadow-pop-sm">
          <ShieldAlert className="w-8 h-8 text-pink" />
        </div>
        <h1 className="text-3xl font-black text-ink tracking-tight mb-2">
          Organizer Access Restricted
        </h1>
        <p className="text-sm text-body max-w-md mb-6 leading-relaxed">
          The Admin & Judging Studio for <strong>{hackathon.title}</strong> is restricted to its verified event organizer and RepoRally
          admins. If you are the organizer, sign in with the email address you used on your host proposal.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href={`/hackathons/${slug}`}
            className="btn btn-sm btn-purple font-mono text-xs font-bold px-5 py-2.5 shadow-pop-sm flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Arena
          </Link>
          {!user && (
            <Link
              href={`/signin?next=/hackathons/${slug}/admin`}
              className="btn btn-sm btn-lime text-brand-dark font-mono text-xs font-bold px-5 py-2.5 shadow-pop-sm flex items-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              Sign in as Organizer
            </Link>
          )}
        </div>
      </div>
    );
  }

  const { participants, certificates, projectRows, totals } = await loadStudio(slug, hackathon.id);

  return (
    <AdminControlClient
      slug={slug}
      initialStatus={hackathon.status}
      hackathonTitle={hackathon.title}
      participants={participants}
      initialCertificates={certificates}
      submissions={projectRows}
      totals={totals}
      isSuperAdmin={isSuper}
      hostEmail={hackathon.hostEmail}
    />
  );
}

