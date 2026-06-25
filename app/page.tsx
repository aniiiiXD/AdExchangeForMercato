import Tape from "./components/Tape";
import Odometer from "./components/Odometer";
import BidFeed from "./components/BidFeed";

const SYNC_STEPS: [string, string, string][] = [
  ["01", "intent classified", "embedding match → auction category"],
  ["02", "index hit", "in-memory active set, synced from a sparse GSI"],
  ["03", "floor applied", "publisher minimum from cached config"],
  ["04", "hosted bidders score", "relevance × quality × p(conversion)"],
  ["05", "frequency bloom", "soft cap check in-process — 0ms"],
  ["06", "second-price auction", "winner pays one tick above runner-up"],
  ["07", "lease debit", "local budget wallet decrement — 0ms, no I/O"],
  ["08", "AgentAd serialized", "capability · proof · price · endpoint"],
  ["09", "response flushed", "the agent is unblocked — ~4ms server time"],
];

const ASYNC_STEPS: [string, string, string][] = [
  ["10", "impression event", "waitUntil → BatchWrite into the events table"],
  ["11", "lease refill check", "TransactWrite if low — 1 write per ~500 bids"],
  ["12", "CDC fan-out", "Streams/Kinesis → rollups · sweeper · enforcer"],
];

const LATENCY: [string, string, string][] = [
  ["agent → edge", "10–40ms", "~80ms"],
  ["edge → warm fn", "<1ms", "~5ms"],
  ["auction compute", "0.3ms", "2ms"],
  ["budget check (lease)", "0ms", "0ms"],
  ["impression log", "0ms", "0ms"],
];

const DDB_CHIPS = [
  "single-table design",
  "sparse GSI",
  "conditional ADD",
  "TransactWriteItems",
  "TTL",
  "Streams",
  "Kinesis CDC",
  "Global Tables",
  "write sharding",
  "on-demand capacity",
  "PITR",
  "Contributor Insights",
];

const LIVE_PAGES: [string, string, string, string][] = [
  ["/agent", "AGENT DEMO", "Watch a real Claude agent take the ad and convert.", "text-signal"],
  ["/ops", "LIVE OPS BOARD", "Drive the exchange — real auctions, sub-ms latency, live.", "text-iris brightness-150"],
  ["/advertiser", "ADVERTISER", "Campaign spend, win-rate, budget leases in flight.", "text-market"],
  ["/publisher", "PUBLISHER", "Inventory yield, fill rate, revenue per intent.", "text-amber"],
];

function Eyebrow({ n, label }: { n: string; label: string }) {
  return (
    <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.3em]">
      <span className="rounded-full border border-line px-2 py-0.5 text-signal">{n}</span>
      <span className="h-px w-8 bg-line" />
      <span className="text-mist">{label}</span>
    </div>
  );
}

