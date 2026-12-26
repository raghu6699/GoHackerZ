import { redirect } from "next/navigation";
import { isDbAvailable } from "@/lib/prisma";
import { getCurrentDbUser } from "@/lib/profile";
import { isUserAdmin } from "@/lib/admin-auth";
import { getSourceTotals } from "@/lib/analytics";
import { SourceTable } from "@/components/SourceTable";

export const dynamic = "force-dynamic";
export const metadata = { title: "Visitor sources — Admin | RepoRally", robots: { index: false, follow: false } };

/** Admin-only: where article readers come from. */
export default async function SourcesPage() {
  const user = await getCurrentDbUser();
  if (!user) redirect("/signin?next=/admin/sources");
  if (!isUserAdmin(user)) {
    return (
      <div className="wrap py-20 text-center">
        <h1 className="text-2xl font-bold mb-2">Admins only</h1>
        <p className="text-muted">This page is restricted to platform administrators.</p>
      </div>
    );
  }

  let rows: { source: string; views: number }[] = [];
  let error = isDbAvailable() ? "" : "Database not configured.";
  if (!error) {
    try {
      rows = await getSourceTotals(30);
    } catch {
      error = "Could not load visitor sources.";
    }
  }

  return (
    <div className="wrap max-w-3xl py-10 space-y-6">
      <div>
        <div className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-purple">Admin</div>
        <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight">Visitor sources</h1>
        <p className="mt-2 text-muted">
          Where article readers came from in the last 30 days. Only article pages are counted, and no personal data is shown.
        </p>
      </div>
      {error ? (
        <div className="rounded-2xl border-2 border-ink bg-card p-6 font-semibold">{error}</div>
      ) : (
        <SourceTable rows={rows} />
      )}
    </div>
  );
}
