import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentDbUser } from "@/lib/profile";
import { getReviewQueue } from "@/lib/queries";
import { ReviewActions } from "@/components/ReviewActions";
import { KeepButton, RestoreButton, ScanButton } from "@/components/ModerationControls";
import { DeleteArticleButton } from "@/components/DeleteArticleButton";
import { getModerationNotes, GRACE_DAYS } from "@/lib/moderation";

export const metadata: Metadata = { title: "Review queue — RepoRally" };

export default async function ReviewPage() {
  const user = await getCurrentDbUser();
  if (!user) redirect("/signin");
  if (user.role !== "EDITOR" && user.role !== "ADMIN") {
    return (
      <div className="wrap max-w-[560px] py-24 text-center">
        <div className="text-[56px] mb-4">🔒</div>
        <h1 className="text-[28px] font-bold mb-3">Editors only</h1>
        <p className="text-muted mb-6">
          The review queue is reserved for the editorial team.
        </p>
        <Link href="/" className="btn btn-purple">
          Back to feed
        </Link>
      </div>
    );
  }

  const [queue, { waiting, removed, flagged }] = await Promise.all([getReviewQueue(), getModerationNotes()]);

  return (
    <div className="wrap max-w-[760px] py-12">
      <span className="chip bg-sky mb-3 inline-block">🔍 editorial</span>
      <h1 className="text-[34px] font-bold mb-6">Review queue</h1>
      <ScanButton />

      {queue.length === 0 ? (
        <div className="card p-10 text-center font-semibold">
          All clear — nothing awaiting review. ✦
        </div>
      ) : (
        <div className="space-y-5">
          {queue.map((a) => (
            <div key={a.slug} className="card p-6">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <Link href={`/article/${a.slug}`} className="text-[18px] font-bold underline">
                    {a.title}
                  </Link>
                  <p className="text-[14px] text-muted mt-1">{a.dek}</p>
                  <div className="font-mono text-[11px] text-subtle mt-1">
                    by @{a.authorUsername} · {a.readingTime} min read
                  </div>
                  <p className="text-[13px] text-muted mt-2">
                    {waiting.has(a.slug)
                      ? `Automatic check: ${waiting.get(a.slug)!.aiLikelihood}% likely AI-written, relevant: ${waiting.get(a.slug)!.relevance}${waiting.get(a.slug)!.promotional ? ", promotional" : ""}. ${waiting.get(a.slug)!.reason}`
                      : "Not checked automatically yet."}
                  </p>
                </div>
                <ReviewActions slug={a.slug} />
              </div>
            </div>
          ))}
        </div>
      )}

      {flagged.length > 0 && (
        <section className="mt-12">
          <h2 className="text-[24px] font-bold mb-2">Flagged, still live</h2>
          <p className="text-[14px] text-muted mb-5">
            The automatic check can be wrong. Nothing happens to these unless you act.
          </p>
          <div className="space-y-4">
            {flagged.map((r) => (
              <div key={r.articleId} className="card p-5 flex items-start justify-between gap-4 flex-wrap">
                <div className="min-w-0 flex-1">
                  <Link href={`/article/${r.article.slug}`} className="font-bold underline">
                    {r.article.title}
                  </Link>
                  <p className="text-[13px] text-muted mt-1">
                    {r.verdict === "ai" ? "Possibly AI-written" : "Possibly off-topic"}: {r.reason}
                  </p>
                </div>
                <div className="flex gap-2">
                  <KeepButton slug={r.article.slug} />
                  <DeleteArticleButton slug={r.article.slug} title={r.article.title} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {removed.length > 0 && (
        <section className="mt-12">
          <h2 className="text-[24px] font-bold mb-2">Taken down automatically</h2>
          <p className="text-[14px] text-muted mb-5">
            Off-topic posts are deleted for good after {GRACE_DAYS} days. Restore any the check got wrong.
          </p>
          <div className="space-y-4">
            {removed.map((r) => (
              <div key={r.articleId} className="card p-5 flex items-start justify-between gap-4 flex-wrap">
                <div className="min-w-0 flex-1">
                  <Link href={`/article/${r.article.slug}`} className="font-bold underline">
                    {r.article.title}
                  </Link>
                  <p className="text-[13px] text-muted mt-1">
                    {r.verdict === "ai" ? "AI-written" : "Off-topic"}: {r.reason}
                  </p>
                </div>
                <div className="flex gap-2">
                  <RestoreButton slug={r.article.slug} />
                  <DeleteArticleButton slug={r.article.slug} title={r.article.title} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}