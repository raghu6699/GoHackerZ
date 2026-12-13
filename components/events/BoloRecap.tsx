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

export const BOLO_GALLERY: { src: string; w: number; h: number; alt: string }[] = [
  { src: `${P}/group.jpg`, w: 1600, h: 1200, alt: "Participants, faculty and the organizer at Bolo & Build, G. Pullaiah College of Engineering and Technology, Kurnool" },
  { src: `${P}/room.jpg`, w: 900, h: 1600, alt: "A full room of builders at their laptops" },
  { src: `${P}/wispr-team.jpg`, w: 900, h: 1600, alt: "A team building with Wispr Flow open on their laptop" },
  { src: `${P}/innovexa.jpg`, w: 1600, h: 1200, alt: "Team Innovexa with the organizer" },
  { src: `${P}/voice-prompt.jpg`, w: 900, h: 1600, alt: "A spoken prompt turning into an app on screen" },
  { src: `${P}/wispr-dashboard.jpg`, w: 900, h: 1600, alt: "Checking Wispr Flow usage during the build" },
  { src: `${P}/mentoring.jpg`, w: 900, h: 1600, alt: "Mentor check-in at a team's desk" },
  { src: `${P}/building.jpg`, w: 720, h: 1280, alt: "A team working through their idea together" },
  { src: `${P}/focus.jpg`, w: 900, h: 1600, alt: "Builders focused on their projects" },
  { src: `${P}/innovexa-pitch.jpg`, w: 900, h: 1600, alt: "Team Innovexa presenting Sasyantra AI" },
  { src: `${P}/echo-chambers.jpg`, w: 900, h: 1600, alt: "Team Echo Chambers presenting their project" },
  { src: `${P}/rohith.jpg`, w: 900, h: 1600, alt: "Rohith explaining ThinkCode" },
  { src: `${P}/wispr-screen.jpg`, w: 900, h: 1600, alt: "Wispr Flow on a participant's laptop" },
  { src: `${P}/announcement.jpg`, w: 900, h: 1600, alt: "Announcing the winners" },
];

export function BoloRecap() {
  return (
    <>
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
        <div className="columns-2 gap-3 sm:columns-3 lg:columns-4">
          {BOLO_GALLERY.map((g) => (
            <a key={g.src} href={g.src} target="_blank" rel="noopener noreferrer" className="mb-3 block break-inside-avoid overflow-hidden rounded-xl">
              <Image src={g.src} alt={g.alt} width={g.w} height={g.h} sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" className="h-auto w-full bg-transparent" />
            </a>
          ))}
        </div>
      </section>
    </>
  );
}
