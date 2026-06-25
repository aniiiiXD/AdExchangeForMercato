import { NextResponse } from "next/server";
import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "@/lib/ddb";
import { TABLES } from "@/lib/config";
import { k } from "@/lib/keys";
import { bucketMinute } from "@/lib/aggregate";
import type { AgentAd } from "@/lib/types";

export const dynamic = "force-dynamic";

// Dashboard data API. Two read patterns, both key lookups, zero scans:
//   1. one Query on `exchange` PK=ADV#id → advertiser meta + all campaigns
//   2. one Query per campaign on `rollups` PK=CAMP#id, SK >= MIN#<since>
// Merged into KPIs + a per-minute series + per-campaign analytics.

const WINDOW_MIN = 60;

type Item = Record<string, unknown>;
const sum = (rows: Item[], f: string) =>
  rows.reduce((a, r) => a + ((r[f] as number) ?? 0), 0);

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "a_skyrate";

  const q = await ddb.send(
    new QueryCommand({
      TableName: TABLES.exchange,
      KeyConditionExpression: "PK = :p",
      ExpressionAttributeValues: { ":p": k.adv(id) },
    })
  );
  const items = (q.Items as Item[]) ?? [];
  const meta = items.find((i) => i.SK === "META");
  const campItems = items.filter((i) => (i.SK as string).startsWith("CAMP#"));

  const since = `MIN#${bucketMinute(Date.now() - WINDOW_MIN * 60_000)}`;

  const campaigns = await Promise.all(
    campItems.map(async (c) => {
      const camp = (c.SK as string).replace("CAMP#", "");
      const rr = await ddb.send(
        new QueryCommand({
          TableName: TABLES.rollups,
          KeyConditionExpression: "PK = :p AND SK >= :s",
          ExpressionAttributeValues: { ":p": `CAMP#${camp}`, ":s": since },
        })
      );
      const rows = (rr.Items as Item[]) ?? [];
      const wins = sum(rows, "wins");
      const convs = sum(rows, "convs");
      const spend = sum(rows, "spend_micros");
      return {
        id: camp,
        status: c.status as string,
        bid_cpm_micros: c.bid_cpm_micros as number,
        quality: c.quality as number,
        escrow_micros: c.escrow_micros as number,
        available_micros: c.available_micros as number,
        reserved_micros: (c.reserved_micros as number) ?? 0,
        intents: (c.intents as string[]) ?? [],
        agentad: c.agentad as AgentAd,
        wins,
        convs,
        spend_micros: spend,
        ecpm_micros: wins > 0 ? Math.round((spend / wins) * 1000) : 0,
        cvr: wins > 0 ? convs / wins : 0,
        rows: rows
          .map((r) => ({
            minute: (r.SK as string).replace("MIN#", ""),
            spend_micros: (r.spend_micros as number) ?? 0,
            wins: (r.wins as number) ?? 0,
            convs: (r.convs as number) ?? 0,
          }))
          .sort((a, b) => a.minute.localeCompare(b.minute)),
      };
    })
  );

  // advertiser-wide per-minute series (merge all campaigns)
  const byMinute = new Map<string, { spend_micros: number; wins: number; convs: number }>();
  for (const c of campaigns) {
    for (const r of c.rows) {
      const m = byMinute.get(r.minute) ?? { spend_micros: 0, wins: 0, convs: 0 };
      m.spend_micros += r.spend_micros;
      m.wins += r.wins;
      m.convs += r.convs;
      byMinute.set(r.minute, m);
    }
  }
  const series = [...byMinute.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([minute, v]) => ({ minute, ...v }));

  const totalSpend = campaigns.reduce((a, c) => a + c.spend_micros, 0);
  const totalWins = campaigns.reduce((a, c) => a + c.wins, 0);
  const totalConvs = campaigns.reduce((a, c) => a + c.convs, 0);
  const totalBudget = campaigns.reduce((a, c) => a + c.escrow_micros, 0);

  return NextResponse.json({
    advertiser: {
      id,
      name: (meta?.name as string) ?? id,
      wallet_micros: (meta?.wallet_micros as number) ?? 0,
    },
    totals: {
      spend_micros: totalSpend,
      budget_micros: totalBudget,
      impressions: totalWins,
      conversions: totalConvs,
      avg_cpm_micros: totalWins > 0 ? Math.round((totalSpend / totalWins) * 1000) : 0,
      ecpa_micros: totalConvs > 0 ? Math.round(totalSpend / totalConvs) : 0,
      cvr: totalWins > 0 ? totalConvs / totalWins : 0,
      campaigns: campaigns.length,
      window_min: WINDOW_MIN,
    },
    series,
    campaigns: campaigns.sort((a, b) => b.spend_micros - a.spend_micros),
  });
}
