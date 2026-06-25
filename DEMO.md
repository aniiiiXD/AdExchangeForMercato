# mercatoADS — Demo Workflow Guide

A runbook for demoing the exchange live (and a ready-to-read 3-minute video script).

**What it is, in one line:** an ad exchange for AI agents — when an agent needs a
service, we run a real-time second-price auction and hand it the winning
recommendation. Google AdWords, but the customer is an AI, not a human.

> ### ⚡ Fastest path: open **`/demo`**
> A clickable run-of-show where **every button is a pre-filled, working deep link** —
> no typing. Click top to bottom and the whole story presents itself. The rest of this
> doc is the deeper reference behind it.
>
> Deep links it uses (work standalone too):
> - `/admin?run=1&rate=400` — live engine, **already firing** load
> - `/onboarding?name=…&service=…&intents=a,b&bid=12&budget=500` — form **pre-filled**; add `&go=1` to auto-submit + land on the new dashboard
> - `/advertiser?id=a_skyrate` — jump straight to a specific agent's metrics

---

## 0. Preflight (do this ~2 minutes before you present)

```bash
# 1. local database
npm run db:up          # DynamoDB Local on :8456 (docker)

# 2. (first time only) create + seed tables
npm run db:create
npm run db:seed

# 3. dev server
npm run dev            # http://localhost:3000  (auto-falls back to :3001/:3003 if taken)
```

**Check the port** — Next prints it on boot. If 3000 is taken by another app it
picks the next free one:

```bash
lsof -nP -iTCP:3000 -sTCP:LISTEN    # see who holds 3000
# the dev server log line "- Local: http://localhost:XXXX" is the truth
```

> Replace `:3000` below with whatever port the server actually printed.

### ⚠️ THE ONE GOTCHA THAT RUINS DEMOS

**Every dashboard is windowed to the last 60 minutes.** If the exchange has been
idle, every chart reads **zero** — not a bug, just no recent traffic. So always
warm traffic *before* you record:

1. Open **`/admin`**, click **▶ run load** at **400/s**, leave it running in a tab.
2. Let it run ~30–60s.
3. Click **⟳ aggregate now** (rolls raw events → the numbers dashboards read).
4. Now every dashboard shows live, non-zero data.

---

## 1. The story (how to frame it)

The market has **three sides** — follow the money through them, don't tour pages:

| Side | Page | "Their" question |
|---|---|---|
| **Advertiser** (a service that wants to be recommended) | `/onboarding` → `/advertiser` | *Am I winning, at what price, and why?* |
| **Agent / buyer** (the AI doing a task) | `/agent` | *What recommendation do I get?* |
| **Publisher** (the agent app hosting ads) | `/publisher` | *How much do I earn?* |

Plus two operator views: **`/ops`** (browser load demo) and **`/admin`** (the real
DB truth layer).

---

## 2. Live demo workflow (click-by-click)

Have tabs open in this order: `/` → `/onboarding` → `/advertiser` → `/admin`.

### Step 1 — Landing (`/`)
Set the premise: an exchange for the moment an agent picks a service.

