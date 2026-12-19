"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase-browser";
import { Logo } from "./Logo";
import { SOCIAL_PROFILES } from "@/lib/site";
import type { User } from "@supabase/supabase-js";

export function Footer() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;

    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const cols = [
    {
      heading: "READ",
      links: [
        { label: "Latest", href: "/read" },
        { label: "Deep Dives", href: "/deep-dives" },
        { label: "Topics", href: "/topics" },
      ],
    },
    {
      heading: "WRITE",
      links: [
        { label: "Editor", href: "/write" },
        { label: "Guidelines", href: "/guidelines" },
        {
          label: user ? "My Profile" : "Sign up",
          href: user ? "/profile" : "/signup",
        },
      ],
    },
    {
      heading: "EVENTS",
      links: [
        { label: "Hackathons", href: "/hackathons", badge: "LIVE" },
        { label: "Guestbook Wall", href: "/guestbook" },
      ],
    },
    {
      heading: "ABOUT",
      links: [
        { label: "Manifesto", href: "/manifesto" },
        { label: "RSS", href: "/rss.xml" },
        { label: "Advertise", href: "/advertise" },
        { label: "Contact", href: "/contact" },
      ],
    },
  ];

  return (
    <footer className="mt-8 sm:mt-16 pb-6 sm:pb-8">
      <div className="wrap">
        <div className="bg-brand-dark text-white border-2 border-ink shadow-pop-lg rounded-2xl sm:rounded-3xl p-5 sm:p-10">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-[1.6fr_1fr_1fr_1.1fr_1fr] gap-6 sm:gap-8 mb-6 sm:mb-9">
            <div className="col-span-2 sm:col-span-3 md:col-span-1">
              <Logo light className="mb-2" />
              <p className="text-[#D4CEF5] text-[13px] sm:text-[15px] leading-relaxed max-w-[260px]">
                Engineering essays and teardowns from the builders who ship.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[12px] sm:text-[13px]">
                <span className="text-lime font-bold tracking-wider uppercase text-[11px] sm:text-[12px]">Follow</span>
                {SOCIAL_PROFILES.map((p) => (
                  <a
                    key={p.label}
                    href={p.href}
                    target="_blank"
                    rel="me noopener noreferrer"
                    className="text-[#E5E0FF] hover:text-white hover:underline transition-colors"
                  >
                    {p.label}
                  </a>
                ))}
              </div>
            </div>
            {cols.map((c) => (
              <div key={c.heading} className="flex flex-col">
                <h6 className="font-mono text-[11px] sm:text-[12px] text-lime font-bold mb-2 sm:mb-3.5 tracking-wider uppercase">
                  {c.heading}
                </h6>
                <div className="flex flex-col items-start gap-1 sm:gap-1.5">
                  {c.links.map((l) => (
                    <Link
                      key={l.label}
                      href={l.href}
                      className="inline-flex items-center text-[#E5E0FF] text-[13px] sm:text-[15px] py-0.5 hover:text-white hover:underline transition-colors group"
                    >
                      <span>{l.label}</span>
                      {l.badge && (
                        <span className="ml-2 px-2 py-0.5 text-[9.5px] bg-[#E11D48] text-white font-mono font-black rounded-full shadow-sm inline-flex items-center gap-1 tracking-wider group-hover:scale-105 transition-transform">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                          {l.badge}
                        </span>
                      )}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row justify-between items-center gap-2 pt-4 sm:pt-6 border-t border-[#392E6B] font-mono text-[11px] sm:text-[12px] text-[#A69ECB]">
            <span>© 2026 reporally.com</span>
            <div className="flex items-center gap-3">
              <Link href="/privacy" className="hover:text-white transition-colors">Privacy</Link>
              <span>·</span>
              <Link href="/terms" className="hover:text-white transition-colors">Terms</Link>
              <span>·</span>
              <Link href="/rss.xml" className="hover:text-white transition-colors">RSS</Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
