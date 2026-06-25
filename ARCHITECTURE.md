# mercatoAds — Exchange Architecture v2

> The ad exchange for the agent economy. RTB where the audience is machines.
> Stack: Next.js on Vercel (Fluid Compute) + Amazon DynamoDB. H0 hackathon, Track 3 (million-scale).

---

## 0. The latency problem, answered honestly

v1 of this architecture hand-waved "<50ms p99" with a DAX cache. Two problems:

1. **DAX is VPC-only.** Vercel functions cannot reach DAX without private networking. Dead on arrival.
2. **Counting DB round-trips per bid** (campaign query + budget check + freq check + impression write = 4 sync calls) puts you at 12–20ms of pure I/O *best case*, and it scales linearly with traffic cost.

The fix is not a faster cache. The fix is an architecture where **the hot path does zero synchronous database work at steady state**:

| Rule | How |
|---|---|
| Never fan out over the network | Hosted bidding: advertiser bid logic runs in-process (like AdSense, not OpenRTB webhooks). Phase 2 adds external bidders with a 30ms timeout. |
| Never read on the hot path | The **active campaign index** lives in function memory, refreshed in the background every ~3s from DynamoDB (SWR). Campaigns change rarely; ad serving tolerates seconds of staleness. Every real exchange works this way. |
| Never write synchronously | **Budget leases** (below) amortize budget enforcement to ~1 DynamoDB write per *hundreds* of bids. Impressions are logged after the response is flushed via `waitUntil`. |
| Never cross a region | Region-local everything: Vercel function region ↔ DynamoDB Global Tables replica in the same region. |

DynamoDB stays the **source of truth, coordination layer, and event firehose** — the things it is genuinely best at — instead of being a per-request bottleneck.

### Latency budget (honest, per hop)

| Hop | p50 | p99 | Notes |
|---|---|---|---|
| Agent → Vercel edge | 10–40ms | ~80ms | Pure network, anycast to nearest PoP. Not ours to spend. |
| Edge → warm function | <1ms | ~5ms | Fluid Compute reuses instances across concurrent requests |
| Cold start | — | +150–400ms | <1% of requests under load; Fluid instance reuse + small bundle |
| Auction compute | 0.3ms | 2ms | Pure in-memory: index lookup, scoring, second-price |
| Budget check | ~0ms | ~0ms | Local lease decrement (in-memory); refill is off-path |
| Impression log | 0ms | 0ms | `waitUntil` — after response flush |
| **Server-side total** | **~2–4ms** | **<10ms** | |
| **End-to-end** | **~20–50ms** | **<120ms globally** | Dominated by client network, as it should be |

---

## 1. Budget leases — the core trick

The naive design does an atomic `ADD spent :cost` against DynamoDB on every bid. At 1M auctions/sec that is 1M writes/sec of pure contention on a handful of hot campaign items. Partition limit is ~1k WCU per item — it falls over at 0.1% of target scale.

**Leases instead** (real ad tech calls these spend buckets):

```
1. Warm function instance needs budget for campaign C
   → TransactWrite: ADD campaigns.C.reserved +lease_size   (conditional: reserved+spent+lease ≤ daily_budget)
   → Put LEASE#C#instance_id item, TTL 10s, amount=lease_size
2. Instance serves bids, decrementing the lease IN MEMORY      (0ms, hot path)
3. Lease ~exhausted or TTL near → refill (back to 1), report actual spend
   → ADD campaigns.C.spent +actual, ADD campaigns.C.reserved -lease_size
4. Instance dies without reporting? Lease TTL expires
   → sweeper (Streams consumer) reclaims: reserved -lease_size
```

- **DynamoDB ops per bid: ~1/500** (amortized). At 1M auctions/sec across ~200 warm instances: ~2k lease ops/sec. Trivial.
- **Overspend bound** is explicit and tunable: `lease_size × active_instances`. With $0.50 leases and 200 instances, worst case exposure is $100 across the whole exchange, reclaimed within seconds.
- Uses **TransactWriteItems, conditional expressions, atomic counters, TTL, and Streams** — each because it's the right tool, not for badge-collecting.

Frequency capping follows the same philosophy: per-instance bloom filter (soft, 0ms) + post-hoc enforcement from the event stream (hard, eventual — repeated wins get the campaign muted for that agent within ~1s). Soft real-time, hard eventual. Documented, not hidden.

---

## 2. Data model — two planes, deliberately

Judges' checklist for NoSQL: *enumerate access patterns first, then design keys.* So:

### Control plane — `exchange` table (single-table design)

