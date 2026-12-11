const MINUS = "−";

export function signedPct(value: number, digits = 2): string {
  const fixed = Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (Number(value.toFixed(digits)) === 0) return `${fixed}%`;
  return `${value > 0 ? "+" : MINUS}${fixed}%`;
}

export function usd(value: number): string {
  const abs = Math.abs(value);
  const text =
    abs >= 10_000
      ? abs.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 })
      : abs.toLocaleString("en-US", { maximumFractionDigits: abs < 100 ? 2 : 0 });
  return `${value < 0 ? MINUS : ""}$${text}`;
}

export const count = (value: number) => value.toLocaleString("en-US");

/** All times are shown in UTC, matching the candles. */
export const day = (ts: number) =>
  new Date(ts * 1000).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export const dayTime = (ts: number) =>
  new Date(ts * 1000).toLocaleString("en-US", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    timeZone: "UTC",
  });

export const duration = (seconds: number) => {
  const hours = Math.round(seconds / 3600);
  return hours < 48 ? `${hours}h` : `${(hours / 24).toFixed(1)}d`;
};
