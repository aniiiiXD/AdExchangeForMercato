import { TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "./ddb";
import { TABLES, LEASE_MICROS, LEASE_TTL_S, REGION, REGION_TAG } from "./config";
import { k } from "./keys";

// Budget leases. Instead of an atomic DynamoDB write per bid (which melts hot
// campaign items at scale), each instance reserves a chunk of budget with ONE
// conditional TransactWrite, then spends it from memory at 0ms. Refills happen
// off the hot path. Worst-case overspend = LEASE_MICROS × live instances,
// reclaimed within LEASE_TTL_S by the sweeper if an instance dies.

// Unique per process. Bake in a little entropy so two instances never collide
// on a lease SK even in the same region.
const INSTANCE_ID = `i${Math.random().toString(36).slice(2, 8)}`;

interface Wallet {
  left: number; // micros available to spend locally right now
  spent: number; // micros spent since last settle (telemetry)
  advOf: string;
  refilling: boolean;
  coolUntil: number; // backoff after a failed refill (budget gone / paused)
}

const wallets = new Map<string, Wallet>();
let seqCounter = 0;

export function instanceId(): string {
  return INSTANCE_ID;
}

export function leaseStats() {
  let active = 0;
  let reserved = 0;
  for (const w of wallets.values()) {
    if (w.left > 0) active++;
    reserved += w.left;
  }
  return { wallets: wallets.size, active, reserved_micros: reserved };
}

// The hot-path call. Returns true if the spend was covered locally. NEVER
// awaits I/O — a refill is fired async and this bid simply fails open if the
// wallet is momentarily dry.
export function tryDebit(camp: string, adv: string, micros: number): boolean {
  let w = wallets.get(camp);
  if (!w) {
    w = { left: 0, spent: 0, advOf: adv, refilling: false, coolUntil: 0 };
    wallets.set(camp, w);
  }

  if (w.left >= micros) {
    w.left -= micros;
    w.spent += micros;
    if (w.left < LEASE_MICROS * 0.2) void refill(camp); // top up before empty
    return true;
  }

  void refill(camp);
  return false;
}

async function refill(camp: string): Promise<void> {
  const w = wallets.get(camp);
  if (!w || w.refilling || Date.now() < w.coolUntil) return;
  w.refilling = true;
  const seq = ++seqCounter;

  try {
    await ddb.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            // The only budget gate in the whole system. Conditional ADD: reserve
            // a lease only if the campaign has the room AND is still active.
            Update: {
              TableName: TABLES.exchange,
              Key: { PK: k.adv(w.advOf), SK: k.campSK(camp) },
              UpdateExpression: "ADD available_micros :neg, reserved_micros :pos",
              ConditionExpression:
                "available_micros >= :l AND #s = :active",
              ExpressionAttributeNames: { "#s": "status" },
              ExpressionAttributeValues: {
                ":neg": -LEASE_MICROS,
                ":pos": LEASE_MICROS,
                ":l": LEASE_MICROS,
                ":active": "active",
              },
            },
          },
          {
            // The audit trail + dead-instance failsafe. TTL reclaims it if we die.
            Put: {
              TableName: TABLES.exchange,
              Item: {
                PK: k.campPK(camp),
                SK: k.leaseSK(REGION_TAG, INSTANCE_ID, seq),
                amount_micros: LEASE_MICROS,
                acquired_at: Date.now(),
                ttl: Math.floor(Date.now() / 1000) + LEASE_TTL_S,
                region: REGION,
              },
            },
          },
        ],
      })
    );
    w.left += LEASE_MICROS;
  } catch (err) {
    const name = (err as Error).name;
    if (name === "TransactionCanceledException") {
      // Budget exhausted or campaign paused. Back off, then re-check later in
      // case the advertiser tops up or the index re-activates it.
      w.coolUntil = Date.now() + 5_000;
    }
    // Other errors (throttle, network): leave the wallet; next bid retries.
  } finally {
    w.refilling = false;
  }
}
