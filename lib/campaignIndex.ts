import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "./ddb";
import { TABLES, INDEX_SWR_MS } from "./config";
import { INTENT_CATEGORIES } from "./intents";
import { k } from "./keys";
import type { ServeDoc } from "./types";

// The in-memory serving index. This is the reason the hot path does zero
// synchronous reads: candidates live here, refreshed from the sparse GSI on a
// background SWR timer. A bid never awaits DynamoDB once the index is warm.

const index = new Map<string, ServeDoc[]>();
let blocklist = new Set<string>();
let lastSync = 0;
let everSynced = false;
let inflight: Promise<void> | null = null;

export function getCandidates(intent: string): ServeDoc[] {
  return index.get(intent) ?? [];
}

export function isBlocked(agent: string): boolean {
  return blocklist.has(agent);
}

export function indexStats() {
  let total = 0;
  for (const list of index.values()) total += list.length;
  return {
    intents: index.size,
    candidates: total,
    blocked: blocklist.size,
    lastSyncMsAgo: everSynced ? Date.now() - lastSync : null,
    everSynced,
  };
}

// Called at the top of every bid. Cold start blocks once (~20ms); after that
// it's a no-op until the SWR window elapses, then refreshes in the background.
export async function ensureFresh(): Promise<void> {
  // Cold start: every concurrent caller awaits the SAME in-flight load, so none
  // of them ever serve against an empty index. Warm: refresh in the background.
  if (!everSynced) {
    await refresh();
    return;
  }
  if (Date.now() - lastSync >= INDEX_SWR_MS) void refresh();
}

function refresh(): Promise<void> {
  if (inflight) return inflight;
  inflight = doRefresh().finally(() => {
    inflight = null;
  });
  return inflight;
}

async function doRefresh(): Promise<void> {
  try {
    const results = await Promise.all(
      INTENT_CATEGORIES.map((c) =>
        ddb.send(
          new QueryCommand({
            TableName: TABLES.exchange,
            IndexName: "GSI1",
            KeyConditionExpression: "GSI1PK = :p",
            ExpressionAttributeValues: { ":p": k.intentGSIPK(c) },
            ScanIndexForward: false, // padded bid in SK ⇒ candidates sorted desc
            Limit: 64,
          })
        )
      )
    );
    for (let i = 0; i < INTENT_CATEGORIES.length; i++) {
      const items = results[i].Items ?? [];
      index.set(
        INTENT_CATEGORIES[i],
        items.map((it) => it.serve as ServeDoc)
      );
    }

    const bl = await ddb.send(
      new QueryCommand({
        TableName: TABLES.exchange,
        KeyConditionExpression: "PK = :b",
        ExpressionAttributeValues: { ":b": k.blockPK },
      })
    );
    blocklist = new Set(
      (bl.Items ?? []).map((i) => (i.SK as string).replace("AGENT#", ""))
    );

    lastSync = Date.now();
    everSynced = true;
  } catch (err) {
    // Fail open: keep serving the last good index. A read outage degrades
    // freshness, never availability.
    console.error("[index] refresh failed:", (err as Error).message);
  }
}
