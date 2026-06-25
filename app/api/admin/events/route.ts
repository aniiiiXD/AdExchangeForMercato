import { NextResponse } from "next/server";
import { tailEvents } from "@/lib/eventTail";

export const dynamic = "force-dynamic";

// Live DB transaction tape. The admin console polls this with the cursor it got
// back last time, so each call returns only events that have LANDED in the
// events table since — a true read-back of what persisted, not what was fired.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const since = url.searchParams.get("since") || undefined;
  const limit = Number(url.searchParams.get("limit") || 200);
  try {
    const result = await tailEvents({ since, limit });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message, events: [], cursor: since ?? null },
      { status: 500 }
    );
  }
}
