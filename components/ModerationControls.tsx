"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

async function post(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong");
  return data;
}

/** Runs the moderation agent over posts it has not checked yet. */
export function ScanButton() {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const router = useRouter();

  async function scan() {
    setBusy(true);
    setNote("");
    try {
      const r = await post("/api/review/scan");
      setNote(
        `Checked ${r.checked}, took down ${r.removed}, flagged ${r.flagged}.` +
          (r.failed ? ` ${r.failed} could not be checked.` : "") +
          (r.remaining ? ` ${r.remaining} left, run it again.` : "")
      );
      router.refresh();
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-3 flex-wrap mb-6">
      <button type="button" onClick={scan} disabled={busy} className="btn btn-sm">
        {busy ? "Checking…" : "Check posts now"}
      </button>
      {note && <span role="status" className="text-[13px] text-muted">{note}</span>}
    </div>
  );
}

/** Puts a post the agent took down back on the site. */
export function RestoreButton({ slug }: { slug: string }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function restore() {
    setBusy(true);
    try {
      await post(`/api/review/${slug}`, { action: "restore" });
      router.refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" onClick={restore} disabled={busy} className="btn btn-sm">
      {busy ? "Restoring…" : "Restore"}
    </button>
  );
}

/** Clears a flag on a post the editor has looked at and wants to keep. */
export function KeepButton({ slug }: { slug: string }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function keep() {
    setBusy(true);
    try {
      await post(`/api/review/${slug}`, { action: "keep" });
      router.refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" onClick={keep} disabled={busy} className="btn btn-sm">
      {busy ? "Keeping…" : "Keep"}
    </button>
  );
}
