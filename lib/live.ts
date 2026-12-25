/** Published, and its scheduled time has arrived. */
export function isLive(a: { status?: string; publishedAt?: Date | string | null }, now = Date.now()): boolean {
  return a.status === "PUBLISHED" && (!a.publishedAt || new Date(a.publishedAt).getTime() <= now);
}
