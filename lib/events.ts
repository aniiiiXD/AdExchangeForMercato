import { BatchWriteCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "./ddb";
import { TABLES, EVENT_SHARDS, EVENT_TTL_S, REGION_TAG } from "./config";
import type { ExchangeEvent } from "./types";
import type { TrackClaim } from "./token";

// The data plane. Writes ride behind the response (Next `after()`), so emission
// latency never reaches the agent. Telemetry loss must stay invisible — every
// write here is fire-and-forget.

let seq = 0; // per-process monotonic, guarantees unique SK under same timestamp

function shardOf(rid: string): string {
  let h = 0;
  for (let i = 0; i < rid.length; i++) h = (h * 31 + rid.charCodeAt(i)) >>> 0;
  return String(h % EVENT_SHARDS).padStart(4, "0");
}

// yyyymmddhh — hourly PK rotation keeps partitions bounded and TTL-friendly
function hourBucket(ms: number): string {
  return new Date(ms).toISOString().slice(0, 13).replace(/[-T]/g, "");
}

function eventItem(ev: ExchangeEvent) {
  const now = Date.now();
  const tsMicros = now * 1000 + (seq++ % 1000);
  return {
    PK: `E#${REGION_TAG}#${hourBucket(now)}#${shardOf(ev.rid)}`,
    SK: `${tsMicros}#${ev.rid}`,
    at: now, // wall-clock, so the aggregator can bucket by minute
    ...ev,
    ttl: Math.floor(now / 1000) + EVENT_TTL_S,
  };
}

export async function emit(events: ExchangeEvent[]): Promise<void> {
  if (events.length === 0) return;
  for (let i = 0; i < events.length; i += 25) {
    const chunk = events
      .slice(i, i + 25)
      .map((e) => ({ PutRequest: { Item: eventItem(e) } }));
    try {
      await ddb.send(
        new BatchWriteCommand({ RequestItems: { [TABLES.events]: chunk } })
      );
    } catch {
      // swallow — a dropped impression log can never surface as a bid error
    }
  }
}

// Conversion: conditional Put doubles as exactly-once dedupe. Returns whether
// this was the first time we saw this rid convert.
export async function recordConversion(claim: TrackClaim): Promise<boolean> {
  const now = Date.now();
  try {
    await ddb.send(
      new PutCommand({
        TableName: TABLES.events,
        Item: {
          PK: `CONV#${shardOf(claim.rid)}`,
          SK: `CONV#${claim.rid}`,
          type: "CONV",
          at: now,
          ...claim,
          ttl: Math.floor(now / 1000) + EVENT_TTL_S,
        },
        ConditionExpression: "attribute_not_exists(SK)",
      })
    );
    return true;
  } catch (err) {
    if ((err as Error).name === "ConditionalCheckFailedException") return false;
    throw err;
  }
}
