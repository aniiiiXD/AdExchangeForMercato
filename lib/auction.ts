import type { ServeDoc, BidRequest } from "./types";

// Pure auction logic — no I/O, no clock, ~0.3ms. Quality-weighted generalized
// second price (the GSP that real exchanges run) with the publisher floor as a
// reserve. All money in micros of USD CPM.

const TICK = 1; // 1 micro — the minimum increment a winner pays above the runner-up

export interface AuctionResult {
  winner: ServeDoc;
  price_cpm_micros: number; // what the winner pays (CPM), already reserve-clamped
  bidders: number; // how many eligible candidates competed
}

// Intent is already matched by the index, so relevance starts at 1. A context
// hint that names the bidder's service nudges it up — cheap, deterministic.
export function relevance(doc: ServeDoc, bid: BidRequest): number {
  if (!bid.context_hint) return 1;
  const brand = doc.agentad.service.split(".")[0].toLowerCase();
  return bid.context_hint.toLowerCase().includes(brand) ? 1.15 : 1;
}

export function runAuction(
  candidates: ServeDoc[],
  bid: BidRequest,
  floorCpmMicros: number,
  isCapped: (doc: ServeDoc) => boolean
): AuctionResult | null {
  let best: { doc: ServeDoc; score: number } | null = null;
  let secondScore = 0;
  let bidders = 0;

  for (const doc of candidates) {
    if (isCapped(doc)) continue;
    const score = doc.bid_micros * doc.quality * relevance(doc, bid);
    bidders++;
    if (!best || score > best.score) {
      if (best) secondScore = best.score;
      best = { doc, score };
    } else if (score > secondScore) {
      secondScore = score;
    }
  }

  if (!best) return null;

  // Reserve: the winner's raw bid must clear the publisher floor.
  if (best.doc.bid_micros < floorCpmMicros) return null;

  // GSP: winner pays the minimum CPM that would have kept its position,
  // i.e. the runner-up's score expressed back in the winner's bid space.
  const denom = best.doc.quality * relevance(best.doc, bid);
  const secondPrice = secondScore > 0 ? Math.ceil(secondScore / denom) + TICK : 0;
  const price = Math.min(
    best.doc.bid_micros,
    Math.max(secondPrice, floorCpmMicros) // never below the reserve
  );

  return { winner: best.doc, price_cpm_micros: price, bidders };
}
