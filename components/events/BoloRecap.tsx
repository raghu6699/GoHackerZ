import Image from "next/image";
import { Trophy, ExternalLink } from "lucide-react";

/** Bolo & Build 2026 (13 December): results and photos, shown once submissions are closed. */

const A = "https://reporally.com/article";

export const BOLO_WINNERS: {
  award: string;
  project: string;
  by: string;
  blurb: string;
  accent: string;
  links: { label: string; href: string }[];
}[] = [
  {
    award: "Winner",
    project: "Vyapa Counter",
    by: "Kartik · Team Vyapa",
    blurb: "Say the sale, get the bill: a kirana counter that understands English, Telugu and Hindi.",
    accent: "#C6FF3D",
    links: [
      { label: "Live app", href: "https://kp6801-ai.github.io/vyapa-counter/" },
      { label: "Code", href: "https://github.com/kp6801-ai/vyapa-counter" },
      { label: "Build log", href: `${A}/vyapa-counter-a-kirana-billing-screen-built-by-voice-in-one-` },
    ],
  },
  {
    award: "Runner-up",
    project: "CareSphere AI",
    by: "Team Care Compass",
    blurb: "Making elderly care easier, smarter, safer and more accessible.",
    accent: "#B8A4FF",
    links: [
      { label: "Live app", href: "https://cosmic-conkies-d39e2b.netlify.app/" },
      { label: "Code", href: "https://github.com/Rachana1218/Care-sphere-ai" },
      { label: "Build log", href: `${A}/care-sphere` },
    ],
  },
  {
    award: "Second runner-up",
    project: "Sasyantra AI",
    by: "Team Innovexa",
    blurb: "Crop price forecasting and market advice that helps farmers decide when and where to sell.",
    accent: "#FFB44D",
    links: [
      { label: "Live app", href: "https://sasyantra.ai.studio/" },
      { label: "Code", href: "https://github.com/khushikoneti/Sasyantra-AI2" },
      { label: "Build log", href: `${A}/sasyantra-ai-empowering-indian-farmers-with-smart-agricultur` },
    ],
  },
  {
    award: "Track winner · Learning",
    project: "ThinkCode",
    by: "Kasireddy Rohith Kumar Reddy",
    blurb: "Helps students find and fix the errors in their own code instead of pasting them into an AI.",
    accent: "#7CC4FF",
    links: [{ label: "Code", href: "https://github.com/rohith-reddy-2220/ThinkCode" }],
  },
  {
    award: "Honorable mention",
    project: "JanSahayak AI",
    by: "Gora Susmitha",
    blurb: "A voice-first, multilingual assistant that helps citizens find welfare schemes.",
    accent: "#FF7AA8",
    links: [
      { label: "Live app", href: "https://jansahayak-smoky.vercel.app/" },
      { label: "Code", href: "https://github.com/vyshnavi2409/reporally" },
      { label: "Build log", href: `${A}/jansahayak-ai-voice-first-multilingual-citizen-assistant-for-3` },
    ],
  },
];

const P = "/events/bolo-and-build";

type Shot = { src: string; w: number; h: number; alt: string; note: string };
const shot = (name: string, w: number, h: number, note: string, alt: string): Shot => ({ src: `${P}/wall-${name}.jpg`, w, h, note, alt });

/** Every photo from the day, keyed so the page can scatter them in different places. */
export const SHOTS = {
  group: shot("group", 1600, 1200, "Winners & friends", "Participants, faculty and the organizer at Bolo & Build, G. Pullaiah College of Engineering and Technology, Kurnool"),
  innovexa: shot("innovexa", 1600, 1200, "Team Innovexa", "Team Innovexa with the organizer"),
  moment: shot("moment", 1600, 1200, "Peace out ✌️", "A participant with the organizer in front of the Bolo & Build screen"),
  snackTable: shot("snack-table", 900, 1200, "Fuel for builders", "A table lined with snacks and cool drinks"),
  snackRun: shot("snack-run", 900, 1200, "Snack run!", "A participant smiling as she carries snacks"),
  snackCode: shot("snack-code", 900, 1200, "Chips + code", "Typing on a laptop next to a packet of chips"),
  wisprTeam: shot("wispr-team", 900, 1200, "Flow is on", "A smiling team with Wispr Flow open on their laptop"),
  wisprUsage: shot("wispr-usage", 900, 1200, "Checking the word count", "Checking Wispr Flow usage during the build"),
  voicePrompt: shot("voice-prompt", 900, 900, "Said it. Built it.", "A spoken prompt turning into an app on screen"),
  mentoring: shot("mentoring", 900, 1200, "Stuck? Ask.", "Mentor check-in at a team's desk"),
  room: shot("room", 900, 1200, "Full house", "A room full of builders at their laptops"),
  building: shot("building", 720, 960, "Heads together", "A team working through their idea together"),
  focus: shot("focus", 900, 1200, "Deep focus", "Builders focused on their projects"),
  pitchInnovexa: shot("pitch-innovexa", 900, 1200, "Sasyantra AI pitch", "Team Innovexa presenting Sasyantra AI"),
  pitchEcho: shot("pitch-echo", 900, 1200, "Echo Chambers pitch", "Team Echo Chambers presenting their project"),
  rohith: shot("rohith", 900, 1200, "Rohith, ThinkCode", "Rohith explaining ThinkCode"),
  announcement: shot("announcement", 900, 1200, "And the winner is…", "Announcing the winners"),
};

