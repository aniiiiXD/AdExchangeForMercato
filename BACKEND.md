# mercatoAds — Backend & DynamoDB Implementation Spec

Companion to `ARCHITECTURE.md` (the *why*). This is the *what and how*: exact tables,
keys, item shapes, code, pipelines, and failure behavior. Everything here is buildable
as written.

---

## 0. Topology

```
app/api/bid/route.ts        the auction (hot path, Fluid Compute, region-pinned)
app/api/track/route.ts      conversion postback (stateless HMAC attribution)
app/api/campaigns/*         advertiser CRUD + activation (TransactWrite)
app/api/publishers/*        publisher onboarding + SDK keys
app/(dashboards)/*          advertiser + publisher portals (ISR over rollups)
lib/ddb.ts                  DocumentClient singleton
lib/index.ts                in-memory campaign index + SWR refresher
lib/leases.ts               budget lease manager
lib/auction.ts              scoring + second-price (pure functions)
lib/events.ts               waitUntil event emitter (BatchWrite buffer)
aws/lambdas/sweeper         exchange stream → reclaim expired leases
aws/lambdas/aggregator      events stream → 1-min rollups
aws/lambdas/enforcer        events stream → billing corrections + abuse blocklist
scripts/create-tables.ts    provisioning (works on DynamoDB Local + AWS)
scripts/loadgen.ts          agent simulator for the demo (N rps against /api/bid)
```

Compute split, stated plainly: **auction lives on Vercel** (Fluid instance reuse is what
makes in-memory indexes and leases possible); **CDC consumers live on Lambda** (native
DynamoDB Streams triggers with event-source-mapping filters). The database is the
contract between them.

---

## 1. Tables (3)

### 1.1 `exchange` — control plane (single-table)

| | |
|---|---|
| Keys | `PK` (S), `SK` (S) |
| GSI1 (sparse) | `GSI1PK` (S), `GSI1SK` (S) — **only active targeting items carry these** |
| Streams | `NEW_AND_OLD_IMAGES` |
| TTL | attribute `ttl` |
| Capacity | on-demand |

**Item shapes:**

```jsonc
// Advertiser
{ "PK": "ADV#a_9f2", "SK": "META",
  "name": "skyrate.io", "status": "active", "wallet_micros": 250000000 }

// Campaign — counters live here; `available_micros` is THE budget gate
{ "PK": "ADV#a_9f2", "SK": "CAMP#c_481",
  "status": "active", "bid_cpm_micros": 6400000,
  "escrow_micros": 100000000, "available_micros": 73120000, "spent_micros": 26880000,
  "intents": ["travel.flight_search", "travel.hotel_search"],
  "freq_cap": { "per_agent": 3, "window_s": 3600 },
  "agentad": { "service": "skyrate.io", "capability": "...", "endpoint": "...",
               "cta_for_agent": "...", "proof": "...", "pricing": "$0.0008/call" } }

// Targeting item — ONE PER (campaign × intent), denormalized serving doc.
// Written/deleted transactionally with campaign activate/pause.
// GSI1SK is zero-padded bid → the index returns candidates ALREADY SORTED by price.
{ "PK": "ADV#a_9f2", "SK": "TARGET#c_481#travel.flight_search",
  "GSI1PK": "INTENT#travel.flight_search",
  "GSI1SK": "BID#000006400000#CAMP#c_481",
  "serve": { "camp": "c_481", "adv": "a_9f2", "bid_micros": 6400000,
             "quality": 0.92, "freq_cap": {...}, "agentad": {...} } }

// Lease — region-scoped by key; TTL is the dead-instance failsafe
{ "PK": "CAMP#c_481", "SK": "LEASE#use1#inst_7c0a#000114",
  "amount_micros": 500000, "acquired_at": 1781234567,
  "ttl": 1781234577,                       // acquired_at + 10s
  "region": "us-east-1" }

// Publisher
{ "PK": "PUB#p_312", "SK": "CONFIG",
  "name": "lobbycast.gg", "floor_micros": { "default": 800000 },
  "rev_share": 0.70, "key_hash": "sha256:..." }

// Abuse blocklist (small, global; synced with the index pull)
{ "PK": "BLOCK", "SK": "AGENT#h_ab12", "reason": "win_farming", "ttl": 1781320000 }
```

