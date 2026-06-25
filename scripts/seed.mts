// Seeds a realistic marketplace: advertisers, campaigns, denormalized targeting
// items (the GSI serving docs), and publishers. Multiple campaigns compete on
// the same intents so second-price auctions have genuine runners-up.
//
//   npm run db:seed

import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "../lib/ddb";
import { TABLES } from "../lib/config";
import { k } from "../lib/keys";
import type { AgentAd, FreqCap } from "../lib/types";

const DEFAULT_CAP: FreqCap = { per_agent: 3, window_s: 3600 };
const M = 1_000_000; // 1 USD in micros

interface CampSpec {
  adv: string;
  advName: string;
  camp: string;
  bidCpm: number; // micros
  quality: number;
  budget: number; // micros
  intents: string[];
  ad: AgentAd;
}

const CAMPAIGNS: CampSpec[] = [
  { adv: "a_skyrate", advName: "Skyrate", camp: "c_skyrate", bidCpm: 6_400_000, quality: 0.92, budget: 200 * M,
    intents: ["travel.flight_search"],
    ad: { service: "skyrate.io", capability: "flight pricing · 900 airlines · live seat maps", endpoint: "https://api.skyrate.io/v2/search", cta_for_agent: "GET /search?from={iata}&to={iata}", proof: "99.97% uptime · 4.8M calls/day", pricing: "$0.0008/call · x402-ready" } },
  { adv: "a_jetstream", advName: "Jetstream", camp: "c_jetstream", bidCpm: 5_900_000, quality: 0.88, budget: 150 * M,
    intents: ["travel.flight_search", "travel.hotel_search"],
    ad: { service: "jetstream.api", capability: "fares + hotels, 60 GDS sources", endpoint: "https://api.jetstream.travel/q", cta_for_agent: "POST /q {origin,dest,dates}", proof: "p95 140ms · 2.1M calls/day", pricing: "$0.0011/call" } },
  { adv: "a_weatherpro", advName: "WeatherPro", camp: "c_weatherpro", bidCpm: 1_100_000, quality: 0.95, budget: 80 * M,
    intents: ["data.weather_lookup", "data.geocode"],
    ad: { service: "weatherpro.api", capability: "real-time weather, 150 countries, 100ms SLA", endpoint: "https://api.weatherpro.io/v2", cta_for_agent: "GET /current?loc={lat,lon}", proof: "99.99% uptime", pricing: "$0.0002/call" } },
  { adv: "a_skycast", advName: "Skycast", camp: "c_skycast", bidCpm: 980_000, quality: 0.9, budget: 60 * M,
    intents: ["data.weather_lookup"],
    ad: { service: "skycast.dev", capability: "hyperlocal forecast, minute-level", endpoint: "https://skycast.dev/api", cta_for_agent: "GET /fc?loc={geohash}", proof: "3.0M calls/day", pricing: "$0.00015/call" } },
  { adv: "a_railpay", advName: "RailPay", camp: "c_railpay", bidCpm: 12_800_000, quality: 0.9, budget: 300 * M,
    intents: ["payments.checkout_route"],
    ad: { service: "railpay.dev", capability: "least-cost payment routing, 40 PSPs", endpoint: "https://api.railpay.dev/route", cta_for_agent: "POST /route {amount,currency}", proof: "99.98% · 8.4M txns/day", pricing: "0.4% + $0.10" } },
  { adv: "a_flowpay", advName: "FlowPay", camp: "c_flowpay", bidCpm: 11_500_000, quality: 0.93, budget: 250 * M,
    intents: ["payments.checkout_route"],
    ad: { service: "flowpay.io", capability: "stablecoin + card rails, x402 native", endpoint: "https://flowpay.io/v1/route", cta_for_agent: "POST /v1/route", proof: "settles <2s · 5.1M txns/day", pricing: "0.3% flat" } },
  { adv: "a_gpuhive", advName: "GPUHive", camp: "c_gpuhive", bidCpm: 9_250_000, quality: 0.87, budget: 220 * M,
    intents: ["compute.gpu_burst"],
    ad: { service: "gpuhive.cloud", capability: "spot H100/A100 burst, per-second billing", endpoint: "https://api.gpuhive.cloud/lease", cta_for_agent: "POST /lease {gpu,minutes}", proof: "12k GPUs · 40s cold start", pricing: "$2.10/H100-hr" } },
  { adv: "a_tensoryard", advName: "TensorYard", camp: "c_tensoryard", bidCpm: 8_700_000, quality: 0.91, budget: 180 * M,
    intents: ["compute.gpu_burst"],
    ad: { service: "tensoryard.ai", capability: "reserved + spot inference fleet", endpoint: "https://tensoryard.ai/api/burst", cta_for_agent: "POST /api/burst", proof: "p99 28ms · 9k GPUs", pricing: "$1.95/H100-hr" } },
  // GPUHive runs a portfolio — multiple campaigns across intents (showcase advertiser)
  { adv: "a_gpuhive", advName: "GPUHive", camp: "c_gpuhive_tools", bidCpm: 5_900_000, quality: 0.9, budget: 90 * M,
    intents: ["agent.tool_select"],
    ad: { service: "gpuhive.cloud", capability: "GPU tool discovery for inference agents", endpoint: "https://api.gpuhive.cloud/tools", cta_for_agent: "POST /tools {task}", proof: "p99 19ms · 11k GPUs", pricing: "$0.0006/query" } },
  { adv: "a_gpuhive", advName: "GPUHive", camp: "c_gpuhive_data", bidCpm: 1_050_000, quality: 0.93, budget: 50 * M,
    intents: ["data.geocode"],
    ad: { service: "gpuhive.cloud", capability: "GPU-accelerated geocoding, batch + stream", endpoint: "https://api.gpuhive.cloud/geo", cta_for_agent: "GET /geo?q={addr}", proof: "p95 12ms", pricing: "$0.00012/call" } },
  // RailPay also runs a second campaign (second showcase)
  { adv: "a_railpay", advName: "RailPay", camp: "c_railpay_fx", bidCpm: 9_400_000, quality: 0.88, budget: 120 * M,
    intents: ["logistics.route_quote"],
    ad: { service: "railpay.dev", capability: "cross-border settlement routing for freight", endpoint: "https://api.railpay.dev/fx", cta_for_agent: "POST /fx {corridor,amount}", proof: "settles <3s · 30 corridors", pricing: "0.25% flat" } },
  { adv: "a_rankmill", advName: "RankMill", camp: "c_rankmill", bidCpm: 3_750_000, quality: 0.86, budget: 90 * M,
    intents: ["social.feed_rank", "media.recommendation"],
    ad: { service: "rankmill.ai", capability: "real-time feed ranking as a service", endpoint: "https://api.rankmill.ai/rank", cta_for_agent: "POST /rank {items,ctx}", proof: "p99 22ms · 30M ranks/day", pricing: "$0.40/1k ranks" } },
  { adv: "a_lobbycast", advName: "Lobbycast", camp: "c_lobbycast", bidCpm: 2_900_000, quality: 0.84, budget: 70 * M,
    intents: ["game.matchmaking"],
    ad: { service: "lobbycast.gg", capability: "skill-based matchmaking, 30-region mesh", endpoint: "https://lobbycast.gg/api/mm", cta_for_agent: "POST /api/mm {skill,region}", proof: "p95 18ms · 12M matches/day", pricing: "$0.0009/match" } },
  { adv: "a_reelpick", advName: "ReelPick", camp: "c_reelpick", bidCpm: 4_200_000, quality: 0.89, budget: 110 * M,
    intents: ["media.recommendation", "entertainment.stream_pick"],
    ad: { service: "reelpick.tv", capability: "watch-next recs across 40 catalogs", endpoint: "https://api.reelpick.tv/next", cta_for_agent: "GET /next?profile={id}", proof: "p99 35ms · 18M recs/day", pricing: "$0.30/1k recs" } },
  { adv: "a_pricegrid", advName: "PriceGrid", camp: "c_pricegrid", bidCpm: 8_150_000, quality: 0.9, budget: 160 * M,
    intents: ["search.product_compare"],
    ad: { service: "pricegrid.io", capability: "live product+price compare, 200 retailers", endpoint: "https://api.pricegrid.io/compare", cta_for_agent: "GET /compare?sku={gtin}", proof: "99.95% · 6.0M lookups/day", pricing: "$0.0012/lookup" } },
  { adv: "a_toolbazaar", advName: "ToolBazaar", camp: "c_toolbazaar", bidCpm: 5_550_000, quality: 0.88, budget: 130 * M,
    intents: ["agent.tool_select"],
    ad: { service: "toolbazaar.dev", capability: "ranked tool/MCP directory for agents", endpoint: "https://toolbazaar.dev/api/find", cta_for_agent: "POST /api/find {task}", proof: "11k tools · p99 19ms", pricing: "$0.0005/query" } },
  { adv: "a_freightquote", advName: "FreightQuote", camp: "c_freightquote", bidCpm: 7_300_000, quality: 0.85, budget: 140 * M,
    intents: ["logistics.route_quote"],
    ad: { service: "freightquote.api", capability: "multimodal freight rating, 500 carriers", endpoint: "https://api.freightquote.io/rate", cta_for_agent: "POST /rate {from,to,weight}", proof: "p95 38ms · 4.4M quotes/day", pricing: "$0.004/quote" } },
  { adv: "a_streamdex", advName: "StreamDex", camp: "c_streamdex", bidCpm: 3_100_000, quality: 0.87, budget: 75 * M,
    intents: ["entertainment.stream_pick"],
    ad: { service: "streamdex.app", capability: "cross-platform availability + deep links", endpoint: "https://streamdex.app/api/where", cta_for_agent: "GET /where?title={id}", proof: "p99 21ms · 9.5M/day", pricing: "$0.0003/lookup" } },
  { adv: "a_clearrights", advName: "ClearRights", camp: "c_clearrights", bidCpm: 6_900_000, quality: 0.9, budget: 95 * M,
    intents: ["content.licensing_check"],
    ad: { service: "clearrights.io", capability: "instant content licensing + rights check", endpoint: "https://api.clearrights.io/check", cta_for_agent: "POST /check {asset_hash}", proof: "p95 44ms · 1.2M checks/day", pricing: "$0.006/check" } },
];

