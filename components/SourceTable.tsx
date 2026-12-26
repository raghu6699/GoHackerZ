const LABELS: Record<string, string> = {
  direct: "Direct or unknown",
  internal: "Moving around RepoRally",
  other: "Other websites",
  google: "Google",
  bing: "Bing",
  duckduckgo: "DuckDuckGo",
  chatgpt: "ChatGPT",
  perplexity: "Perplexity",
  claude: "Claude",
  gemini: "Gemini",
  copilot: "Microsoft Copilot",
  "twitter-x": "X (Twitter)",
  linkedin: "LinkedIn",
  reddit: "Reddit",
  "hacker-news": "Hacker News",
  hackernoon: "HackerNoon",
  medium: "Medium",
  "dev-to": "DEV",
  github: "GitHub",
  youtube: "YouTube",
};

export function SourceTable({ rows }: { rows: { source: string; views: number }[] }) {
  const total = rows.reduce((sum, r) => sum + r.views, 0);
  return (
    <div className="overflow-x-auto rounded-2xl border-2 border-ink bg-card">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left font-mono text-xs uppercase text-subtle">
            <th className="p-3">Source</th>
            <th className="p-3 text-right">Article views</th>
            <th className="p-3 text-right">Share</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td className="p-3 text-muted" colSpan={3}>No article views recorded yet.</td>
            </tr>
          )}
          {rows.map((r) => (
            <tr key={r.source} className="border-t border-ink/10">
              <td className="p-3 font-bold">{LABELS[r.source] ?? r.source}</td>
              <td className="p-3 text-right font-mono">{r.views}</td>
              <td className="p-3 text-right font-mono">{Math.round((r.views / total) * 100)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
