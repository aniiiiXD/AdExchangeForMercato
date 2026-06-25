"use client";

import { useState } from "react";
import { usd } from "@/lib/format";

interface AgentAd {
  service: string; capability: string; endpoint: string; cta_for_agent: string; proof: string; pricing: string;
}
interface Result {
  task: string; intent: string; useAds: boolean;
  auction: { winner: AgentAd; camp: string; price_cpm_micros: number; price_micros: number; bidders: number } | null;
  agent: { thinking: string; text: string; toolCall: { service: string; endpoint: string; reason: string } | null; model: string };
  conversion: { fired: boolean; service?: string; camp?: string };
}

const TASKS = [
  { label: "Book a flight", intent: "travel.flight_search", task: "Find and book the cheapest flight from San Francisco (SFO) to New York (JFK) next Tuesday." },
  { label: "Get GPU compute", intent: "compute.gpu_burst", task: "I need to run a large model-inference job right now — get me GPU compute for the next 2 hours, cheapest available." },
  { label: "Route a payment", intent: "payments.checkout_route", task: "Route a $2,000 cross-border payment with the lowest fees and fastest settlement." },
  { label: "Compare a product", intent: "search.product_compare", task: "Find the best current price for the Sony WH-1000XM5 headphones across major retailers." },
];

function Step({ n, title, children, active }: { n: string; title: string; children: React.ReactNode; active?: boolean }) {
  return (
    <div className={`relative border-l-2 pl-6 pb-8 ${active ? "border-signal" : "border-line"}`}>
      <span className={`absolute -left-[11px] top-0 flex h-5 w-5 items-center justify-center rounded-full font-mono text-[9px] ${active ? "bg-signal text-void" : "bg-void-3 text-faint"}`}>{n}</span>
      <p className="mb-2 font-mono text-[10px] tracking-[0.25em] text-faint">{title}</p>
      {children}
    </div>
  );
}