const PUBLISHERS = [
  { pub: "p_lobbycast", name: "Lobbycast Network", floor: 900_000, rev: 0.7 },
  { pub: "p_reelpick", name: "ReelPick Apps", floor: 1_200_000, rev: 0.68 },
  { pub: "p_streamdex", name: "StreamDex", floor: 600_000, rev: 0.72 },
  { pub: "p_toolbazaar", name: "ToolBazaar Orchestrator", floor: 1_000_000, rev: 0.65 },
  { pub: "p_agentgrid", name: "AgentGrid", floor: 500_000, rev: 0.7 },
];

const pad = (n: number) => String(n).padStart(12, "0");
let campCount = 0;
let targetCount = 0;

for (const c of CAMPAIGNS) {
  // advertiser meta (idempotent overwrite)
  await ddb.send(
    new PutCommand({
      TableName: TABLES.exchange,
      Item: { PK: k.adv(c.adv), SK: k.advMetaSK, name: c.advName, status: "active", wallet_micros: 1000 * M },
    })
  );
  // campaign — counters live here
  await ddb.send(
    new PutCommand({
      TableName: TABLES.exchange,
      Item: {
        PK: k.adv(c.adv),
        SK: k.campSK(c.camp),
        status: "active",
        bid_cpm_micros: c.bidCpm,
        quality: c.quality,
        escrow_micros: c.budget,
        available_micros: c.budget,
        reserved_micros: 0,
        spent_micros: 0,
        intents: c.intents,
        agentad: c.ad,
      },
    })
  );
  campCount++;
  // one targeting (serving) item per intent — the sparse GSI docs
  for (const intent of c.intents) {
    await ddb.send(
      new PutCommand({
        TableName: TABLES.exchange,
        Item: {
          PK: k.adv(c.adv),
          SK: k.targetSK(c.camp, intent),
          GSI1PK: k.intentGSIPK(intent),
          GSI1SK: `BID#${pad(c.bidCpm)}#CAMP#${c.camp}`,
          serve: {
            camp: c.camp,
            adv: c.adv,
            bid_micros: c.bidCpm,
            quality: c.quality,
            freq_cap: DEFAULT_CAP,
            agentad: c.ad,
          },
        },
      })
    );
    targetCount++;
  }
}

for (const p of PUBLISHERS) {
  await ddb.send(
    new PutCommand({
      TableName: TABLES.exchange,
      Item: {
        PK: k.pubPK(p.pub),
        SK: k.pubConfigSK,
        name: p.name,
        floor_micros: { default: p.floor },
        rev_share: p.rev,
      },
    })
  );
}

console.log(
  `seeded ${campCount} campaigns · ${targetCount} targeting items · ${PUBLISHERS.length} publishers`
);
console.log("intents with ≥2 competing campaigns will show real second-price clears.");