### 1.2 `events` — data plane (firehose)

| | |
|---|---|
| Keys | `PK` = `E#<region>#<yyyymmddhh>#<shard>`, `SK` = `<ts_micros>#<request_id>` |
| Shards | `xxhash(request_id) % SHARDS` — env `SHARDS=16` demo, `2048` documented at scale |
| Streams | `NEW_IMAGE` |
| TTL | 30 days |
| Capacity | on-demand (provisioned + auto-scaling at sustained scale — see §7) |

```jsonc
{ "PK": "E#use1#2026061311#0007", "SK": "1781234567123456#r_b3k9",
  "type": "WIN",            // WIN | PASS | CONV | REFILL | SETTLE
  "pub": "p_312", "camp": "c_481", "adv": "a_9f2",
  "intent": "travel.flight_search", "price_micros": 5550000,  // second price!
  "latency_ms": 3, "agent_hash": "h_ab12", "ttl": 1783826567 }
```

**Partition math:** 1 event ≈ 600B ≈ 1 WCU. A partition sustains ~1,000 WCU.
At 1M writes/sec you need ≥1,000 active partitions → 2,048 shards keeps every
partition below 50% with burst headroom. Hourly PK rotation caps partition size and
lets TTL age out whole partitions.

### 1.3 `rollups` — pre-aggregated reads

| | |
|---|---|
| Keys | `PK` = `CAMP#<id>` \| `PUB#<id>` \| `EXCH#<region>`, `SK` = `MIN#<yyyymmddhhmm>` |
| TTL | 90 days |
| Capacity | on-demand |

```jsonc
{ "PK": "CAMP#c_481", "SK": "MIN#202606131142",
  "imps": 18234, "wins": 11020, "convs": 312,
  "spend_micros": 61245000, "lat_buckets": { "1": 9000, "2": 1800, "4": 190, "8": 30 } }
```

Dashboards `Query` a key range (`MIN#...` between t1 and t2). **No scans exist in
this system. Anywhere.**

---

## 2. Access patterns → operations (the contract)

| # | Pattern | Operation | Consistency |
|---|---|---|---|
| A1 | Top-N candidates per intent (index refresh) | `Query GSI1PK=INTENT#cat, ScanIndexForward=false, Limit=64` | eventual (fine: 3s SWR) |
| A2 | Acquire/settle lease | `TransactWriteItems` (campaign counter + lease item) | strongly consistent by definition (writes) |
| A3 | Campaign CRUD | `Get/Put/Update` on `ADV#x / CAMP#y` | strong on dashboard reads |
| A4 | Activate / pause campaign | `TransactWriteItems`: campaign status + put/delete N targeting items + wallet⇄escrow | atomic |
| A5 | Advertiser's campaigns | `Query PK=ADV#x, begins_with(SK, 'CAMP#')` | strong |
| A6 | Publisher config | `GetItem PUB#x / CONFIG` (cached in index pull) | eventual |
| A7 | Log events | `BatchWriteItem` (≤25), fire-and-forget | n/a |
| A8 | Dedupe conversion | `PutItem` CONV with `attribute_not_exists(SK)` | conditional |
| A9 | Reclaim dead lease | Stream `REMOVE` where `userIdentity.principalId = dynamodb.amazonaws.com` | exact (see §5.1) |
| A10 | Dashboard series | `Query rollups PK + SK range` | eventual |
| A11 | Abuse blocklist | `Query PK=BLOCK` (piggybacks on index refresh) | eventual |

Design order was: patterns first, keys second. That table is the proof.

---

## 3. Hot path code

### 3.1 `lib/ddb.ts`

```ts
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

export const ddb = DynamoDBDocumentClient.from(
  new DynamoDBClient({
    region: process.env.MERCATO_REGION,           // matches Vercel fn region
    maxAttempts: 2,                                // hot path: fail fast, fail open
  }),
  { marshallOptions: { removeUndefinedValues: true } }
);
```

