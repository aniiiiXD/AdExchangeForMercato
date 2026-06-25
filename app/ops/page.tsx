"use client";

import { useEffect, useReducer, useRef } from "react";
import { INTENT_CATEGORIES } from "@/lib/intents";
import { usd } from "@/lib/format";

const PUBS = ["p_lobbycast", "p_reelpick", "p_streamdex", "p_toolbazaar", "p_agentgrid"];
const RATES = [10, 50, 150, 400];

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
const rid = () => `r_${Math.random().toString(36).slice(2, 12)}`;
const agentH = () => `h_${Math.floor(Math.random() * 500).toString(36)}`;

interface Res {
  t: number;
  fill: boolean;
  serverMs: number;
  price: number;
  intent: string;
  winner?: string;
}
interface Feed {
  id: number;
  intent: string;
  winner?: string;
  price: number;
  ms: number;
  fill: boolean;
}

export default function OpsBoard() {
  const [, force] = useReducer((x: number) => x + 1, 0);

  const running = useRef(false);
  const rate = useRef(150);
  const inFlight = useRef(0);
  const results = useRef<Res[]>([]);
  const feed = useRef<Feed[]>([]);
  const feedId = useRef(0);
  const intents = useRef(new Map<string, { count: number; lastCpm: number }>());
  const totals = useRef({ bids: 0, fills: 0, spend: 0, conv: 0 });

  useEffect(() => {
    function record(r: Res, track?: string) {
      const now = performance.now();
      results.current.push({ ...r, t: now });
      totals.current.bids++;
      if (r.fill) {
        totals.current.fills++;
        totals.current.spend += r.price;
        const e = intents.current.get(r.intent) ?? { count: 0, lastCpm: 0 };
        e.count++;
        e.lastCpm = r.price;
        intents.current.set(r.intent, e);
        feed.current.unshift({
          id: feedId.current++,
          intent: r.intent,
          winner: r.winner,
          price: r.price,
          ms: r.serverMs,
          fill: true,
        });
        if (feed.current.length > 13) feed.current.length = 13;
        if (track && Math.random() < 0.18) {
          fetch("/api/track", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ token: track }),
          })
            .then((x) => x.json())
            .then((j) => {
              if (j.recorded) totals.current.conv++;
            })
            .catch(() => {});
        }
      }
    }

    async function fire() {
      inFlight.current++;
      const body = { rid: rid(), pub: pick(PUBS), intent: pick(INTENT_CATEGORIES), agent_hash: agentH() };
      try {
        const r = await fetch("/api/bid", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        const j = await r.json();
        record(
          { t: 0, fill: !!j.agentad, serverMs: j.latency_ms ?? 0, price: j.price_micros ?? 0, intent: body.intent, winner: j.agentad?.service },
          j.track
        );
      } catch {
        /* ignore transient */
      } finally {
        inFlight.current--;
      }
    }

    const dispatcher = setInterval(() => {
      if (!running.current) return;
      const budget = Math.max(1, Math.round(rate.current * 0.1)); // per 100ms slice
      for (let i = 0; i < budget; i++) {
        if (inFlight.current > 300) break;
        void fire();
      }
    }, 100);

    const renderer = setInterval(() => {
      const now = performance.now();
      results.current = results.current.filter((r) => now - r.t < 3000);
      force();
    }, 200);

    return () => {
      clearInterval(dispatcher);
      clearInterval(renderer);
      running.current = false;
    };
  }, []);

  // ── derive snapshot for render ──────────────────────────────────────────────
  const now = performance.now();
  const lastSec = results.current.filter((r) => now - r.t < 1000);
  const throughput = lastSec.length;
  const win = results.current;
  const fillRate = win.length ? win.filter((r) => r.fill).length / win.length : 0;
  const lats = win.map((r) => r.serverMs).sort((a, b) => a - b);
  const pctl = (p: number) => (lats.length ? lats[Math.floor((lats.length - 1) * p)] : 0);
  const T = totals.current;

  function toggle() {
    running.current = !running.current;
    force();
  }
  function setRate(r: number) {
    rate.current = r;
    force();
  }

  return (
    <div className="min-h-screen">
      <div className="iris-line h-px w-full" />
      <header className="sticky top-0 z-50 border-b border-line bg-void/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <div className="flex items-center gap-4">
            <a href="/" className="font-display text-lg font-semibold tracking-tight">
              mercato<span className="text-signal">✳</span>ads
            </a>
            <span className="hidden font-mono text-[10px] tracking-[0.25em] text-faint sm:inline">/ LIVE EXCHANGE OPS</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="glass flex items-center gap-1 rounded-full p-1">
              {RATES.map((r) => (
                <button
                  key={r}
                  onClick={() => setRate(r)}
                  className={`rounded-full px-3 py-1 font-mono text-[10px] transition-colors ${
                    rate.current === r ? "bg-iris text-void" : "text-mist hover:text-milk"
                  }`}
                >
                  {r}/s
                </button>
              ))}
            </div>
            <button
              onClick={toggle}
              className={`rounded-full px-5 py-2 text-[11px] font-semibold transition-all ${
                running.current ? "bg-void-3 text-milk hover:brightness-125" : "bg-market text-void hover:brightness-110"
              }`}
            >
              {running.current ? "■ pause" : "▶ run exchange"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8">
        {/* huge stat band */}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          <Stat label="THROUGHPUT" value={throughput.toLocaleString()} unit="bids/sec" big accent="text-signal" />
          <Stat label="SERVER p50" value={pctl(0.5).toFixed(2)} unit="ms" accent="text-market" />
          <Stat label="SERVER p99" value={pctl(0.99).toFixed(2)} unit="ms" accent="text-amber" />
          <Stat label="FILL RATE" value={(fillRate * 100).toFixed(0)} unit="%" accent="text-milk" />
          <Stat label="CLEARED" value={usd(T.spend)} unit={`${T.bids.toLocaleString()} bids`} accent="text-market" />
          <Stat label="CONVERSIONS" value={T.conv.toLocaleString()} unit={`${T.fills.toLocaleString()} fills`} accent="text-signal" />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.1fr]">
          {/* departures feed */}
          <div className="glass rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-mono text-[10px] tracking-[0.25em] text-mist">CLEARING — LIVE</p>
              <span className="flex items-center gap-2 font-mono text-[10px] text-faint">
                <span className={`inline-block h-1.5 w-1.5 rounded-full ${running.current ? "animate-pulse bg-market" : "bg-faint"}`} />
                {running.current ? "trading" : "halted"}
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="grid grid-cols-[1fr_auto_auto_auto] gap-3 border-b border-line pb-2 font-mono text-[9px] tracking-widest text-faint">
                <span>INTENT</span><span>WINNER</span><span className="text-right">CPM</span><span className="text-right">ms</span>
              </div>
              {feed.current.map((f) => (
                <div key={f.id} className="ticket-in grid grid-cols-[1fr_auto_auto_auto] items-baseline gap-3 font-mono text-[11px]">
                  <span className="truncate text-mist">{f.intent}</span>
                  <span className="text-cobalt brightness-150">{f.winner}</span>
                  <span className="tnum text-right text-market">{usd(f.price)}</span>
                  <span className="tnum w-8 text-right text-faint">{f.ms}</span>
                </div>
              ))}
              {!feed.current.length && (
                <p className="py-10 text-center font-mono text-[11px] tracking-widest text-faint">
                  PRESS ▶ RUN EXCHANGE
                </p>
              )}
            </div>
          </div>

          {/* intent grid */}
          <div className="glass rounded-2xl p-5">
            <p className="mb-3 font-mono text-[10px] tracking-[0.25em] text-mist">INTENT CATEGORIES — IMPRESSIONS &amp; LAST CLEAR</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {INTENT_CATEGORIES.map((intent) => {
                const e = intents.current.get(intent);
                const hot = e && e.count > 0;
                return (
                  <div
                    key={intent}
                    className={`rounded-lg border p-3 transition-colors ${
                      hot ? "border-iris/40 bg-iris/5" : "border-line bg-void-2"
                    }`}
                  >
                    <p className="truncate font-mono text-[10px] text-milk">{intent}</p>
                    <div className="mt-2 flex items-baseline justify-between font-mono">
                      <span className="tnum text-[15px] font-semibold text-milk">{e?.count.toLocaleString() ?? 0}</span>
                      <span className="tnum text-[10px] text-market">{e?.lastCpm ? usd(e.lastCpm) : "—"}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <p className="mt-8 text-center font-mono text-[10px] leading-5 tracking-[0.18em] text-faint">
          every row is a real auction against /api/bid · second-price · in-memory index + budget leases
          <br />
          throughput is browser-limited here — production scales horizontally across Vercel instances
        </p>
      </main>
    </div>
  );
}

function Stat({
  label, value, unit, accent, big,
}: { label: string; value: string; unit: string; accent?: string; big?: boolean }) {
  return (
    <div className="glass rounded-2xl p-5">
      <p className="font-mono text-[9px] tracking-[0.22em] text-faint">{label}</p>
      <p
        className={`mt-1.5 tnum font-mono font-semibold leading-none ${
          big ? "text-[clamp(2rem,4vw,3.4rem)]" : "text-[clamp(1.6rem,3vw,2.4rem)]"
        } ${accent ?? "text-milk"}`}
      >
        {value}
      </p>
      <p className="mt-1.5 font-mono text-[9px] tracking-wider text-faint">{unit}</p>
    </div>
  );
}
