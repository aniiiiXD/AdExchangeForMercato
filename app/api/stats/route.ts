import { NextResponse } from "next/server";
import { indexStats } from "@/lib/campaignIndex";
import { leaseStats, instanceId } from "@/lib/leases";

export const dynamic = "force-dynamic";

// Live introspection for the ops board / debugging. Reads only in-memory state,
// so it's a window into one warm instance — no DB hit.
export async function GET() {
  return NextResponse.json({
    instance: instanceId(),
    index: indexStats(),
    leases: leaseStats(),
  });
}
