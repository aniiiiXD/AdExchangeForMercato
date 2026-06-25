// Agent simulator. Fires a stream of bid requests at a running exchange and
// reports fill rate, clearing prices, latency, and conversions. This is both
// the demo centerpiece and the end-to-end test of the hot path.
//
//   npm run loadgen -- --base http://localhost:3801 --n 500 --conc 25 --conv 0.2

import { INTENT_CATEGORIES } from "../lib/intents";

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i].startsWith("--")) args.set(process.argv[i].slice(2), process.argv[i + 1]);
}
const BASE = args.get("base") ?? "http://localhost:3801";
const N = Number(args.get("n") ?? 500);
const CONC = Number(args.get("conc") ?? 25);
const CONV_RATE = Number(args.get("conv") ?? 0.15);
const PUBS = ["p_lobbycast", "p_reelpick", "p_streamdex", "p_toolbazaar", "p_agentgrid"];

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
const rid = () => `r_${Math.random().toString(36).slice(2, 12)}`;
const agent = () => `h_${Math.floor(Math.random() * 400).toString(36)}`; // ~400 agents → freq caps bite

interface Stat {
  fills: number;
  passes: number;
  reasons: Record<string, number>;
  latencies: number[]; // client-observed (incl. network + json)
  serverLat: number[]; // server-reported engine time
  revenueMicros: number;
  conversions: number;
  errors: number;
}
const stat: Stat = { fills: 0, passes: 0, reasons: {}, latencies: [], serverLat: [], revenueMicros: 0, conversions: 0, errors: 0 };

async function oneBid() {
  const body = { rid: rid(), pub: pick(PUBS), intent: pick(INTENT_CATEGORIES), agent_hash: agent() };
  const t0 = performance.now();
  try {
    const r = await fetch(`${BASE}/api/bid`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    stat.latencies.push(performance.now() - t0);
    if (typeof j.latency_ms === "number") stat.serverLat.push(j.latency_ms);
    if (j.agentad) {
      stat.fills++;
      stat.revenueMicros += j.price_micros ?? 0;
      if (Math.random() < CONV_RATE && j.track) {
        const cr = await fetch(`${BASE}/api/track`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token: j.track }),
        });
        const cj = await cr.json();
        if (cj.recorded) stat.conversions++;
      }
    } else {
      stat.passes++;
      stat.reasons[j.reason] = (stat.reasons[j.reason] ?? 0) + 1;
    }
  } catch {
    stat.errors++;
  }
}

async function run() {
  console.log(`\n▶ ${N} bids → ${BASE}  (conc ${CONC}, conv ${CONV_RATE})\n`);
  const wall0 = performance.now();
  let issued = 0;
  async function worker() {
    while (issued < N) {
      issued++;
      await oneBid();
    }
  }
  await Promise.all(Array.from({ length: CONC }, worker));
  const wallMs = performance.now() - wall0;

  const lat = stat.latencies.sort((a, b) => a - b);
  const slat = stat.serverLat.sort((a, b) => a - b);
  const pct = (arr: number[], p: number) => (arr.length ? arr[Math.floor((arr.length - 1) * p)].toFixed(1) : "—");
  const total = stat.fills + stat.passes;

  console.log(`  throughput   ${(total / (wallMs / 1000)).toFixed(0)} bids/sec  (${wallMs.toFixed(0)}ms wall)`);
  console.log(`  fill rate    ${((stat.fills / total) * 100).toFixed(1)}%   (${stat.fills} filled / ${stat.passes} passed)`);
  console.log(`  pass reasons ${JSON.stringify(stat.reasons)}`);
  console.log(`  server p50   ${pct(slat, 0.5)}ms    p99 ${pct(slat, 0.99)}ms    p999 ${pct(slat, 0.999)}ms   (engine only)`);
  console.log(`  client p50   ${pct(lat, 0.5)}ms    p99 ${pct(lat, 0.99)}ms   (incl. network + json)`);
  console.log(`  revenue      $${(stat.revenueMicros / 1_000_000).toFixed(4)}   from ${stat.fills} impressions`);
  console.log(`  conversions  ${stat.conversions}   (${((stat.conversions / Math.max(stat.fills, 1)) * 100).toFixed(1)}% of fills)`);
  console.log(`  errors       ${stat.errors}\n`);

  try {
    const s = await (await fetch(`${BASE}/api/stats`)).json();
    console.log(`  instance     ${s.instance}`);
    console.log(`  index        ${s.index.candidates} candidates across ${s.index.intents} intents`);
    console.log(`  leases       ${s.leases.active} active wallets · $${(s.leases.reserved_micros / 1e6).toFixed(2)} reserved\n`);
  } catch {
    /* stats optional */
  }
}

run();
