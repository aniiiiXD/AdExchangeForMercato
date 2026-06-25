const EVENTS = [
  { intent: "travel.flight_search", cpm: "$6.40", ms: "4ms", status: "CLEARED" },
  { intent: "data.weather_lookup", cpm: "$1.10", ms: "2ms", status: "CLEARED" },
  { intent: "payments.checkout_route", cpm: "$12.80", ms: "6ms", status: "CLEARED" },
  { intent: "compute.gpu_burst", cpm: "$9.25", ms: "3ms", status: "CLEARED" },
  { intent: "social.feed_rank", cpm: "$3.75", ms: "2ms", status: "CLEARED" },
  { intent: "game.matchmaking", cpm: "—", ms: "2ms", status: "PASSED" },
  { intent: "media.recommendation", cpm: "$4.20", ms: "5ms", status: "CLEARED" },
  { intent: "search.product_compare", cpm: "$8.15", ms: "4ms", status: "CLEARED" },
  { intent: "agent.tool_select", cpm: "$5.55", ms: "3ms", status: "CLEARED" },
  { intent: "content.licensing_check", cpm: "—", ms: "2ms", status: "PASSED" },
  { intent: "logistics.route_quote", cpm: "$7.30", ms: "5ms", status: "CLEARED" },
  { intent: "entertainment.stream_pick", cpm: "$3.10", ms: "3ms", status: "CLEARED" },
];

function TapeRun() {
  return (
    <div className="flex shrink-0 items-center">
      {EVENTS.map((e, i) => (
        <span
          key={i}
          className="flex items-center gap-2 whitespace-nowrap px-4 font-mono text-[11px] tracking-wide"
        >
          <span className="text-faint">{e.intent}</span>
          <span
            className={
              e.status === "CLEARED"
                ? "font-semibold text-market"
                : "text-faint"
            }
          >
            {e.status}
          </span>
          {e.cpm !== "—" && <span className="text-milk/80">{e.cpm}</span>}
          <span className="text-faint">{e.ms}</span>
          <span className="pl-3 text-signal">✳</span>
        </span>
      ))}
    </div>
  );
}

export default function Tape() {
  return (
    <div className="relative z-20 w-full overflow-hidden border-y border-line bg-void-2 py-2.5">
      <div className="tape-track">
        <TapeRun />
        <TapeRun />
      </div>
    </div>
  );
}
