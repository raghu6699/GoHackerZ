import { SITE_URL } from "@/lib/site";

// Badges people can paste on their own site so it links back to RepoRally.
const BADGES = {
  post: { label: "Read this on RepoRally", file: "read.svg" },
  writer: { label: "Read my blogs on RepoRally", file: "writer.svg" },
  event: { label: "Hackathon on RepoRally", file: "event.svg" },
} as const;

export type BadgeKind = keyof typeof BADGES;

export function badgeSnippets(kind: BadgeKind, path: string) {
  const { label, file } = BADGES[kind];
  const url = `${SITE_URL}${path}`;
  const image = `${SITE_URL}/badges/${file}`;
  return {
    label,
    preview: `/badges/${file}`,
    html: `<a href="${url}"><img src="${image}" alt="${label}" height="32"></a>`,
    markdown: `[![${label}](${image})](${url})`,
    link: url,
  };
}
