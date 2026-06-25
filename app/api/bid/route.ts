import { NextResponse, after } from "next/server";
import { ensureFresh, getCandidates, isBlocked } from "@/lib/campaignIndex";
import { runAuction } from "@/lib/auction";
import { tryDebit } from "@/lib/leases";
import { isFreqCapped, recordImpression } from "@/lib/freq";
import { getPublisherFloor } from "@/lib/publishers";
import { emit } from "@/lib/events";
import { signToken } from "@/lib/token";
import type { BidRequest, ExchangeEvent } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 10;
export const preferredRegion = "iad1"; // pin to the DynamoDB replica's region

export async function POST(req: Request) {
  const t0 = performance.now();

  let body: BidRequest;
  try {
    body = (await req.json()) as BidRequest;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  if (!body?.rid || !body?.pub || !body?.intent || !body?.agent_hash) {
    return NextResponse.json(
      { error: "missing rid | pub | intent | agent_hash" },
      { status: 400 }
    );
  }

  await ensureFresh(); // ~always a no-op once warm

  if (isBlocked(body.agent_hash)) return pass(body, t0, "blocked");

  const floor = getPublisherFloor(body.pub);
  const candidates = getCandidates(body.intent);
  const result = runAuction(candidates, body, floor, (doc) =>
    isFreqCapped(doc.camp, body.agent_hash, doc.freq_cap.per_agent, doc.freq_cap.window_s)
  );
  if (!result) return pass(body, t0, candidates.length ? "no_clear" : "no_fill");

  // CPM → per-impression charge. Lease debit is local, 0ms.
  const charged = Math.ceil(result.price_cpm_micros / 1000);
  if (!tryDebit(result.winner.camp, result.winner.adv, charged)) {
    return pass(body, t0, "budget");
  }

  recordImpression(result.winner.camp, body.agent_hash, result.winner.freq_cap.window_s);

  const latency_ms = Math.round((performance.now() - t0) * 100) / 100;
  const track = signToken({
    rid: body.rid,
    camp: result.winner.camp,
    adv: result.winner.adv,
    pub: body.pub,
    intent: body.intent,
    price_micros: charged,
  });

  const res = NextResponse.json({
    agentad: result.winner.agentad,
    price_micros: charged,
    price_cpm_micros: result.price_cpm_micros,
    bidders: result.bidders,
    latency_ms,
    track,
  });

  // Everything below is invisible to the agent — it rides behind the response.
  after(() =>
    emit([
      {
        type: "WIN",
        rid: body.rid,
        pub: body.pub,
        intent: body.intent,
        camp: result.winner.camp,
        adv: result.winner.adv,
        price_micros: charged,
        latency_ms,
        agent_hash: body.agent_hash,
      },
    ])
  );

  return res;
}

function pass(body: BidRequest, t0: number, reason: string) {
  const latency_ms = Math.round((performance.now() - t0) * 100) / 100;
  const ev: ExchangeEvent = {
    type: "PASS",
    rid: body.rid,
    pub: body.pub,
    intent: body.intent,
    latency_ms,
    agent_hash: body.agent_hash,
  };
  after(() => emit([ev]));
  // 200, not 204 — a "no ad" is a valid, billable-as-PASS outcome the SDK reads.
  return NextResponse.json({ agentad: null, reason, latency_ms });
}
