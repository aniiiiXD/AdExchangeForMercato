import { NextResponse } from "next/server";
import { ScanCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "@/lib/ddb";
import { TABLES, DDB_ENDPOINT, REGION, REGION_TAG, EVENT_SHARDS } from "@/lib/config";
import { indexStats } from "@/lib/campaignIndex";
import { leaseStats, instanceId } from "@/lib/leases";

export const dynamic = "force-dynamic";

// A true COUNT scan — pages through LastEvaluatedKey so the number is exact, not
// the single-page partial DynamoDB returns by default. Fine on Local / demo
// volumes; in prod you'd read DescribeTable's ItemCount estimate instead.
async function countTable(table: string): Promise<number | null> {
  try {
    let count = 0;
    let ExclusiveStartKey: Record<string, unknown> | undefined;
    do {
      const r = await ddb.send(
        new ScanCommand({ TableName: table, Select: "COUNT", ExclusiveStartKey })
      );
      count += r.Count ?? 0;
      ExclusiveStartKey = r.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (ExclusiveStartKey);
    return count;
  } catch {
    return null; // table missing / not created yet
  }
}

export async function GET() {
  const [exchange, events, rollups] = await Promise.all([
    countTable(TABLES.exchange),
    countTable(TABLES.events),
    countTable(TABLES.rollups),
  ]);

  return NextResponse.json({
    connection: {
      endpoint: DDB_ENDPOINT ?? "aws (live)",
      region: REGION,
      regionTag: REGION_TAG,
      shards: EVENT_SHARDS,
      instance: instanceId(),
    },
    tables: [
      { name: TABLES.exchange, label: "exchange · control plane", count: exchange },
      { name: TABLES.events, label: "events · data plane (WIN/PASS/CONV)", count: events },
      { name: TABLES.rollups, label: "rollups · aggregated time series", count: rollups },
    ],
    index: indexStats(),
    leases: leaseStats(),
    serverTime: Date.now(),
  });
}
