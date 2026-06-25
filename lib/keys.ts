// Every DynamoDB key in the system is built here. One place = no key drift
// between the writer (seed/CRUD), the reader (index), and the sweeper (Lambda).

const pad = (n: number, w: number) => String(n).padStart(w, "0");

export const k = {
  // exchange — control plane
  adv: (adv: string) => `ADV#${adv}`,
  advMetaSK: "META",
  campSK: (camp: string) => `CAMP#${camp}`,
  targetSK: (camp: string, intent: string) => `TARGET#${camp}#${intent}`,

  // GSI1 — the sparse serving index. SK embeds the zero-padded bid so a
  // descending Query returns candidates ALREADY sorted by price.
  intentGSIPK: (intent: string) => `INTENT#${intent}`,
  bidGSISK: (bidMicros: number, camp: string) =>
    `BID#${pad(bidMicros, 12)}#CAMP#${camp}`,

  // leases — keyed under the campaign, region-scoped (no cross-region conflict)
  campPK: (camp: string) => `CAMP#${camp}`,
  leaseSK: (regionTag: string, instance: string, seq: number) =>
    `LEASE#${regionTag}#${instance}#${pad(seq, 6)}`,

  // publishers
  pubPK: (pub: string) => `PUB#${pub}`,
  pubConfigSK: "CONFIG",

  // abuse blocklist (small, global)
  blockPK: "BLOCK",
  blockAgentSK: (agent: string) => `AGENT#${agent}`,
} as const;
