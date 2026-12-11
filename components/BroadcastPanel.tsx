"use client";

import { useEffect, useState } from "react";
import { Mail, Send, CheckCircle, AlertCircle } from "lucide-react";

/** Organizer tool: send the lunch update + "GPCET or online?" email to everyone registered. */
export function BroadcastPanel({ slug }: { slug: string }) {
  const [formUrl, setFormUrl] = useState("");
  const [total, setTotal] = useState<number | null>(null);
  const [busy, setBusy] = useState<"" | "test" | "all">("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [progress, setProgress] = useState("");

  const api = `/api/hackathons/${slug}/broadcast`;
  const post = async (payload: Record<string, unknown>) => {
    const res = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    return res.json().catch(() => ({ success: false, error: "Unexpected response from the server." }));
  };

  useEffect(() => {
    post({ mode: "count" }).then((d) => d.success && setTotal(d.total)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function sendTest() {
    setBusy("test"); setMsg(null);
    try {
      const d = await post({ mode: "test", formUrl });
      setMsg(d.success ? { ok: true, text: `Test sent to ${d.to}. Check your inbox and spam folder.` } : { ok: false, text: d.error || "Could not send the test." });
    } catch { setMsg({ ok: false, text: "Network error. Nothing was sent." }); }
    setBusy("");
  }

  async function sendAll() {
    if (!window.confirm(`Send this email to ${total ?? "all"} registered people now? This cannot be undone, and sending twice will email everyone twice.`)) return;
    setBusy("all"); setMsg(null);
    let offset = 0, sent = 0;
    const failed: { email: string; reason: string }[] = [];
    try {
      for (;;) {
        const d = await post({ mode: "all", formUrl, offset, limit: 4 });
        if (!d.success) throw new Error(d.error || "Send failed");
        sent += d.sent; failed.push(...(d.failed || []));
        offset = d.nextOffset;
        setProgress(`Sent ${sent} of ${d.total}…`);
        if (d.done) break;
      }
      setMsg({ ok: failed.length === 0, text: `Done. Sent ${sent}. ${failed.length ? `Failed for ${failed.length}: ${failed.map((f) => f.email).join(", ")}` : "No failures."}` });
    } catch (e: any) {
      setMsg({ ok: false, text: `Stopped after ${sent} sent. ${e?.message || ""} Do not click again; check which addresses got it first.` });
    }
    setProgress(""); setBusy("");
  }

  return (
    <div className="p-6 rounded-2xl bg-[#0F0C24] border border-[#251F47] shadow-xl">
      <h2 className="text-lg font-bold text-white flex items-center gap-2">
        <Mail className="w-5 h-5 text-[#C6FF3D]" /> Lunch update email: GPCET or online form
      </h2>
      <p className="mt-1 text-sm text-[#a59fcf]">
        Tells everyone registered that lunch, snacks and cool drinks are provided at GPCET, with your short Google Form link{total !== null ? ` (${total} unique emails)` : ""}.
        Send a test to yourself first.
      </p>
      <label className="mt-4 block font-mono text-xs uppercase tracking-wider text-[#8e88b8]">Google Form link</label>
      <input
        value={formUrl}
        onChange={(e) => setFormUrl(e.target.value)}
        placeholder="https://forms.gle/…"
        className="mt-1 w-full rounded-xl border border-[#251F47] bg-[#0A071B] px-4 py-2.5 text-sm text-white placeholder:text-[#6b6591] focus:outline-none focus:border-[#7C5CFF]"
      />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button onClick={sendTest} disabled={!formUrl || !!busy} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-[#7C5CFF] text-white text-sm font-bold disabled:opacity-40">
          <Send className="w-4 h-4" /> {busy === "test" ? "Sending…" : "Send test to me"}
        </button>
        <button onClick={sendAll} disabled={!formUrl || !!busy} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#C6FF3D] text-[#0F0C24] text-sm font-extrabold disabled:opacity-40">
          <Send className="w-4 h-4" /> {busy === "all" ? progress || "Sending…" : `Send to everyone${total !== null ? ` (${total})` : ""}`}
        </button>
      </div>
      {msg && (
        <div className={`mt-4 flex items-start gap-2 rounded-xl px-4 py-3 text-sm font-semibold ${msg.ok ? "bg-emerald-500/10 text-emerald-300" : "bg-amber-500/10 text-amber-300"}`}>
          {msg.ok ? <CheckCircle className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}
    </div>
  );
}
