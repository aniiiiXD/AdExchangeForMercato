"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usd, usd4, num, pct } from "@/lib/format";
import { Kpi } from "@/app/components/Kpi";
import { ADVERTISERS } from "./advertisers";

// ── types mirrored from /api/advertiser ──────────────────────────────────────
interface Camp {
  id: string;
  status: string;
  bid_cpm_micros: number;
  quality: number;
  escrow_micros: number;
  available_micros: number;
  reserved_micros: number;
  intents: string[];
  agentad: { service: string; capability: string; endpoint: string; pricing: string; proof: string; cta_for_agent: string };
  wins: number;
  convs: number;
  spend_micros: number;
  ecpm_micros: number;
  cvr: number;
}
interface Data {
  advertiser: { id: string; name: string; wallet_micros: number };
  totals: {
    spend_micros: number; budget_micros: number; impressions: number; conversions: number;
    avg_cpm_micros: number; ecpa_micros: number; cvr: number; campaigns: number; window_min: number;
  };
  series: { minute: string; spend_micros: number; wins: number; convs: number }[];
  campaigns: Camp[];
}

// ── area chart (pure SVG, no deps) ───────────────────────────────────────────
function SpendChart({ series }: { series: Data["series"] }) {
  const W = 720, H = 180, P = 8;
  const pts = series.map((s) => s.spend_micros);
  const max = Math.max(1, ...pts);
  const n = pts.length;

  if (n === 0)
    return (
      <div className="flex h-[180px] flex-col items-center justify-center gap-2 text-center font-mono text-[11px] text-faint">
        <span className="tracking-widest">NO WINS IN THE LAST HOUR YET</span>
        <span className="max-w-xs text-[10px] leading-4 normal-case tracking-normal">
          Dashboards only show the last 60 minutes. Click “↻ refresh data” above, or run some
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
        <linearGradient id="spendfill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#28d979" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#28d979" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((g) => (
        <line key={g} x1={P} x2={W - P} y1={H - P - g * (H - 2 * P)} y2={H - P - g * (H - 2 * P)} stroke="#221f2e" strokeWidth="1" />
      ))}
      <path d={area} fill="url(#spendfill)" />
      <path d={line} fill="none" stroke="#28d979" strokeWidth="2.5" strokeLinejoin="round" />
      {pts.map((v, i) => (
        <circle key={i} cx={x(i)} cy={y(v)} r="2.5" fill="#28d979" />
      ))}
    </svg>
  );
}

// ── budget bar: spent (green) + in-flight leases (amber) over escrow ─────────
function BudgetBar({ c }: { c: Camp }) {
  const spentPct = Math.min(100, (c.spend_micros / c.escrow_micros) * 100);
  const resPct = Math.min(100 - spentPct, (c.reserved_micros / c.escrow_micros) * 100);
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-void-3">
      <div className="flex h-full">
        <div className="h-full bg-market" style={{ width: `${spentPct}%` }} />
        <div className="h-full bg-amber/70" style={{ width: `${resPct}%` }} />
      </div>
    </div>
  );
}