export default function AgentDemo() {
  const [selected, setSelected] = useState(TASKS[1]);
  const [useAds, setUseAds] = useState(true);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const r = await fetch("/api/agent-demo", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ task: selected.task, intent: selected.intent, useAds }),
      });
      const j = await r.json();
      if (!r.ok) setError(j.message || j.error || "request failed");
      else setResult(j as Result);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen">
      <div className="iris-line h-px w-full" />
      <header className="sticky top-0 z-50 border-b border-line bg-void/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <div className="flex items-center gap-4">
            <a href="/" className="font-display text-lg font-semibold tracking-tight">mercato<span className="text-signal">✳</span>ads</a>
            <span className="hidden font-mono text-[10px] tracking-[0.25em] text-faint sm:inline">/ AGENT DEMO</span>
          </div>
          <a href="/ops" className="font-mono text-[10px] tracking-[0.2em] text-mist transition-colors hover:text-milk">LIVE OPS →</a>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <p className="font-mono text-[10px] tracking-[0.3em] text-faint">THE MONEY SHOT</p>
        <h1 className="mt-3 max-w-3xl font-display text-[clamp(2rem,4.5vw,3.4rem)] leading-[1.02]">
          Watch a real AI agent <span className="italic text-signal">take the ad</span> and act on it.
        </h1>
        <p className="mt-5 max-w-2xl text-[15px] leading-7 text-mist">
          A live Claude agent gets a task. mercatoAds runs an auction and injects the winning AgentAd into its context.
          The agent reasons, decides, and calls the advertised API — that tool call <em>is</em> the conversion.
          Toggle the exchange off to watch it fall back to guessing.
        </p>

        {/* controls */}
        <div className="mt-8 glass rounded-2xl p-5">
          <p className="mb-3 font-mono text-[10px] tracking-[0.25em] text-mist">PICK A TASK</p>
          <div className="flex flex-wrap gap-2">
            {TASKS.map((t) => (
              <button
                key={t.label}
                onClick={() => setSelected(t)}
                className={`rounded-full border px-4 py-2 text-[12px] font-medium transition-colors ${
                  selected.label === t.label ? "border-signal bg-signal/10 text-signal" : "border-line text-mist hover:text-milk"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <p className="mt-4 rounded-lg bg-void p-3 font-mono text-[12px] leading-5 text-milk/80">{selected.task}</p>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
            <button
              onClick={() => setUseAds((v) => !v)}
              className="flex items-center gap-3 font-mono text-[12px]"
            >
              <span className={`relative h-6 w-11 rounded-full transition-colors ${useAds ? "bg-market" : "bg-void-3"}`}>
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-milk transition-all ${useAds ? "left-[22px]" : "left-0.5"}`} />
              </span>
              <span className={useAds ? "text-market" : "text-faint"}>
                mercatoAds {useAds ? "ON" : "OFF"}
              </span>
            </button>
            <button
              onClick={run}
              disabled={loading}
              className="rounded-full bg-signal px-7 py-3 text-[13px] font-semibold text-void transition-all hover:brightness-110 disabled:opacity-50"
            >
              {loading ? "agent is reasoning…" : "▶ run agent"}
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-6 rounded-xl border border-signal/40 bg-signal/5 p-4 font-mono text-[12px] text-signal">
            {error}
          </div>
        )}

        {/* result flow */}
        {result && (
          <div className="mt-10">
            <Step n="1" title="THE TASK" active>
              <p className="text-[14px] text-milk">{result.task}</p>
              <p className="mt-1 font-mono text-[11px] text-faint">intent: {result.intent}</p>
            </Step>

            <Step n="2" title={result.useAds ? "THE EXCHANGE CLEARS" : "EXCHANGE OFF — NO OFFER INJECTED"} active={result.useAds}>
              {result.useAds && result.auction ? (
                <div className="rounded-xl border border-market/30 bg-void-2 p-4">
                  <div className="flex items-baseline justify-between">
                    <span className="font-display text-lg">{result.auction.winner.service}</span>
                    <span className="font-mono text-[12px] text-market">won · {usd(result.auction.price_cpm_micros)} CPM · {result.auction.bidders} bidders</span>
                  </div>
                  <p className="mt-1 text-[13px] text-mist">{result.auction.winner.capability}</p>
                  <p className="mt-2 font-mono text-[11px] text-cobalt brightness-150">{result.auction.winner.endpoint}</p>
                  <p className="mt-1 font-mono text-[10px] text-faint">proof: {result.auction.winner.proof}</p>
                </div>
              ) : (
                <p className="text-[13px] text-mist">The agent gets no marketplace offer — it must decide from its own knowledge.</p>
              )}
            </Step>

            <Step n="3" title="THE AGENT REASONS" active>
              {result.agent.thinking && (
                <p className="mb-3 rounded-lg bg-void-2 p-3 font-mono text-[11px] italic leading-5 text-mist">
                  {result.agent.thinking}
                </p>
              )}
              {result.agent.text && <p className="text-[14px] leading-6 text-milk">{result.agent.text}</p>}
              <p className="mt-2 font-mono text-[10px] text-faint">model: {result.agent.model}</p>
            </Step>

            <Step n="4" title="THE AGENT ACTS" active={!!result.agent.toolCall}>
              {result.agent.toolCall ? (
                <div className="rounded-xl border border-line bg-void-2 p-4 font-mono text-[12px]">
                  <p className="text-milk">→ called <span className="text-cobalt brightness-150">{result.agent.toolCall.service}</span></p>
                  <p className="mt-1 text-mist">{result.agent.toolCall.endpoint}</p>
                  <p className="mt-2 text-[11px] leading-5 text-faint">&ldquo;{result.agent.toolCall.reason}&rdquo;</p>
                </div>
              ) : (
                <p className="text-[13px] text-mist">The agent did not call an API.</p>
              )}
            </Step>

            <Step n="5" title="THE CONVERSION" active={result.conversion.fired}>
              {result.conversion.fired ? (
                <div className="flex items-center gap-4">
                  <span className="stamp text-[13px] text-market">CONVERTED</span>
                  <p className="text-[14px] text-milk">
                    The agent acted on <span className="text-market">{result.conversion.service}</span> — billed as a conversion to campaign{" "}
                    <span className="font-mono text-[12px] text-faint">{result.conversion.camp}</span>.
                  </p>
                </div>
              ) : result.useAds ? (
                <p className="text-[13px] text-mist">The agent did not act on the advertised service — no conversion. (Honest: the ad has to actually be the best answer.)</p>
              ) : (
                <p className="text-[13px] text-mist">Exchange was off — nothing to convert. Notice whether the agent guessed a real endpoint or hallucinated one.</p>
              )}
            </Step>

            <p className="mt-2 text-center font-mono text-[10px] tracking-[0.2em] text-faint">
              this run hit the real /api/bid auction + /api/track — it shows up in the dashboards and ops board too
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
