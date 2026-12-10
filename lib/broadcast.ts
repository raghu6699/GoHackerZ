/** Only Google Forms links (or this site) may go into a broadcast email. */
export function isAllowedFormUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    return h === "forms.gle" || h === "docs.google.com" || h === "forms.google.com" || h === "reporally.com" || h === "www.reporally.com";
  } catch {
    return false;
  }
}
