/**
 * Simulates many visitors reading an event at once.
 *
 *   node scripts/load-test.mjs https://your-preview-url --users 1000 --seconds 60 --slug bolo-and-build
 *
 * Read-only: it only sends GET requests. It refuses the live site unless you add
 * --allow-production, because a test this size is real traffic and real cost.
 */
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const base = args.find((a) => /^https?:\/\//.test(a))?.replace(/\/$/, "");
if (!base) {
  console.error("Usage: node scripts/load-test.mjs <url> [--users 1000] [--seconds 60] [--slug bolo-and-build]");
  process.exit(1);
}
if (/(^|\.)reporally\.com$/.test(new URL(base).hostname) && !args.includes("--allow-production")) {
  console.error("That is the live site. Point this at a preview, or pass --allow-production if you mean it.");
  process.exit(1);
}
const users = Number(flag("users", 100));
const seconds = Number(flag("seconds", 30));
const slug = flag("slug", "bolo-and-build");
const paths = [`/hackathons/${slug}`, `/hackathons/${slug}`, `/hackathons/${slug}/submissions`, `/hackathons/${slug}/register`, "/api/hackathons/live", `/api/hackathons/${slug}/status`];

const times = new Map(paths.map((p) => [p, []]));
const statuses = new Map();
const end = Date.now() + seconds * 1000;

async function visitor() {
  // Spread the arrivals over the first few seconds, as real people do.
  await new Promise((r) => setTimeout(r, Math.random() * 5000));
  while (Date.now() < end) {
    const path = paths[Math.floor(Math.random() * paths.length)];
    const start = performance.now();
    let status;
    try {
      const res = await fetch(base + path, { signal: AbortSignal.timeout(30_000) });
      await res.arrayBuffer();
      status = res.status;
    } catch {
      status = "failed";
    }
    times.get(path).push(performance.now() - start);
    statuses.set(status, (statuses.get(status) || 0) + 1);
    // Think time: a person reads for a few seconds before the next click.
    await new Promise((r) => setTimeout(r, 2000 + Math.random() * 3000));
  }
}

await Promise.all(Array.from({ length: users }, visitor));

const at = (list, q) => Math.round(list[Math.min(list.length - 1, Math.floor(list.length * q))] ?? 0);
const total = [...statuses.values()].reduce((a, b) => a + b, 0);
console.log(`\n${users} users, ${seconds}s, ${total} requests (${(total / seconds).toFixed(0)}/s)`);
console.log("status:", Object.fromEntries(statuses));
for (const [path, list] of times) {
  if (!list.length) continue;
  list.sort((a, b) => a - b);
  console.log(`${path.padEnd(48)} median ${at(list, 0.5)} ms   95th ${at(list, 0.95)} ms   slowest ${at(list, 1)} ms`);
}
