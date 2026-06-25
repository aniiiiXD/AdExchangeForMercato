import { NextResponse } from "next/server";
import { QueryCommand, GetCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "@/lib/ddb";
import { TABLES } from "@/lib/config";
import { k } from "@/lib/keys";
import { bucketMinute } from "@/lib/aggregate";

export const dynamic = "force-dynamic";

// Publisher console data. Reads:
//   1. GetItem PUB#id/CONFIG               → name, floor, rev_share
//   2. Query rollups PK=PUB#id SK>=MIN#…   → revenue/fill time series
//   3. Query rollups PK=PUBINT#id          → per-intent revenue mix
// All key lookups, zero scans. Revenue = gross spend × rev_share.

const WINDOW_MIN = 60;
type Item = Record<string, unknown>;
const n = (v: unknown) => (v as number) ?? 0;

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "p_lobbycast";

  const cfg = await ddb.send(
    new GetCommand({
      TableName: TABLES.exchange,
      Key: { PK: k.pubPK(id), SK: k.pubConfigSK },
    })
  );
  const revShare = (cfg.Item?.rev_share as number) ?? 0.7;
  const floor = ((cfg.Item?.floor_micros as Item)?.default as number) ?? 0;

  const since = `MIN#${bucketMinute(Date.now() - WINDOW_MIN * 60_000)}`;
  const mins = await ddb.send(
    new QueryCommand({
      TableName: TABLES.rollups,
      KeyConditionExpression: "PK = :p AND SK >= :s",
      ExpressionAttributeValues: { ":p": `PUB#${id}`, ":s": since },
    })
  );
  const minRows = ((mins.Items as Item[]) ?? []).sort((a, b) =>
    (a.SK as string).localeCompare(b.SK as string)
  );

  const wins = minRows.reduce((a, r) => a + n(r.wins), 0);
  const passes = minRows.reduce((a, r) => a + n(r.passes), 0);
  const convs = minRows.reduce((a, r) => a + n(r.convs), 0);
  const grossSpend = minRows.reduce((a, r) => a + n(r.spend_micros), 0);
  const revenue = Math.round(grossSpend * revShare);

  const series = minRows.map((r) => ({
    minute: (r.SK as string).replace("MIN#", ""),
    revenue_micros: Math.round(n(r.spend_micros) * revShare),
    wins: n(r.wins),
  }));

  const intentsQ = await ddb.send(
    new QueryCommand({
      TableName: TABLES.rollups,
      KeyConditionExpression: "PK = :p",
      ExpressionAttributeValues: { ":p": `PUBINT#${id}` },
    })
  );
  const intents = ((intentsQ.Items as Item[]) ?? [])
    .map((r) => ({
      intent: r.intent as string,
      wins: n(r.wins),
      convs: n(r.convs),
      revenue_micros: Math.round(n(r.spend_micros) * revShare),
    }))
    .sort((a, b) => b.revenue_micros - a.revenue_micros);

  return NextResponse.json({
    publisher: { id, name: (cfg.Item?.name as string) ?? id, floor_micros: floor, rev_share: revShare },
    totals: {
      revenue_micros: revenue,
      gross_spend_micros: grossSpend,
      impressions: wins,
      requests: wins + passes,
      fill_rate: wins + passes > 0 ? wins / (wins + passes) : 0,
      conversions: convs,
      avg_cpm_micros: wins > 0 ? Math.round((grossSpend / wins) * 1000) : 0,
      ecpm_micros: wins > 0 ? Math.round((revenue / wins) * 1000) : 0,
      window_min: WINDOW_MIN,
    },
    series,
    intents,
  });
}
