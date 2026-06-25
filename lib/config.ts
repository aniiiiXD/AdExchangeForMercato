// Central runtime config. Every knob the exchange has lives here, env-driven.

export const REGION = process.env.MERCATO_REGION ?? "us-east-1";

// compact region tag used inside event PKs and lease SKs
const REGION_TAGS: Record<string, string> = {
  "us-east-1": "use1",
  "eu-central-1": "euc1",
  "ap-northeast-1": "apne1",
};
export const REGION_TAG =
  REGION_TAGS[REGION] ?? REGION.replace(/[^a-z0-9]/g, "").slice(0, 5);

// Set DDB_ENDPOINT for DynamoDB Local / testing. Unset in production —
// the SDK then resolves the real regional endpoint.
export const DDB_ENDPOINT = process.env.DDB_ENDPOINT || undefined;

export const TABLES = {
  exchange: process.env.MERCATO_TABLE_EXCHANGE ?? "exchange",
  events: process.env.MERCATO_TABLE_EVENTS ?? "events",
  rollups: process.env.MERCATO_TABLE_ROLLUPS ?? "rollups",
} as const;

// events-table write sharding: 16 in dev, 2048 documented at 1M wps
export const EVENT_SHARDS = Number(process.env.MERCATO_EVENT_SHARDS ?? 16);

// budget lease size in micros ($0.50) — the per-instance overspend bound
export const LEASE_MICROS = Number(process.env.MERCATO_LEASE_MICROS ?? 500_000);

// lease TTL in seconds — dead-instance reclaim horizon
export const LEASE_TTL_S = Number(process.env.MERCATO_LEASE_TTL_S ?? 10);

// campaign index staleness window
export const INDEX_SWR_MS = Number(process.env.MERCATO_INDEX_SWR_MS ?? 3_000);

// event retention
export const EVENT_TTL_S = 30 * 24 * 3600;
