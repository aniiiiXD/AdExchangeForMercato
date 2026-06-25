"use client";

import { useEffect, useMemo, useState } from "react";
import { INTENT_CATEGORIES } from "@/lib/intents";

// Payload shape shared by manual submit and deep-link autostart.
interface Listing {
  name: string; service: string; capability: string; endpoint: string;
  cta: string; proof: string; pricing: string; intents: string[];
  bidCpm: number; budget: number;
}

const PUBS = ["p_lobbycast", "p_reelpick", "p_streamdex", "p_toolbazaar", "p_agentgrid"];
const rid = () => `r_on_${Math.random().toString(36).slice(2, 10)}`;
const agentH = () => `h_${Math.floor(Math.random() * 400).toString(36)}`;

function Field({
  label, value, onChange, placeholder, hint, mono, required,
}: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; hint?: string; mono?: boolean; required?: boolean }) {
  return (
    <label className="block">
      <span className="font-mono text-[10px] tracking-[0.2em] text-faint">
        {label}
        {required && <span className="text-signal"> *</span>}
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`mt-1.5 w-full rounded-lg border border-line bg-void px-3 py-2.5 text-[13px] text-milk outline-none transition-colors focus:border-signal/60 ${mono ? "font-mono" : ""}`}
      />
      {hint && <span className="mt-1 block font-mono text-[9px] text-faint">{hint}</span>}
    </label>
  );
}

// One-click example so a first-timer can see a complete, working listing — and
// hit "Go live" immediately — instead of staring at nine empty fields.
const EXAMPLE = {
  name: "Skyrate Inc.",
  service: "skyrate.io",
  capability: "flight pricing · 900 airlines · live seat maps",
  endpoint: "https://api.skyrate.io/v2/search",
  cta: "GET /search?from={iata}&to={iata}",
  proof: "99.97% uptime · 4.8M calls/day",
  pricing: "$0.0008/call · x402-ready",
  intents: ["travel.flight_search", "travel.hotel_search"],
  bidCpm: "9.50",
  budget: "300",
};

