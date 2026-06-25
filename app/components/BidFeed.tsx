"use client";

import { useEffect, useRef, useState } from "react";

const INTENTS = [
  "travel.flight_search",
  "data.weather_lookup",
  "payments.checkout_route",
  "compute.gpu_burst",
  "social.feed_rank",
  "game.matchmaking",
  "media.recommendation",
  "search.product_compare",
  "agent.tool_select",
  "logistics.route_quote",
  "entertainment.stream_pick",
  "content.licensing_check",
];

const WINNERS = [
  "skyrate.io",
  "weatherpro.api",
  "railpay.dev",
  "gpuhive.cloud",
  "rankmill.ai",
  "lobbycast.gg",
  "reelpick.tv",
  "pricegrid.io",
  "toolbazaar.dev",
  "freightquote.api",
  "streamdex.app",
  "clearrights.io",
];

type Row = {
  id: number;
  intent: string;
  winner: string;
  cpm: string;
  ms: number;
  bids: number;
  cleared: boolean;
};

function makeRow(id: number): Row {
  const i = Math.floor(Math.random() * INTENTS.length);
  return {
    id,
    intent: INTENTS[i],
    winner: WINNERS[i],
    cpm: (0.8 + Math.random() * 13).toFixed(2),
    ms: 2 + Math.floor(Math.random() * 7),
    bids: 3 + Math.floor(Math.random() * 46),
    cleared: Math.random() > 0.12,
  };
}

const TILTS = ["-rotate-1", "rotate-[0.6deg]", "rotate-[1.2deg]", "-rotate-[0.5deg]"];

export default function BidFeed() {
  const [rows, setRows] = useState<Row[]>([]);
  const nextId = useRef(0);

  useEffect(() => {
    const tick = () => {
      setRows((prev) => [makeRow(nextId.current++), ...prev].slice(0, 5));
    };
    tick();
    const id = setInterval(tick, 1400);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="relative">
      <div className="mb-3 flex items-center justify-between px-1">
        <span className="flex items-center gap-2 font-mono text-[10px] tracking-[0.22em] text-mist">
          <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-signal" />
          LIVE FROM THE FLOOR
        </span>
        <span className="font-mono text-[10px] tracking-widest text-faint">
          simulated · design target 1M/s
        </span>
      </div>

      <div className="space-y-3">
        {rows.map((r) => (
          <div
            key={r.id}
            className={`ticket-in glass relative flex items-stretch rounded-md ${TILTS[r.id % TILTS.length]}`}
          >
            {/* stub */}
            <div className="flex w-[86px] shrink-0 flex-col items-center justify-center gap-1 border-r border-dashed border-white/15 py-3">
              <span className="font-mono text-[9px] tracking-widest text-faint">
                AUCTION
              </span>
              <span className="tnum font-mono text-[11px] font-semibold text-milk">
                #{String(r.id + 88201).padStart(6, "0")}
              </span>
              <span className="tnum font-mono text-[9px] text-mist">{r.ms}ms</span>
            </div>

            {/* body */}
            <div className="min-w-0 flex-1 px-4 py-2.5">
              <p className="truncate font-mono text-[11px] text-milk/90">{r.intent}</p>
              <p className="mt-1 font-mono text-[10px] text-mist">
                {r.bids} bids
                {r.cleared && (
                  <>
                    {" "}
                    → <span className="font-semibold text-cobalt brightness-150">{r.winner}</span>
                  </>
                )}
              </p>
            </div>

            {/* price + stamp */}
            <div className="flex w-[108px] shrink-0 flex-col items-center justify-center gap-1 py-2">
              {r.cleared ? (
                <>
                  <span className="tnum font-mono text-sm font-semibold text-milk">
                    ${r.cpm}
                  </span>
                  <span className="stamp stamp-in font-mono text-[9px] text-market">
                    CLEARED
                  </span>
                </>
              ) : (
                <span className="stamp stamp-in font-mono text-[9px] text-faint">
                  PASSED
                </span>
              )}
            </div>

            {/* punch hole */}
            <span className="absolute -top-[7px] left-[72px] h-3.5 w-3.5 rounded-full border border-white/15 bg-void" />
          </div>
        ))}
      </div>
    </div>
  );
}
