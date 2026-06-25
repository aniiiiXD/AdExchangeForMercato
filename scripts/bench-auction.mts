// Microbenchmark of the PURE auction core — no HTTP, no DynamoDB, single thread.
// This is the real ceiling of the engine: what one CPU core can clear when the
// in-memory index is warm and no I/O is on the path. The production ceiling is
// this × cores × instances, capped by DynamoDB partitions (the firehose), which
// is a separate, documented number.
//
//   npm run bench:auction

import { runAuction } from "../lib/auction";
import type { ServeDoc, BidRequest } from "../lib/types";

function mkCandidates(n: number): ServeDoc[] {
  const out: ServeDoc[] = [];
  for (let i = 0; i < n; i++) {
    out.push({
      camp: `c_${i}`,
      adv: `a_${i}`,
      bid_micros: 1_000_000 + Math.floor(Math.random() * 12_000_000),
      quality: 0.8 + Math.random() * 0.2,
      freq_cap: { per_agent: 3, window_s: 3600 },
      agentad: {
        service: `svc${i}.io`,
        capability: "x",
        endpoint: "e",
        cta_for_agent: "c",
        proof: "p",
        pricing: "$",
      },
    });
  }
  return out.sort((a, b) => b.bid_micros - a.bid_micros); // index keeps them sorted
}

const bid: BidRequest = {
  rid: "r",
  pub: "p",
  intent: "travel.flight_search",
  agent_hash: "h",
};
const noCap = () => false;

function bench(n: number, iters: number) {
  const c = mkCandidates(n);
  for (let i = 0; i < 100_000; i++) runAuction(c, bid, 800, noCap); // warm JIT
  let sink = 0;
  const t0 = performance.now();
  for (let i = 0; i < iters; i++) {
    const r = runAuction(c, bid, 800, noCap);
    sink += r ? r.price_cpm_micros : 0; // defeat dead-code elimination
  }
  const ms = performance.now() - t0;
  const ops = iters / (ms / 1000);
  console.log(
    `  ${String(n).padStart(3)} candidates  →  ${(ops / 1e6).toFixed(2)}M auctions/sec   ${(
      (ms / iters) *
      1e6
    ).toFixed(0)}ns each   [${sink % 7}]`
  );
}

const cores = (await import("node:os")).cpus().length;
console.log(`\npure auction core — single thread · ${cores} cores available\n`);
for (const n of [2, 4, 8, 16, 32, 64]) bench(n, 5_000_000);
console.log(
  `\nreal auctions average ~2-4 bidders. the engine is not the bottleneck —`
);
console.log(`DynamoDB's firehose partitions are, and that's the 1M+/sec math.\n`);