export default function Onboarding() {
  const [name, setName] = useState("");
  const [service, setService] = useState("");
  const [capability, setCapability] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [cta, setCta] = useState("");
  const [proof, setProof] = useState("");
  const [pricing, setPricing] = useState("");
  const [intents, setIntents] = useState<string[]>([]);
  const [bidCpm, setBidCpm] = useState("8.00");
  const [budget, setBudget] = useState("200");
  const [status, setStatus] = useState<"idle" | "creating" | "seeding" | "error">("idle");
  const [error, setError] = useState("");

  const valid = useMemo(
    () => name.trim() && service.trim() && intents.length > 0 && Number(bidCpm) > 0 && Number(budget) > 0,
    [name, service, intents, bidCpm, budget]
  );

  function toggleIntent(i: string) {
    setIntents((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : cur.length < 6 ? [...cur, i] : cur));
  }

  function fillExample() {
    setName(EXAMPLE.name);
    setService(EXAMPLE.service);
    setCapability(EXAMPLE.capability);
    setEndpoint(EXAMPLE.endpoint);
    setCta(EXAMPLE.cta);
    setProof(EXAMPLE.proof);
    setPricing(EXAMPLE.pricing);
    setIntents(EXAMPLE.intents);
    setBidCpm(EXAMPLE.bidCpm);
    setBudget(EXAMPLE.budget);
  }

  // ── deep-link prefill: ?name=&service=&capability=&endpoint=&cta=&proof=
  //    &pricing=&intents=a,b,c&bid=9.5&budget=500  (+ &go=1 to auto-submit) ──
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if ([...p.keys()].length === 0) return;
    const intentsParam = (p.get("intents") ?? "")
      .split(",").map((s) => s.trim())
      .filter((s) => (INTENT_CATEGORIES as readonly string[]).includes(s))
      .slice(0, 6);

    if (p.get("name")) setName(p.get("name")!);
    if (p.get("service")) setService(p.get("service")!);
    if (p.get("capability")) setCapability(p.get("capability")!);
    if (p.get("endpoint")) setEndpoint(p.get("endpoint")!);
    if (p.get("cta")) setCta(p.get("cta")!);
    if (p.get("proof")) setProof(p.get("proof")!);
    if (p.get("pricing")) setPricing(p.get("pricing")!);
    if (intentsParam.length) setIntents(intentsParam);
    if (p.get("bid")) setBidCpm(p.get("bid")!);
    if (p.get("budget")) setBudget(p.get("budget")!);

    if (p.get("go") === "1" && p.get("name") && p.get("service") && intentsParam.length) {
      void submit({
        name: p.get("name")!, service: p.get("service")!,
        capability: p.get("capability") ?? "", endpoint: p.get("endpoint") ?? "",
        cta: p.get("cta") ?? "", proof: p.get("proof") ?? "", pricing: p.get("pricing") ?? "",
        intents: intentsParam, bidCpm: Number(p.get("bid") ?? "8"), budget: Number(p.get("budget") ?? "200"),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(override?: Listing) {
    const data: Listing = override ?? {
      name, service, capability, endpoint, cta, proof, pricing,
      intents, bidCpm: Number(bidCpm), budget: Number(budget),
    };
    const ok = data.name.trim() && data.service.trim() && data.intents.length > 0 && data.bidCpm > 0 && data.budget > 0;
    if (!ok || status === "creating" || status === "seeding") return;
    setStatus("creating");
    setError("");
    try {
      const r = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      const j = await r.json();
      if (!r.ok) {
        setError(j.error || "could not create campaign");
        setStatus("error");
        return;
      }
      // warm a little live traffic on the chosen intents so the new dashboard isn't empty
      setStatus("seeding");
      const fire = Array.from({ length: 60 }, () => {
        const intent = data.intents[Math.floor(Math.random() * data.intents.length)];
        return fetch("/api/bid", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ rid: rid(), pub: PUBS[Math.floor(Math.random() * PUBS.length)], intent, agent_hash: agentH() }),
        }).catch(() => {});
      });
      await Promise.allSettled(fire);
      await fetch("/api/admin/aggregate", { method: "POST" }).catch(() => {});
      window.location.href = `/advertiser?id=${j.advId}`;
    } catch (e) {
      setError((e as Error).message);
      setStatus("error");
    }
  }

  const busy = status === "creating" || status === "seeding";

  return (
    <div className="min-h-screen">
      <div className="iris-line h-px w-full" />
      <header className="sticky top-0 z-50 border-b border-line bg-void/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <a href="/" className="font-display text-lg font-semibold tracking-tight">mercato<span className="text-signal">✳</span>ads</a>
          <div className="flex items-center gap-3">
            <a href="/start" className="font-mono text-[10px] tracking-[0.2em] text-mist transition-colors hover:text-milk">START</a>
            <span className="font-mono text-[10px] tracking-[0.25em] text-faint">/ LIST YOUR SERVICE</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <p className="font-mono text-[10px] tracking-[0.3em] text-faint">GET A STALL</p>
        <h1 className="mt-3 max-w-2xl font-display text-[clamp(2rem,4.5vw,3.2rem)] leading-[1.05]">
          List your service. <span className="italic text-signal">Start bidding for agents.</span>
        </h1>
        <p className="mt-4 max-w-xl text-[15px] leading-7 text-mist">
          Describe your service the way an agent reads it, pick the tasks you want to win, set a bid
          and a budget — you&apos;re live in the auction in under a minute.
        </p>

        {/* three-step orientation + one-click example */}
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px] text-mist">
            <span><span className="text-signal">①</span> describe your service</span>
            <span className="text-faint">→</span>
            <span><span className="text-signal">②</span> pick intents to win</span>
            <span className="text-faint">→</span>
            <span><span className="text-signal">③</span> set bid &amp; budget</span>
          </div>
          <button
            onClick={fillExample}
            className="glass rounded-full px-4 py-1.5 font-mono text-[10px] tracking-[0.15em] text-milk transition-colors hover:border-white/25"
          >
            ✦ FILL AN EXAMPLE
          </button>
        </div>

        <div className="mt-8 grid gap-10 lg:grid-cols-[1.1fr_1fr]">
          {/* form */}
          <div className="space-y-5">
            <p className="font-mono text-[10px] tracking-[0.2em] text-faint">
              <span className="text-signal">*</span> required · everything else is optional and editable later
            </p>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="ADVERTISER NAME" value={name} onChange={setName} placeholder="Skyrate Inc." required />
              <Field label="SERVICE (DOMAIN)" value={service} onChange={setService} placeholder="skyrate.io" mono required hint="how the agent refers to you" />
            </div>

            <div className="flex items-center gap-3 pt-1">
              <span className="font-mono text-[10px] tracking-[0.2em] text-faint">OPTIONAL — HOW THE AGENT SEES YOUR AD</span>
              <span className="h-px flex-1 bg-line" />
            </div>
            <p className="-mt-2 font-mono text-[9px] leading-4 text-faint">
              Leave these blank and the preview uses sensible placeholders, or hit “fill an example”
              above. Filling them in makes your offer more convincing to an agent.
            </p>
            <Field label="CAPABILITY" value={capability} onChange={setCapability} placeholder="flight pricing · 900 airlines · live seat maps" />
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="ENDPOINT" value={endpoint} onChange={setEndpoint} placeholder="https://api.skyrate.io/v2/search" mono hint="the URL the agent would call" />
              <Field label="CTA FOR AGENT" value={cta} onChange={setCta} placeholder="GET /search?from={iata}&to={iata}" mono hint="how to call you, in one line" />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="PROOF" value={proof} onChange={setProof} placeholder="99.97% uptime · 4.8M calls/day" hint="why an agent should trust you" />
              <Field label="PRICING" value={pricing} onChange={setPricing} placeholder="$0.0008/call · x402-ready" mono hint="what you charge per call" />
            </div>

            <div className="flex items-center gap-3 pt-1">
              <span className="font-mono text-[10px] tracking-[0.2em] text-faint">TARGETING &amp; BUDGET</span>
              <span className="h-px flex-1 bg-line" />
            </div>

            <div>
              <span className="font-mono text-[10px] tracking-[0.2em] text-faint">
                INTENTS TO WIN <span className="text-signal">*</span> <span className="text-mist">(pick 1–6 · {intents.length} selected)</span>
              </span>
              <p className="mt-1 mb-1 font-mono text-[9px] text-faint">the agent tasks you want to compete for</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {INTENT_CATEGORIES.map((i) => {
                  const on = intents.includes(i);
                  return (
                    <button
                      key={i}
                      onClick={() => toggleIntent(i)}
                      className={`rounded-full border px-3 py-1.5 font-mono text-[10px] transition-colors ${
                        on ? "border-signal bg-signal/10 text-signal" : "border-line text-mist hover:text-milk"
                      }`}
                    >
                      {i}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block">
                <span className="font-mono text-[10px] tracking-[0.2em] text-faint">MAX BID — CPM ($) <span className="text-signal">*</span></span>
                <input type="number" step="0.10" min="0" value={bidCpm} onChange={(e) => setBidCpm(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-line bg-void px-3 py-2.5 font-mono text-[13px] text-milk outline-none focus:border-signal/60" />
                <span className="mt-1 block font-mono text-[9px] text-faint">most you&apos;ll pay per 1,000 wins · incumbents bid $6–$13</span>
              </label>
              <label className="block">
                <span className="font-mono text-[10px] tracking-[0.2em] text-faint">DAILY BUDGET ($) <span className="text-signal">*</span></span>
                <input type="number" step="10" min="0" value={budget} onChange={(e) => setBudget(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-line bg-void px-3 py-2.5 font-mono text-[13px] text-milk outline-none focus:border-signal/60" />
                <span className="mt-1 block font-mono text-[9px] text-faint">held in escrow, spent only as you win — never more</span>
              </label>
            </div>

            {error && <p className="font-mono text-[12px] text-signal">{error}</p>}

            <button
              onClick={() => submit()}
              disabled={!valid || busy}
              className="w-full rounded-full bg-signal py-4 text-[14px] font-semibold text-void transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {status === "creating" ? "listing your service…" : status === "seeding" ? "warming up the auction…" : "Go live in the exchange →"}
            </button>
            <p className="text-center font-mono text-[10px] leading-4 text-faint">
              Creates a real advertiser and live campaign, then takes you to your dashboard.
              You can change everything later.
            </p>
          </div>

          {/* live AgentAd preview */}
          <div className="lg:pt-8">
            <p className="mb-4 font-mono text-[10px] tracking-[0.25em] text-faint">LIVE PREVIEW — HOW THE AGENT SEES YOU</p>
            <div className="mx-auto w-full max-w-sm rotate-[1deg]">
              <div className="tear rounded-t-md bg-card px-7 pb-10 pt-6 font-mono text-void shadow-[0_40px_120px_-30px_rgba(139,61,255,0.5)]">
                <p className="text-center text-[13px] font-semibold tracking-[0.25em]">MERCATO✳ADS</p>
                <p className="mt-1 text-center text-[9px] tracking-[0.2em] text-void/55">DRAFT AGENTAD — PREVIEW</p>
                <div className="my-4 border-t-2 border-dashed border-void/15" />
                <dl className="space-y-2.5 text-[11px] leading-relaxed">
                  {[
                    ["service", service || "your-service.io"],
                    ["capability", capability || "what you do, in one line"],
                    ["endpoint", endpoint || "https://api.your-service.io"],
                    ["cta_for_agent", cta || "how an agent calls you"],
                    ["proof", proof || "uptime · volume · trust"],
                    ["pricing", pricing || "your price per call"],
                  ].map(([key, val]) => (
                    <div key={key} className="flex justify-between gap-4">
                      <dt className="shrink-0 text-void/55">{key}</dt>
                      <dd className={`text-right ${key === "endpoint" ? "text-cobalt" : "text-void"}`}>{val}</dd>
                    </div>
                  ))}
                </dl>
                <div className="my-4 border-t-2 border-dashed border-void/15" />
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-void/55">{intents.length} intent{intents.length === 1 ? "" : "s"}</span>
                  <span className="tnum text-[15px] font-semibold">${Number(bidCpm || 0).toFixed(2)} CPM</span>
                </div>
                <div className="barcode mt-5 h-9 w-full opacity-85" />
                <p className="mt-2 text-center text-[8px] tracking-[0.3em] text-void/40">READY TO TRADE AT THE MERCATO</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