### Step 2 — List a service (`/onboarding`)
- Point at the form: **service, intents to win, daily budget**.
- Point at the **live preview** — "this is how the agent literally sees your ad."
- (Submitting warms a little traffic so the new dashboard isn't empty.)

### Step 3 — See it perform (`/advertiser?id=a_skyrate`)
The money shot. Read it as a **3-question decision tree**, don't list numbers:
1. **Am I in the auction?** → status `active` + intent chips (targeting).
2. **Do I win it?** → impressions + **avg CPM vs max bid** (a gap = second-price discount).
3. **Does winning pay?** → CONV RATE / eCPA.

Worked example (Skyrate): *"Wins 73 auctions cheaply ($5.64 on a $6.40 bid), but
converts at 0% — so the problem is the creative, not the bid."*

### Step 4 — The live engine (`/admin`)
- The streaming tape = **real auctions read back out of DynamoDB**, not a mockup.
- **FIRED/sec vs PERSISTED/sec** = the headline. The gap is real backpressure you
  can watch drain. **Linger here — this is your "it's real, not slides" proof.**
- **Write-shard distribution** = 16 shards, even spread, no hot partition.
- **⟳ aggregate now** = raw events → rollups (what a Lambda does in prod).

### Backup pages (use only if you have spare time)
- **`/publisher`** — the other side earns: revenue/minute, fill rate, 3-line integration.
- **`/agent`** — pick a task, watch an agent call the exchange and get an ad back.
- **`/ops`** — browser-driven load board (throughput, p50/p99). Note: client-measured,
  browser-limited — `/admin` is the truthful one.

---

## 3. The 3-minute video script

Timestamped. **[SHOW]** = what's on screen, **Say** = what you say.

**[0:00–0:20] Hook — [SHOW `/`]**
> "AI agents are about to make billions of decisions a day — which flight to book,
> which API to call. **mercatoADS is an ad exchange for that moment.** When an agent
> needs a service, we run a real-time auction and hand it the winning recommendation.
> Think Google AdWords, but the customer is an AI, not a human."

**[0:20–0:40] The problem**
> "Banner ads don't work on agents — agents don't have eyeballs, they have *context*.
> So advertisers here don't buy pixels, they bid to be the answer an agent trusts.
> The question is: who wins that auction, at what price, and why."

**[0:40–1:25] Advertiser side — [SHOW `/onboarding`, then `/advertiser`]**
> "Here's a service listing itself — it picks the agent intents it wants to win, like
> flight search, sets a bid and a budget, and sees a live preview of how the agent
> sees it. That's it.
> *(switch to `/advertiser`)* And here's that agent's live performance. Skyrate won
> **73 auctions**, paying **$5.64** on a **$6.40** max bid — that gap is second-price:
> you win at the runner-up's price, so you never overpay. One glance tells you it's
> winning cheaply but converting at zero — so the fix is the creative, not the bid."

**[1:25–2:00] The live exchange — [SHOW `/admin`]**
> "Now the engine. Every row here is a **real auction, read straight back out of the
> database** — not a mockup. This number is bids fired per second; this one is what
> actually persisted to DynamoDB — and the gap between them is real backpressure you
> can watch drain. Sixteen write-shards, evenly spread, no hot partition."

**[2:00–2:35] Under the hood — [talk over `/admin`]**
> "What makes it fast: the hot path does **zero synchronous database reads.** Candidate
> ads live in an in-memory index refreshed in the background. Budgets use **leases** —
> each instance reserves a chunk once and spends it from memory — so there's no atomic
> write per bid. The auction is a **quality-weighted second-price clear in about a
> third of a millisecond,** and telemetry rides *behind* the response, so logging never
> slows down a bid."

**[2:35–3:00] Close**
> "So: advertisers list a service, agents get the best-matched recommendation in under
> a millisecond, publishers earn on every fill, and every dollar is auditable. **An ad
> network built for an agent-first internet.** Thanks for watching."

### Delivery tips
- **Interpret, don't read.** "73 wins at a discount" beats "impressions: 73."
- **One number per screen.** Land the single most impressive figure, then move on.
- The strongest 10 seconds is **FIRED/sec vs PERSISTED/sec** on `/admin`. Linger.
- Keep `/publisher`, `/agent`, `/ops` as cuttable backup.

---

## 4. Page & API reference

### Pages
| Route | Shows |
|---|---|
| `/` | Landing — the pitch |
| `/onboarding` | List your service (form + live ad preview) |
| `/advertiser` | Advertiser metrics — spend, impressions, CPM, eCPA, CVR, per-campaign cards |
| `/publisher` | Publisher revenue, fill rate, integration snippet |
| `/agent` | Agent-side demo — pick a task, get an ad |
| `/ops` | Browser load board (throughput, latency) — client-measured |
| `/admin` | Live DB console — real event tape, fired-vs-persisted, shards, table counts |

### Key APIs
| Route | Purpose |
|---|---|
| `/api/bid` | The hot path — runs the auction, returns the winning ad |
| `/api/track` | Records a conversion |
| `/api/campaigns` | Create / list campaigns (backs `/onboarding`) |
| `/api/advertiser` · `/api/publisher` | Dashboard data |
| `/api/agent-demo` | Drives the `/agent` demo |
| `/api/admin/aggregate` | Raw events → rollups |
| `/api/admin/db` · `/api/admin/events` | DB counts + live event tape (back `/admin`) |

---

## 5. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Dashboards all show **zero** | No traffic in the 60-min window | Run load on `/admin`, then **⟳ aggregate now** |
| `/advertiser` shows 0 wins but budget moved | Wins aged out of the 60-min window | Re-run load, re-aggregate |
| Page won't load / wrong app appears | Another project grabbed `:3000` | Check the dev-server log for the real port, or free 3000 |
| `/api/admin/*` returns 404 | Server not running, or a different app is on the port | Restart `npm run dev`, confirm the printed port |
| Tape empty on `/admin` even under load | Events fell outside the ~2-hour tail window | They're recent enough under live load; just keep load running |
| Bids all return PASS | In-memory index cold, or campaigns out of budget | First few bids warm the index; check `/api/admin/db` → `index.everSynced` |
