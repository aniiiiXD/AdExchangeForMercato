"use client";

import { useEffect, useReducer, useRef } from "react";
import { INTENT_CATEGORIES } from "@/lib/intents";
import { usd, usd4, num } from "@/lib/format";

const PUBS = ["p_lobbycast", "p_reelpick", "p_streamdex", "p_toolbazaar", "p_agentgrid"];
const RATES = [50, 150, 400, 1000];
const TYPE_FILTERS = ["ALL", "WIN", "PASS"] as const;

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
const rid = () => `r_${Math.random().toString(36).slice(2, 12)}`;
const agentH = () => `h_${Math.floor(Math.random() * 500).toString(36)}`;

interface Res {
  t: number;
  fill: boolean;
  serverMs: number;
  price: number;
}
interface TailEvent {
  sk: string;
  shard: string;
  type: string;
  rid: string;
  pub?: string;
  intent?: string;
  camp?: string;
  adv?: string;
  price_micros?: number;
  latency_ms?: number;
  agent_hash?: string;
  at: number;
}
interface DbInfo {
  connection: { endpoint: string; region: string; regionTag: string; shards: number; instance: string };
  tables: { name: string; label: string; count: number | null }[];
  index: { intents: number; candidates: number; blocked: number; lastSyncMsAgo: number | null };
  leases: { wallets: number; active: number; reserved_micros: number };
}

