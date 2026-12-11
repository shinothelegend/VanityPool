import "server-only";
import { z } from "zod";
import { cgFetch, CoinGeckoError } from "./coingecko";
import { MAX_CANDLES, TIMEFRAMES, type Timeframe } from "./config";
import type { Candle } from "./engine/types";

/** Candles with less volume than this are dust: nobody could have traded on them. */
export const MIN_CANDLE_VOLUME_USD = 1;
const HALF_YEAR = 180 * 86_400;
const DAY_TTL = 86_400_000;

const response = z.object({
  data: z.object({
    attributes: z.object({ ohlcv_list: z.array(z.array(z.number().nullable())) }),
  }),
});

async function fetchPage(
  pool: string,
  path: string,
  aggregate: number,
  before: number | undefined,
  ttlMs: number,
): Promise<Candle[]> {
  let raw: unknown;
  try {
    raw = await cgFetch<unknown>(
      `/onchain/networks/solana/pools/${encodeURIComponent(pool)}/ohlcv/${path}`,
      { aggregate, limit: MAX_CANDLES, currency: "usd", ...(before ? { before_timestamp: before } : {}) },
      ttlMs,
    );
  } catch (error) {
    // A pool CoinGecko no longer serves has no tradeable history.
    if (error instanceof CoinGeckoError && error.status === 404) return [];
    throw error;
  }
  const candles: Candle[] = [];
  for (const row of response.parse(raw).data.attributes.ohlcv_list) {
    const [ts, o, h, l, c, v] = row;
    if (ts === null || !o || !h || !l || !c || v === null) continue;
    candles.push({ ts, o, h, l, c, v });
  }
  return candles.sort((a, b) => a.ts - b.ts);
}

/** Traded candles for [from, to]. A fixed past window, so it is safe to cache for a day. */
export async function fetchWindow(pool: string, timeframe: Timeframe, from: number, to: number): Promise<Candle[]> {
  const { path, aggregate, seconds } = TIMEFRAMES[timeframe];
  const candles = await fetchPage(pool, path, aggregate, to, DAY_TTL);
  return candles.filter((c) => c.ts >= from - seconds && c.ts < to && c.v >= MIN_CANDLE_VOLUME_USD);
}

/** Last day on which a pool traded at least $100, paging back up to two years. */
export async function fetchLastActiveDay(pool: string): Promise<{ ts: number | null; calls: number }> {
  const today = Math.floor(Date.now() / 86_400_000) * 86_400;
  let calls = 0;
  for (let i = 0; i < 4; i++) {
    const candles = await fetchPage(pool, "day", 1, i === 0 ? undefined : today - i * HALF_YEAR, DAY_TTL);
    calls++;
    const active = candles.findLast((c) => c.v >= 100);
    if (active) return { ts: active.ts, calls };
  }
  return { ts: null, calls };
}
