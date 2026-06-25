import { ScanCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "./ddb";
import { TABLES } from "./config";

// Event → rollup aggregation. This is the SAME logic the production
// DynamoDB-Streams → Lambda consumer runs; locally it's driven by a scan
// (scripts/aggregate.mts) because DynamoDB Local doesn't fire Lambda triggers.
// Dashboards read rollups only — never raw events.
//
// Three rollup shapes, all in the `rollups` table:
//   CAMP#<camp>    SK MIN#<minute>   — advertiser time series
//   PUB#<pub>      SK MIN#<minute>   — publisher time series (incl. passes)
//   PUBINT#<pub>   SK INT#<intent>   — publisher's per-intent breakdown (windowed)

export interface RollupRow {
  pk: string; // CAMP#x | PUB#x
  minute: string; // yyyymmddhhmm
  wins: number;
  passes: number;
  convs: number;
  spend_micros: number;
  camp?: string;
  adv?: string;
  pub?: string;
}

export interface PubIntentRow {
  pub: string;
  intent: string;
  wins: number;
  convs: number;
  spend_micros: number;
}

export function bucketMinute(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16).replace(/[-T:]/g, "");
}

type Item = Record<string, unknown>;

function ensure(
  m: Map<string, RollupRow>,
  pk: string,
  minute: string,
  seed: Partial<RollupRow>
): RollupRow {
  const key = `${pk}#${minute}`;
  let r = m.get(key);
  if (!r) {
    r = { pk, minute, wins: 0, passes: 0, convs: 0, spend_micros: 0, ...seed };
    m.set(key, r);
  }
  return r;
}

// Per-minute rollups for both campaigns and publishers, in one pass.
export function rollup(events: Item[]): Map<string, RollupRow> {
  const out = new Map<string, RollupRow>();
  for (const e of events) {
    const at = e.at as number | undefined;
    if (!at) continue;
    const minute = bucketMinute(at);
    const type = e.type as string;
    const price = (e.price_micros as number) ?? 0;

    const camp = e.camp as string | undefined;
    if (camp) {
      const r = ensure(out, `CAMP#${camp}`, minute, { camp, adv: e.adv as string });
      if (type === "WIN") {
        r.wins++;
        r.spend_micros += price;
      } else if (type === "CONV") r.convs++;
    }

    const pub = e.pub as string | undefined;
    if (pub) {
      const r = ensure(out, `PUB#${pub}`, minute, { pub });
      if (type === "WIN") {
        r.wins++;
        r.spend_micros += price;
      } else if (type === "PASS") r.passes++;
      else if (type === "CONV") r.convs++;
    }
  }
  return out;
}

// Windowed per-(publisher, intent) totals — powers the publisher's intent mix.
export function rollupPubIntents(events: Item[]): Map<string, PubIntentRow> {
  const out = new Map<string, PubIntentRow>();
  for (const e of events) {
    const pub = e.pub as string | undefined;
    const intent = e.intent as string | undefined;
    if (!pub || !intent) continue;
    const key = `${pub}#${intent}`;
    let r = out.get(key);
    if (!r) {
      r = { pub, intent, wins: 0, convs: 0, spend_micros: 0 };
      out.set(key, r);
    }
    if (e.type === "WIN") {
      r.wins++;
      r.spend_micros += (e.price_micros as number) ?? 0;
    } else if (e.type === "CONV") r.convs++;
  }
  return out;
}

export async function scanAllEvents(): Promise<Item[]> {
  const out: Item[] = [];
  let ExclusiveStartKey: Record<string, unknown> | undefined;
  do {
    const r = await ddb.send(
      new ScanCommand({ TableName: TABLES.events, ExclusiveStartKey })
    );
    out.push(...((r.Items as Item[]) ?? []));
    ExclusiveStartKey = r.LastEvaluatedKey as Record<string, unknown> | undefined;
  } while (ExclusiveStartKey);
  return out;
}

const ttl90 = () => Math.floor(Date.now() / 1000) + 90 * 24 * 3600;

async function writeRollups(rows: Iterable<RollupRow>): Promise<number> {
  let n = 0;
  const ttl = ttl90();
  for (const r of rows) {
    await ddb.send(
      new PutCommand({
        TableName: TABLES.rollups,
        Item: {
          PK: r.pk,
          SK: `MIN#${r.minute}`,
          wins: r.wins,
          passes: r.passes,
          convs: r.convs,
          spend_micros: r.spend_micros,
          camp: r.camp,
          adv: r.adv,
          pub: r.pub,
          ttl,
        },
      })
    );
    n++;
  }
  return n;
}

async function writePubIntents(rows: Iterable<PubIntentRow>): Promise<number> {
  let n = 0;
  const ttl = ttl90();
  for (const r of rows) {
    await ddb.send(
      new PutCommand({
        TableName: TABLES.rollups,
        Item: {
          PK: `PUBINT#${r.pub}`,
          SK: `INT#${r.intent}`,
          pub: r.pub,
          intent: r.intent,
          wins: r.wins,
          convs: r.convs,
          spend_micros: r.spend_micros,
          ttl,
        },
      })
    );
    n++;
  }
  return n;
}

export async function aggregateOnce(): Promise<{
  events: number;
  rollups: number;
  pubIntents: number;
}> {
  const events = await scanAllEvents();
  const rollups = await writeRollups(rollup(events).values());
  const pubIntents = await writePubIntents(rollupPubIntents(events).values());
  return { events: events.length, rollups, pubIntents };
}
