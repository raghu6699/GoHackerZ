"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Trophy,
  Award,
  Play,
  CheckCircle,
  Clock,
  Sparkles,
  ShieldCheck,
  Search,
  ExternalLink,
  Users,
  Send,
  Loader2,
  AlertCircle,
  RefreshCw,
  Zap,
  Ticket,
  User,
  GitPullRequest,
  Check,
  Filter,
  Building2,
  Mail,
  MessageSquare,
  Calendar,
  Download,
} from "lucide-react";
import { BroadcastPanel } from "@/components/BroadcastPanel";
import type { HackathonParticipant, HackathonCertificate, CertificateType } from "@/lib/hackathons";
import type { HostHackathonProposal } from "@/lib/host-proposals";

export type AdminProjectRow = {
  id: string;
  title: string;
  tagline?: string;
  repoUrl: string;
  demoUrl?: string;
  videoUrl?: string;
  pitchDeckUrl?: string;
  buildLogUrl?: string;
  trackId?: string;
  teamName?: string;
  createdAt: string;
  ticketNumber?: string;
  submitterName: string;
  email?: string;
  memberEmails: string[];
  linked: boolean;
};

interface AdminControlClientProps {
  slug: string;
  initialStatus: string;
  hackathonTitle: string;
  participants: HackathonParticipant[];
  initialCertificates: HackathonCertificate[];
  submissions?: AdminProjectRow[];
  totals: { all: number; solo: number; team: number; submitted: number; certificates: number; projects: number };
  isSuperAdmin?: boolean;
  hostEmail?: string;
}