### 3.2 `lib/index.ts` — the in-memory campaign index

```ts
type ServeDoc = { camp: string; adv: string; bid_micros: number; quality: number;
                  freq_cap: FreqCap; agentad: AgentAd };

const index = new Map<string, ServeDoc[]>();   // intent → sorted candidates
let blocklist = new Set<string>();
let lastSync = 0;

export async function ensureFresh() {
  if (Date.now() - lastSync < 3000) return;     // SWR window
  lastSync = Date.now();                        // optimistic: don't stampede
  void refresh();                               // background — NEVER awaited by a bid
}

async function refresh() {
  const cats = INTENT_CATEGORIES;               // bounded, ~50
  const results = await Promise.all(cats.map((c) =>
    ddb.send(new QueryCommand({
      TableName: T.exchange,
      IndexName: "GSI1",
      KeyConditionExpression: "GSI1PK = :p",
      ExpressionAttributeValues: { ":p": `INTENT#${c}` },
      ScanIndexForward: false,                  // zero-padded bid ⇒ sorted desc
      Limit: 64,
    }))));
  for (let i = 0; i < cats.length; i++)
    index.set(cats[i], (results[i].Items ?? []).map((it) => it.serve));
  blocklist = await pullBlocklist();
}
```

First request after a cold start awaits one `refresh()` (~20ms, once); every request
after that pays **zero read I/O**. At scale, replace per-category queries with
**snapshot items** (a Streams-driven packer maintains one ≤400KB item per category;
refresh = single `BatchGetItem`) — documented upgrade, same interface.

### 3.3 `lib/leases.ts` — budget leases

```ts
const wallets = new Map<string, { left: number; leaseId: string }>();
const LEASE = 500_000;  // $0.50 in micros — the overspend bound per instance

export function tryDebit(camp: string, price: number): boolean {
  const w = wallets.get(camp);
  if (!w || w.left < price) { void refill(camp); return w ? false : false; }
  w.left -= price;                               // 0ms. The whole point.
  if (w.left < LEASE * 0.2) void refill(camp);  // refill BEFORE empty: no stalls
  return true;
}

async function refill(camp: string) {
  const seq = nextSeq(camp);
  try {
    await ddb.send(new TransactWriteCommand({ TransactItems: [
      { Update: {                                // the only gate that matters
          TableName: T.exchange,
          Key: { PK: `ADV#${advOf(camp)}`, SK: `CAMP#${camp}` },
          UpdateExpression: "ADD available_micros :neg",
          ConditionExpression: "available_micros >= :l AND #s = :active",
          ExpressionAttributeNames: { "#s": "status" },
          ExpressionAttributeValues: { ":neg": -LEASE, ":l": LEASE, ":active": "active" },
      }},
      { Put: {                                   // the audit trail + failsafe
          TableName: T.exchange,
          Item: { PK: `CAMP#${camp}`, SK: `LEASE#${REGION}#${INSTANCE_ID}#${seq}`,
                  amount_micros: LEASE, acquired_at: now(),
                  ttl: nowSec() + 10, region: REGION },
      }},
    ]}));
    wallets.set(camp, { left: LEASE, leaseId: seq });
  } catch (e) {
    if (isConditionFailure(e)) wallets.delete(camp);  // budget exhausted: stop serving
  }
}

export async function settle(camp: string, leaseId: string, spent: number) {
  // on lease rotation / instance drain: return the change, record the spend
  await ddb.send(new TransactWriteCommand({ TransactItems: [
    { Update: { TableName: T.exchange,
        Key: { PK: `ADV#${advOf(camp)}`, SK: `CAMP#${camp}` },
        UpdateExpression: "ADD spent_micros :s, available_micros :back",
        ExpressionAttributeValues: { ":s": spent, ":back": LEASE - spent } }},
    { Delete: { TableName: T.exchange,            // app delete ≠ TTL delete (§5.1)
        Key: { PK: `CAMP#${camp}`, SK: `LEASE#${REGION}#${INSTANCE_ID}#${leaseId}` } }},
  ]}));
}
```

**Invariant:** `escrow = available + spent + Σ(outstanding leases)`. Every lease is
either settled by the app (Delete) or reclaimed by the sweeper (TTL) — never both,
never neither.

### 3.4 `app/api/bid/route.ts`

```ts
export const preferredRegion = "iad1";
export const maxDuration = 10;

