import { createHmac, timingSafeEqual } from "node:crypto";

// Stateless attribution. The bid response carries an HMAC of the win claim;
// /api/track verifies it and bills the conversion. No server-side lookup, no
// session store — the token IS the proof.
const SECRET = process.env.MERCATO_HMAC_SECRET ?? "dev-secret-change-me";

export interface TrackClaim {
  rid: string;
  camp: string;
  adv: string;
  pub: string;
  intent: string;
  price_micros: number;
}

export function signToken(claim: TrackClaim): string {
  const body = Buffer.from(JSON.stringify(claim)).toString("base64url");
  const sig = createHmac("sha256", SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyToken(token: string): TrackClaim | null {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expect = createHmac("sha256", SECRET).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expect);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString()) as TrackClaim;
  } catch {
    return null;
  }
}
