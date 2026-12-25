import { createClient } from "@/lib/supabase-browser";

export type ViewerState = { count: number; reacted: boolean; saved: boolean };

const MAX_SLUGS = 100;
let waiting = new Map<string, ((s: ViewerState | null) => void)[]>();

/**
 * The viewer's reaction and bookmark state for one article. Calls made while a
 * page mounts are combined into one request. Signed-out visitors send none: the
 * page already carries the counts. Resolves null when there is nothing to apply.
 */
export function loadViewerState(slug: string): Promise<ViewerState | null> {
  return new Promise((resolve) => {
    if (!waiting.size) setTimeout(flush, 0);
    waiting.set(slug, [...(waiting.get(slug) ?? []), resolve]);
  });
}

async function flush() {
  const batch = waiting;
  waiting = new Map();
  const slugs = [...batch.keys()];
  const found: Record<string, ViewerState> = {};
  try {
    // getSession reads the browser's own cookie, so this costs no server request.
    const session = (await createClient()?.auth.getSession())?.data.session;
    if (session) {
      for (let i = 0; i < slugs.length; i += MAX_SLUGS) {
        const res = await fetch("/api/viewer-state", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slugs: slugs.slice(i, i + MAX_SLUGS) }),
        });
        if (res.ok) Object.assign(found, (await res.json()).articles);
      }
    }
  } catch {
    // The buttons keep the counts the page was rendered with.
  }
  for (const [slug, resolvers] of batch) resolvers.forEach((resolve) => resolve(found[slug] ?? null));
}