export async function POST(req: Request) {
  const t0 = performance.now();
  const bid = BidRequest.parse(await req.json());          // zod, reject fast
  await ensureFresh();                                     // ~always a no-op

  const candidates = (index.get(bid.intent) ?? [])
    .filter((c) => !bloomHit(c.camp, bid.agent_hash))      // soft freq cap, 0ms
    .map((c) => ({ c, score: c.bid_micros * c.quality * relevance(c, bid) }))
    .sort((a, b) => b.score - a.score);

  const [first, second] = candidates;
  if (!first || first.score < floorOf(bid.pub)) return passResponse(bid, t0);

  const price = Math.min(first.c.bid_micros,
    Math.ceil((second?.score ?? floorOf(bid.pub)) / (first.c.quality * relevance(first.c, bid))) + TICK);

  if (!tryDebit(first.c.camp, price)) return passResponse(bid, t0);   // never block

  const res = NextResponse.json({
    agentad: first.c.agentad,
    track: signToken({ rid: bid.rid, camp: first.c.camp, pub: bid.pub, price }), // HMAC
  });
  waitUntil(emit({ type: "WIN", ...bid, camp: first.c.camp, price,
                   latency_ms: Math.round(performance.now() - t0) }));
  return res;
}
```

`/api/track` verifies the HMAC token and writes `CONV` with
`ConditionExpression: attribute_not_exists(SK)` — **stateless attribution, idempotent
by design**, no lookup needed to bill a conversion.

---

## 4. CDC consumers (Lambda, with event-source-mapping filters)

Each consumer declares a **filter at the event source mapping** so Lambda only ever
sees its records — this cuts invocations by orders of magnitude and is itself a
DynamoDB-integration feature worth showing.

### 4.1 `sweeper` — on `exchange` stream

```jsonc
// EventSourceMapping FilterCriteria: ONLY TTL-expired lease removals
{ "Filters": [{ "Pattern": ms({
  "eventName": ["REMOVE"],
  "userIdentity": { "type": ["Service"], "principalId": ["dynamodb.amazonaws.com"] },
  "dynamodb": { "Keys": { "SK": { "S": [{ "prefix": "LEASE#" }] } } }
})}]}
```

The `userIdentity` check is the load-bearing detail: **TTL deletions are signed by
the DynamoDB service principal; app-side settles are not.** The sweeper therefore
reclaims *only* leases whose instance died: `ADD available_micros +amount`.

### 4.2 `aggregator` — on `events` stream

Tumbling per-minute aggregation in batch memory, then one `Update ... ADD imps :i,
wins :w, spend_micros :s` per (entity × minute). At-least-once delivery means rollups
are approximate by design; **billing truth lives in the `exchange` counters**, and the
two reconcile via SETTLE events. Stated, not hidden.

### 4.3 `enforcer` — on `events` stream (WIN only, filtered)

Counts (camp, agent_hash) wins per window; over-cap impressions become **billing
corrections** (negative spend adjustments in rollups — advertisers never pay for
violations) and abusive agents become `BLOCK` items, which every instance picks up on
its next index pull (≤3s). Real-time enforcement is best-effort (bloom); financial
enforcement is exact. That's how production ad systems actually bill.

---

## 5. Provisioning

```bash
aws dynamodb create-table --table-name exchange \
  --attribute-definitions AttributeName=PK,AttributeType=S AttributeName=SK,AttributeType=S \
    AttributeName=GSI1PK,AttributeType=S AttributeName=GSI1SK,AttributeType=S \
  --key-schema AttributeName=PK,KeyType=HASH AttributeName=SK,KeyType=RANGE \
  --global-secondary-indexes 'IndexName=GSI1,KeySchema=[{AttributeName=GSI1PK,KeyType=HASH},{AttributeName=GSI1SK,KeyType=RANGE}],Projection={ProjectionType=ALL}' \
  --billing-mode PAY_PER_REQUEST \
  --stream-specification StreamEnabled=true,StreamViewType=NEW_AND_OLD_IMAGES

