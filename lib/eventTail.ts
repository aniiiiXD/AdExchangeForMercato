import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "./ddb";
import { TABLES, EVENT_SHARDS, REGION_TAG } from "./config";

// Reads raw events back OUT of the events table — the live transaction tape the
// admin console tails. The writer (lib/events.ts) keys every WIN/PASS under
//   PK = E#<region>#<yyyymmddhh>#<shard>   SK = <tsMicros>#<rid>
// tsMicros is a fixed-width 16-digit number, so lexicographic SK order == time
// order: a descending Query per shard yields newest-first, and `SK > :since`
// gives a clean incremental cursor for polling.

export interface TailEvent {
  pk: string;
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

function hourBucket(ms: number): string {
  return new Date(ms).toISOString().slice(0, 13).replace(/[-T]/g, "");
}

// Current + previous hour so a tail spanning the :00 rollover never goes blind.
function hourPartitions(): string[] {
  const now = Date.now();
  return [hourBucket(now), hourBucket(now - 3_600_000)];
}

export interface TailResult {
  events: TailEvent[];
  cursor: string | null; // max SK seen — pass back as `since` next poll
  serverTime: number;
  shards: number;
}

export async function tailEvents(opts: {
  since?: string;
  limit?: number;
}): Promise<TailResult> {
  const limit = Math.min(Math.max(opts.limit ?? 120, 1), 1000);
  const since = opts.since;
  const hours = hourPartitions();

  // Fan out across every (hour, shard) partition. Cheap against DynamoDB Local;
  // in prod this same read is a bounded Query per shard on a hot recent PK.
  const queries: Promise<{ shard: string; items: Record<string, unknown>[] }>[] = [];
  for (const hour of hours) {
    for (let s = 0; s < EVENT_SHARDS; s++) {
      const shard = String(s).padStart(4, "0");
      const PK = `E#${REGION_TAG}#${hour}#${shard}`;
      const cond = since ? "PK = :pk AND SK > :since" : "PK = :pk";
      const values: Record<string, unknown> = { ":pk": PK };
      if (since) values[":since"] = since;
      queries.push(
        ddb
          .send(
            new QueryCommand({
              TableName: TABLES.events,
              KeyConditionExpression: cond,
              ExpressionAttributeValues: values,
              ScanIndexForward: false, // newest first
              Limit: limit,
            })
          )
          .then((r) => ({ shard, items: (r.Items as Record<string, unknown>[]) ?? [] }))
          .catch(() => ({ shard, items: [] }))
      );
    }
  }

  const chunks = await Promise.all(queries);
  const merged: TailEvent[] = [];
  for (const { shard, items } of chunks) {
    for (const it of items) {
      merged.push({
        pk: it.PK as string,
        sk: it.SK as string,
        shard,
        type: it.type as string,
        rid: it.rid as string,
        pub: it.pub as string | undefined,
        intent: it.intent as string | undefined,
        camp: it.camp as string | undefined,
        adv: it.adv as string | undefined,
        price_micros: it.price_micros as number | undefined,
        latency_ms: it.latency_ms as number | undefined,
        agent_hash: it.agent_hash as string | undefined,
        at: it.at as number,
      });
    }
  }

  // Global newest-first merge, then cap.
  merged.sort((a, b) => (a.sk < b.sk ? 1 : a.sk > b.sk ? -1 : 0));
  const events = merged.slice(0, limit);
  const cursor = events.length ? events[0].sk : since ?? null;

  return { events, cursor, serverTime: Date.now(), shards: EVENT_SHARDS };
}
