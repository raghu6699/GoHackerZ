"use client";

import { useState } from "react";
import { badgeSnippets, type BadgeKind } from "@/lib/badge";

export function LinkBackBadge({
  kind,
  path,
  title,
}: {
  kind: BadgeKind;
  path: string;
  title: string;
}) {
  const [copied, setCopied] = useState("");
  const badge = badgeSnippets(kind, path);

  const copy = async (name: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(name);
    } catch {
      setCopied("failed");
    }
  };

  return (
    <section className="card p-5 sm:p-6 my-8">
      <h2 className="text-[20px] font-bold mb-1">{title}</h2>
      <p className="text-[14px] text-muted mb-4">
        Add this badge to your website, portfolio or GitHub README.
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={badge.preview} alt={badge.label} height={32} className="h-8 mb-4" />
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["html", "Copy for website", badge.html],
            ["markdown", "Copy for GitHub", badge.markdown],
            ["link", "Copy link", badge.link],
          ] as const
        ).map(([name, label, value]) => (
          <button key={name} type="button" className="btn btn-sm" onClick={() => copy(name, value)}>
            {copied === name ? "Copied ✓" : label}
          </button>
        ))}
      </div>
      {copied === "failed" && (
        <p className="text-[13px] mt-3 break-all">Copy this by hand: {badge.html}</p>
      )}
    </section>
  );
}