const TILTS = ["-rotate-2", "rotate-1", "rotate-3", "-rotate-1", "rotate-2", "-rotate-3"];

/** A photo pinned like a print: white border, handwritten-style note, slight tilt. */
function Print({ s, tilt, className = "", sizes = "(max-width: 640px) 50vw, 25vw" }: { s: Shot; tilt: number; className?: string; sizes?: string }) {
  return (
    <figure className={`${TILTS[tilt % TILTS.length]} rounded-md bg-[#FBFAF6] p-2 pb-1 shadow-[0_18px_40px_rgba(0,0,0,0.45)] ${className}`}>
      <a href={s.src} target="_blank" rel="noopener noreferrer" className="block">
        <Image src={s.src} alt={s.alt} width={s.w} height={s.h} sizes={sizes} loading="eager" className="h-auto w-full rounded-sm bg-transparent" />
      </a>
      <figcaption className="px-1 py-2 text-center font-mono text-xs font-bold italic text-[#1A1440]">{s.note}</figcaption>
    </figure>
  );
}

/** A loose handful of prints to drop between other sections of the page. */
export function BoloPhotoStrip({ names, offset = 0 }: { names: (keyof typeof SHOTS)[]; offset?: number }) {
  const stagger = ["sm:translate-y-0", "sm:translate-y-10", "sm:-translate-y-4", "sm:translate-y-6"];
  return (
    <div aria-label="Photos from the day" className="mx-auto grid max-w-4xl grid-cols-2 items-start gap-4 px-4 py-10 sm:grid-cols-3 sm:gap-6 sm:px-6">
      {names.map((n, i) => (
        <Print key={n} s={SHOTS[n]} tilt={i + offset} className={stagger[(i + offset) % stagger.length]} />
      ))}
    </div>
  );
}

/** Newspaper coverage, 15 December 2026. Clippings are cropped from each paper's e-paper edition. */
const PRESS: { paper: string; edition: string; headline: string; src: string; w: number; h: number; href: string; lang: string }[] = [
  {
    paper: "The Hans India",
    edition: "Kurnool · City/Region, page 3",
    headline: "Kurnool students explore AI-powered app development at ‘Bolo & Build’ hackathon",
    src: `${P}/press/hans-india.jpg`, w: 1265, h: 875, href: "https://epaper.thehansindia.com", lang: "en",
  },
  {
    paper: "The New Indian Express",
    edition: "Rayalaseema · page 2, Express Read",
    headline: "Students build AI-powered apps at Kurnool hackathon",
    src: `${P}/press/new-indian-express.jpg`, w: 1117, h: 1667, href: "https://www.newindianexpress.com/epaper", lang: "en",
  },
  {
    paper: "Sakshi",
    edition: "Kurnool District · page 8",
    headline: "మాటే యాప్ మంత్రమై..",
    src: `${P}/press/sakshi.jpg`, w: 845, h: 990, href: "https://epaper.sakshi.com", lang: "te",
  },
  {
    paper: "Andhra Jyothy",
    edition: "Kurnool · page 8",
    headline: "జి.పుల్లయ్య కళాశాలలో హ్యాక్‌థాన్",
    src: `${P}/press/andhra-jyothy.jpg`, w: 570, h: 710, href: "https://epaper.andhrajyothy.com", lang: "te",
  },
  {
    paper: "Telugu daily",
    edition: "Kurnool Education · News Today",
    headline: "మాటలతోనే యాప్‌ల తయారీ..!",
    src: `${P}/press/telugu-daily.jpg`, w: 958, h: 893, href: "", lang: "te",
  },
];

/** A newspaper cutting taped to the wall, with the paper's name as its caption. */
function ClipFigure({ p, tilt, className = "", sizes }: { p: (typeof PRESS)[number]; tilt: number; className?: string; sizes: string }) {
  return (
    <figure className={`relative ${TILTS[tilt % TILTS.length]} rounded-sm bg-[#F4EFE1] p-3 pb-2 shadow-[0_18px_40px_rgba(0,0,0,0.45)] ${className}`}>
      <span aria-hidden className="absolute -top-3 left-1/2 h-6 w-24 -translate-x-1/2 -rotate-2 bg-[#C6FF3D]/70 shadow-sm" />
      <a href={p.src} target="_blank" rel="noopener noreferrer" className="block">
        <Image src={p.src} alt={`${p.paper} clipping: ${p.headline}`} width={p.w} height={p.h} sizes={sizes} className="h-auto w-full mix-blend-multiply" />
      </a>
      <figcaption className="px-1 pb-1 pt-3 text-center font-mono text-xs font-bold italic text-[#1A1440]">
        {p.paper}
        <span className="block pt-0.5 text-[11px] font-normal not-italic opacity-70">
          {p.edition}
          {p.href && (
            <>
              {" · "}
              <a href={p.href} target="_blank" rel="noopener noreferrer" className="font-bold underline underline-offset-2 hover:text-[#4B2FD0]">
                e-paper
              </a>
            </>
          )}
        </span>
      </figcaption>
    </figure>
  );
}

