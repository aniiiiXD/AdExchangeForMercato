import { NextResponse } from "next/server";
import { verifyToken } from "@/lib/token";
import { recordConversion } from "@/lib/events";

export const dynamic = "force-dynamic";

// Conversion postback. The publisher SDK calls this when the agent acts on the
// served AgentAd, passing back the opaque `track` token from the bid response.
// We verify the HMAC and record the conversion idempotently — no lookup, no
// session, exactly-once billing.
export async function POST(req: Request) {
  let token: string | undefined;
  try {
    ({ token } = (await req.json()) as { token?: string });
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const claim = token ? verifyToken(token) : null;
  if (!claim) {
    return NextResponse.json({ error: "invalid or forged token" }, { status: 401 });
  }

  const first = await recordConversion(claim);
  return NextResponse.json({
    recorded: first,
    deduped: !first,
    camp: claim.camp,
    rid: claim.rid,
  });
}