aws dynamodb update-time-to-live --table-name exchange \
  --time-to-live-specification Enabled=true,AttributeName=ttl
# events + rollups analogous; events uses StreamViewType=NEW_IMAGE
```

`scripts/create-tables.ts` does the same through the SDK and also targets
**DynamoDB Local** (`docker run -p 8000:8000 amazon/dynamodb-local`) — local dev
never touches AWS. The AWS console screenshot of these tables satisfies the H0
"prove your database" submission requirement.

**IAM (least privilege, the whole policy):**

```jsonc
{ "Version": "2012-10-17", "Statement": [
  { "Sid": "HotPath", "Effect": "Allow",
    "Action": ["dynamodb:Query", "dynamodb:GetItem", "dynamodb:BatchGetItem",
               "dynamodb:UpdateItem", "dynamodb:DeleteItem", "dynamodb:TransactWriteItems"],
    "Resource": ["arn:aws:dynamodb:*:*:table/exchange",
                 "arn:aws:dynamodb:*:*:table/exchange/index/GSI1"] },
  { "Sid": "Firehose", "Effect": "Allow",
    "Action": ["dynamodb:PutItem", "dynamodb:BatchWriteItem"],
    "Resource": "arn:aws:dynamodb:*:*:table/events" },
  { "Sid": "Dashboards", "Effect": "Allow",
    "Action": ["dynamodb:Query"],
    "Resource": "arn:aws:dynamodb:*:*:table/rollups" }
]}
```

No `Scan` permission exists. The IAM policy *enforces* the access-pattern table.

---

## 6. Failure modes (fail open, bounded, reconciled)

| Failure | Behavior | Bound |
|---|---|---|
| DynamoDB throttle/outage | Bids keep serving from in-memory index + remaining leases; refills fail → campaigns go dark one by one; ads **fail open** (PASS, never an error to the agent) | exposure ≤ outstanding leases |
| Instance dies mid-lease | TTL (10s) → stream REMOVE → sweeper reclaims | ≤ LEASE × dead instances, reclaimed <60s |
| Duplicate conversion postback | conditional Put rejects | exactly-once billing |
| Stream consumer lag | rollups stale (dashboards say "as of hh:mm"); billing counters unaffected | cosmetic |
| Hot intent category | top-64 serving docs per category, snapshot packing at scale | reads O(1) regardless |
| Region down | Global Tables replica + Vercel region failover; leases are region-scoped so nothing conflicts on recovery | RTO = DNS/routing |
| Clock skew | server timestamps only; TTL math uses DynamoDB epoch seconds | n/a |

## 7. Cost (the part judges always ask)

- **Demo bursts** (2k bids/s, 10-min load test): ~1.2M event writes ≈ **$1.50**;
  lease traffic ≈ 4 writes/sec ≈ nothing; rollups ≈ nothing. The whole demo runs on
  pocket change *because the hot path doesn't pay per bid*.
- **At 1M/s sustained**: events on on-demand ≈ $4.5k/hr → switch to provisioned
  (~$650/hr at 1M WCU) + Kinesis CDC; control plane stays on-demand (~$0). The
  lease design means **exchange-table cost is flat regardless of bid volume** —
  that line is the whole pitch in one sentence.

## 8. Build order

1. `scripts/create-tables.ts` + DynamoDB Local → tables up
2. `lib/ddb.ts`, campaign CRUD + activate (TransactWrite + targeting items)
3. `lib/index.ts` (SWR pull) → `/api/bid` serving from memory (no budget yet)
4. `lib/leases.ts` + wire `tryDebit` → the real auction
5. `/api/track` (HMAC token + conditional CONV)
6. Lambdas: sweeper → aggregator → enforcer (in that order; sweeper guards money)
7. Dashboards over `rollups` (ISR 30s)
8. `scripts/loadgen.ts` + live ops board — **the demo video centerpiece**:
   load generator on one side, AWS console + departures board on the other.