| # | Access pattern | Keys |
|---|---|---|
| A1 | All active campaigns for an intent category (hot, every 3s per instance) | **GSI1** `INTENT#<category>` → sparse: only items with `status=active` carry GSI1 keys |
| A2 | Campaign by id (refill, dashboard) | `PK=ADV#<adv_id>`, `SK=CAMP#<camp_id>` |
| A3 | All campaigns for an advertiser (dashboard) | `PK=ADV#<adv_id>`, `SK begins_with CAMP#` |
| A4 | Advertiser wallet → campaign escrow move (activation) | TransactWriteItems across both items |
| A5 | Active leases for a campaign (sweeper) | `PK=CAMP#<camp_id>`, `SK=LEASE#<region>#<instance>` |
| A6 | Publisher floor/config by id (SDK handshake) | `PK=PUB#<pub_id>`, `SK=CONFIG` |

Entities: `ADVERTISER`, `CAMPAIGN`, `LEASE`, `PUBLISHER` — one table, two GSIs, sparse indexing for the active-campaign set. **The sparse GSI is the flex**: the index *is* the serving set; paused campaigns simply vanish from it.

### Data plane — `events` table (write-optimized)

| Attribute | Value |
|---|---|
| PK | `E#<region>#<yyyymmddhh>#<shard>` — shard = `request_id % N` |
| SK | `<ts_micro>#<request_id>` |
| TTL | 30 days |
| Streams | `NEW_IMAGE` → CDC |

**Partition math at 1M writes/sec:** one partition sustains ~1k WCU. Impression item ≈ 600B → 1 WCU each. So ≥1,000 active shards needed → `N = 2048` shard suffixes keeps every partition under 50% of its limit with headroom for bursts. Hourly PK rotation keeps partitions from growing unbounded and makes TTL'd data age out in whole partitions.

Why two tables, not one: opposite scaling profiles (KB/s of control mutations vs GB/s of event firehose), separate stream consumers, separate capacity modes (control = on-demand; events = on-demand with quota raise, or provisioned+autoscaling for cost at sustained scale), and blast-radius isolation.

---

## 3. The pipelines (every DynamoDB feature, used for a reason)

```
campaigns (exchange table)
  └─ Streams → index-notifier → (optional) Vercel Edge Config push
       — instances also SWR-pull every 3s; Edge Config makes propagation push-based

events table
  └─ Streams (dev) / Kinesis Data Streams for DynamoDB (scale) → aggregator
       ├─ 1-min tumbling rollups: spend, wins, win-rate, cvr, p99 clear time
       │    → analytics_rollups table (PK=CAMP#<id>, SK=WIN#<minute>) → dashboards (no scans, ever)
       ├─ frequency enforcement: repeated win detection → mute list → campaign index
       └─ lease reconciliation: actual spend vs reserved

leases (exchange table)
  └─ TTL expiry → Streams (REMOVE events) → sweeper → reclaim reserved budget

multi-region (Global Tables v2)
  ├─ exchange table: replicated us-east-1 ⇄ eu-central-1 ⇄ ap-northeast-1
  │    — campaigns replicate (read-mostly, conflict-free)
  │    — LEASE rows are region-scoped by key design → no cross-region write conflicts
  │    — last-writer-wins never bites because no two regions write the same item
  ├─ budget allocator: rebalances regional budget slices every minute from rollup telemetry
  │    (e.g. 40% us / 35% eu / 25% ap, drifting with demand)
  └─ events tables: regional, never replicated (raw firehose stays local; rollups merge globally)
```

Feature inventory: **single-table design, sparse GSIs, conditional writes, atomic counters, TransactWriteItems, TTL, Streams, Kinesis Data Streams for DynamoDB, Global Tables, on-demand capacity, write sharding, partition-aware key design**. Plus ops hygiene: Contributor Insights (hot-key detection), PITR, CloudWatch alarms on throttles.

---

## 4. Vercel side

- **Fluid Compute** is what makes leases work: instances persist across requests and hold the campaign index + lease wallet in memory. One-request-per-instance serverless couldn't do this.
- `waitUntil` for post-response event emission (impression/conversion logs).
- **ISR/SWR dashboards**: advertiser analytics read pre-aggregated rollups, revalidated every 30s.
- Region-pinned function deployments per market, matched to Global Table replicas.
- The bid endpoint is a Route Handler with zero framework overhead on the hot path; SDK is a 3-line npm package (`init`, `bid`, `track`).

## 5. What the demo proves vs what the design supports

| | Demo (hackathon) | Design (documented path) |
|---|---|---|
| Auctions/sec | ~2–5k sustained via load generator | 1M+ (partition math above, quota raises, Kinesis CDC) |
| Regions | 1 (us-east-1 / iad1) | 3+ active-active via Global Tables |
| Bidders | Hosted, in-process | + external webhook bidders, 30ms timeout |
| Budget enforcement | Live leases, visible refills in console | Same mechanism, unchanged at scale |

Demoing thousands/sec while *documenting and key-designing* for a million/sec is the honest version of "million-scale" — the architecture diagram, partition math, and lease mechanics are the evidence.
