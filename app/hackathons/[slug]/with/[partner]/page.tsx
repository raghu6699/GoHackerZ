import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, MapPin, Globe2, Trophy, PenLine, Sparkles, Users } from "lucide-react";
import { getHackathonBySlug } from "@/lib/hackathons";
import { getPartnerForHackathon } from "@/lib/partners";
import { BOLO_VENUE } from "@/lib/curated-events";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string; partner: string }>;

/** Unlisted: reachable only through the partner's link, never indexed or linked from the site. */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug, partner: key } = await params;
  const partner = getPartnerForHackathon(key, slug);
  const hackathon = partner ? await getHackathonBySlug(slug) : null;
  if (!partner || !hackathon) return { title: "Not found", robots: { index: false, follow: false } };
  return {
    title: { absolute: `${hackathon.title} · RepoRally × ${partner.name}` },
    description: `RepoRally and ${partner.name} are hosting ${hackathon.title} together. Register free.`,
    robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  };
}

export default async function PartnerHackathonPage({ params }: { params: Params }) {
  const { slug, partner: key } = await params;
  const partner = getPartnerForHackathon(key, slug);
  if (!partner) notFound();
  const hackathon = await getHackathonBySlug(slug);
  if (!hackathon) notFound();

  const open = hackathon.status !== "COMPLETED" && hackathon.status !== "JUDGING";
  const registerHref = `/hackathons/${slug}/register?via=${partner.key}`;

  return (
    <div className="min-h-screen bg-[#0B0820] text-white">
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(700px 500px at 15% 0%, rgba(124,92,255,.35), transparent 60%), radial-gradient(600px 500px at 95% 30%, rgba(56,189,248,.18), transparent 60%)",
          }}
        />
        <div className="relative mx-auto max-w-4xl px-4 sm:px-6 pt-14 pb-16 text-center">
          <div className="mx-auto mb-8 flex w-fit flex-wrap items-center justify-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] px-6 py-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo/lockup-on-dark.png" alt="RepoRally" className="h-8 sm:h-9 w-auto bg-transparent" />
            <span className="font-mono text-lg text-[#A29BCB]">×</span>
            <a href={partner.url} target="_blank" rel="noopener noreferrer" aria-label={partner.name}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={partner.logo.src}
                alt={partner.name}
                width={partner.logo.width}
                height={partner.logo.height}
                className="h-9 sm:h-11 w-auto bg-transparent"
              />
            </a>
          </div>

          <div className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#B9A7FF]">
            A RepoRally × {partner.name} hackathon
          </div>
          <h1 className="mt-4 text-5xl sm:text-7xl font-black tracking-tighter leading-[0.95]">
            Bolo <span className="text-[#C6FF3D]">&amp;</span> Build
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg sm:text-xl text-white/80 leading-snug">
            A one-day, voice-only hackathon. Build an app for India by talking to a coding agent, then write up how you did it.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 font-mono text-xs font-bold">
            <span className="rounded-full border border-[#C6FF3D]/40 bg-[#C6FF3D]/10 px-3 py-1 text-[#C6FF3D]">SUN 13 DEC 2026</span>
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-white/80">KURNOOL + ONLINE</span>
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-white/80">10AM–6PM IST · FREE</span>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            {open ? (
              <Link
                href={registerHref}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#C6FF3D] px-7 py-4 text-base font-extrabold text-[#1A1440] shadow-[0_10px_40px_-8px_rgba(198,255,61,0.55)] transition hover:-translate-y-0.5"
              >
                Register free <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <span className="rounded-2xl border border-white/20 px-7 py-4 text-base font-bold text-white/70">Registrations are closed</span>
            )}
            <Link href={`/hackathons/${slug}`} className="rounded-2xl border border-white/20 px-7 py-4 text-base font-bold text-white hover:bg-white/10">
              Tracks, rules and FAQ
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 sm:px-6 pb-14 space-y-6">
        <h2 className="text-2xl sm:text-3xl font-black tracking-tight">How it works</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { icon: Users, t: "1. Register here", d: `Sign in to RepoRally and register with this link. It's free, and you can come solo or with a squad of up to four.` },
            { icon: MapPin, t: "2. Shortlist for Kurnool", d: `${partner.name} shortlists the students. The top 100 build in person at ${BOLO_VENUE.name}, ${BOLO_VENUE.city}.` },
            { icon: Globe2, t: "3. Or build online", d: "Everyone else builds online, in the same hours, under the same rules, for the same prizes." },
          ].map((s) => (
            <div key={s.t} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
              <s.icon className="h-5 w-5 text-[#B9A7FF]" />
              <div className="mt-3 font-bold">{s.t}</div>
              <p className="mt-1 text-sm leading-relaxed text-white/65">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 sm:px-6 pb-14 space-y-6">
        <h2 className="text-2xl sm:text-3xl font-black tracking-tight">What you can win</h2>
        <div className="rounded-3xl border border-[#C6FF3D]/40 bg-[#C6FF3D]/[0.07] p-6 text-center">
          <a href="https://www.careconnect.in/" target="_blank" rel="noopener noreferrer" className="mx-auto mb-4 inline-flex h-14 items-center rounded-2xl bg-white px-5" aria-label="CareConnect">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/events/careconnect-logo.png" alt="CareConnect" width={1864} height={512} className="h-8 w-auto bg-transparent" />
          </a>
          <div className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#C6FF3D]">Overall winner</div>
          <div className="mt-2 text-xl sm:text-2xl font-black tracking-tight">An opportunity to receive an offer from CareConnect</div>
          <p className="mx-auto mt-2 max-w-xl text-sm text-white/70">
            A role in the Founder&apos;s Office at CareConnect, an AI-powered telemedicine company. Any offer is at CareConnect&apos;s discretion.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-[#C6FF3D]" />
            <div>
              <div className="font-bold">Runners-up, Best UI and Best agentic flow</div>
              <div className="mt-1 text-sm text-white/65">AI plans to keep building: Claude Code, ChatGPT Go, Gemini and more.</div>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <PenLine className="mt-0.5 h-5 w-5 shrink-0 text-[#C6FF3D]" />
            <div>
              <div className="font-bold">Best build log</div>
              <div className="mt-1 text-sm text-white/65">A cash prize for the build log on RepoRally with the most upvotes and engagement.</div>
            </div>
          </div>
        </div>
        <p className="flex items-center gap-2 text-sm text-white/55">
          <Trophy className="h-4 w-4 shrink-0" /> Everyone who finishes gets a RepoRally Builder Passport and a certificate anyone can verify.
        </p>
      </section>

      <section className="mx-auto max-w-4xl px-4 sm:px-6 pb-20">
        <div className="flex flex-col items-center gap-4 rounded-3xl border border-white/10 bg-white/[0.03] p-6 text-center sm:flex-row sm:text-left">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={partner.logo.src} alt="" width={partner.logo.width} height={partner.logo.height} className="h-8 w-auto bg-transparent" />
          <p className="flex-1 text-sm leading-relaxed text-white/65">
            {partner.about}{" "}
            <Link href={`/partners/${partner.key}`} className="font-bold text-[#C6FF3D] underline underline-offset-2">
              About {partner.name}
            </Link>
          </p>
        </div>
        <p className="mt-6 text-center text-xs text-white/40">
          Claude Code, ChatGPT Go and Gemini are trademarks of their owners. Plans are given by the organisers, and no sponsorship by Anthropic, OpenAI or Google is implied.
        </p>
      </section>
    </div>
  );
}