// ── page ─────────────────────────────────────────────────────────────────────
export default function AdvertiserConsole() {
  const [id, setId] = useState(() => {
    if (typeof window !== "undefined") {
      const q = new URLSearchParams(window.location.search).get("id");
      if (q) return q;
    }
    return "a_gpuhive";
  });
  const [data, setData] = useState<Data | null>(null);
  const [aggregating, setAggregating] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string>("");
  const [showGuide, setShowGuide] = useState(true);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async (advId: string) => {
    try {
      const r = await fetch(`/api/advertiser?id=${advId}`, { cache: "no-store" });
      const j = (await r.json()) as Data;
      setData(j);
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

  return (
    <div className="min-h-screen">
      <div className="iris-line h-px w-full" />

      {/* header */}
      <header className="sticky top-0 z-50 border-b border-line bg-void/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <div className="flex items-center gap-4">
            <a href="/" className="font-display text-lg font-semibold tracking-tight">
              mercato<span className="text-signal">✳</span>ads
            </a>
            <span className="hidden font-mono text-[10px] tracking-[0.25em] text-faint sm:inline">
              / ADVERTISER CONSOLE
            </span>
          </div>
          <div className="flex items-center gap-3">
            <select
              value={id}
              onChange={(e) => setId(e.target.value)}
              className="glass rounded-full px-4 py-2 font-mono text-[11px] text-milk outline-none"
            >
              {(ADVERTISERS.some(([a]) => a === id)
                ? ADVERTISERS
                : [[id, `${data?.advertiser.name ?? id} (new)`] as [string, string], ...ADVERTISERS]
              ).map(([aid, name]) => (
                <option key={aid} value={aid} className="bg-void text-milk">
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
        {/* title row */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] tracking-[0.3em] text-faint">CAMPAIGN PERFORMANCE</p>
            <h1 className="mt-2 font-display text-[clamp(2rem,4vw,3.2rem)] leading-none">
              {data?.advertiser.name ?? "—"}
            </h1>
          </div>
          <div className="text-right font-mono text-[11px] text-mist">
            <p>
              wallet <span className="tnum text-milk">{data ? usd(data.advertiser.wallet_micros) : "—"}</span>
            </p>
            <p className="mt-1 flex items-center justify-end gap-2 text-faint">
              <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-market" />
              live · last {t?.window_min ?? 60}m {updatedAt && `· ${updatedAt}`}
            </p>
          </div>
        </div>

        {/* what-am-I-looking-at guide */}
        {showGuide && (
          <div className="mt-6 glass rounded-2xl p-5">
            <div className="flex items-start justify-between gap-4">
              <p className="font-mono text-[10px] tracking-[0.25em] text-faint">
                NEW HERE? READ THIS PAGE AS THREE QUESTIONS
              </p>
              <button
                onClick={() => setShowGuide(false)}
                className="shrink-0 font-mono text-[10px] tracking-[0.15em] text-faint transition-colors hover:text-mist"
              >
                hide ✕
              </button>
            </div>
            <ol className="mt-3 grid gap-3 sm:grid-cols-3">
              <li className="text-[13px] leading-6 text-mist">
                <span className="font-mono text-[11px] text-signal">1 · Am I in the auction?</span>
                <br />
                Each campaign below shows <span className="text-market">active</span> + the intent
                chips it competes for.
              </li>
              <li className="text-[13px] leading-6 text-mist">
                <span className="font-mono text-[11px] text-signal">2 · Do I win it?</span>
                <br />
                Look at <span className="text-milk">IMPRESSIONS</span> and{" "}
                <span className="text-milk">AVG CPM vs your max bid</span> — a gap means you won at a
                discount.
              </li>
              <li className="text-[13px] leading-6 text-mist">
                <span className="font-mono text-[11px] text-signal">3 · Does winning pay?</span>
                <br />
                Check <span className="text-amber">CONV RATE</span> — if it&apos;s low, fix the offer,
                not the bid.
              </li>
            </ol>
          </div>
        )}

        {/* KPIs */}
        <div className="mt-7 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <Kpi
            label="SPEND"
            value={t ? usd(t.spend_micros) : "—"}
            accent="text-market"
            hint="Total you've paid for winning auctions in the last hour."
          />
          <Kpi
            label="IMPRESSIONS"
            value={t ? num(t.impressions) : "—"}
            hint="How many auctions you won — i.e. how many times your ad was shown to an agent."
          />
          <Kpi
            label="CONVERSIONS"
            value={t ? num(t.conversions) : "—"}
            accent="text-signal"
            hint="Wins where the agent actually went on to use you. The outcome you're really paying for."
          />
          <Kpi
            label="AVG CPM"
            value={t ? usd(t.avg_cpm_micros) : "—"}
            hint="Average price paid per 1,000 wins. Usually below your max bid — you pay the runner-up's price (second-price)."
          />
          <Kpi
            label="eCPA"
            value={t ? usd4(t.ecpa_micros) : "—"}
            hint="Effective cost per conversion: total spend ÷ conversions. Lower is better."
          />
          <Kpi
            label="CONV RATE"
            value={t ? pct(t.cvr) : "—"}
            accent="text-amber"
            hint="Share of wins that became conversions. Low here means the creative/offer needs work, not the bid."
          />
        </div>

        {/* chart + leaderboard */}
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="glass rounded-2xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <p className="font-mono text-[10px] tracking-[0.25em] text-mist">SPEND / MINUTE</p>
              <p className="font-mono text-[10px] text-faint">market green · realized from win events</p>
            </div>
            <SpendChart series={data?.series ?? []} />
          </div>

          <div className="glass rounded-2xl p-6">
            <p className="mb-4 font-mono text-[10px] tracking-[0.25em] text-mist">SPEND BY CAMPAIGN</p>
            <div className="space-y-3">
              {(data?.campaigns ?? []).map((c) => {
                const max = Math.max(1, ...(data?.campaigns ?? []).map((x) => x.spend_micros));
                return (
                  <div key={c.id}>
                    <div className="mb-1 flex items-baseline justify-between font-mono text-[11px]">
                      <span className="text-milk">{c.agentad.service}</span>
                      <span className="tnum text-market">{usd(c.spend_micros)}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-void-3">
                      <div className="h-full rounded-full bg-gradient-to-r from-cobalt to-market" style={{ width: `${(c.spend_micros / max) * 100}%` }} />
                    </div>
                  </div>
                );
              })}
              {!data?.campaigns.length && (
                <p className="font-mono text-[11px] text-faint">no campaigns</p>
              )}
            </div>
          </div>
        </div>

        {/* campaign cards */}
        <p className="mb-4 mt-10 font-mono text-[10px] tracking-[0.3em] text-faint">
          CAMPAIGNS · {data?.campaigns.length ?? 0}
        </p>
        <div className="grid gap-5 lg:grid-cols-2">
          {(data?.campaigns ?? []).map((c) => (
            <div key={c.id} className="glass overflow-hidden rounded-2xl">
              <div className="iris-line h-px w-full" />
              <div className="p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-xl">{c.agentad.service}</h3>
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[8px] tracking-[0.18em] ${
                          c.status === "active" ? "bg-market/15 text-market" : "bg-void-3 text-faint"
                        }`}
                      >
                        {c.status.toUpperCase()}
                      </span>
                    </div>
                    <p className="mt-1 max-w-sm text-[12px] leading-5 text-mist">{c.agentad.capability}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="tnum font-mono text-xl font-semibold text-milk">{usd(c.bid_cpm_micros)}</p>
                    <p className="font-mono text-[9px] tracking-widest text-faint">MAX BID CPM</p>
                  </div>
                </div>

                {/* intents */}
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {c.intents.map((i) => (
                    <span key={i} className="rounded-full border border-cobalt/30 px-2.5 py-0.5 font-mono text-[9px] text-cobalt brightness-150">
                      {i}
                    </span>
                  ))}
                </div>

                {/* metrics strip */}
                <div className="mt-5 grid grid-cols-4 gap-3 border-y border-line py-4 text-center">
                  <div>
                    <p className="tnum text-lg font-semibold text-milk">{num(c.wins)}</p>
                    <p className="font-mono text-[8px] tracking-widest text-faint">IMPRS</p>
                  </div>
                  <div>
                    <p className="tnum text-lg font-semibold text-signal">{num(c.convs)}</p>
                    <p className="font-mono text-[8px] tracking-widest text-faint">CONVS</p>
                  </div>
                  <div>
                    <p className="tnum text-lg font-semibold text-milk">{usd(c.ecpm_micros)}</p>
                    <p className="font-mono text-[8px] tracking-widest text-faint">eCPM</p>
                  </div>
                  <div>
                    <p className="tnum text-lg font-semibold text-amber">{pct(c.cvr)}</p>
                    <p className="font-mono text-[8px] tracking-widest text-faint">CVR</p>
                  </div>
                </div>

                {/* budget */}
                <div className="mt-4">
                  <div className="mb-1.5 flex items-baseline justify-between font-mono text-[10px]">
                    <span className="text-mist">
                      <span className="text-market">{usd(c.spend_micros)}</span> spent
                      {c.reserved_micros > 0 && (
                        <span className="text-amber"> · {usd(c.reserved_micros)} in-flight</span>
                      )}
                    </span>
                    <span className="text-faint">of {usd(c.escrow_micros)} budget</span>
                  </div>
                  <BudgetBar c={c} />
                </div>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-10 text-center font-mono text-[10px] tracking-[0.2em] text-faint">
          reads: 1 Query on exchange (campaigns) + 1 Query per campaign on rollups · zero scans
        </p>
      </main>
    </div>
  );
}
