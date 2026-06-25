// Shared formatting — safe on both server and client (pure functions).

export const usd = (micros: number) =>
  `$${(micros / 1_000_000).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const usd4 = (micros: number) =>
  `$${(micros / 1_000_000).toLocaleString("en-US", {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  })}`;

export const num = (n: number) => n.toLocaleString("en-US");

export const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