/** The wall order mixes wide and tall shots so the columns stay uneven and lively. */
// Four tall shots on the first row, the wider ones on the second, so the rows stay even.
const WALL: (keyof typeof SHOTS)[] = ["snackRun", "wisprTeam", "rohith", "pitchEcho", "innovexa", "voicePrompt", "snackTable", "moment"];

export function BoloRecap() {
  return (
    <>
      <div className="relative mx-auto max-w-4xl px-4 pb-6 pt-14 sm:px-6">
        <Print s={SHOTS.group} tilt={3} sizes="(max-width: 900px) 100vw, 900px" />
        <Print s={SHOTS.snackCode} tilt={0} className="absolute -left-10 top-2 hidden w-36 lg:block xl:-left-24 xl:w-44" />
        <Print s={SHOTS.mentoring} tilt={2} className="absolute -right-10 bottom-0 hidden w-36 lg:block xl:-right-24 xl:w-44" />
      </div>

      <section id="winners" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 space-y-8">
        <div className="space-y-2">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#C6FF3D]">13 December 2026 · G. Pullaiah College of Engineering and Technology, Kurnool, and online</p>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white">RepoRally Bolo &amp; Build 2026 winners</h2>
          <p className="text-base text-[#D4CEF5]">
            Organised and hosted by{" "}
            <a href="https://udayboya.com" target="_blank" rel="noopener noreferrer" className="font-bold text-[#C6FF3D] hover:underline">
              Uday Kumar Boya
            </a>
            , co-founder of <strong className="font-bold text-white">RepoRally</strong>.
          </p>
          <p className="pt-2 text-white">
            <strong className="text-4xl font-black text-[#C6FF3D]">128</strong>{" "}
            <span className="text-lg font-bold">participants registered</span>
          </p>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {BOLO_WINNERS.map((w, i) => (
            <li key={w.project} className={`rounded-2xl border border-white/10 bg-[#151033] p-6 space-y-3 ${i === 0 ? "sm:col-span-2" : ""}`}>
              <p className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider" style={{ color: w.accent }}>
                <Trophy className="h-4 w-4" aria-hidden /> {w.award}
              </p>
              <h3 className="text-2xl font-black text-white">{w.project}</h3>
              <p className="text-sm font-bold text-white/80">{w.by}</p>
              <p className="text-sm leading-relaxed text-[#D4CEF5]">{w.blurb}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                {w.links.map((l) => (
                  <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-bold text-white hover:border-[#C6FF3D] hover:text-[#C6FF3D]">
                    {l.label} <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section id="gallery" className="mx-auto max-w-6xl px-4 sm:px-6 pb-16 space-y-8">
        <div className="space-y-2">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#C6FF3D]">Edition one</p>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white">From the room</h2>
        </div>
        <div className="grid grid-cols-2 items-start gap-4 pt-2 sm:grid-cols-4 sm:gap-6">
          {WALL.map((n, i) => (
            <Print key={n} s={SHOTS[n]} tilt={i} />
          ))}
        </div>
      </section>

      <section id="press" className="mx-auto max-w-6xl px-4 sm:px-6 pb-24 space-y-10">
        <div className="space-y-3">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#C6FF3D]">15 December 2026 · the morning after</p>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white">In the press</h2>
          <p className="max-w-2xl text-base text-[#D4CEF5]">
            Newspapers covered the first Bolo &amp; Build the next morning, in English and Telugu. Tap a clipping to read it full size.
          </p>
          <p aria-label="Newspapers" className="flex flex-wrap gap-x-3 gap-y-1 pt-1 font-mono text-xs font-bold uppercase tracking-wider text-white/70">
            {PRESS.map((p, i) => (
              <span key={p.paper}>
                {i > 0 && <span aria-hidden className="mr-3 text-[#C6FF3D]">✦</span>}
                {p.paper}
              </span>
            ))}
          </p>
        </div>

        {/* The lead story: big and readable, with the line that made it. */}
        <div className="grid items-center gap-8 lg:grid-cols-5">
          <ClipFigure p={PRESS[0]} tilt={1} className="lg:col-span-3" sizes="(max-width: 1024px) 100vw, 640px" />
          <div className="space-y-4 lg:col-span-2">
            <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#FFB44D]">Why it matters</p>
            <p className="text-2xl font-black leading-snug text-white sm:text-3xl">
              It began with a smart walking stick for his sister, built as a student in this same college.
            </p>
            <p className="text-sm leading-relaxed text-[#D4CEF5]">
              Three years after leaving, Uday was back at GPCET as a co-founder of RepoRally, with 128 students building apps by voice.
            </p>
          </div>
        </div>

        <ul className="grid gap-x-8 gap-y-12 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          {PRESS.slice(1).map((p, i) => (
            <li key={p.paper}>
              <ClipFigure p={p} tilt={i + 2} sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 300px" />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
