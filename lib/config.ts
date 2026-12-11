import { z } from "zod";

export const DEXES = [
  { id: "pumpswap", label: "PumpSwap" },
  { id: "raydium", label: "Raydium" },
  { id: "raydium-launchlab", label: "Raydium LaunchLab" },
  { id: "meteora", label: "Meteora" },
  { id: "meteora-damm-v2", label: "Meteora DAMM v2" },
  { id: "orca", label: "Orca" },
] as const;

export const dexLabel = (id: string) => DEXES.find((d) => d.id === id)?.label ?? id;

export const TIMEFRAMES = {
  "15m": { path: "minute", aggregate: 15, seconds: 900 },
  "1h": { path: "hour", aggregate: 1, seconds: 3600 },
  "4h": { path: "hour", aggregate: 4, seconds: 14400 },
} as const;
export type Timeframe = keyof typeof TIMEFRAMES;

/** Earliest onchain history on the Analyst plan. */
export const HISTORY_FLOOR = "2021-09-01";
/** One OHLCV call returns at most this many candles; a pool window must fit in it. */
export const MAX_CANDLES = 1000;

const pct = (max: number) => z.number().positive().max(max).nullable();

export const configSchema = z
  .object({
    universe: z.object({
      dex: z.enum(DEXES.map((d) => d.id) as [string, ...string[]]),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      sample: z.number().int().min(12).max(150),
      horizonDays: z.number().int().min(2).max(30),
      timeframe: z.enum(["15m", "1h", "4h"]),
      quote: z.enum(["any", "SOL", "USDC"]),
    }),
    strategy: z.object({
      entry: z.object({
        trigger: z.enum(["immediate", "breakout", "momentum", "dip"]),
        triggerPct: z.number().min(1).max(1000),
        lookback: z.number().int().min(1).max(200),
        minVolume24hUsd: z.number().min(0).max(1_000_000_000),
        minPoolAgeHours: z.number().min(0).max(720),
      }),
      exit: z.object({
        takeProfitPct: pct(100_000),
        stopLossPct: pct(99),
        trailingStopPct: pct(99),
        maxHoldingCandles: z.number().int().min(1).max(MAX_CANDLES),
      }),
      sizing: z.object({
        fractionOfEquity: z.number().min(0.005).max(1),
        maxVolumePct: z.number().min(0.1).max(100),
      }),
      costs: z.object({
        poolFeeBps: z.number().min(0).max(1000),
        slippageBps: z.number().min(0).max(5000),
      }),
      startEquity: z.number().min(100).max(10_000_000),
    }),
  })
  .superRefine((c, ctx) => {
    const { date, horizonDays, timeframe } = c.universe;
    const start = Date.parse(`${date}T00:00:00Z`);
    if (Number.isNaN(start) || date < HISTORY_FLOOR) {
      ctx.addIssue({ code: "custom", message: `Cohort date must be ${HISTORY_FLOOR} or later.` });
      return;
    }
    // The whole window must be in the past, so a re-run sees the same candles.
    if (start + (horizonDays + 3) * 86_400_000 > Date.now()) {
      ctx.addIssue({
        code: "custom",
        message: "The window has not finished yet. Pick an earlier cohort date or a shorter horizon.",
      });
    }
    const candles = (horizonDays * 86_400) / TIMEFRAMES[timeframe].seconds;
    if (candles > MAX_CANDLES) {
      ctx.addIssue({
        code: "custom",
        message: `${horizonDays} days of ${timeframe} candles exceeds ${MAX_CANDLES}. Shorten the horizon or use a longer candle.`,
      });
    }
  });

export type BacktestConfig = z.infer<typeof configSchema>;

export const DEFAULT_CONFIG: BacktestConfig = {
  universe: { dex: "pumpswap", date: "2025-09-15", sample: 100, horizonDays: 14, timeframe: "1h", quote: "SOL" },
  strategy: {
    entry: { trigger: "immediate", triggerPct: 20, lookback: 6, minVolume24hUsd: 5_000, minPoolAgeHours: 0 },
    exit: { takeProfitPct: 200, stopLossPct: 50, trailingStopPct: null, maxHoldingCandles: 24 },
    sizing: { fractionOfEquity: 0.05, maxVolumePct: 2 },
    costs: { poolFeeBps: 100, slippageBps: 100 },
    startEquity: 10_000,
  },
};

const toBase64Url = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromBase64Url = (s: string) => atob(s.replace(/-/g, "+").replace(/_/g, "/"));

/** Compact, URL-safe form of a config. It is also what gets written on chain. */
export function encodeConfig(c: BacktestConfig): string {
  const u = c.universe;
  const { entry: e, exit: x, sizing: s, costs: k, startEquity } = c.strategy;
  return toBase64Url(
    JSON.stringify([
      1,
      u.dex, u.date, u.sample, u.horizonDays, u.timeframe, u.quote,
      e.trigger, e.triggerPct, e.lookback, e.minVolume24hUsd, e.minPoolAgeHours,
      x.takeProfitPct, x.stopLossPct, x.trailingStopPct, x.maxHoldingCandles,
      s.fractionOfEquity, s.maxVolumePct,
      k.poolFeeBps, k.slippageBps,
      startEquity,
    ]),
  );
}

export function decodeConfig(id: string): BacktestConfig | null {
  try {
    const a = JSON.parse(fromBase64Url(id));
    if (!Array.isArray(a) || a[0] !== 1) return null;
    const parsed = configSchema.safeParse({
      universe: { dex: a[1], date: a[2], sample: a[3], horizonDays: a[4], timeframe: a[5], quote: a[6] },
      strategy: {
        entry: { trigger: a[7], triggerPct: a[8], lookback: a[9], minVolume24hUsd: a[10], minPoolAgeHours: a[11] },
        exit: { takeProfitPct: a[12], stopLossPct: a[13], trailingStopPct: a[14], maxHoldingCandles: a[15] },
        sizing: { fractionOfEquity: a[16], maxVolumePct: a[17] },
        costs: { poolFeeBps: a[18], slippageBps: a[19] },
        startEquity: a[20],
      },
    });
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
