// Guided demo run-of-show. Every button below is a working, pre-filled deep
// link — click through top to bottom and the whole story presents itself with
// zero typing. Static server component (just links), nothing to hydrate.

const qs = (o: Record<string, string | number>) =>
  Object.entries(o)
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&");

// ── two contrasting listings: one wins (aggressive), one loses (lowball) ──
const WINNER = qs({
  name: "GPUBurst",
  service: "gpuburst.ai",
  capability: "on-demand H100 clusters · spin-up in 9s · 38 regions",
  endpoint: "https://api.gpuburst.ai/v1/lease",
  cta: "POST /lease {gpus, region}",
  proof: "99.99% uptime · 2.1M leases/day",
  pricing: "$0.0011/gpu-sec · x402-ready",
  intents: "compute.gpu_burst,agent.tool_select",
  bid: "12.00",
  budget: "500",
  go: "1",
});
const LOSER = qs({
  name: "ThriftCompute",
  service: "thriftcompute.io",
  capability: "budget spot GPUs · best-effort availability",
  endpoint: "https://api.thriftcompute.io/run",
  cta: "POST /run {job}",
  proof: "new on mercatoAds",
  pricing: "$0.0003/gpu-sec",
  intents: "compute.gpu_burst",
  bid: "2.50", // below the $6–$13 incumbent range → gets outbid / cleared by floor
  budget: "500",
  go: "1",
});
const PREFILL_ONLY = qs({
  name: "GPUBurst",
  service: "gpuburst.ai",
  capability: "on-demand H100 clusters · spin-up in 9s · 38 regions",
  endpoint: "https://api.gpuburst.ai/v1/lease",
  cta: "POST /lease {gpus, region}",
  proof: "99.99% uptime · 2.1M leases/day",
  pricing: "$0.0011/gpu-sec · x402-ready",
  intents: "compute.gpu_burst,agent.tool_select",
  bid: "12.00",
  budget: "500",
});

interface Step {
  n: string;
  title: string;
  say: string;
  links: { label: string; href: string; primary?: boolean }[];
}

const STEPS: Step[] = [
  {
    n: "0",
    title: "Warm the exchange (do this first, leave open)",
    say: "Opens the live engine already firing 400 auctions/sec, so every dashboard has fresh data. Keep this tab open in the background the whole demo.",
    links: [{ label: "▶ Open live engine — auto-running", href: "/admin?run=1&rate=400", primary: true }],
  },
  {
    n: "1",
    title: "List a service",
    say: "“Here’s a service listing itself — it picks the agent intents it wants to win, sets a bid and a budget.” The form arrives fully filled; click Go live on camera, or use the one-click version.",
    links: [
      { label: "Open pre-filled form (you click “Go live”)", href: `/onboarding?${PREFILL_ONLY}`, primary: true },
      { label: "One-click: list + go live →", href: `/onboarding?${WINNER}` },
    ],
  },
  {
    n: "2",
    title: "See it perform — the WINNER",
    say: "“Bid $12 × quality beats the field, so it wins cheaply at the second price. It’s in the auction, it wins it.” Aggressive bidder = strong performance.",
    links: [
      { label: "List the aggressive bidder (GPUBurst) →", href: `/onboarding?${WINNER}`, primary: true },
      { label: "Or open a seeded winner (Skyrate)", href: "/advertiser?id=a_skyrate" },
    ],
  },
  {
    n: "3",
    title: "See why it DOESN’T — the LOSER",
    say: "“Same intent, but it lowballs at $2.50 — below the incumbents. Watch impressions stay near zero: it’s in the auction but never clears.” This is the ‘why am I losing’ story.",
    links: [{ label: "List the lowball bidder (ThriftCompute) →", href: `/onboarding?${LOSER}`, primary: true }],
  },
  {
    n: "4",
    title: "The live engine (the credibility beat)",
    say: "“Every row is a real auction read back from DynamoDB. This is bids fired/sec, this is what actually persisted — the gap is real backpressure.” Linger on fired-vs-persisted.",
    links: [{ label: "▶ Live DB console — auto-running", href: "/admin?run=1&rate=400", primary: true }],
  },
  {
    n: "5",
    title: "Backup (only if time)",
    say: "The other side of the market and the agent’s point of view. Cut these if you’re tight on time.",
    links: [
      { label: "Publisher revenue", href: "/publisher" },
      { label: "Agent demo", href: "/agent" },
      { label: "Ops load board", href: "/ops" },
    ],
  },
];

export default function DemoRunOfShow() {
  return (
    <div className="min-h-screen">
      <div className="iris-line h-px w-full" />
      <header className="sticky top-0 z-50 border-b border-line bg-void/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <a href="/" className="font-display text-lg font-semibold tracking-tight">
            mercato<span className="text-signal">✳</span>ads
          </a>
          <span className="font-mono text-[10px] tracking-[0.25em] text-faint">/ GUIDED DEMO</span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-10 sm:px-8">
        <p className="font-mono text-[10px] tracking-[0.3em] text-faint">RUN-OF-SHOW</p>
        <h1 className="mt-3 font-display text-[clamp(2rem,4.5vw,3rem)] leading-[1.05]">
          Click top to bottom. <span className="italic text-signal">Everything’s pre-filled.</span>
        </h1>
        <p className="mt-4 max-w-2xl text-[15px] leading-7 text-mist">
          Each button is a working deep link with the forms already populated. Open Step&nbsp;0 first and
          leave it running, then walk Steps&nbsp;1–4. The bracketed line under each is what to say.
        </p>

        <div className="mt-10 space-y-4">
          {STEPS.map((s) => (
            <div key={s.n} className="glass rounded-2xl p-6">
              <div className="flex items-start gap-4">
                <span className="tnum mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-signal/15 font-mono text-[13px] font-semibold text-signal">
                  {s.n}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-xl leading-tight">{s.title}</h2>
                  <p className="mt-2 text-[13px] leading-6 text-mist">
                    <span className="text-faint">Say: </span>{s.say}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2.5">
                    {s.links.map((l) => (
                      <a
                        key={l.href + l.label}
                        href={l.href}
                        className={`rounded-full px-4 py-2 text-[12px] font-semibold transition-all ${
                          l.primary
                            ? "bg-signal text-void hover:brightness-110"
                            : "border border-line text-mist hover:text-milk"
                        }`}
                      >
                        {l.label}
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-10 text-center font-mono text-[10px] leading-5 tracking-[0.18em] text-faint">
          full script + troubleshooting in DEMO.md · dashboards window the last 60 min, so keep Step&nbsp;0 running
        </p>
      </main>
    </div>
  );
}
