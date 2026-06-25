import { NextResponse } from "next/server";
import { aggregateOnce } from "@/lib/aggregate";

export const dynamic = "force-dynamic";

// Demo convenience: trigger an aggregation pass from the dashboard's refresh
// button. In production this is a Vercel Cron or the Streams→Lambda consumer.
export async function POST() {
  const result = await aggregateOnce();
  return NextResponse.json(result);
}