export default function AdminConsole() {
  const [, force] = useReducer((x: number) => x + 1, 0);

  // ── load generator ──
  const running = useRef(false);
  const rate = useRef(150);
  const inFlight = useRef(0);
  const results = useRef<Res[]>([]);
  const totals = useRef({ fired: 0, fills: 0, spend: 0, conv: 0, errors: 0 });

  // ── db tail ──
  const tailing = useRef(true);
  const cursor = useRef<string | undefined>(undefined);
  const dbEvents = useRef<TailEvent[]>([]); // newest-first, capped for display
  const dbTimes = useRef<number[]>([]); // `at` of recently-landed events, for rate
  const typeCounts = useRef<Record<string, number>>({});
  const shardCounts = useRef<Record<string, number>>({});
  const dbTotal = useRef(0);
  const lastPollMs = useRef(0);
  const filter = useRef<(typeof TYPE_FILTERS)[number]>("ALL");

  const dbInfo = useRef<DbInfo | null>(null);
  const aggregating = useRef(false);

  // ── firing one bid ──
  useEffect(() => {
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
        const fill = !!j.agentad;
        results.current.push({ t: performance.now(), fill, serverMs: j.latency_ms ?? 0, price: j.price_micros ?? 0 });
        totals.current.fired++;
        if (fill) {
          totals.current.fills++;
          totals.current.spend += j.price_micros ?? 0;
          if (j.track && Math.random() < 0.18) {
            fetch("/api/track", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ token: j.track }),
            })
              .then((x) => x.json())
              .then((k) => { if (k.recorded) totals.current.conv++; })
              .catch(() => {});
          }
        }
      } catch {
        totals.current.errors++;
      } finally {
        inFlight.current--;
      }
    }

    const dispatcher = setInterval(() => {
      if (!running.current) return;
      const budget = Math.max(1, Math.round(rate.current * 0.1)); // per 100ms slice
      for (let i = 0; i < budget; i++) {
        if (inFlight.current > 400) break;
        void fire();
      }
    }, 100);

    // ── db tail loop: self-scheduling so polls never overlap ──
    let alive = true;
    async function poll() {
      if (!alive) return;
      if (tailing.current) {
        try {
          const u = new URL("/api/admin/events", window.location.origin);
          if (cursor.current) u.searchParams.set("since", cursor.current);
          u.searchParams.set("limit", "400");
          const r = await fetch(u);
          const j = await r.json();
          lastPollMs.current = Date.now();
          const fresh: TailEvent[] = j.events ?? [];
          if (fresh.length) {
            for (const e of fresh) {
              dbTimes.current.push(e.at);
              typeCounts.current[e.type] = (typeCounts.current[e.type] ?? 0) + 1;
              shardCounts.current[e.shard] = (shardCounts.current[e.shard] ?? 0) + 1;
            }
            dbTotal.current += fresh.length;
            dbEvents.current = [...fresh, ...dbEvents.current].slice(0, 500);
          }
          if (j.cursor) cursor.current = j.cursor;
        } catch {
          /* transient — keep cursor, retry next tick */
        }
      }
      const wait = tailing.current ? 600 : 1500;
      setTimeout(poll, wait);
    }
    poll();

    // ── db inventory loop ──
    async function pollInfo() {
      if (!alive) return;
      try {
        const r = await fetch("/api/admin/db");
        dbInfo.current = await r.json();
      } catch {
        /* ignore */
      }
      setTimeout(pollInfo, 5000);
    }
    pollInfo();

    const renderer = setInterval(() => {
      const now = performance.now();
      results.current = results.current.filter((r) => now - r.t < 3000);
      const nowMs = Date.now();
      dbTimes.current = dbTimes.current.filter((t) => nowMs - t < 5000);
      force();
    }, 200);

    // deep-link: /admin?run=1&rate=400 arrives already firing load
    const qp = new URLSearchParams(window.location.search);
    if (qp.get("rate") && RATES.includes(Number(qp.get("rate")))) rate.current = Number(qp.get("rate"));
    if (qp.get("run") === "1") running.current = true;

    return () => {
      alive = false;
      clearInterval(dispatcher);
      clearInterval(renderer);
      running.current = false;
    };
  }, []);

  // ── derive snapshot ──
  const now = performance.now();
  const nowMs = Date.now();
  const firedLastSec = results.current.filter((r) => now - r.t < 1000).length;
  const dbLastSec = dbTimes.current.filter((t) => nowMs - t < 1000).length;
  const win = results.current;
  const fillRate = win.length ? win.filter((r) => r.fill).length / win.length : 0;
  const lats = win.map((r) => r.serverMs).sort((a, b) => a - b);
  const pctl = (p: number) => (lats.length ? lats[Math.floor((lats.length - 1) * p)] : 0);
  const T = totals.current;
  const info = dbInfo.current;
  const lagPct = T.fired ? Math.max(0, 1 - dbTotal.current / T.fired) : 0;

  const filtered = dbEvents.current.filter((e) => filter.current === "ALL" || e.type === filter.current);
  const maxShard = Math.max(1, ...Object.values(shardCounts.current));
  const tc = typeCounts.current;
  const typeTotal = (tc.WIN ?? 0) + (tc.PASS ?? 0) + (tc.CONV ?? 0) || 1;

  function toggle() { running.current = !running.current; force(); }
  function setRate(r: number) { rate.current = r; force(); }
  function toggleTail() { tailing.current = !tailing.current; force(); }
  function setFilter(f: (typeof TYPE_FILTERS)[number]) { filter.current = f; force(); }
  function burst(n: number) {
    for (let i = 0; i < n; i++) {
      const body = { rid: rid(), pub: pick(PUBS), intent: pick(INTENT_CATEGORIES), agent_hash: agentH() };
      void fetch("/api/bid", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
        .then((r) => r.json())
        .then((j) => {
          results.current.push({ t: performance.now(), fill: !!j.agentad, serverMs: j.latency_ms ?? 0, price: j.price_micros ?? 0 });
          totals.current.fired++;
          if (j.agentad) { totals.current.fills++; totals.current.spend += j.price_micros ?? 0; }
        })
        .catch(() => { totals.current.errors++; });
    }
    force();
  }
  async function aggregateNow() {
    if (aggregating.current) return;
    aggregating.current = true; force();
    try { await fetch("/api/admin/aggregate", { method: "POST" }); } catch { /* */ }
    aggregating.current = false; force();
  }

  return (
    <div className="min-h-screen">
      <div className="iris-line h-px w-full" />
      <header className="sticky top-0 z-50 border-b border-line bg-void/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <div className="flex items-center gap-4">
            <a href="/" className="font-display text-lg font-semibold tracking-tight">
              mercato<span className="text-signal">✳</span>ads
            </a>
            <span className="hidden font-mono text-[10px] tracking-[0.25em] text-faint sm:inline">/ ADMIN · DB CONSOLE</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="glass flex items-center gap-1 rounded-full p-1">
              {RATES.map((r) => (
                <button key={r} onClick={() => setRate(r)}
                  className={`rounded-full px-3 py-1 font-mono text-[10px] transition-colors ${rate.current === r ? "bg-iris text-void" : "text-mist hover:text-milk"}`}>
                  {r}/s
                </button>
              ))}
            </div>
            <button onClick={() => burst(100)}
              className="rounded-full border border-line px-3 py-2 font-mono text-[10px] text-mist transition-colors hover:text-milk">
              +100 burst
            </button>
            <button onClick={toggle}
              className={`rounded-full px-5 py-2 text-[11px] font-semibold transition-all ${running.current ? "bg-void-3 text-milk hover:brightness-125" : "bg-market text-void hover:brightness-110"}`}>
              {running.current ? "■ pause load" : "▶ run load"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-5 py-7 sm:px-8">
        {/* connection banner */}
        <div className="glass mb-5 flex flex-wrap items-center gap-x-7 gap-y-2 rounded-2xl px-5 py-3 font-mono text-[10px]">
          <span className="flex items-center gap-2 text-mist">
            <span className={`inline-block h-1.5 w-1.5 rounded-full ${info ? "animate-pulse bg-market" : "bg-faint"}`} />
            {info ? "DB CONNECTED" : "connecting…"}
          </span>
          <Kv k="endpoint" v={info?.connection.endpoint ?? "—"} />
          <Kv k="region" v={info ? `${info.connection.region} (${info.connection.regionTag})` : "—"} />
          <Kv k="shards" v={info ? String(info.connection.shards) : "—"} />
          <Kv k="instance" v={info?.connection.instance ?? "—"} />
          <Kv k="index" v={info ? `${info.index.candidates} cands / ${info.index.intents} intents` : "—"} />
          <Kv k="leases" v={info ? `${info.leases.active} active · ${usd(info.leases.reserved_micros)} reserved` : "—"} />
        </div>

        {/* throughput band — fired vs persisted is the headline */}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-7">
          <Stat label="FIRED /sec" value={num(firedLastSec)} unit="client → /api/bid" big accent="text-signal" />
          <Stat label="PERSISTED /sec" value={num(dbLastSec)} unit="landed in events tbl" big accent="text-market" />
          <Stat label="SERVER p50" value={pctl(0.5).toFixed(2)} unit="ms" accent="text-market" />
          <Stat label="SERVER p99" value={pctl(0.99).toFixed(2)} unit="ms" accent="text-amber" />
          <Stat label="FILL RATE" value={(fillRate * 100).toFixed(0)} unit="%" accent="text-milk" />
          <Stat label="IN FLIGHT" value={num(inFlight.current)} unit={`${T.errors} errors`} accent={inFlight.current > 300 ? "text-amber" : "text-milk"} />
          <Stat label="WRITE LAG" value={`${(lagPct * 100).toFixed(0)}%`} unit={`${num(dbTotal.current)}/${num(T.fired)} seen`} accent={lagPct > 0.15 ? "text-amber" : "text-market"} />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          {/* live DB transaction tape */}
          <div className="glass rounded-2xl p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[10px] tracking-[0.25em] text-mist">LIVE DB TRANSACTIONS — events table read-back</p>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1">
                  {TYPE_FILTERS.map((f) => (
                    <button key={f} onClick={() => setFilter(f)}
                      className={`rounded px-2 py-0.5 font-mono text-[9px] tracking-wider transition-colors ${filter.current === f ? "bg-iris text-void" : "text-faint hover:text-milk"}`}>
                      {f}
                    </button>
                  ))}
                </div>
                <button onClick={toggleTail}
                  className={`rounded px-2 py-0.5 font-mono text-[9px] tracking-wider transition-colors ${tailing.current ? "text-market" : "text-faint"}`}>
                  {tailing.current ? "● tailing" : "○ paused"}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-[auto_auto_1fr_auto_auto_auto] gap-3 border-b border-line pb-2 font-mono text-[9px] tracking-widest text-faint">
              <span>SH</span><span>TYPE</span><span>INTENT · PUB</span><span className="text-right">PRICE</span><span className="text-right">ms</span><span className="text-right">AGE</span>
            </div>
            <div className="mt-1.5 max-h-[560px] space-y-1 overflow-y-auto">
              {filtered.map((e) => (
                <div key={e.sk} className="ticket-in grid grid-cols-[auto_auto_1fr_auto_auto_auto] items-baseline gap-3 font-mono text-[11px]">
                  <span className="w-7 text-faint">{e.shard}</span>
                  <span className={`w-9 font-semibold ${e.type === "WIN" ? "text-market" : e.type === "CONV" ? "text-signal" : "text-faint"}`}>{e.type}</span>
                  <span className="truncate text-mist">
                    {e.intent}
                    <span className="text-faint"> · {e.pub}</span>
                    {e.camp && <span className="text-cobalt brightness-150"> · {e.camp}</span>}
                  </span>
                  <span className="tnum text-right text-market">{e.price_micros ? usd4(e.price_micros) : "—"}</span>
                  <span className="tnum w-8 text-right text-faint">{e.latency_ms ?? "—"}</span>
                  <span className="tnum w-12 text-right text-faint">{((nowMs - e.at) / 1000).toFixed(1)}s</span>
                </div>
              ))}
              {!filtered.length && (
                <p className="py-16 text-center font-mono text-[11px] tracking-widest text-faint">
                  ▶ RUN LOAD — events will stream in from DynamoDB
                </p>
              )}
            </div>
          </div>

          {/* right column: composition + tables */}
          <div className="space-y-6">
            {/* event type composition */}
            <div className="glass rounded-2xl p-5">
              <p className="mb-3 font-mono text-[10px] tracking-[0.25em] text-mist">EVENT COMPOSITION — observed in tail</p>
              {(["WIN", "PASS", "CONV"] as const).map((t) => {
                const c = tc[t] ?? 0;
                const w = (c / typeTotal) * 100;
                return (
                  <div key={t} className="mb-2.5">
                    <div className="flex items-baseline justify-between font-mono text-[10px]">
                      <span className={t === "WIN" ? "text-market" : t === "CONV" ? "text-signal" : "text-mist"}>{t}</span>
                      <span className="tnum text-faint">{num(c)} · {w.toFixed(0)}%</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-void-2">
                      <div className={`h-full rounded-full ${t === "WIN" ? "bg-market" : t === "CONV" ? "bg-signal" : "bg-void-3"}`} style={{ width: `${w}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* shard distribution */}
            <div className="glass rounded-2xl p-5">
              <p className="mb-3 font-mono text-[10px] tracking-[0.25em] text-mist">WRITE-SHARD DISTRIBUTION</p>
              <div className="grid grid-cols-8 gap-1.5">
                {Array.from({ length: info?.connection.shards ?? 16 }, (_, i) => {
                  const sh = String(i).padStart(4, "0");
                  const c = shardCounts.current[sh] ?? 0;
                  const h = Math.round((c / maxShard) * 36) + 2;
                  return (
                    <div key={sh} className="flex flex-col items-center justify-end" title={`shard ${sh}: ${c}`}>
                      <div className="w-full rounded-sm bg-iris/70" style={{ height: `${h}px` }} />
                      <span className="mt-1 font-mono text-[8px] text-faint">{i}</span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 font-mono text-[9px] text-faint">even spread ⇒ no hot partition</p>
            </div>

            {/* table inventory */}
            <div className="glass rounded-2xl p-5">
              <div className="mb-3 flex items-center justify-between">
                <p className="font-mono text-[10px] tracking-[0.25em] text-mist">TABLE INVENTORY</p>
                <button onClick={aggregateNow}
                  className="rounded border border-line px-2 py-0.5 font-mono text-[9px] text-mist transition-colors hover:text-milk">
                  {aggregating.current ? "aggregating…" : "⟳ aggregate now"}
                </button>
              </div>
              <div className="space-y-2.5">
                {(info?.tables ?? []).map((t) => (
                  <div key={t.name} className="flex items-baseline justify-between">
                    <span className="font-mono text-[10px] text-mist">{t.label}</span>
                    <span className="tnum font-mono text-[15px] font-semibold text-milk">{t.count == null ? "—" : num(t.count)}</span>
                  </div>
                ))}
                {!info && <p className="font-mono text-[10px] text-faint">loading…</p>}
              </div>
              <div className="mt-4 border-t border-line pt-3 font-mono text-[10px] text-faint">
                cleared <span className="text-market">{usd(T.spend)}</span> · {num(T.fills)} fills · {num(T.conv)} conversions
              </div>
            </div>
          </div>
        </div>

        <p className="mt-8 text-center font-mono text-[10px] leading-5 tracking-[0.18em] text-faint">
          every row is read back from DynamoDB — not the fire-side echo · WIN/PASS land via Next after() behind the bid response
          <br />
          FIRED/sec is browser-limited · PERSISTED/sec is what the events table actually absorbed
        </p>
      </main>
    </div>
  );
}

function Stat({ label, value, unit, accent, big }: { label: string; value: string; unit: string; accent?: string; big?: boolean }) {
  return (
    <div className="glass rounded-2xl p-5">
      <p className="font-mono text-[9px] tracking-[0.22em] text-faint">{label}</p>
      <p className={`mt-1.5 tnum font-mono font-semibold leading-none ${big ? "text-[clamp(1.8rem,3.4vw,2.9rem)]" : "text-[clamp(1.5rem,2.6vw,2.1rem)]"} ${accent ?? "text-milk"}`}>
        {value}
      </p>
      <p className="mt-1.5 font-mono text-[9px] tracking-wider text-faint">{unit}</p>
    </div>
  );
}

function Kv({ k, v }: { k: string; v: string }) {
  return (
    <span className="text-faint">
      {k} <span className="text-milk">{v}</span>
    </span>
  );
}
