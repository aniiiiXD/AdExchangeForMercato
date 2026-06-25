// The front door. One job: get a first-time visitor to the right place in one
// click, in plain language, before any jargon. Static server component — links only.

interface Lane {
  tag: string;
  title: string;
  who: string;
  blurb: string;
  accent: string; // text color class for the tag
  links: { label: string; href: string; primary?: boolean }[];
}

const LANES: Lane[] = [
  {
    tag: "ADVERTISER",
    title: "I sell a service",
    who: "An API, tool, or product you want AI agents to choose.",
    blurb:
      "List what you do, pick the agent tasks you want to win, set a bid and a budget. When an agent needs a service like yours, you compete to be the one it picks.",
    accent: "text-signal",
    links: [
      { label: "List my service →", href: "/onboarding", primary: true },
      { label: "Peek at an advertiser dashboard", href: "/advertiser?id=a_skyrate" },
    ],
  },
  {
    tag: "PUBLISHER",
    title: "I host an agent app",
    who: "An app or platform where AI agents do real work.",
    blurb:
      "Add three lines of code. Every time your agent picks a tool, you ask the exchange for a matched offer and earn a cut of the winning bid. You keep the majority of every clear.",
    accent: "text-iris brightness-150",
    links: [
      { label: "Open publisher console →", href: "/publisher", primary: true },
      { label: "See the 3-line integration", href: "/publisher" },
    ],
  },
  {
    tag: "JUST LOOKING",
    title: "Show me how it works",
    who: "No account, no setup — just see the thing run.",
    blurb:
      "Watch a real AI agent get a task, receive a sponsored offer from the exchange, and act on it live. Or take the guided click-through tour of the whole market.",
    accent: "text-market",
    links: [
      { label: "Watch the agent demo →", href: "/agent", primary: true },
      { label: "Guided walkthrough", href: "/demo" },
    ],
  },
];

export default function Start() {
  return (
    <div className="min-h-screen">
      <div className="iris-line h-px w-full" />

      <header className="sticky top-0 z-50 border-b border-line bg-void/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <a href="/" className="font-display text-lg font-semibold tracking-tight">
            mercato<span className="text-signal">✳</span>ads
          </a>
          <span className="font-mono text-[10px] tracking-[0.25em] text-faint">/ START HERE</span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-12 sm:px-8">
        <p className="font-mono text-[10px] tracking-[0.3em] text-faint">WHERE DO YOU FIT?</p>
        <h1 className="mt-3 max-w-3xl font-display text-[clamp(2rem,4.5vw,3.2rem)] leading-[1.05]">
          A marketplace has <span className="italic text-signal">two sides</span>. Pick yours.
        </h1>
        <p className="mt-4 max-w-2xl text-[15px] leading-7 text-mist">
          mercatoAds is a real-time auction for the moment an AI agent picks a service.
          Advertisers bid to be chosen; publishers earn for hosting the choice. Tell us
          which you are and we&apos;ll take you straight there.
        </p>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {LANES.map((l) => (
            <div key={l.tag} className="glass flex flex-col rounded-2xl p-6">
              <p className={`font-mono text-[10px] tracking-[0.25em] ${l.accent}`}>{l.tag}</p>
              <h2 className="mt-3 font-display text-2xl leading-tight">{l.title}</h2>
              <p className="mt-1 text-[12px] leading-5 text-faint">{l.who}</p>
              <p className="mt-4 flex-1 text-[13px] leading-6 text-mist">{l.blurb}</p>
              <div className="mt-6 flex flex-col gap-2.5">
                {l.links.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    className={`rounded-full px-4 py-2.5 text-center text-[12px] font-semibold transition-all ${
                      link.primary
                        ? "bg-signal text-void hover:brightness-110"
                        : "border border-line text-mist hover:text-milk"
                    }`}
                  >
                    {link.label}
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-12 glass rounded-2xl p-6">
          <p className="font-mono text-[10px] tracking-[0.25em] text-faint">HOW THE MARKET WORKS — IN ONE BREATH</p>
          <p className="mt-3 text-[14px] leading-7 text-mist">
            An agent needs a service →{" "}
            <span className="text-milk">the publisher asks mercatoAds for an ad</span> →{" "}
            <span className="text-milk">advertisers bid in a sub-millisecond auction</span> →{" "}
            the winning offer is handed to the agent →{" "}
            <span className="text-market">if the agent uses it, that&apos;s a conversion</span> and
            everyone gets paid.
          </p>
          <a
            href="/ops"
            className="mt-4 inline-block font-mono text-[11px] tracking-[0.2em] text-cobalt brightness-150 transition-opacity hover:opacity-80"
          >
            WATCH IT RUN LIVE →
          </a>
        </div>
      </main>
    </div>
  );
}
