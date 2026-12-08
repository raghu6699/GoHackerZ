import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ExternalLink } from "lucide-react";
import { getPartner } from "@/lib/partners";
import { getHackathonBySlug } from "@/lib/hackathons";

type Params = Promise<{ partner: string }>;

/** Partner pages are unlisted for now: shared by link, not indexed or linked from the site. */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { partner: key } = await params;
  const partner = getPartner(key);
  if (!partner) return { title: "Not found", robots: { index: false, follow: false } };
  return {
    title: { absolute: `${partner.name} · RepoRally partner` },
    description: `${partner.name} partners with RepoRally to bring college builders to community hackathons.`,
    robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  };
}

export default async function PartnerPage({ params }: { params: Params }) {
  const { partner: key } = await params;
  const partner = getPartner(key);
  if (!partner) notFound();

  const events = (await Promise.all(partner.hackathons.map((slug) => getHackathonBySlug(slug)))).filter(
    (h): h is NonNullable<typeof h> => h !== null
  );

  return (
    <div className="min-h-screen bg-[#0B0820] text-white">
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{ background: "radial-gradient(700px 500px at 50% 0%, rgba(124,92,255,.32), transparent 60%)" }}
        />
        <div className="relative mx-auto max-w-3xl px-4 sm:px-6 pt-16 pb-12 text-center">
          <div className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#B9A7FF]">RepoRally partner</div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={partner.logo.src}
            alt={partner.name}
            width={partner.logo.width}
            height={partner.logo.height}
            className="mx-auto mt-8 h-14 sm:h-20 w-auto max-w-full bg-transparent"
          />
          <p className="mx-auto mt-8 max-w-xl text-lg leading-relaxed text-white/80">{partner.about}</p>
          <a
            href={partner.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-8 inline-flex items-center gap-2 rounded-2xl border border-white/20 px-6 py-3 font-bold hover:bg-white/10"
          >
            Visit {partner.url.replace(/^https?:\/\//, "").replace(/\/$/, "")} <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </section>

      {events.length > 0 && (
        <section className="mx-auto max-w-3xl px-4 sm:px-6 pb-20 space-y-4">
          <h2 className="text-2xl font-black tracking-tight">Hackathons together</h2>
          {events.map((h) => (
            <Link
              key={h.slug}
              href={`/hackathons/${h.slug}/with/${partner.key}`}
              className="group flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition hover:border-[#C6FF3D]/50"
            >
              <div>
                <div className="text-lg font-bold">{h.title}</div>
                <div className="mt-1 text-sm text-white/60">{partner.role}</div>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-[#C6FF3D] transition group-hover:translate-x-1" />
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}
