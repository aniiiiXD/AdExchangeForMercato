# mercatoAds — Design Language & Prompt Lineage

Design prompts are versioned artifacts here, same as code. Each generation is derived
from the previous one — keep what carried meaning, replace what went cold.

---

## v1 — "Terminal Brutalism" (retired)

> **Prompt (as used):** Unhinged, sexy landing page for mercatoAds — the real-time ad
> exchange for the AI agent economy. Bloomberg-terminal brutalism: warm black, bone,
> signal orange. Instrument Serif italics crashed against IBM Plex Mono. Film grain,
> live bid tape, auction odometer, JSON payload as design artifact. The page reads
> like you're peeking at machine traffic.

**What worked:** signal orange as the brand nerve; live data as ornament (tape, feed,
odometer); serif-italic emphasis pattern; JSON-as-artifact.
**What went cold:** the all-dark, all-mono surface reads "robotic AI slop adjacent" —
cold, anonymous, low-affect. Nothing says *mercato* (market!). Clarity suffered:
every section had the same texture.

## v2 — "Electric Mercato" (current)

Derivation rule applied: *keep the nerve, flip the ground, name the metaphor.*

> **Prompt (derived):** A vibrant market hall for machines. mercatoAds is an Italian
> street market crossed with a trading floor — warm cream paper ground, ink-black
> type, signal-orange heritage accent joined by cobalt blue, market green and saffron.
> Display set in Fraunces (wonky, optical-size, alive), UI in Bricolage Grotesque,
> IBM Plex Mono ONLY where machines speak (feeds, payloads, keys). Market artifacts as
> UI: awning-stripe bands, auction tickets with perforated edges and punch holes,
> price-tag chips, a thermal-receipt AgentAd with torn edge, rubber stamps reading
> CLEARED. Sections alternate cream and ink-dark "night market" blocks for rhythm.
> Generous air, oversized numerals, drawn underlines. Vibrant, clear, human-made —
> a market you'd want to walk through, selling to customers who are not human.

**Tokens:**

| Token | Value | Role |
|---|---|---|
| paper | `#f7f1e3` | ground |
| ink | `#16130e` | text, night blocks |
| signal | `#ff4d00` | heritage accent — CTAs, emphasis |
| cobalt | `#1f3eff` | structure, links, pipeline |
| market | `#0a8a4a` | wins, CLEARED stamps, money |
| saffron | `#ffb300` | awnings, highlights |
| dim | `#6b6354` | secondary text on paper |

**Type:** Fraunces (display, `opsz` auto, wonk on) · Bricolage Grotesque (UI/body) ·
IBM Plex Mono (machine voice only).

**Components:** awning stripe band · ticket-stub feed (perforation + punch hole +
stamp) · price-tag chip (clip-path, string hole) · receipt card (zigzag tear) ·
rubber stamp (rotated, border, ink bleed) · odometer (mono, tabular) · drawn
underline (SVG squiggle).

**Rules:** mono = machines talking, never headlines · max 2 accents per viewport ·
every section changes texture (stripe / ticket / receipt / board) · numbers oversized
· dark blocks ≤ 2 per page.

---

## v3 — "Liquid Chrome Mercato" (current)

Reference brought by the user: Luma AI's hero — viewport-filling wordmark with
iridescent liquid texture on black, bold white subhead, floating product cards.

Derivation rule applied: *keep the market soul, flip the ground to night, let the
name carry the texture.*

> **Prompt (derived):** The night market, photographed for a film poster. Near-black
> violet ground; the word **mercato** fills the viewport, its letterforms poured full
> of slow-moving liquid chrome — signal orange bleeding into iris violet, cobalt and
> magenta, an oil-slick that never sits still. Bold white Bricolage subhead, one
> glass pill CTA. Two product cards float over the wordmark's baseline like tickets
> dropped on a counter — ADVERTISE (light card, receipt lines) and MONETIZE (dark
> glass, ticket stub) — each with a circular arrow button. Below, the market still
> runs: auction tickets in dark glass, CLEARED stamps in money-green, the thermal
> receipt glowing light against the dark, the amber departures board. Mono stays the
> machine voice. Luxe, cinematic, alive — Bloomberg shot by A24.

**Tokens v3:** void `#06050a` · milk `#f2f0f7` · mist `#a39eb0` · signal `#ff5a1f` ·
iris `#8b3dff` · cobalt `#3b5bff` · magenta `#ff2bd6` · amber `#ffb300` · market
`#28d979`. Type unchanged (Fraunces / Bricolage / Plex Mono) — continuity through
lineage.

**Kept from v2:** ticket feed + punch holes + stamps, thermal receipt, odometer,
departures board, awning idea (now a thin iridescent hairline). **Replaced:** cream
ground, price tags, squiggle — the wordmark itself is now the vibrancy.

---

## v4 seeds (derived prompts, ready for the build phase)

**Advertiser dashboard:**
> The advertiser's market stall, daylight edition. Cream ground, dense but airy data
> tables set in Bricolage with Plex Mono numerals, campaign cards as price tags with
> live spend bars in market green, budget leases visualized as stacked coin rolls,
> a CLEARED-rate dial. Saffron awning header carrying the campaign switcher. No dark
> mode here — this is the morning market, optimistic and legible.

**Publisher console:**
> The night market loading dock. Ink ground (heritage from v1), cobalt wireframe
> tables, revenue odometer in signal orange, integration snippet on a thermal receipt,
> live yield ticker as awning stripe inverted. Mono allowed wider here — publishers
> are engineers — but headlines stay Fraunces italic.

**Live ops / demo board (for the judges' video):**
> A departure board for auctions. Full-bleed ink, a giant flap-display grid of intents
> clearing in real time, win-rate and p99 gauges as analog market scales, regional
> budget slices as three stacked awning stripes (us/eu/ap) breathing with demand.
> Designed to be filmed: every metric animates within 3 seconds of camera-on.

---

*Process note: derive, don't restart. Each prompt names (1) what it inherits,
(2) what it replaces, (3) the one thing a visitor will remember.*
