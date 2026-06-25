// Smoke test: proves the three load-bearing DynamoDB mechanics work as designed.
//   1. sparse GSI1 returns targeting items ALREADY sorted by bid (desc)
//   2. the conditional budget gate (available_micros) blocks over-reservation
//   3. a lease acquire is atomic across campaign counter + lease item (TransactWrite)
//
//   npm run db:smoke

import {
  PutCommand,
  QueryCommand,
  UpdateCommand,
  TransactWriteCommand,
  GetCommand,
} from "@aws-sdk/lib-dynamodb";
import { ddb } from "../lib/ddb";
import { TABLES, LEASE_MICROS, LEASE_TTL_S } from "../lib/config";

const pad = (micros: number) => String(micros).padStart(12, "0");
const ok = (label: string) => console.log(`  ✓ ${label}`);
const INTENT = "travel.flight_search";

// ── seed: one advertiser, two campaigns targeting the same intent ──────────
const campaigns = [
  { adv: "a_smoke", camp: "c_high", bid: 6_400_000, escrow: 2_000_000 },
  { adv: "a_smoke", camp: "c_low", bid: 2_100_000, escrow: 2_000_000 },
];

for (const c of campaigns) {
  await ddb.send(
    new PutCommand({
      TableName: TABLES.exchange,
      Item: {
        PK: `ADV#${c.adv}`,
        SK: `CAMP#${c.camp}`,
        status: "active",
        bid_cpm_micros: c.bid,
        escrow_micros: c.escrow,
        available_micros: c.escrow,
        spent_micros: 0,
        intents: [INTENT],
      },
    })
  );
  await ddb.send(
    new PutCommand({
      TableName: TABLES.exchange,
      Item: {
        PK: `ADV#${c.adv}`,
        SK: `TARGET#${c.camp}#${INTENT}`,
        GSI1PK: `INTENT#${INTENT}`,
        GSI1SK: `BID#${pad(c.bid)}#CAMP#${c.camp}`,
        serve: {
          camp: c.camp,
          adv: c.adv,
          bid_micros: c.bid,
          quality: 0.9,
          freq_cap: { per_agent: 3, window_s: 3600 },
          agentad: { service: `${c.camp}.example`, capability: "smoke", endpoint: "https://x", cta_for_agent: "GET /", proof: "n/a", pricing: "n/a" },
        },
      },
    })
  );
}
ok("seeded 2 campaigns + 2 targeting items");

// ── 1. sparse GSI, sorted by bid desc ───────────────────────────────────────
const q = await ddb.send(
  new QueryCommand({
    TableName: TABLES.exchange,
    IndexName: "GSI1",
    KeyConditionExpression: "GSI1PK = :p",
    ExpressionAttributeValues: { ":p": `INTENT#${INTENT}` },
    ScanIndexForward: false, // descending
    Limit: 64,
  })
);
const bids = (q.Items ?? []).map((i) => i.serve.bid_micros);
if (bids.length !== 2 || bids[0] !== 6_400_000 || bids[1] !== 2_100_000)
  throw new Error(`GSI order wrong: ${JSON.stringify(bids)}`);
ok(`GSI1 query → ${bids.length} candidates, sorted desc by bid (${bids.join(" > ")})`);

// ── 2 + 3. lease acquire: conditional gate + atomic pair ───────────────────
async function acquireLease(camp: string, seq: number) {
  await ddb.send(
    new TransactWriteCommand({
      TransactItems: [
        {
          Update: {
            TableName: TABLES.exchange,
            Key: { PK: "ADV#a_smoke", SK: `CAMP#${camp}` },
            UpdateExpression: "ADD available_micros :neg",
            ConditionExpression: "available_micros >= :l AND #s = :active",
            ExpressionAttributeNames: { "#s": "status" },
            ExpressionAttributeValues: {
              ":neg": -LEASE_MICROS,
              ":l": LEASE_MICROS,
              ":active": "active",
            },
          },
        },
        {
          Put: {
            TableName: TABLES.exchange,
            Item: {
              PK: `CAMP#${camp}`,
              SK: `LEASE#use1#inst_smoke#${String(seq).padStart(6, "0")}`,
              amount_micros: LEASE_MICROS,
              acquired_at: Date.now(),
              ttl: Math.floor(Date.now() / 1000) + LEASE_TTL_S,
              region: "use1",
            },
          },
        },
      ],
    })
  );
}

// escrow 2.0M, lease 0.5M → exactly 4 acquires succeed, the 5th must fail
let acquired = 0;
let gateClosed = false;
for (let i = 0; i < 5; i++) {
  try {
    await acquireLease("c_high", i);
    acquired++;
  } catch (e) {
    if ((e as Error).name === "TransactionCanceledException") gateClosed = true;
    else throw e;
  }
}
if (acquired !== 4 || !gateClosed)
  throw new Error(`budget gate broken: acquired=${acquired}, gateClosed=${gateClosed}`);
ok(`budget gate: 4 × $0.50 leases granted from $2.00 escrow, 5th REJECTED by condition`);

const after = await ddb.send(
  new GetCommand({
    TableName: TABLES.exchange,
    Key: { PK: "ADV#a_smoke", SK: "CAMP#c_high" },
  })
);
if (after.Item?.available_micros !== 0)
  throw new Error(`available should be 0, got ${after.Item?.available_micros}`);
ok(`invariant holds: available_micros = 0 after 4 leases (escrow fully reserved)`);

// ── settle one lease: spend $0.30, return $0.20 ─────────────────────────────
await ddb.send(
  new TransactWriteCommand({
    TransactItems: [
      {
        Update: {
          TableName: TABLES.exchange,
          Key: { PK: "ADV#a_smoke", SK: "CAMP#c_high" },
          UpdateExpression: "ADD spent_micros :s, available_micros :back",
          ExpressionAttributeValues: { ":s": 300_000, ":back": LEASE_MICROS - 300_000 },
        },
      },
      {
        Delete: {
          TableName: TABLES.exchange,
          Key: { PK: "CAMP#c_high", SK: "LEASE#use1#inst_smoke#000000" },
        },
      },
    ],
  })
);
const settled = await ddb.send(
  new GetCommand({
    TableName: TABLES.exchange,
    Key: { PK: "ADV#a_smoke", SK: "CAMP#c_high" },
  })
);
const { spent_micros, available_micros, escrow_micros } = settled.Item!;
const outstanding = 3 * LEASE_MICROS;
if (spent_micros + available_micros + outstanding !== escrow_micros)
  throw new Error("escrow invariant violated after settle");
ok(
  `settle: spent=$${spent_micros / 1e6} returned=$${available_micros / 1e6} + 3 leases out — escrow invariant intact`
);

// ── conditional conversion dedupe ───────────────────────────────────────────
const conv = {
  TableName: TABLES.events,
  Item: { PK: "E#use1#smoke#0000", SK: "CONV#r_dup1", type: "CONV", rid: "r_dup1" },
  ConditionExpression: "attribute_not_exists(SK)",
};
await ddb.send(new PutCommand(conv));
let deduped = false;
try {
  await ddb.send(new PutCommand(conv));
} catch (e) {
  deduped = (e as Error).name === "ConditionalCheckFailedException";
}
if (!deduped) throw new Error("conversion dedupe failed");
ok("conversion dedupe: second identical CONV rejected (exactly-once billing)");

console.log("\nall mechanics verified — the data model works as designed.");
