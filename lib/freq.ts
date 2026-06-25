// Soft, in-process frequency cap — the 0ms hot-path check. Best-effort by
// design; hard financial enforcement happens off-path in the enforcer consumer
// (see BACKEND.md §4.3). This just keeps the same ad out of one agent's face.

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const MAX_KEYS = 100_000; // memory guard; cleared wholesale if exceeded

function bucket(key: string, windowS: number): Bucket {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.resetAt < now) {
    if (buckets.size > MAX_KEYS) buckets.clear();
    b = { count: 0, resetAt: now + windowS * 1000 };
    buckets.set(key, b);
  }
  return b;
}

export function isFreqCapped(
  camp: string,
  agent: string,
  cap: number,
  windowS: number
): boolean {
  return bucket(`${camp}#${agent}`, windowS).count >= cap;
}

export function recordImpression(camp: string, agent: string, windowS: number) {
  bucket(`${camp}#${agent}`, windowS).count++;
}