export function AdminControlClient({
  slug,
  initialStatus,
  hackathonTitle,
  participants: initialParticipants,
  initialCertificates,
  submissions: projects = [],
  totals: initialTotals,
  isSuperAdmin = true,
  hostEmail,
}: AdminControlClientProps) {
  const [status, setStatus] = useState(initialStatus);
  const [participants, setParticipants] = useState<HackathonParticipant[]>(initialParticipants);
  // Organizers who entered via a ?key= link keep that key for the Excel export.
  const [hostKeyParam, setHostKeyParam] = useState("");
  useEffect(() => {
    const k = new URLSearchParams(window.location.search).get("key");
    if (k) setHostKeyParam(`?key=${encodeURIComponent(k)}`);
  }, []);
  const [certificates, setCertificates] = useState<HackathonCertificate[]>(initialCertificates);
  const [hostProposals, setHostProposals] = useState<HostHackathonProposal[]>([]);
  const [copiedEmailId, setCopiedEmailId] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Project directory + certificate email state
  const [projSearch, setProjSearch] = useState("");
  const [mailRun, setMailRun] = useState<{ running: boolean; sent: number; total: number; failed: string[]; note?: string }>({
    running: false, sent: 0, total: 0, failed: [],
  });

  const filteredProjects = projects.filter((pr) => {
    const q = projSearch.trim().toLowerCase();
    if (!q) return true;
    return [pr.title, pr.submitterName, pr.email, pr.teamName, pr.ticketNumber, ...pr.memberEmails]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  });

  function downloadProjectsCsv() {
    window.location.href = `/api/hackathons/${slug}/projects-export${hostKeyParam}`;
  }

  async function emailAllCertificates() {
    if (mailRun.running || totals.certificates === 0) return;
    if (!window.confirm(`Email certificates to ${totals.certificates} recipient(s)? Each person receives one email. Run this once.`)) return;
    setMailRun({ running: true, sent: 0, total: totals.certificates, failed: [] });
    let offset = 0;
    let sent = 0;
    const failed: string[] = [];
    try {
      for (let guard = 0; guard < totals.certificates + 10; guard++) {
        let data: any = null;
        let lastErr = "";
        for (let attempt = 0; attempt < 2 && !data; attempt++) {
          try {
            const res = await fetch(`/api/hackathons/${slug}/certificates/deliver`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ offset, limit: 4 }),
            });
            const text = await res.text();
            try {
              data = JSON.parse(text);
            } catch {
              lastErr = `Server replied ${res.status} (not JSON)`;
              await new Promise((r) => setTimeout(r, 1500));
            }
          } catch (netErr: any) {
            lastErr = `Network error (${netErr?.message || "request failed"})`;
            await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
          }
        }
        if (!data) throw new Error(`${lastErr}. Check your connection, disable any content blocker for this site, and press the button again.`);
        if (!data.success) throw new Error(data.error || "Request failed");
        sent += data.sent;
        (data.failed || []).forEach((f: { certNumber: string; reason: string }) => failed.push(`${f.certNumber}: ${f.reason}`));
        offset = data.nextOffset;
        setMailRun({ running: !data.done, sent, total: data.total, failed: [...failed] });
        if (data.done) break;
      }
      setMailRun({ running: false, sent, total: totals.certificates, failed, note: "Finished." });
    } catch (e: any) {
      setMailRun({ running: false, sent, total: totals.certificates, failed, note: `Stopped: ${e.message}` });
    }
  }

  async function revokeAward(cert: HackathonCertificate) {
    if (
      !window.confirm(
        `Revoke "${cert.awardTitle}" from ${cert.recipientName}?\n\nIts certificate and verification link stop working immediately. You can then issue the award to the right person. If it was already emailed, tell them it was a mistake.`
      )
    )
      return;
    try {
      const res = await fetch(`/api/hackathons/${slug}/awards`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ certNumber: cert.certNumber }),
      });
      const data = await res.json();
      if (!data.success) {
        window.alert(`Could not revoke: ${data.error || "unknown error"}`);
        return;
      }
      setCertificates((prev) => prev.filter((c) => c.certNumber !== cert.certNumber));
      setParticipants((prev) =>
        prev.map((p) => (p.certificate?.certNumber === cert.certNumber ? { ...p, certificate: undefined } : p))
      );
    } catch {
      window.alert("Could not revoke the award. Please check your connection and try again.");
    }
  }

  async function resendCertificate(certNumber: string) {
    try {
      const res = await fetch(`/api/hackathons/${slug}/certificates/deliver`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ certNumber }),
      });
      const data = await res.json();
      window.alert(data.success && data.sent ? "Certificate email sent." : `Not sent: ${data.error || data.failed?.[0]?.reason || "unknown error"}`);
    } catch {
      window.alert("Could not send the email. Please try again.");
    }
  }

  // Award studio state
  const [selectedTicket, setSelectedTicket] = useState<string>("");
  const [awardType, setAwardType] = useState<CertificateType>("WINNER_FIRST");
  const [customAwardTitle, setCustomAwardTitle] = useState("1st Place · Grand Champion");
  const [trackName, setTrackName] = useState("Autonomous AI Agents");
  const [isIssuingAward, setIsIssuingAward] = useState(false);
  const [awardSuccessMsg, setAwardSuccessMsg] = useState<string | null>(null);

  // Search & tab filters
  const [participantFilterTab, setParticipantFilterTab] = useState<"all" | "solo" | "team" | "submitted">("all");
  const [participantSearch, setParticipantSearch] = useState("");
  const [certSearch, setCertSearch] = useState("");
  const [totals, setTotals] = useState(initialTotals);
  const [rosterPage, setRosterPage] = useState(1);
  const [rosterMatches, setRosterMatches] = useState(initialTotals.all);
  const pageCount = Math.max(1, Math.ceil(rosterMatches / 100));
  const paged = initialTotals.all > initialParticipants.length;

  const rosterUrl = () => {
    const query = new URLSearchParams(window.location.search);
    query.set("page", String(rosterPage));
    query.set("q", participantSearch);
    query.set("filter", participantFilterTab);
    return `/api/hackathons/${slug}/participants?${query}`;
  };

  const loadRoster = async (signal?: AbortSignal) => {
    const data = await (await fetch(rosterUrl(), { signal })).json();
    if (!data.success) return;
    setParticipants(data.participants || []);
    if (data.totals) {
      setRosterMatches(data.total);
      setTotals((t) => ({ ...t, ...data.totals }));
    }
  };

  // Small events arrive whole and filter in the browser; big ones ask the server.
  useEffect(() => {
    if (!paged) return;
    const abort = new AbortController();
    const timer = setTimeout(() => loadRoster(abort.signal).catch(() => {}), 300);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [rosterPage, participantSearch, participantFilterTab]);

  useEffect(() => {
    if (!paged) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/hackathons/${slug}/certificates?q=${encodeURIComponent(certSearch)}`, { signal: abort.signal });
        const data = await res.json();
        if (data.success) setCertificates(data.certificates || []);
      } catch {}
    }, 300);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [certSearch]);

  const refreshAllData = async () => {
    setIsRefreshing(true);
    try {
      const fetches: Promise<Response | null>[] = [
        fetch(rosterUrl()),
        fetch(`/api/hackathons/${slug}/certificates`),
        fetch(`/api/hackathons/${slug}/status`),
      ];
      if (isSuperAdmin) {
        fetches.push(fetch(`/api/hackathons/host-proposal`).catch(() => null));
      }

      const results = await Promise.all(fetches);
      const [pRes, cRes, sRes, hRes] = results;

      const pData = pRes ? await pRes.json() : { success: false };
      const cData = cRes ? await cRes.json() : { success: false };
      const sData = sRes ? await sRes.json() : { success: false };
      const hData = hRes ? await hRes.json().catch(() => null) : null;

      if (pData.success) {
        setParticipants(pData.participants || []);
        if (pData.totals) setRosterMatches(pData.total);
      }
      if (cData.success) setCertificates(cData.certificates || []);
      if (pData.success) {
        setTotals((t) => ({
          ...t,
          ...(pData.totals || { all: pData.total }),
          certificates: cData.total ?? t.certificates,
        }));
      }
      if (sData.success) setStatus(sData.status);
      if (hData?.success && Array.isArray(hData.proposals)) {
        setHostProposals(hData.proposals);
      }
    } catch (err) {
      console.warn("Error refreshing admin data:", err);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (!isSuperAdmin) return;
    fetch(`/api/hackathons/host-proposal`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.proposals)) {
          setHostProposals(d.proposals);
        }
      })
      .catch(() => {});
  }, [isSuperAdmin]);

  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [launchSuccessInfo, setLaunchSuccessInfo] = useState<{
    slug: string;
    title: string;
    refNumber: string;
  } | null>(null);

  const handleApproveAndLaunchProposal = async (proposal: HostHackathonProposal) => {
    const confirmLaunch = window.confirm(
      `Approve proposal "${proposal.hackathonTitle}" for ${proposal.orgName}?\n\nThis will:\n1. Provision live hackathon arena (/hackathons/[slug])\n2. Set up director studio\n3. Automatically email launch credentials & links to ${proposal.contactEmail}`
    );
    if (!confirmLaunch) return;

    setApprovingId(proposal.id);
    try {
      const res = await fetch("/api/hackathons/host-proposal/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proposalId: proposal.id }),
      });
      const data = await res.json();
      if (data.success && data.hackathon) {
        setLaunchSuccessInfo({
          slug: data.hackathon.slug,
          title: data.hackathon.title,
          refNumber: proposal.refNumber,
        });
        setHostProposals((prev) =>
          prev.map((p) => (p.id === proposal.id ? { ...p, status: "APPROVED" } : p))
        );
      } else {
        alert(data.error || "Failed to approve and provision hackathon.");
      }
    } catch (e: any) {
      alert("Error: " + e.message);
    } finally {
      setApprovingId(null);
    }
  };

  const handleUpdateProposalStatus = async (id: string, newStatus: string) => {
    try {
      const res = await fetch("/api/hackathons/host-proposal", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: newStatus }),
      });
      const data = await res.json();
      if (data.success && data.proposal) {
        setHostProposals((prev) =>
          prev.map((p) => (p.id === id ? { ...p, status: newStatus as any } : p))
        );
      }
    } catch (err) {
      console.error("Failed to update proposal status:", err);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (newStatus === "COMPLETED") {
      const confirmClose = window.confirm(
        `Finalizing and closing this hackathon will AUTOMATICALLY generate and issue official Participation Certificates and Visa Stamps to all ${totals.all} registered participants. Proceed?`
      );
      if (!confirmClose) return;
    }

    setIsUpdatingStatus(true);
    setStatusMessage(null);

    try {
      const res = await fetch(`/api/hackathons/${slug}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });

      const data = await res.json();
      if (data.success) {
        setStatus(data.status);
        setStatusMessage(data.message || `Status updated to ${newStatus}`);
        await refreshAllData();
      } else {
        alert(data.error || "Failed to update status");
      }
    } catch (e: any) {
      alert("Error updating status: " + e.message);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleIssueAward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) {
      alert("Please select a participant/ticket.");
      return;
    }

    // Podium places are unique: warn before a second 1st/2nd/3rd goes out, and
    // before the same person gets the same award twice.
    if (awardType === "WINNER_FIRST" || awardType === "WINNER_SECOND" || awardType === "WINNER_THIRD") {
      const existing = certificates.find((c) => c.type === awardType);
      if (
        existing &&
        !window.confirm(
          `"${existing.awardTitle}" was already issued to ${existing.recipientName}.\n\nIssue another ${awardType.replace("WINNER_", "").toLowerCase()} place award anyway? (Use Revoke on the first one if it was a mistake.)`
        )
      ) {
        return;
      }
    }
    if (certificates.some((c) => c.ticketNumber === selectedTicket && c.type === awardType)) {
      if (!window.confirm("This builder already has this exact award. Issue it again?")) return;
    }

    setIsIssuingAward(true);
    setAwardSuccessMsg(null);

    try {
      const res = await fetch(`/api/hackathons/${slug}/awards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketNumber: selectedTicket,
          type: awardType,
          awardTitle: customAwardTitle,
          trackName: awardType === "TRACK_WINNER" ? trackName : undefined,
          rank:
            awardType === "WINNER_FIRST"
              ? 1
              : awardType === "WINNER_SECOND"
              ? 2
              : awardType === "WINNER_THIRD"
              ? 3
              : undefined,
        }),
      });

      const data = await res.json();
      if (data.success && data.certificate) {
        setAwardSuccessMsg(data.message);
        await refreshAllData();
      } else {
        alert(data.error || "Failed to issue award");
      }
    } catch (e: any) {
      alert("Error issuing award: " + e.message);
    } finally {
      setIsIssuingAward(false);
    }
  };

  const selectParticipantForAward = (ticket: string, name: string) => {
    setSelectedTicket(ticket);
    const awardForm = document.getElementById("award-studio-form");
    if (awardForm) {
      awardForm.scrollIntoView({ behavior: "smooth" });
    }
  };

  // Filtered participants
  const filteredParticipants = paged ? participants : participants.filter((p) => {
    const q = participantSearch.toLowerCase();
    const matchesSearch =
      p.name.toLowerCase().includes(q) ||
      (p.email || "").toLowerCase().includes(q) ||
      p.ticketNumber.toLowerCase().includes(q) ||
      (p.teamName && p.teamName.toLowerCase().includes(q)) ||
      (p.roleTitle && p.roleTitle.toLowerCase().includes(q));

    if (!matchesSearch) return false;

    if (participantFilterTab === "solo") return !p.teamCode && !p.teamName;
    if (participantFilterTab === "team") return !!p.teamCode || !!p.teamName;
    if (participantFilterTab === "submitted") return !!p.submission;
    return true;
  });

  // Filtered certificates
  const filteredCerts = certificates.filter(
    (c) =>
      c.recipientName.toLowerCase().includes(certSearch.toLowerCase()) ||
      c.certNumber.toLowerCase().includes(certSearch.toLowerCase()) ||
      c.ticketNumber.toLowerCase().includes(certSearch.toLowerCase()) ||
      c.awardTitle.toLowerCase().includes(certSearch.toLowerCase())
  );

  const soloCount = totals.solo;
  const teamCount = totals.team;
  const submissionCount = totals.submitted;

  return (
    <div className="min-h-screen bg-[#070512] text-white py-10 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#251F47]">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-widest text-[#C6FF3D]">
              <ShieldCheck className="w-4 h-4" />
              <span>
                {isSuperAdmin
                  ? "Global Platform Admin Studio"
                  : "Event Organizer & Judging Studio"}
              </span>
              {!isSuperAdmin && hostEmail && (
                <span className="px-2 py-0.5 rounded-md bg-[#1d1645] border border-purple/30 text-[11px] text-[#D4CEF5] font-normal lowercase tracking-normal">
                  Host: {hostEmail}
                </span>
              )}
            </div>
            <h1 className="text-3xl font-bold mt-1 text-white tracking-tight">
              {hackathonTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={refreshAllData}
              disabled={isRefreshing}
              className="px-4 py-2 rounded-xl bg-[#161233] hover:bg-[#201b47] text-xs font-medium text-[#C6FF3D] border border-[#2c2459] transition-colors flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
              <span>{isRefreshing ? "Refreshing..." : "Refresh Roster & DB"}</span>
            </button>

            <Link
              href={`/hackathons/${slug}`}
              className="px-4 py-2 rounded-xl bg-[#161233] hover:bg-[#201b47] text-xs font-medium text-[#a59fcf] border border-[#2c2459] transition-colors"
            >
              Public Arena Page ↗
            </Link>
          </div>
        </div>

        {/* Section 1: Lifecycle Control Bar */}
        <div className="p-6 rounded-2xl bg-[#0F0C24] border border-[#251F47] shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Zap className="w-5 h-5 text-[#C6FF3D]" />
                Hackathon Lifecycle Control
              </h2>
              <p className="text-xs text-[#8e88b8] mt-0.5">
                Control the sprint phase. Closing the hackathon automatically issues official certificates to all {totals.all} builders.
              </p>
            </div>

            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#181339] border border-[#2e2763]">
              <span className="text-xs text-[#8e88b8]">Current Status:</span>
              <span
                className={`text-xs font-bold font-mono px-2.5 py-0.5 rounded-full ${
                  status === "ACTIVE"
                    ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                    : status === "JUDGING"
                    ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                    : status === "COMPLETED"
                    ? "bg-purple-500/20 text-[#C6FF3D] border border-purple-500/30"
                    : "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                }`}
              >
                {status}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              onClick={() => handleStatusChange("UPCOMING")}
              disabled={isUpdatingStatus || status === "UPCOMING"}
              className={`p-4 rounded-xl border text-left transition-all ${
                status === "UPCOMING"
                  ? "bg-blue-600/20 border-blue-500 text-white"
                  : "bg-[#141030] border-[#272054] text-[#8e88b8] hover:bg-[#1b1542] hover:text-white"
              }`}
            >
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-400" />
                1. UPCOMING
              </div>
              <p className="text-[11px] text-[#8e88b8] mt-1">
                Registrations open, submissions locked.
              </p>
            </button>

            <button
              onClick={() => handleStatusChange("ACTIVE")}
              disabled={isUpdatingStatus || status === "ACTIVE"}
              className={`p-4 rounded-xl border text-left transition-all ${
                status === "ACTIVE"
                  ? "bg-emerald-600/20 border-emerald-500 text-white"
                  : "bg-[#141030] border-[#272054] text-[#8e88b8] hover:bg-[#1b1542] hover:text-white"
              }`}
            >
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Play className="w-4 h-4 text-emerald-400" />
                2. ACTIVE (Hackathon Live)
              </div>
              <p className="text-[11px] text-[#8e88b8] mt-1">
                Live sprint, team matchmaking, open submissions.
              </p>
            </button>

            <button
              onClick={() => handleStatusChange("JUDGING")}
              disabled={isUpdatingStatus || status === "JUDGING"}
              className={`p-4 rounded-xl border text-left transition-all ${
                status === "JUDGING"
                  ? "bg-amber-600/20 border-amber-500 text-white"
                  : "bg-[#141030] border-[#272054] text-[#8e88b8] hover:bg-[#1b1542] hover:text-white"
              }`}
            >
              <div className="text-xs font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                3. JUDGING
              </div>
              <p className="text-[11px] text-[#8e88b8] mt-1">
                Submissions locked. Pitch review active.
              </p>
            </button>

            <button
              onClick={() => handleStatusChange("COMPLETED")}
              disabled={isUpdatingStatus || status === "COMPLETED"}
              className={`p-4 rounded-xl border text-left transition-all ${
                status === "COMPLETED"
                  ? "bg-[#7C5CFF]/30 border-[#7C5CFF] text-white"
                  : "bg-[#141030] border-[#272054] text-[#8e88b8] hover:bg-[#1b1542] hover:text-white"
              }`}
            >
              <div className="text-xs font-bold flex items-center gap-1.5 text-[#C6FF3D]">
                <Trophy className="w-4 h-4 text-[#C6FF3D]" />
                4. CLOSE & AUTO-ISSUE
              </div>
              <p className="text-[11px] text-[#a59fcf] mt-1">
                Finalizes event & auto-mints certificates to all.
              </p>
            </button>
          </div>

          {statusMessage && (
            <div className="mt-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}
        </div>

        {slug === "bolo-and-build" && <BroadcastPanel slug={slug} />}

        {/* Section 2: ALL REGISTERED PARTICIPANTS & SQUADS DIRECTORY */}
        <div className="p-6 rounded-2xl bg-[#0F0C24] border border-[#251F47] shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-[#C6FF3D]" />
                Registered Participants & Squads ({totals.all})
              </h2>
              <p className="text-xs text-[#8e88b8] mt-0.5">
                Complete live directory of all Solo builders, Squad Captains, and Squad Members registered in this hackathon.
              </p>
            </div>

            <a
              href={`/api/hackathons/${slug}/participants/export${hostKeyParam}`}
              download
              className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-[#C6FF3D] text-[#0F0C24] font-mono text-xs font-bold hover:brightness-110 transition"
            >
              <Download className="w-4 h-4" />
              Export Excel
            </a>

            {/* Search filter */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8e88b8]" />
              <input
                type="text"
                value={participantSearch}
                onChange={(e) => { setParticipantSearch(e.target.value); setRosterPage(1); }}
                placeholder="Search builder, email, squad, ticket..."
                className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#161233] border border-[#2c2459] text-xs text-white placeholder:text-[#5d5687] focus:outline-none focus:border-[#7C5CFF]"
              />
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex flex-wrap gap-2 mb-4 font-mono text-xs">
            <button
              onClick={() => { setParticipantFilterTab("all"); setRosterPage(1); }}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                participantFilterTab === "all"
                  ? "bg-[#7C5CFF] text-white shadow-sm"
                  : "bg-[#161233] text-[#8e88b8] hover:text-white"
              }`}
            >
              ALL BUILDERS ({totals.all})
            </button>
            <button
              onClick={() => { setParticipantFilterTab("solo"); setRosterPage(1); }}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                participantFilterTab === "solo"
                  ? "bg-[#7C5CFF] text-white shadow-sm"
                  : "bg-[#161233] text-[#8e88b8] hover:text-white"
              }`}
            >
              SOLO BUILDERS ({soloCount})
            </button>
            <button
              onClick={() => { setParticipantFilterTab("team"); setRosterPage(1); }}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                participantFilterTab === "team"
                  ? "bg-[#7C5CFF] text-white shadow-sm"
                  : "bg-[#161233] text-[#8e88b8] hover:text-white"
              }`}
            >
              SQUADS & TEAMS ({teamCount})
            </button>
            <button
              onClick={() => { setParticipantFilterTab("submitted"); setRosterPage(1); }}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                participantFilterTab === "submitted"
                  ? "bg-[#7C5CFF] text-white shadow-sm"
                  : "bg-[#161233] text-[#8e88b8] hover:text-white"
              }`}
            >
              SUBMITTED PROJECTS ({submissionCount})
            </button>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#161233] text-[#8e88b8] uppercase font-mono text-[10px]">
                <tr>
                  <th className="py-3 px-4 rounded-l-xl">Builder</th>
                  <th className="py-3 px-4">Ticket</th>
                  <th className="py-3 px-4">Squad Type</th>
                  <th className="py-3 px-4">Project Submission</th>
                  <th className="py-3 px-4">Certificate Status</th>
                  <th className="py-3 px-4 rounded-r-xl text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e1942]">
                {filteredParticipants.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#8e88b8]">
                      No participants found matching your search.
                    </td>
                  </tr>
                ) : (
                  filteredParticipants.map((p) => {
                    const hasTeam = !!p.teamCode || !!p.teamName;
                    const hasSub = !!p.submission;
                    const hasCert = !!p.certificate;

                    return (
                      <tr key={p.ticketNumber} className="hover:bg-[#141030] transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-white">{p.name || "Anonymous Builder"}</div>
                          <div className="text-[11px] text-[#8e88b8] font-mono">{p.email}</div>
                          {p.roleTitle && (
                            <div className="text-[10px] text-[#C6FF3D] mt-0.5">{p.roleTitle}</div>
                          )}
                        </td>

                        <td className="py-3 px-4 font-mono font-bold text-[#a59fcf]">
                          {p.ticketNumber}
                        </td>

                        <td className="py-3 px-4">
                          {hasTeam ? (
                            <div>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-purple/20 text-purple border border-purple/30">
                                {p.isCaptain ? "★ CAPTAIN" : "● SQUAD"}
                              </span>
                              <div className="text-xs font-semibold text-white mt-1">
                                {p.teamName || "Team Squad"}
                              </div>
                              {p.teamCode && (
                                <div className="text-[10px] font-mono text-[#8e88b8]">
                                  Code: {p.teamCode}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-[#8e88b8] border border-slate-700">
                              SOLO BUILDER
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          {hasSub ? (
                            <div>
                              <div className="font-semibold text-white truncate max-w-[180px]">
                                {p.submission?.title}
                              </div>
                              <div className="flex gap-2 text-[10px] text-[#C6FF3D] mt-0.5">
                                {p.submission?.demoUrl && <span>Live Demo ✓</span>}
                                {p.submission?.repoUrl && <span>Repo ✓</span>}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[#645e8f] text-[11px]">No Submission Yet</span>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          {hasCert ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                                p.certificate?.type === "WINNER_FIRST"
                                  ? "bg-amber-400 text-black"
                                  : p.certificate?.type.startsWith("WINNER")
                                  ? "bg-purple text-white"
                                  : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                              }`}
                            >
                              {p.certificate?.awardTitle}
                            </span>
                          ) : (
                            <span className="text-[#645e8f] text-[11px]">Unissued</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => selectParticipantForAward(p.ticketNumber, p.name)}
                              className="px-2.5 py-1 rounded-lg bg-[#251f52] hover:bg-[#342b73] text-[#C6FF3D] font-mono text-[10px] font-bold transition-colors flex items-center gap-1"
                              title="Select for Award in Studio"
                            >
                              <Trophy className="w-3 h-3" />
                              Award
                            </button>

                            <Link
                              href={`/hackathons/${slug}/pass/${p.ticketNumber}`}
                              target="_blank"
                              className="px-2.5 py-1 rounded-lg bg-[#161233] hover:bg-[#201b47] text-white font-mono text-[10px] transition-colors"
                              title="Open 3D Passport"
                            >
                              Passport ↗
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {paged && (
            <div className="flex items-center justify-end gap-3 mt-3 font-mono text-[11px] text-[#8e88b8]">
              <span>{rosterMatches} match · page {rosterPage} of {pageCount}</span>
              <button type="button" disabled={rosterPage <= 1} onClick={() => setRosterPage((p) => p - 1)} className="px-3 h-8 rounded-lg bg-[#161233] disabled:opacity-40">Previous</button>
              <button type="button" disabled={rosterPage >= pageCount} onClick={() => setRosterPage((p) => p + 1)} className="px-3 h-8 rounded-lg bg-[#161233] disabled:opacity-40">Next</button>
            </div>
          )}
        </div>

        {/* Section 2b: Project submissions, with the registrant's email */}
        <div id="projects-section" className="p-6 rounded-2xl bg-[#0F0C24] border border-[#251F47] shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <GitPullRequest className="w-5 h-5 text-[#C6FF3D]" />
                Project Submissions ({totals.projects})
              </h2>
              <p className="text-xs text-[#8e88b8] mt-0.5">
                Every project with the submitter&apos;s registered email and their squad&apos;s emails. Projects not linked to a registration are flagged.{totals.projects > projects.length ? ` Showing the newest ${projects.length}; Export CSV has them all.` : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8e88b8]" />
                <input
                  type="text"
                  value={projSearch}
                  onChange={(e) => setProjSearch(e.target.value)}
                  placeholder="Search project, name, email..."
                  className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#161233] border border-[#2c2459] text-xs text-white placeholder:text-[#5d5687] focus:outline-none focus:border-[#7C5CFF]"
                />
              </div>
              <button
                onClick={downloadProjectsCsv}
                disabled={projects.length === 0}
                className="shrink-0 px-3 h-9 rounded-xl bg-[#251f52] hover:bg-[#342b73] disabled:opacity-40 text-[#C6FF3D] font-mono text-[11px] font-bold"
              >
                Export CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#161233] text-[#8e88b8] uppercase font-mono text-[10px]">
                <tr>
                  <th className="py-3 px-4 rounded-l-xl">Project</th>
                  <th className="py-3 px-4">Submitted by</th>
                  <th className="py-3 px-4">Squad &amp; emails</th>
                  <th className="py-3 px-4">Links</th>
                  <th className="py-3 px-4 rounded-r-xl">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e1942]">
                {filteredProjects.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#8e88b8]">
                      {projects.length === 0 ? "No projects submitted yet." : "No projects match your search."}
                    </td>
                  </tr>
                ) : (
                  filteredProjects.map((pr) => (
                    <tr key={pr.id} className="hover:bg-[#141030] transition-colors align-top">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white max-w-[220px]">{pr.title}</div>
                        {pr.tagline && <div className="text-[11px] text-[#8e88b8] max-w-[220px]">{pr.tagline}</div>}
                        {pr.trackId && <div className="text-[10px] font-mono text-[#C6FF3D] mt-0.5">{pr.trackId}</div>}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white">{pr.submitterName}</div>
                        {pr.email ? (
                          <a href={`mailto:${pr.email}`} className="text-[11px] font-mono text-[#a59fcf] hover:text-white">
                            {pr.email}
                          </a>
                        ) : (
                          <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                            ⚠ Not linked to a registration
                          </span>
                        )}
                        {pr.ticketNumber && <div className="text-[10px] font-mono text-[#645e8f]">{pr.ticketNumber}</div>}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-white">{pr.teamName || "Solo"}</div>
                        {pr.memberEmails.length > 0 && (
                          <div className="text-[10px] font-mono text-[#8e88b8] max-w-[220px] break-all">{pr.memberEmails.join(", ")}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-col gap-0.5 text-[11px]">
                          <a href={pr.repoUrl} target="_blank" rel="noopener noreferrer" className="text-[#C6FF3D] hover:underline">Repo ↗</a>
                          {pr.demoUrl && <a href={pr.demoUrl} target="_blank" rel="noopener noreferrer" className="text-[#C6FF3D] hover:underline">Live demo ↗</a>}
                          {pr.videoUrl && <a href={pr.videoUrl} target="_blank" rel="noopener noreferrer" className="text-[#C6FF3D] hover:underline">Video ↗</a>}
                          {pr.buildLogUrl ? (
                            <a href={pr.buildLogUrl} target="_blank" rel="noopener noreferrer" className="text-[#C6FF3D] hover:underline">Build log ↗</a>
                          ) : (
                            <span className="text-amber-300">⚠ No build log</span>
                          )}
                          {pr.pitchDeckUrl && <a href={pr.pitchDeckUrl} target="_blank" rel="noopener noreferrer" className="text-[#C6FF3D] hover:underline">Deck ↗</a>}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#8e88b8] whitespace-nowrap">{new Date(pr.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Section 3: Special Winner & Awards Studio Form */}
        <div id="award-studio-form" className="p-6 rounded-2xl bg-[#0F0C24] border border-[#251F47] shadow-xl">
          <div className="mb-6">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-400" />
              Special Winner & Podium Awards Studio
            </h2>
            <p className="text-xs text-[#8e88b8] mt-0.5">
              Select podium winners or track champions to issue exclusive gold/silver/track honor certificates and profile badges.
            </p>
          </div>

          <form onSubmit={handleIssueAward} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Participant selector */}
              <div>
                <label className="block text-xs font-semibold text-[#8e88b8] uppercase tracking-wider mb-1.5">
                  Select Participant / Squad ({paged ? "from the roster page above" : `${participants.length} Available`})
                </label>
                <select
                  value={selectedTicket}
                  onChange={(e) => setSelectedTicket(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#161233] border border-[#2c2459] text-xs text-white focus:outline-none focus:border-[#7C5CFF]"
                  required
                >
                  <option value="">-- Choose Builder or Team --</option>
                  {selectedTicket && !participants.some((p) => p.ticketNumber === selectedTicket) && (
                    <option value={selectedTicket}>{selectedTicket}</option>
                  )}
                  {participants.map((p) => (
                    <option key={p.ticketNumber} value={p.ticketNumber}>
                      {p.name} ({p.ticketNumber}) {p.teamName ? `· Squad: ${p.teamName}` : "· Solo"}
                    </option>
                  ))}
                </select>
              </div>

              {/* Award Type */}
              <div>
                <label className="block text-xs font-semibold text-[#8e88b8] uppercase tracking-wider mb-1.5">
                  Award Tier
                </label>
                <select
                  value={awardType}
                  onChange={(e) => {
                    const type = e.target.value as CertificateType;
                    setAwardType(type);
                    if (type === "WINNER_FIRST") setCustomAwardTitle("1st Place · Grand Champion");
                    else if (type === "WINNER_SECOND") setCustomAwardTitle("2nd Place · First Runner-Up");
                    else if (type === "WINNER_THIRD") setCustomAwardTitle("3rd Place · Second Runner-Up");
                    else if (type === "TRACK_WINNER") setCustomAwardTitle("Track Champion · Best AI Agent");
                    else setCustomAwardTitle("Honorable Mention");
                  }}
                  className="w-full h-10 px-3 rounded-xl bg-[#161233] border border-[#2c2459] text-xs text-white focus:outline-none focus:border-[#7C5CFF]"
                >
                  <option value="WINNER_FIRST">🥇 1st Place · Grand Champion</option>
                  <option value="WINNER_SECOND">🥈 2nd Place · Runner-Up</option>
                  <option value="WINNER_THIRD">🥉 3rd Place · 2nd Runner-Up</option>
                  <option value="TRACK_WINNER">🎖️ Track Winner</option>
                  <option value="HONORABLE_MENTION">🌟 Honorable Mention</option>
                </select>
              </div>

              {/* Custom Award Title */}
              <div>
                <label className="block text-xs font-semibold text-[#8e88b8] uppercase tracking-wider mb-1.5">
                  Certificate Distinction Title
                </label>
                <input
                  type="text"
                  value={customAwardTitle}
                  onChange={(e) => setCustomAwardTitle(e.target.value)}
                  placeholder="e.g. 1st Place Grand Winner"
                  className="w-full h-10 px-3 rounded-xl bg-[#161233] border border-[#2c2459] text-xs text-white focus:outline-none focus:border-[#7C5CFF]"
                  required
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <div className="text-xs text-[#8e88b8]">
                {selectedTicket
                  ? `Ready to stamp honor badge for ${selectedTicket}`
                  : "Pick a builder from the table or dropdown above to mint their honor badge."}
              </div>

              <button
                type="submit"
                disabled={isIssuingAward || !selectedTicket}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7C5CFF] to-[#5B3EE8] hover:from-[#6d4be0] hover:to-[#4e32d1] text-xs font-bold text-white shadow-lg flex items-center gap-2 transition-all disabled:opacity-50"
              >
                {isIssuingAward ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Minting Award...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-[#C6FF3D]" />
                    Issue Special Award & Badge
                  </>
                )}
              </button>
            </div>

            {awardSuccessMsg && (
              <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-300 text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-[#C6FF3D] shrink-0" />
                <span>{awardSuccessMsg}</span>
              </div>
            )}
          </form>
        </div>

        {/* Section 4: Issued Credentials & Certificates Roster */}
        <div className="p-6 rounded-2xl bg-[#0F0C24] border border-[#251F47] shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Award className="w-5 h-5 text-[#C6FF3D]" />
                Issued Credentials & Certificates ({totals.certificates})
              </h2>
              <p className="text-xs text-[#8e88b8] mt-0.5">
                Live directory of tamper-proof certificates generated for this hackathon.
              </p>
            </div>

            <div className="flex flex-col items-start gap-1.5">
              <button
                onClick={emailAllCertificates}
                disabled={mailRun.running || totals.certificates === 0}
                className="px-3.5 h-9 rounded-xl bg-[#C6FF3D] hover:bg-[#d6ff6b] disabled:opacity-40 text-[#1A1440] font-mono text-[11px] font-black flex items-center gap-1.5"
              >
                {mailRun.running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                {mailRun.running ? `Sending ${mailRun.sent}/${mailRun.total}...` : "Email certificates to all"}
              </button>
              {(mailRun.note || mailRun.failed.length > 0) && (
                <div className="text-[11px] text-[#a59fcf] max-w-[260px]">
                  {mailRun.note} Sent {mailRun.sent} of {mailRun.total}.
                  {mailRun.failed.length > 0 && (
                    <span className="block text-amber-300">{mailRun.failed.length} failed: {mailRun.failed.slice(0, 2).join("; ")}{mailRun.failed.length > 2 ? "..." : ""}</span>
                  )}
                </div>
              )}
            </div>

            {/* Search filter */}
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8e88b8]" />
              <input
                type="text"
                value={certSearch}
                onChange={(e) => setCertSearch(e.target.value)}
                placeholder="Search builder, cert ID..."
                className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#161233] border border-[#2c2459] text-xs text-white placeholder:text-[#5d5687] focus:outline-none focus:border-[#7C5CFF]"
              />
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#161233] text-[#8e88b8] uppercase font-mono text-[10px]">
                <tr>
                  <th className="py-3 px-4 rounded-l-xl">Recipient</th>
                  <th className="py-3 px-4">Ticket</th>
                  <th className="py-3 px-4">Award Distinction</th>
                  <th className="py-3 px-4">Certificate ID</th>
                  <th className="py-3 px-4">Issued Date</th>
                  <th className="py-3 px-4 rounded-r-xl text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e1942]">
                {filteredCerts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#8e88b8]">
                      No certificates generated yet. Finalize the hackathon or issue a special award above to mint.
                    </td>
                  </tr>
                ) : (
                  filteredCerts.map((cert) => (
                    <tr key={cert.certNumber} className="hover:bg-[#141030] transition-colors">
                      <td className="py-3 px-4 font-semibold text-white">
                        {cert.recipientName}
                        {cert.teamName && (
                          <div className="text-[10px] text-[#8e88b8]">Squad: {cert.teamName}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#a59fcf]">{cert.ticketNumber}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            cert.type === "WINNER_FIRST"
                              ? "bg-amber-400/20 text-amber-300 border border-amber-400/30"
                              : cert.type === "WINNER_SECOND"
                              ? "bg-slate-300/20 text-slate-200 border border-slate-300/30"
                              : cert.type === "WINNER_THIRD"
                              ? "bg-amber-700/20 text-amber-500 border border-amber-700/30"
                              : cert.type === "TRACK_WINNER"
                              ? "bg-purple-500/20 text-purple-300 border border-purple-500/30"
                              : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                          }`}
                        >
                          {cert.awardTitle}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[#C6FF3D] font-semibold">
                        {cert.certNumber}
                      </td>
                      <td className="py-3 px-4 text-[#8e88b8]">
                        {new Date(cert.issuedAt).toLocaleDateString("en-GB")}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {cert.type !== "PARTICIPATION" && (
                          <button
                            onClick={() => revokeAward(cert)}
                            className="mr-1.5 inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 text-[11px] font-medium transition-colors"
                            title="Revoke this award (issued by mistake)"
                          >
                            Revoke
                          </button>
                        )}
                        <button
                          onClick={() => resendCertificate(cert.certNumber)}
                          className="mr-1.5 inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#251f52] hover:bg-[#342b73] text-[#C6FF3D] text-[11px] font-medium transition-colors"
                          title="Email this certificate to the recipient"
                        >
                          <Mail className="w-3 h-3" /> Email
                        </button>
                        <Link
                          href={`/verify/${cert.certNumber}`}
                          target="_blank"
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#201a45] hover:bg-[#2e2663] text-white text-[11px] font-medium transition-colors"
                        >
                          Verify View
                          <ExternalLink className="w-3 h-3 text-[#C6FF3D]" />
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Section 5: Partner Host Applications & Hackathon Inquiries (RepoRally Super Admins Only) */}
        {isSuperAdmin && (
          <div id="host-proposals-section" className="p-6 rounded-2xl bg-[#0F0C24] border border-[#251F47] shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div>
                <div className="flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-[#C6FF3D]" />
                  <h2 className="text-lg font-bold text-white">Partner Host Proposals & Applications</h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#C6FF3D]/15 border border-[#C6FF3D]/30 text-[#C6FF3D] font-mono text-xs font-bold">
                    {hostProposals.filter((p) => p.status === "PENDING").length} Pending Review
                  </span>
                </div>
                <p className="text-xs text-[#8e88b8] mt-0.5">
                  Proposals submitted via the public Host Hackathon portal. Notifications are automatically emailed to admin.
                </p>
              </div>
            </div>

            {/* Proposals Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#161233] text-[#8e88b8] uppercase font-mono text-[10px]">
                  <tr>
                    <th className="py-3 px-4 rounded-l-xl">Ref / Date</th>
                    <th className="py-3 px-4">Organization & Contact</th>
                    <th className="py-3 px-4">Proposed Hackathon</th>
                    <th className="py-3 px-4">Audience & Budget</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 rounded-r-xl text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e1942]">
                  {hostProposals.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#8e88b8]">
                        No partner host proposals submitted yet. Applications will appear here automatically when submitted.
                      </td>
                    </tr>
                  ) : (
                    hostProposals.map((prop) => (
                      <tr key={prop.id} className="hover:bg-[#141030] transition-colors">
                        <td className="py-3 px-4">
                          <span className="font-mono text-[#C6FF3D] font-bold block">{prop.refNumber}</span>
                          <span className="text-[10px] text-[#8e88b8]">
                            {new Date(prop.createdAt).toLocaleDateString("en-GB")}
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          <div className="font-bold text-white">{prop.orgName}</div>
                          <div className="text-[11px] text-[#a59fcf]">
                            {prop.contactName} &lt;<a href={`mailto:${prop.contactEmail}`} className="text-[#C6FF3D] underline">{prop.contactEmail}</a>&gt;
                          </div>
                          {prop.contactHandle && (
                            <div className="text-[10px] text-[#8e88b8]">Handle: {prop.contactHandle}</div>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          <div className="font-semibold text-white">{prop.hackathonTitle}</div>
                          {prop.targetDates && (
                            <div className="text-[10px] text-[#8e88b8]">Timeline: {prop.targetDates}</div>
                          )}
                          {prop.tracksAndGoals && (
                            <div className="text-[10px] text-[#ded8ff] max-w-xs truncate" title={prop.tracksAndGoals}>
                              Tracks: {prop.tracksAndGoals}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          <div className="text-white font-mono text-[11px]">
                            👥 {prop.expectedParticipants || "100-300"}
                          </div>
                          <div className="text-[#C6FF3D] font-mono text-[11px]">
                            💰 {prop.estimatedPrizePool || "TBD"}
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <select
                            value={prop.status}
                            onChange={(e) => handleUpdateProposalStatus(prop.id, e.target.value)}
                            className={`px-2 py-1 rounded-lg font-mono text-[10px] font-bold outline-none border transition-colors ${
                              prop.status === "PENDING"
                                ? "bg-amber-500/20 text-amber-300 border-amber-500/30"
                                : prop.status === "APPROVED"
                                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                                : prop.status === "REVIEWED"
                                ? "bg-blue-500/20 text-blue-300 border-blue-500/30"
                                : "bg-rose-500/20 text-rose-300 border-rose-500/30"
                            }`}
                          >
                            <option value="PENDING" className="bg-[#141030] text-white">PENDING</option>
                            <option value="REVIEWED" className="bg-[#141030] text-white">REVIEWED</option>
                            <option value="APPROVED" className="bg-[#141030] text-white">APPROVED</option>
                            <option value="DECLINED" className="bg-[#141030] text-white">DECLINED</option>
                          </select>
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {prop.status !== "APPROVED" ? (
                              <button
                                onClick={() => handleApproveAndLaunchProposal(prop)}
                                disabled={approvingId === prop.id}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#C6FF3D] hover:bg-[#b5f028] text-[#0A071B] font-mono text-[10px] font-black transition-all shadow-sm"
                                title="Approve proposal, create hackathon instance, and notify organizer"
                              >
                                <Zap className="w-3 h-3" />
                                {approvingId === prop.id ? "Launching..." : "Launch Event 🚀"}
                              </button>
                            ) : (
                              <Link
                                href={`/hackathons/${prop.hackathonTitle.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}`}
                                target="_blank"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] font-bold hover:bg-emerald-500/30 transition-colors"
                              >
                                Live Arena ↗
                              </Link>
                            )}

                            {/* Direct Web Gmail Composer */}
                            <a
                              href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(prop.contactEmail)}&su=${encodeURIComponent(`Re: RepoRally Hackathon Hosting Proposal [${prop.refNumber}]`)}&body=${encodeURIComponent(`Hi ${prop.contactName},\n\nThank you for reaching out regarding the ${prop.hackathonTitle} hosting proposal on RepoRally [${prop.refNumber}].\n\nBest regards,\nRepoRally Team`)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#251f52] hover:bg-[#342b73] text-[#C6FF3D] font-mono text-[10px] font-bold transition-colors"
                              title="Compose reply in Gmail Web"
                            >
                              <Mail className="w-3 h-3" />
                              Gmail
                            </a>

                            {/* 1-Click Copy Email */}
                            <button
                              onClick={() => {
                                navigator.clipboard.writeText(prop.contactEmail);
                                setCopiedEmailId(prop.id);
                                setTimeout(() => setCopiedEmailId(null), 2500);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#1a153b] hover:bg-[#251f52] text-[#a59fcf] hover:text-white font-mono text-[10px] transition-colors border border-white/5"
                              title="Copy email address to clipboard"
                            >
                              {copiedEmailId === prop.id ? (
                                <>
                                  <Check className="w-3 h-3 text-[#C6FF3D]" />
                                  <span className="text-[#C6FF3D] font-bold">Copied</span>
                                </>
                              ) : (
                                <>
                                  <span className="text-[10px]">📋</span>
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Launch Success Callout */}
            {launchSuccessInfo && (
              <div className="mt-4 p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-mono text-xs font-bold text-emerald-300 block">
                    🎉 Hackathon "{launchSuccessInfo.title}" Successfully Launched!
                  </span>
                  <span className="text-xs text-[#ded8ff]">
                    Official approval and onboarding credentials dispatched for reference {launchSuccessInfo.refNumber}.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    href={`/hackathons/${launchSuccessInfo.slug}`}
                    target="_blank"
                    className="px-3 py-1.5 rounded-lg bg-[#C6FF3D] text-[#0A071B] font-mono text-xs font-bold"
                  >
                    View Arena ↗
                  </Link>
                  <Link
                    href={`/hackathons/${launchSuccessInfo.slug}/admin`}
                    target="_blank"
                    className="px-3 py-1.5 rounded-lg bg-[#7C5CFF] text-white font-mono text-xs font-bold"
                  >
                    Open Studio ↗
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