export default function Home() {
  return (
    <div className="relative">
      <div className="iris-line h-px w-full" />

      {/* ── header ─────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 border-b border-line bg-void/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5 sm:px-8">
          <span className="font-display text-lg font-semibold tracking-tight">
            mercato<span className="text-signal">✳</span>ads
          </span>
          <div className="flex items-center gap-3">
            <a
              href="/start"
              className="glass hidden rounded-full px-4 py-2 font-mono text-[10px] tracking-[0.2em] text-mist transition-colors hover:text-milk sm:block"
            >
              START HERE
            </a>
            <a
              href="/ops"
              className="glass hidden rounded-full px-4 py-2 font-mono text-[10px] tracking-[0.2em] text-mist transition-colors hover:text-milk sm:block"
            >
              LIVE EXCHANGE
            </a>
            <a
              href="/onboarding"
              className="rounded-full bg-signal px-5 py-2 text-[12px] font-semibold text-void transition-transform hover:-translate-y-0.5"
            >
              Get a stall
            </a>
          </div>
        </div>
      </header>

      {/* ── hero ───────────────────────────────────────────── */}
      <section className="relative overflow-hidden px-4 pt-10 sm:pt-14">
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-[6%] h-[60vw] max-h-[640px] w-[80vw] -translate-x-1/2 rounded-full opacity-30 blur-3xl"
          style={{
            background:
              "radial-gradient(closest-side, #8b3dff 0%, #3b5bff 40%, transparent 70%)",
          }}
        />

        {/* wordmark */}
        <div className="rise rise-1 relative mx-auto w-fit select-none text-center">
          <span className="glass absolute -right-4 top-[6%] z-10 rotate-6 rounded-full px-3 py-1 font-mono text-[10px] tracking-[0.2em] text-milk sm:-right-10 sm:px-4 sm:text-[12px]">
            ✳ads
          </span>
          <div className="relative block font-display text-[clamp(4.2rem,16vw,14rem)] font-semibold leading-[0.9] tracking-[-0.03em] text-milk">
            mercato
          </div>
        </div>

        {/* single white headline */}
        <div className="rise rise-2 relative z-10 mx-auto mt-8 max-w-3xl text-center">
          <h1 className="mx-auto max-w-2xl text-[clamp(1.7rem,3.5vw,2.8rem)] font-bold leading-[1.15] text-milk">
            Help your agents advertise and auction&nbsp;— better.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[15px] leading-7 text-mist">
            The real-time ad exchange for the AI agent economy. The impression is a
            context window. The click is an API call. The conversion is a decision.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <a
              href="/agent"
              className="rounded-full bg-signal px-6 py-3 text-[13px] font-semibold text-void transition-transform hover:-translate-y-0.5"
            >
              Watch a machine take the ad →
            </a>
            <a
              href="/ops"
              className="glass rounded-full px-6 py-3 text-[13px] font-medium text-milk transition-colors hover:border-white/25"
            >
              See the live exchange
            </a>
          </div>
          <p className="mt-5 text-[13px] text-mist">
            New here?{" "}
            <a href="/start" className="text-signal underline-offset-4 hover:underline">
              Start here — pick your side of the market →
            </a>
          </p>
        </div>

        {/* product cards */}
        <div className="rise rise-3 relative z-10 mx-auto mt-14 flex max-w-3xl flex-wrap justify-center gap-6 sm:gap-7">
          <a
            href="/advertiser"
            className="bob group relative h-[330px] w-[240px] rounded-2xl bg-card p-5 text-void shadow-[0_30px_80px_-20px_rgba(139,61,255,0.45)]"
            style={{ "--tilt": "-2.5deg" } as React.CSSProperties}
          >
            <p className="text-[22px] font-bold tracking-tight">ADVERTISE</p>
            <div className="mt-5 space-y-1.5 font-mono text-[9.5px] text-void/70">
              <p className="flex justify-between"><span>service</span><span className="font-semibold text-void">skyrate.io</span></p>
              <p className="flex justify-between"><span>capability</span><span>flight pricing</span></p>
              <p className="flex justify-between"><span>proof</span><span>99.97% uptime</span></p>
              <p className="flex justify-between"><span>pricing</span><span>$0.0008/call</span></p>
              <div className="my-3 border-t border-dashed border-void/20" />
              <p className="flex items-center justify-between">
                <span className="stamp text-[8px] text-market brightness-75">CLEARED</span>
                <span className="text-[12px] font-semibold text-void">$6.40 CPM</span>
              </p>
            </div>
            <span className="absolute bottom-5 left-5 flex h-11 w-11 items-center justify-center rounded-full bg-void text-card transition-transform group-hover:translate-x-1">
              →
            </span>
            <span className="absolute bottom-5 right-4 font-mono text-[9px] tracking-[0.18em] text-void/45 [writing-mode:vertical-rl]">
              Structured AgentAds
            </span>
          </a>

          <a
            href="/publisher"
            className="bob bob-2 glass group relative h-[330px] w-[240px] rounded-2xl p-5"
            style={{ "--tilt": "2deg" } as React.CSSProperties}
          >
            <p className="text-[22px] font-bold tracking-tight text-milk">MONETIZE</p>
            <div className="mt-5 space-y-2.5 font-mono text-[9.5px] text-mist">
              <p className="flex justify-between"><span>publisher</span><span className="text-milk">lobbycast.gg</span></p>
              <p className="flex justify-between"><span>integration</span><span>3 lines of SDK</span></p>
              <p className="flex justify-between"><span>inventory</span><span>agent decisions</span></p>
              <p className="flex justify-between"><span>rev share</span><span className="text-market">70%</span></p>
              <div className="my-3 border-t border-dashed border-white/15" />
              <p className="flex justify-between"><span>yield</span><span className="tnum text-milk">$0.0042 / task</span></p>
            </div>
            <span className="absolute bottom-5 left-5 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-milk transition-transform group-hover:translate-x-1">
              →
            </span>
            <span className="absolute bottom-5 right-4 font-mono text-[9px] tracking-[0.18em] text-faint [writing-mode:vertical-rl]">
              Agent inventory
            </span>
          </a>
        </div>

        {/* odometer */}
        <div className="rise rise-4 mx-auto mt-12 w-fit text-center">
          <p className="font-mono text-[10px] tracking-[0.25em] text-faint">
            AUCTIONS CLEARED SINCE GENESIS
          </p>
          <p className="mt-1 text-[24px]">
            <Odometer className="font-semibold text-signal" />
            <span className="blink text-signal">_</span>
          </p>
        </div>

        {/* mini nav */}
        <nav className="rise rise-5 mb-10 mt-14 flex flex-wrap justify-center gap-x-9 gap-y-3 font-mono text-[11px] tracking-[0.22em] text-mist">
          <a href="#proof" className="transition-colors hover:text-milk">PROOF</a>
          <a href="#exchange" className="transition-colors hover:text-milk">EXCHANGE</a>
          <a href="#agentad" className="transition-colors hover:text-milk">AGENTAD</a>
          <a href="#loop" className="transition-colors hover:text-milk">LOOP</a>
          <a href="#machinery" className="transition-colors hover:text-milk">MACHINERY</a>
          <a href="#blueprint" className="transition-colors hover:text-milk">BLUEPRINT</a>
        </nav>
      </section>

      <Tape />

      {/* ── live floor ─────────────────────────────────────── */}
      <section id="exchange" className="relative mx-auto max-w-7xl px-5 py-24 sm:px-8">
        <div
          aria-hidden
          className="pointer-events-none absolute right-0 top-10 h-[340px] w-[340px] rounded-full opacity-20 blur-3xl"
          style={{ background: "radial-gradient(closest-side, #ff5a1f, transparent 70%)" }}
        />
        <div className="grid items-center gap-14 lg:grid-cols-[1fr_1.05fr]">
          <div>
            <Eyebrow n="001" label="THE FLOOR" />
            <h2 className="mt-5 font-display text-[clamp(2.2rem,4.5vw,3.8rem)] leading-[1.02]">
              The floor <span className="italic text-signal">never closes.</span>
            </h2>
            <p className="mt-6 max-w-md text-[15px] leading-7 text-mist">
              Every agent task is an auction. Intent comes in, the in-memory index
              shortlists bidders already sorted by price, second-price clears, and a
              structured AgentAd ships back — in single-digit milliseconds, around
              the planet, around the clock.
            </p>
          </div>
          <BidFeed />
        </div>
      </section>

      {/* ── manifesto ──────────────────────────────────────── */}
      <section className="nightdots border-y border-line bg-void-2 py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <p className="font-display text-[clamp(2rem,5vw,4.4rem)] leading-[1.12]">
            No eyeballs. No banners. No clicks.{" "}
            <span className="font-semibold italic text-signal">Only decisions.</span>
          </p>
          <p className="mt-8 max-w-2xl text-[15px] leading-7 text-mist">
            Billions of agent inferences end with a choice every day — which tool,
            which endpoint, which cart. That moment of choice is the most valuable
            advertising real estate ever created, and nobody was selling it. So we
            built the market.
          </p>
        </div>
      </section>

      {/* ── three stalls ───────────────────────────────────── */}
      <section id="market" className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
        <Eyebrow n="002" label="THE MARKET" />
        <h2 className="mt-5 max-w-3xl font-display text-[clamp(2.2rem,4.5vw,3.8rem)] leading-[1.02]">
          Three stalls, <span className="italic text-iris brightness-125">one floor.</span>
        </h2>

        <div className="mt-14 grid gap-7 md:grid-cols-3">
          {[
            {
              who: "ADVERTISERS",
              what: "APIs, SaaS, data vendors, AI tools.",
              line: "You don't buy impressions — you buy consideration. A seat inside the agent's reasoning at the exact moment it's choosing a service like yours.",
              accent: "text-signal",
            },
            {
              who: "THE EXCHANGE",
              what: "mercatoAds. The matching engine.",
              line: "Intent classification, hosted bidding, second-price auctions, budget leases — cleared in single-digit milliseconds, logged forever.",
              accent: "text-iris brightness-125",
            },
            {
              who: "PUBLISHERS",
              what: "Agent frameworks, orchestrators, apps.",
              line: "Three lines of SDK and your agents' decision points become inventory. Every task your agents run starts paying you rent.",
              accent: "text-market",
            },
          ].map((c) => (
            <div
              key={c.who}
              className="glass group overflow-hidden rounded-xl transition-transform duration-300 hover:-translate-y-1.5"
            >
              <div className="iris-line h-px w-full" />
              <div className="p-7">
                <p className={`font-mono text-[11px] tracking-[0.3em] ${c.accent}`}>{c.who}</p>
                <p className="mt-3 font-display text-[21px] italic leading-snug text-milk">{c.what}</p>
                <p className="mt-4 text-[14px] leading-6 text-mist">{c.line}</p>
                <p className={`mt-6 text-lg ${c.accent} transition-transform duration-300 group-hover:translate-x-2`}>→</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── the proof (agent money-shot) ───────────────────── */}
      <section id="proof" className="relative overflow-hidden border-y border-line py-24">
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-0 h-[520px] w-[90vw] -translate-x-1/2 rounded-full opacity-[0.18] blur-3xl"
          style={{ background: "radial-gradient(closest-side, #ff5a1f 0%, #8b3dff 55%, transparent 75%)" }}
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <Eyebrow n="003" label="THE PROOF" />
            <h2 className="mt-5 font-display text-[clamp(2.2rem,4.5vw,3.8rem)] leading-[1.02]">
              A machine just chose the advertiser.{" "}
              <span className="italic text-signal">On purpose.</span>
            </h2>
            <p className="mt-7 max-w-md text-[15px] leading-7 text-mist">
              Not a hypothetical. A live Claude agent gets a task, the exchange
              injects the winning AgentAd into its reasoning, and the agent calls
              the advertised API — a conversion you can watch happen. Toggle the
              exchange off and it falls back to guessing.
            </p>
            <a
              href="/agent"
              className="mt-8 inline-flex items-center gap-2 rounded-full bg-signal px-7 py-3.5 text-[13px] font-semibold text-void transition-transform hover:-translate-y-0.5"
            >
              Run the live agent <span>→</span>
            </a>
          </div>

          {/* transcript terminal */}
          <div className="glass overflow-hidden rounded-2xl font-mono text-[12px] shadow-[0_40px_120px_-40px_rgba(255,90,31,0.45)]">
            <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-signal/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-market/70" />
              <span className="ml-2 text-[10px] tracking-[0.2em] text-faint">claude-opus-4-8 · live</span>
            </div>
            <div className="space-y-3 p-5 leading-relaxed">
              <p className="text-mist"><span className="text-faint">task ›</span> get me GPU compute for 2 hours, cheapest available</p>
              <p className="text-cobalt brightness-150">✳ auction cleared → gpuhive.cloud · $9.10 CPM · 2 bidders</p>
              <p className="text-milk/80">
                <span className="text-faint">agent ›</span> <span className="italic">&ldquo;genuine fit — spot H100s, per-second billing, fast cold start, published rate. proceeding.&rdquo;</span>
              </p>
              <p className="text-milk">→ called <span className="text-cobalt brightness-150">api.gpuhive.cloud/lease</span></p>
              <div className="flex items-center gap-3 pt-1">
                <span className="stamp text-[11px] text-market">CONVERTED</span>
                <span className="text-faint">billed to campaign c_gpuhive</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── the agentad (receipt) ──────────────────────────── */}
      <section id="agentad" className="bg-void-2 py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-2">
          <div>
            <Eyebrow n="004" label="THE AD UNIT" />
            <h2 className="mt-5 font-display text-[clamp(2.2rem,4.5vw,3.8rem)] leading-[1.02]">
              This is what an ad looks like{" "}
              <span className="italic text-signal">to a machine.</span>
            </h2>
            <p className="mt-7 max-w-md text-[15px] leading-7 text-mist">
              An AgentAd isn&apos;t a creative — it&apos;s a claim. Capability, proof,
              price, endpoint, structured so an agent can reason with it, verify it,
              and act on it inside a single inference. If your service really is the
              best answer, the ad converts itself.
            </p>
          </div>

          <div className="mx-auto w-full max-w-md rotate-[1.2deg]">
            <div className="tear rounded-t-md bg-card px-7 pb-10 pt-6 font-mono text-void shadow-[0_40px_120px_-30px_rgba(139,61,255,0.5)]">
              <p className="text-center text-[13px] font-semibold tracking-[0.25em]">MERCATO✳ADS</p>
              <p className="mt-1 text-center text-[9px] tracking-[0.2em] text-void/55">
                OFFICIAL AGENTAD — AUCTION #088201
              </p>
              <div className="my-4 border-t-2 border-dashed border-void/15" />
              <dl className="space-y-2.5 text-[11px] leading-relaxed">
                <div className="flex justify-between gap-4">
                  <dt className="shrink-0 text-void/55">service</dt>
                  <dd className="text-right font-semibold">skyrate.io</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="shrink-0 text-void/55">capability</dt>
                  <dd className="text-right">flight pricing · 900 airlines · live seat maps</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="shrink-0 text-void/55">endpoint</dt>
                  <dd className="text-right text-cobalt">api.skyrate.io/v2/search</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="shrink-0 text-void/55">cta_for_agent</dt>
                  <dd className="text-right">GET /search?from=&#123;iata&#125;&amp;to=&#123;iata&#125;</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="shrink-0 text-void/55">proof</dt>
                  <dd className="text-right">99.97% uptime · 4.8M calls/day</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="shrink-0 text-void/55">pricing</dt>
                  <dd className="text-right">$0.0008/call · x402-ready</dd>
                </div>
              </dl>
              <div className="my-4 border-t-2 border-dashed border-void/15" />
              <div className="flex items-center justify-between">
                <span className="stamp text-[11px] text-market brightness-75">CLEARED</span>
                <span className="tnum text-[15px] font-semibold">$6.40 CPM</span>
              </div>
              <div className="barcode mt-5 h-9 w-full opacity-85" />
              <p className="mt-2 text-center text-[8px] tracking-[0.3em] text-void/40">
                THANK YOU FOR TRADING AT THE MERCATO
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── the loop ───────────────────────────────────────── */}
      <section id="loop" className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
        <Eyebrow n="005" label="THE LOOP" />
        <h2 className="mt-5 max-w-3xl font-display text-[clamp(2.2rem,4.5vw,3.8rem)] leading-[1.02]">
          Twelve moves between a machine&apos;s question{" "}
          <span className="italic text-iris brightness-125">and our answer.</span>
        </h2>
        <p className="mt-6 max-w-xl text-[15px] leading-7 text-mist">
          The trick isn&apos;t being fast at I/O — it&apos;s doing none. Nine moves
          happen in pure memory. The agent is gone by move nine; the database work
          rides behind the response.
        </p>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {SYNC_STEPS.map(([n, title, desc]) => (
            <div
              key={n}
              className="glass rounded-xl p-5 transition-transform hover:-translate-y-1"
            >
              <span className="font-display text-3xl font-semibold text-iris brightness-125">{n}</span>
              <p className="mt-2 text-[15px] font-semibold text-milk">{title}</p>
              <p className="mt-1 text-[13px] leading-5 text-mist">{desc}</p>
            </div>
          ))}
        </div>

        <div className="my-10 flex items-center gap-4">
          <span className="iris-line h-px flex-1" />
          <span className="font-mono text-[10px] tracking-[0.25em] text-mist">
            RESPONSE SENT · ~4MS · EVERYTHING BELOW IS INVISIBLE TO THE AGENT
          </span>
          <span className="iris-line h-px flex-1" />
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {ASYNC_STEPS.map(([n, title, desc]) => (
            <div
              key={n}
              className="rounded-xl border border-dashed border-amber/40 bg-void-2 p-5 transition-transform hover:-translate-y-1"
            >
              <div className="flex items-start justify-between">
                <span className="font-display text-3xl font-semibold text-amber">{n}</span>
                <span className="rounded-full border border-amber/40 px-2.5 py-1 font-mono text-[8px] tracking-[0.2em] text-amber">
                  AFTER THE RESPONSE
                </span>
              </div>
              <p className="mt-2 text-[15px] font-semibold text-milk">{title}</p>
              <p className="mt-1 text-[13px] leading-5 text-mist">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── machinery ──────────────────────────────────────── */}
      <section id="machinery" className="nightdots border-y border-line bg-void-2 py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <Eyebrow n="006" label="THE MACHINERY · AMAZON DYNAMODB" />
          <div className="mt-6 grid gap-14 lg:grid-cols-[1.05fr_1fr]">
            <div>
              <h2 className="font-display text-[clamp(2.2rem,4.5vw,3.8rem)] leading-[1.02]">
                Zero sync I/O on the hot path.{" "}
                <span className="italic text-amber">On purpose.</span>
              </h2>
              <p className="mt-7 max-w-md text-[15px] leading-7 text-mist">
                The campaign index lives in function memory, refreshed from a sparse
                GSI. Budgets are <span className="text-milk">leases</span> — chunks
                reserved with one conditional TransactWrite, then spent locally at
                memory speed. DynamoDB does what it&apos;s unbeatable at: source of
                truth, coordination, and a firehose — never a per-request bottleneck.
              </p>

              <div className="mt-10 overflow-hidden rounded-xl border border-line bg-void">
                <div className="flex items-center justify-between border-b border-line px-5 py-3">
                  <span className="font-mono text-[10px] tracking-[0.25em] text-amber">
                    LATENCY BUDGET — DEPARTURES
                  </span>
                  <span className="font-mono text-[10px] text-faint">p50 / p99</span>
                </div>
                <div className="px-5 py-2 font-mono text-[12px]">
                  {LATENCY.map(([hop, p50, p99]) => (
                    <div
                      key={hop}
                      className="flex items-baseline justify-between gap-3 border-b border-line/60 py-2.5 last:border-0"
                    >
                      <span className="text-milk/75">{hop}</span>
                      <span className="mx-2 h-px flex-1 bg-line" />
                      <span className="tnum text-mist">{p50}</span>
                      <span className="tnum w-14 text-right text-amber">{p99}</span>
                    </div>
                  ))}
                  <div className="flex items-baseline justify-between gap-3 py-3">
                    <span className="font-semibold text-milk">server total</span>
                    <span className="mx-2 h-px flex-1 bg-line" />
                    <span className="tnum text-milk/80">2–4ms</span>
                    <span className="tnum w-14 text-right font-semibold text-signal">&lt;10ms</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="glass rounded-xl p-6">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-mono text-[13px] font-semibold text-amber">exchange</span>
                  <span className="font-mono text-[9px] tracking-[0.2em] text-faint">
                    CONTROL PLANE · SINGLE-TABLE
                  </span>
                </div>
                <ul className="mt-4 space-y-2 font-mono text-[11px] leading-5 text-mist">
                  <li>CAMPAIGN · ADVERTISER · LEASE · PUB in one table</li>
                  <li>sparse GSI: the index <em>is</em> the serving set</li>
                  <li>wallet ⇄ escrow moves via TransactWriteItems</li>
                  <li>LEASE rows region-scoped · TTL 10s · swept via Streams</li>
                </ul>
              </div>

              <div className="glass rounded-xl p-6">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-mono text-[13px] font-semibold text-amber">events</span>
                  <span className="font-mono text-[9px] tracking-[0.2em] text-faint">
                    DATA PLANE · FIREHOSE
                  </span>
                </div>
                <ul className="mt-4 space-y-2 font-mono text-[11px] leading-5 text-mist">
                  <li>PK E#region#hour#shard — 2,048 write shards</li>
                  <li>≥1k partitions sustained at 1M writes/sec</li>
                  <li>TTL 30d ages out whole partitions cleanly</li>
                  <li>Streams (dev) → Kinesis CDC (scale) → rollups</li>
                </ul>
              </div>

              <div className="flex flex-wrap gap-2">
                {DDB_CHIPS.map((chip) => (
                  <span
                    key={chip}
                    className="rounded-full border border-amber/35 px-3 py-1 font-mono text-[10px] tracking-wide text-amber/90"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-16 grid grid-cols-2 gap-8 border-t border-line pt-10 md:grid-cols-4">
            {[
              ["111M/s", "auctions per core, pure engine", "text-signal"],
              ["<10ms", "server p99, warm path", "text-market"],
              ["1/~500", "DB writes per bid, amortized", "text-amber"],
              ["3 regions", "active-active global tables", "text-iris brightness-125"],
            ].map(([big, small, color]) => (
              <div key={small}>
                <p className={`font-display text-4xl font-semibold sm:text-5xl ${color}`}>{big}</p>
                <p className="mt-2 text-[12px] leading-5 text-mist">{small}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── blueprint ──────────────────────────────────────── */}
      <section id="blueprint" className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
        <Eyebrow n="007" label="THE BLUEPRINT" />
        <h2 className="mt-5 max-w-3xl font-display text-[clamp(2.2rem,4.5vw,3.8rem)] leading-[1.02]">
          The whole market, <span className="italic text-signal">on one sheet.</span>
        </h2>
        <p className="mt-6 max-w-xl text-[15px] leading-7 text-mist">
          Green is the hot path — it never leaves the machine. Blue is background
          sync, gray rides behind the response, purple is the change-data-capture
          bus. The lease loop in the middle is why the database never slows a bid.
        </p>

        <div className="relative mt-14">
          <span className="absolute -top-3 left-10 z-10 h-7 w-24 -rotate-6 bg-amber/70 shadow-sm" />
          <span className="absolute -top-3 right-10 z-10 h-7 w-24 rotate-3 bg-amber/70 shadow-sm" />
          <div className="rounded-xl bg-card p-2 shadow-[0_40px_120px_-30px_rgba(59,91,255,0.45)] sm:p-3">
            <a href="/architecture.svg" target="_blank" rel="noopener">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/architecture.svg"
                alt="mercatoAds exchange architecture v2 — zero-sync hot path from publisher SDK through Vercel Fluid Compute to DynamoDB two-plane design with budget leases, CDC bus, and global tables"
                className="w-full rounded-md"
              />
            </a>
          </div>
        </div>
        <p className="mt-3 text-right font-mono text-[10px] tracking-widest text-faint">
          CLICK TO OPEN FULL SIZE — SVG, ZOOM FOREVER
        </p>
      </section>

      {/* ── see it live ────────────────────────────────────── */}
      <section className="border-y border-line bg-void-2 py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <Eyebrow n="008" label="SEE IT LIVE" />
          <h2 className="mt-5 max-w-3xl font-display text-[clamp(2.2rem,4.5vw,3.8rem)] leading-[1.02]">
            Not slides. <span className="italic text-market">A running exchange.</span>
          </h2>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {LIVE_PAGES.map(([href, label, desc, accent]) => (
              <a
                key={href}
                href={href}
                className="glass group flex flex-col justify-between rounded-2xl p-6 transition-transform hover:-translate-y-1.5"
              >
                <div>
                  <p className={`font-mono text-[11px] tracking-[0.25em] ${accent}`}>{label}</p>
                  <p className="mt-3 text-[14px] leading-6 text-mist">{desc}</p>
                </div>
                <p className={`mt-8 text-lg ${accent} transition-transform group-hover:translate-x-2`}>→</p>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* ── cta ────────────────────────────────────────────── */}
      <section id="access" className="relative overflow-hidden py-28 text-center">
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[70vw] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-25 blur-3xl"
          style={{
            background:
              "radial-gradient(closest-side, #ff5a1f 0%, #ff2bd6 45%, transparent 75%)",
          }}
        />
        <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
          <p className="font-mono text-[11px] tracking-[0.35em] text-faint">
            THE MARKET IS ALREADY TRADING
          </p>
          <h2 className="mx-auto mt-6 max-w-4xl font-display text-[clamp(2.6rem,6.5vw,5.8rem)] font-semibold leading-[0.98]">
            <span className="text-milk">Be the answer when a machine asks.</span>
          </h2>
          <div className="mt-12 flex flex-wrap justify-center gap-5">
            <a
              href="/onboarding"
              className="rounded-full bg-milk px-8 py-4 text-[13px] font-semibold text-void transition-transform hover:-translate-y-0.5"
            >
              List your service
            </a>
            <a
              href="/publisher"
              className="glass rounded-full px-8 py-4 text-[13px] font-semibold text-milk transition-colors hover:border-white/25"
            >
              Monetize your agents
            </a>
          </div>
        </div>
      </section>

      {/* ── footer ─────────────────────────────────────────── */}
      <footer className="border-t border-line py-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 font-mono text-[10px] tracking-[0.2em] text-faint sm:px-8">
          <span>
            mercato<span className="text-signal">✳</span>ads — ADS FOR MACHINES, BY MACHINES, ABOUT MACHINES
          </span>
          <span className="flex gap-5">
            <a href="/agent" className="transition-colors hover:text-signal">AGENT DEMO</a>
            <a href="/advertiser" className="transition-colors hover:text-signal">ADVERTISER</a>
            <a href="/publisher" className="transition-colors hover:text-signal">PUBLISHER</a>
            <a href="/ops" className="transition-colors hover:text-signal">LIVE OPS</a>
          </span>
        </div>
      </footer>
    </div>
  );
}
