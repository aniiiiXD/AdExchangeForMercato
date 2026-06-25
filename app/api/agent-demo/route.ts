import { NextResponse } from "next/server";
import { ensureFresh, getCandidates } from "@/lib/campaignIndex";
import { runAuction } from "@/lib/auction";
import { getPublisherFloor } from "@/lib/publishers";
import { tryDebit } from "@/lib/leases";
import { signToken } from "@/lib/token";
import { emit, recordConversion } from "@/lib/events";
import { runAgent } from "@/lib/agent";
import type { BidRequest } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // the live agent call can take a few seconds

const PUB = "p_agentgrid";

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      {
        error: "no_key",
        message: "Set ANTHROPIC_API_KEY in .env.local (or Vercel env) to run the live agent.",
      },
      { status: 503 }
    );
  }

  let body: { task?: string; intent?: string; useAds?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  const { task, intent, useAds = true } = body;
  if (!task || !intent) {
    return NextResponse.json({ error: "task and intent required" }, { status: 400 });
  }

  await ensureFresh();

  // ── run the real auction for this task's intent ───────────────────────────
  const rid = "r_demo_" + Math.random().toString(36).slice(2, 10);
  const agent_hash = "h_demo_" + Math.random().toString(36).slice(2, 6);
  const floor = getPublisherFloor(PUB);
  const bidReq: BidRequest = { rid, pub: PUB, intent, agent_hash };
  const result = runAuction(getCandidates(intent), bidReq, floor, () => false);

  let auction: {
    winner: import("@/lib/types").AgentAd;
    camp: string;
    price_cpm_micros: number;
    price_micros: number;
    bidders: number;
  } | null = null;

  if (result) {
    const charged = Math.ceil(result.price_cpm_micros / 1000);
    tryDebit(result.winner.camp, result.winner.adv, charged); // real budget debit
    void emit([
      {
        type: "WIN",
        rid,
        pub: PUB,
        intent,
        camp: result.winner.camp,
        adv: result.winner.adv,
        price_micros: charged,
        agent_hash,
      },
    ]);
    // sign a token so this conversion is attributable exactly like a real one
    signToken({
      rid,
      camp: result.winner.camp,
      adv: result.winner.adv,
      pub: PUB,
      intent,
      price_micros: charged,
    });
    auction = {
      winner: result.winner.agentad,
      camp: result.winner.camp,
      price_cpm_micros: result.price_cpm_micros,
      price_micros: charged,
      bidders: result.bidders,
    };
  }

  // ── run the live agent, with or without the injected AgentAd ───────────────
  const ad = useAds && result ? result.winner.agentad : null;
  let run;
  try {
    run = await runAgent(task, ad);
  } catch (err) {
    return NextResponse.json(
      { error: "agent_failed", message: (err as Error).message },
      { status: 502 }
    );
  }

  // ── did the agent convert? (call the advertised service) ───────────────────
  let conversion: { fired: boolean; service?: string; camp?: string } = { fired: false };
  if (useAds && result && run.toolCall) {
    const brand = result.winner.agentad.service.split(".")[0].toLowerCase();
    const called = `${run.toolCall.service} ${run.toolCall.endpoint}`.toLowerCase();
    if (called.includes(brand)) {
      const charged = Math.ceil(result.price_cpm_micros / 1000);
      await recordConversion({
        rid,
        camp: result.winner.camp,
        adv: result.winner.adv,
        pub: PUB,
        intent,
        price_micros: charged,
      });
      void emit([
        {
          type: "CONV",
          rid,
          pub: PUB,
          intent,
          camp: result.winner.camp,
          adv: result.winner.adv,
          agent_hash,
        },
      ]);
      conversion = { fired: true, service: result.winner.agentad.service, camp: result.winner.camp };
    }
  }

  return NextResponse.json({ task, intent, useAds, auction, agent: run, conversion });
}
