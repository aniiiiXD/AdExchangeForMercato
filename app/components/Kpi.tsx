"use client";

// A single metric tile with an optional plain-English explainer. The `?` reveals
// `hint` on hover or keyboard focus — so the ad-tech acronyms (eCPM, CVR, eCPA…)
// stop being a wall of jargon for anyone seeing the dashboard for the first time.
export function Kpi({
  label,
  value,
  accent,
  hint,
}: {
  label: string;
  value: string;
  accent?: string;
  hint?: string;
}) {
  return (
    <div className="glass relative rounded-xl p-4">
      <div className="flex items-center gap-1.5">
        <p className="font-mono text-[9px] tracking-[0.22em] text-faint">{label}</p>
        {hint && (
          <span className="group relative inline-flex">
            <span
              tabIndex={0}
              role="img"
              aria-label={`${label}: ${hint}`}
              title={hint}
              className="flex h-3.5 w-3.5 cursor-help items-center justify-center rounded-full border border-line font-mono text-[8px] leading-none text-faint outline-none transition-colors hover:border-mist hover:text-mist focus:border-mist focus:text-mist"
            >
              ?
            </span>
            <span
              role="tooltip"
              className="pointer-events-none absolute left-0 top-6 z-50 w-52 rounded-lg border border-line bg-void-3 p-2.5 text-left text-[11px] leading-4 text-mist opacity-0 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.8)] transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
            >
              {hint}
            </span>
          </span>
        )}
      </div>
      <p
        className={`mt-1.5 tnum font-mono text-[clamp(1.3rem,2.2vw,1.85rem)] font-semibold leading-none ${
          accent ?? "text-milk"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
