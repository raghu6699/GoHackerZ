const SITE_HOSTS = new Set(["reporally.com", "www.reporally.com"]);

/**
 * True for a link to another RepoRally page. Those are followed by search
 * engines and open in the same tab. /go/ redirects off the site, so it is not one.
 */
export function isOwnSiteLink(href: string): boolean {
  try {
    // Resolving against the site also catches "//other.example" and "/\other.example".
    const url = new URL(href, "https://reporally.com");
    return (
      /^https?:$/.test(url.protocol) && SITE_HOSTS.has(url.hostname) && !url.pathname.startsWith("/go/")
    );
  } catch {
    return false;
  }
}
