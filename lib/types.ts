// Shared shapes — the single source of truth used by the auction engine,
// dashboards, SDK, stream consumers, and the load generator.

export type IntentCategory = string; // e.g. "travel.flight_search"

export interface AgentAd {
  service: string;
  capability: string;
  endpoint: string;
  cta_for_agent: string;
  proof: string;
  pricing: string;
}

export interface FreqCap {
  per_agent: number;
  window_s: number;
}

// Denormalized serving doc — lives on targeting items, projected via GSI1,
// held in every instance's in-memory index.
export interface ServeDoc {
  camp: string;
  adv: string;
  bid_micros: number;
  quality: number; // 0..1, updated by the enforcer from realized CVR
  freq_cap: FreqCap;
  agentad: AgentAd;
}

export interface BidRequest {
  rid: string; // request id (idempotency + attribution key)
  pub: string;
  intent: IntentCategory;
  context_hint?: string; // optional free-text from the SDK
  agent_hash: string; // anonymized agent/session identity
}

export interface BidResponse {
  agentad: AgentAd;
  price_micros: number;
  track: string; // HMAC token for /api/track
}

export type ExchangeEventType = "WIN" | "PASS" | "CONV" | "REFILL" | "SETTLE";

export interface ExchangeEvent {
  type: ExchangeEventType;
  rid: string;
  pub: string;
  intent: IntentCategory;
  camp?: string;
  adv?: string;
  price_micros?: number;
  latency_ms?: number;
  agent_hash?: string;
}
