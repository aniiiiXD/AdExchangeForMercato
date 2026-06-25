import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "./ddb";
import { TABLES } from "./config";
import { k } from "./keys";

// Publisher floor lookup, cached per-instance. The hot path never blocks on
// this: a cold/stale publisher gets the default floor while a refresh runs in
// the background. Config changes rarely; one read per publisher per minute.

const DEFAULT_FLOOR_MICROS = 800; // CPM micros
const TTL_MS = 60_000;

interface Cfg {
  floor: number;
  at: number;
}
const cache = new Map<string, Cfg>();

export function getPublisherFloor(pub: string): number {
  const c = cache.get(pub);
  if (c && Date.now() - c.at < TTL_MS) return c.floor;
  void load(pub);
  return c?.floor ?? DEFAULT_FLOOR_MICROS;
}

async function load(pub: string): Promise<void> {
  try {
    const res = await ddb.send(
      new GetCommand({
        TableName: TABLES.exchange,
        Key: { PK: k.pubPK(pub), SK: k.pubConfigSK },
      })
    );
    const floor =
      (res.Item?.floor_micros?.default as number | undefined) ??
      DEFAULT_FLOOR_MICROS;
    cache.set(pub, { floor, at: Date.now() });
  } catch {
    // keep whatever we had; default applies until a load succeeds
  }
}
