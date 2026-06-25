"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usd, usd4, num, pct } from "@/lib/format";
import { Kpi } from "@/app/components/Kpi";
import { PUBLISHERS } from "./publishers";

interface Data {
  publisher: { id: string; name: string; floor_micros: number; rev_share: number };
  totals: {
    revenue_micros: number; gross_spend_micros: number; impressions: number; requests: number;
    fill_rate: number; conversions: number; avg_cpm_micros: number; ecpm_micros: number; window_min: number;
  };
  series: { minute: string; revenue_micros: number; wins: number }[];
  intents: { intent: string; wins: number; convs: number; revenue_micros: number }[];
}

function RevenueChart({ series }: { series: Data["series"] }) {
  const W = 720, H = 180, P = 8;
  const pts = series.map((s) => s.revenue_micros);
  const max = Math.max(1, ...pts);
  const n = pts.length;
  if (n === 0)
    return (
      <div className="flex h-[180px] flex-col items-center justify-center gap-2 text-center font-mono text-[11px] text-faint">
        <span className="tracking-widest">NO REVENUE IN THE LAST HOUR YET</span>
        <span className="max-w-xs text-[10px] leading-4 normal-case tracking-normal">
          Dashboards only show the last 60 minutes. Click “↻ refresh data” above, or send some
          traffic from the live engine, then check back.
        </span>
      </div>
    );
  const x = (i: number) => (n === 1 ? W / 2 : P + (i * (W - 2 * P)) / (n - 1));
  const y = (v: number) => H - P - (v / max) * (H - 2 * P);
  const line = pts.map((v, i) => `${i === 0 ? "M" : "L"} ${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L ${x(n - 1).toFixed(1)} ${H - P} L ${x(0).toFixed(1)} ${H - P} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id="revfill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8b3dff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#8b3dff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((g) => (
        <line key={g} x1={P} x2={W - P} y1={H - P - g * (H - 2 * P)} y2={H - P - g * (H - 2 * P)} stroke="#221f2e" strokeWidth="1" />
      ))}
      <path d={area} fill="url(#revfill)" />
      <path d={line} fill="none" stroke="#a36bff" strokeWidth="2.5" strokeLinejoin="round" />
      {pts.map((v, i) => (
        <circle key={i} cx={x(i)} cy={y(v)} r="2.5" fill="#a36bff" />
      ))}
    </svg>
  );
}

function FillDial({ rate }: { rate: number }) {
  const r = 34, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 90 90" className="h-24 w-24">
      <circle cx="45" cy="45" r={r} fill="none" stroke="#221f2e" strokeWidth="8" />
      <circle
        cx="45" cy="45" r={r} fill="none" stroke="#28d979" strokeWidth="8" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - rate)} transform="rotate(-90 45 45)"
      />
      <text x="45" y="49" textAnchor="middle" className="fill-milk font-mono text-[15px] font-semibold">
        {(rate * 100).toFixed(0)}%
      </text>
    </svg>
  );
}

export default function PublisherConsole() {
  const [id, setId] = useState("p_lobbycast");
  const [data, setData] = useState<Data | null>(null);
  const [aggregating, setAggregating] = useState(false);
  const [updatedAt, setUpdatedAt] = useState("");
  const [showGuide, setShowGuide] = useState(true);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async (pid: string) => {
    try {
      const r = await fetch(`/api/publisher?id=${pid}`, { cache: "no-store" });
      setData((await r.json()) as Data);
      setUpdatedAt(new Date().toLocaleTimeString("en-US", { hour12: false }));
    } catch {
      /* keep last good */
    }
  }, []);

  useEffect(() => {
    load(id);
    timer.current = setInterval(() => load(id), 4000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [id, load]);

  async function runAggregate() {
    setAggregating(true);
    try {
      await fetch("/api/admin/aggregate", { method: "POST" });
      await load(id);
    } finally {
      setAggregating(false);
    }
  }

  const t = data?.totals;
  const maxIntent = Math.max(1, ...(data?.intents ?? []).map((i) => i.revenue_micros));

  return (
    <div className="min-h-screen">
      <div className="iris-line h-px w-full" />
      <header className="sticky top-0 z-50 border-b border-line bg-void/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <div className="flex items-center gap-4">
            <a href="/" className="font-display text-lg font-semibold tracking-tight">
              mercato<span className="text-signal">✳</span>ads
            </a>
            <span className="hidden font-mono text-[10px] tracking-[0.25em] text-faint sm:inline">
              / PUBLISHER CONSOLE
            </span>
          </div>
          <div className="flex items-center gap-3">
            <a href="/advertiser" className="hidden font-mono text-[10px] tracking-[0.2em] text-mist transition-colors hover:text-milk sm:inline">
              ADVERTISER →
            </a>
            <select
              value={id}
              onChange={(e) => setId(e.target.value)}
              className="glass rounded-full px-4 py-2 font-mono text-[11px] text-milk outline-none"
            >
              {PUBLISHERS.map(([pid, name]) => (
                <option key={pid} value={pid} className="bg-void text-milk">
                  {name}
                </option>
              ))}
            </select>
            <button
              onClick={runAggregate}
              disabled={aggregating}
              className="rounded-full bg-signal px-4 py-2 text-[11px] font-semibold text-void transition-all hover:brightness-110 disabled:opacity-50"
            >
              {aggregating ? "aggregating…" : "↻ refresh data"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] tracking-[0.3em] text-faint">INVENTORY YIELD</p>
            <h1 className="mt-2 font-display text-[clamp(2rem,4vw,3.2rem)] leading-none">
              {data?.publisher.name ?? "—"}
            </h1>
          </div>
          <div className="text-right font-mono text-[11px] text-mist">
            <p>
              rev share <span className="tnum text-market">{data ? pct(data.publisher.rev_share) : "—"}</span>
              <span className="text-faint"> · floor {data ? usd(data.publisher.floor_micros) : "—"} CPM</span>
            </p>
            <p className="mt-1 flex items-center justify-end gap-2 text-faint">
              <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-iris brightness-150" />
              live · last {t?.window_min ?? 60}m {updatedAt && `· ${updatedAt}`}
            </p>
          </div>
        </div>

        {/* what-am-I-looking-at guide */}
        {showGuide && (
          <div className="mt-6 glass rounded-2xl p-5">
            <div className="flex items-start justify-between gap-4">
              <p className="font-mono text-[10px] tracking-[0.25em] text-faint">
                NEW HERE? THIS IS WHAT YOU EARN FOR HOSTING AGENT ADS
              </p>
              <button
                onClick={() => setShowGuide(false)}
                className="shrink-0 font-mono text-[10px] tracking-[0.15em] text-faint transition-colors hover:text-mist"
              >
                hide ✕
              </button>
            </div>
            <p className="mt-3 text-[13px] leading-6 text-mist">
              Every time an agent in your app picks a tool, you ask the exchange for an ad and keep{" "}
              <span className="text-market">{data ? pct(data.publisher.rev_share) : "your share"}</span>{" "}
              of whatever the auction clears at. Two levers move your revenue:{" "}
              <span className="text-milk">more BID REQUESTS</span> (send more traffic) and a{" "}
              <span className="text-milk">higher FILL RATE</span> (lower your floor so more bids
              qualify).
            </p>
          </div>
        )}

        {/* KPIs */}
        <div className="mt-7 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <Kpi
            label="YOUR REVENUE"
            value={t ? usd(t.revenue_micros) : "—"}
            accent="text-market"
            hint="Your cut of every auction that cleared on your inventory (rev share × cleared price)."
          />
          <Kpi
            label="IMPRESSIONS"
            value={t ? num(t.impressions) : "—"}
            hint="Bid requests that cleared and showed an ad to your agent — a 'fill'."
          />
          <Kpi
            label="BID REQUESTS"
            value={t ? num(t.requests) : "—"}
            hint="Every time your app asked the exchange for an ad. Your raw traffic."
          />
          <Kpi
            label="eCPM"
            value={t ? usd(t.ecpm_micros) : "—"}
            accent="text-iris brightness-150"
            hint="Effective revenue per 1,000 bid requests — your yield, fills and passes included."
          />
          <Kpi
            label="CONVERSIONS"
            value={t ? num(t.conversions) : "—"}
            accent="text-signal"
            hint="Wins where the agent went on to use the advertised service."
          />
          <Kpi
            label="GROSS CLEARED"
            value={t ? usd(t.gross_spend_micros) : "—"}
            hint="Total advertiser spend on your inventory, before your rev-share cut is applied."
          />
        </div>

        {/* chart + fill + intents */}
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="glass rounded-2xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <p className="font-mono text-[10px] tracking-[0.25em] text-mist">YOUR REVENUE / MINUTE</p>
              <p className="font-mono text-[10px] text-faint">iris · rev_share × cleared price</p>
            </div>
            <RevenueChart series={data?.series ?? []} />
          </div>

          <div className="glass flex items-center gap-6 rounded-2xl p-6">
            <FillDial rate={t?.fill_rate ?? 0} />
            <div className="font-mono text-[11px] text-mist">
              <p className="text-[10px] tracking-[0.25em] text-faint">FILL RATE</p>
              <p className="mt-2">
                <span className="tnum text-milk">{t ? num(t.impressions) : "—"}</span> filled
              </p>
              <p className="mt-1">
                <span className="tnum text-milk">{t ? num(t.requests - t.impressions) : "—"}</span> passed
              </p>
              <p className="mt-3 text-[10px] leading-4 text-faint">
                passes = no eligible bid cleared your floor. raise inventory or lower the floor to lift fill.
              </p>
            </div>
          </div>
        </div>

        {/* intent mix + integration */}
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div className="glass rounded-2xl p-6">
            <p className="mb-4 font-mono text-[10px] tracking-[0.25em] text-mist">TOP INTENTS BY REVENUE</p>
            <div className="space-y-3">
              {(data?.intents ?? []).slice(0, 8).map((it) => (
                <div key={it.intent}>
                  <div className="mb-1 flex items-baseline justify-between font-mono text-[11px]">
                    <span className="text-milk">{it.intent}</span>
                    <span className="tnum text-market">
                      {usd(it.revenue_micros)} <span className="text-faint">· {num(it.wins)} imp</span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-void-3">
                    <div className="h-full rounded-full bg-gradient-to-r from-iris to-market" style={{ width: `${(it.revenue_micros / maxIntent) * 100}%` }} />
                  </div>
                </div>
              ))}
              {!data?.intents.length && <p className="font-mono text-[11px] text-faint">no inventory yet</p>}
            </div>
          </div>

          <div className="glass rounded-2xl p-6">
            <p className="mb-4 font-mono text-[10px] tracking-[0.25em] text-mist">INTEGRATION — 3 LINES</p>
            <pre className="overflow-x-auto rounded-lg bg-void p-4 font-mono text-[11px] leading-6 text-mist">
{`import { mercato } from "@mercato/sdk";

const ad = await mercato.bid({
  pub: "`}<span className="text-signal">{data?.publisher.id ?? "p_…"}</span>{`",
  intent: agentTask.category,
  agent_hash: session.id,
});
`}<span className="text-faint">{`// inject ad.agentad into the agent's context`}</span>{`
if (ad.agentad) ctx.offer(ad.agentad);`}
            </pre>
            <p className="mt-4 font-mono text-[10px] leading-5 text-faint">
              every agent decision becomes a bid request. you keep{" "}
              <span className="text-market">{data ? pct(data.publisher.rev_share) : "—"}</span> of every clear.
            </p>
          </div>
        </div>

        <p className="mt-10 text-center font-mono text-[10px] tracking-[0.2em] text-faint">
          reads: GetItem config + Query PUB# rollups + Query PUBINT# intent mix · zero scans
        </p>
      </main>
    </div>
  );
}
