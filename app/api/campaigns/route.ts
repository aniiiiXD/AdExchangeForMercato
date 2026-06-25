import { NextResponse } from "next/server";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "@/lib/ddb";
import { TABLES } from "@/lib/config";
import { k } from "@/lib/keys";
import type { AgentAd, FreqCap } from "@/lib/types";

export const dynamic = "force-dynamic";

const M = 1_000_000;
const DEFAULT_CAP: FreqCap = { per_agent: 3, window_s: 3600 };
const pad = (n: number) => String(n).padStart(12, "0");
const slug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24) || "x";
const rid = () => Math.random().toString(36).slice(2, 6);

// Onboarding: create a real advertiser + campaign + the sparse-GSI targeting
// items, so a freshly-listed service immediately competes in live auctions.
export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const name = String(b.name ?? "").trim();
  const service = String(b.service ?? "").trim();
  const intents = Array.isArray(b.intents) ? (b.intents as string[]).slice(0, 6) : [];
  const bidCpm = Math.round(Number(b.bidCpm) * M); // dollars → micros
  const budget = Math.round(Number(b.budget) * M);

  if (!name || !service || intents.length === 0 || !(bidCpm > 0) || !(budget > 0)) {
    return NextResponse.json(
      { error: "need name, service, ≥1 intent, bid > 0, budget > 0" },
      { status: 400 }
    );
  }

  const adv = `a_${slug(name)}_${rid()}`;
  const camp = `c_${slug(service)}_${rid()}`;
  const quality = 0.85; // new advertisers start at baseline quality

  const ad: AgentAd = {
    service,
    capability: String(b.capability ?? "").trim() || "—",
    endpoint: String(b.endpoint ?? "").trim() || `https://${service}`,
    cta_for_agent: String(b.cta ?? "").trim() || "—",
    proof: String(b.proof ?? "").trim() || "new on mercatoAds",
    pricing: String(b.pricing ?? "").trim() || "—",
  };

  await ddb.send(
    new PutCommand({
      TableName: TABLES.exchange,
      Item: { PK: k.adv(adv), SK: k.advMetaSK, name, status: "active", wallet_micros: 1000 * M },
    })
  );

  await ddb.send(
    new PutCommand({
      TableName: TABLES.exchange,
      Item: {
        PK: k.adv(adv),
        SK: k.campSK(camp),
        status: "active",
        bid_cpm_micros: bidCpm,
        quality,
        escrow_micros: budget,
        available_micros: budget,
        reserved_micros: 0,
        spent_micros: 0,
        intents,
        agentad: ad,
      },
    })
  );

  for (const intent of intents) {
    await ddb.send(
      new PutCommand({
        TableName: TABLES.exchange,
        Item: {
          PK: k.adv(adv),
          SK: k.targetSK(camp, intent),
          GSI1PK: k.intentGSIPK(intent),
          GSI1SK: `BID#${pad(bidCpm)}#CAMP#${camp}`,
          serve: { camp, adv, bid_micros: bidCpm, quality, freq_cap: DEFAULT_CAP, agentad: ad },
        },
      })
    );
  }

  return NextResponse.json({ advId: adv, campId: camp, name });
}
