import "server-only";
import { signMemo } from "./anchor-token";
import { dexLabel, encodeConfig, TIMEFRAMES, type BacktestConfig } from "./config";
import { simulate, wentSilent } from "./engine/engine";
import type { PoolSeries } from "./engine/types";
import { canonical, sha256 } from "./hash";
import { formatMemo } from "./memo";
import { fetchLastActiveDay, fetchWindow } from "./ohlcv";
import type { BacktestEvent, BacktestResult, CohortPool, CohortTile, Grave } from "./types";
import { anchorPayload } from "./snapshot";
import { discoverCohort, loadCohort } from "./universe";

/** A pool holding less than this today counts as dead: a normal backtester would not find it. */
export const DEAD_RESERVE_USD = 1_000;
const CONCURRENCY = 4;
const SPARK_POINTS = 24;

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

function spark(series: PoolSeries): number[] {
  const { candles } = series;
  if (!candles.length) return [];
  const every = Math.max(1, Math.ceil(candles.length / SPARK_POINTS));
  const points = candles.filter((_, i) => i % every === 0 || i === candles.length - 1);
  return points.map((c) => c.c / candles[0].o);
}

export async function runBacktest(
  config: BacktestConfig,
  emit: (event: BacktestEvent) => void,
  signal?: AbortSignal,
  /** Verifying an anchor: replay exactly these pools instead of sampling again. */
  replay?: string[],
): Promise<BacktestResult> {
  const { universe, strategy } = config;
  const step = TIMEFRAMES[universe.timeframe].seconds;
  const throwIfAborted = () => signal?.throwIfAborted();

  if (replay) {
    emit({ type: "stage", stage: "universe", message: `Loading the ${replay.length} pools recorded on devnet` });
  }
  const cohort = replay
    ? await loadCohort(replay)
    : await discoverCohort(universe, (done, total) => {
        throwIfAborted();
        emit({
          type: "stage",
          stage: "universe",
          message: `Listing ${dexLabel(universe.dex)} pools born ${universe.date}: window ${done + 1} of ${total}`,
        });
      });
  let apiCalls = cohort.calls;
  if (!cohort.pools.length) {
    throw new BacktestInputError(
      "CoinGecko lists no pools for that DEX, date and quote token. Try another date or DEX.",
    );
  }
  emit({ type: "universe", total: cohort.pools.length });

  emit({ type: "stage", stage: "candles", message: "Loading each pool's candles from birth" });
  let done = 0;
  const loaded = await mapLimit(cohort.pools, CONCURRENCY, async (pool: CohortPool) => {
    throwIfAborted();
    const createdTs = Math.floor(Date.parse(pool.createdAt) / 1000);
    const endTs = createdTs + universe.horizonDays * 86_400;
    const candles = await fetchWindow(pool.address, universe.timeframe, createdTs, endTs);
    apiCalls++;
    const series: PoolSeries = { address: pool.address, symbol: pool.symbol, createdTs, endTs, candles };
    const silent = wentSilent(series);
    emit({
      type: "pool",
      done: ++done,
      total: cohort.pools.length,
      symbol: pool.symbol,
      candles: candles.length,
      dead: silent || pool.reserveUsd < DEAD_RESERVE_USD,
      spark: spark(series),
    });
    return { pool, series, silent };
  });

  const dead = loaded.filter((x) => x.silent || x.pool.reserveUsd < DEAD_RESERVE_USD);
  const deadSet = new Set(dead.map((x) => x.pool.address));

  emit({ type: "stage", stage: "graveyard", message: `Dating ${dead.length} dead pools` });
  const lastSeen = new Map<string, number | null>();
  await mapLimit(dead, CONCURRENCY, async ({ pool, series, silent }) => {
    throwIfAborted();
    if (silent) {
      lastSeen.set(pool.address, series.candles.at(-1)?.ts ?? null);
    } else {
      const last = await fetchLastActiveDay(pool.address);
      apiCalls += last.calls;
      lastSeen.set(pool.address, last.ts);
    }
  });

  emit({ type: "stage", stage: "engine", message: "Replaying the strategy, candle by candle" });
  const full = simulate(loaded.map((x) => x.series), strategy, step);
  const survivorRun = simulate(
    loaded.filter((x) => !deadSet.has(x.pool.address)).map((x) => x.series),
    strategy,
    step,
  );

  const graveyard: Grave[] = dead
    .map(({ pool, silent }) => {
      const own = full.trades.filter((t) => t.pool === pool.address);
      return {
        address: pool.address,
        symbol: pool.symbol,
        tokenAddress: pool.tokenAddress,
        imageUrl: pool.imageUrl,
        reserveUsd: pool.reserveUsd,
        kind: silent ? ("silent" as const) : ("drained" as const),
        diedTs: lastSeen.get(pool.address) ?? null,
        impactOnEquityPct: (own.reduce((a, t) => a + t.pnlUsd, 0) / strategy.startEquity) * 100,
        traded: own.length > 0,
      };
    })
    .sort((a, b) => a.impactOnEquityPct - b.impactOnEquityPct || (a.diedTs ?? 0) - (b.diedTs ?? 0));

  const cohortTiles: CohortTile[] = [...loaded]
    .sort((a, b) => a.series.createdTs - b.series.createdTs || (a.pool.address < b.pool.address ? -1 : 1))
    .map(({ pool, silent }) => {
      const own = full.trades.filter((t) => t.pool === pool.address);
      const isDead = deadSet.has(pool.address);
      return {
        address: pool.address,
        dead: isDead,
        kind: isDead ? (silent ? ("silent" as const) : ("drained" as const)) : null,
        pnlUsd: own.length ? own.reduce((a, t) => a + t.pnlUsd, 0) : null,
      };
    });

  // The hash covers only what a later re-run must reproduce. Which pools are
  // dead "today" changes over time, so the survivor split is left out of it.
  const poolList = loaded.map((x) => x.pool.address).sort();
  const hash = sha256(
    canonical({
      v: 1,
      config,
      pools: poolList,
      trades: full.trades,
      equityCurve: full.equityCurve,
    }),
  );
  const memo = formatMemo({
    hash,
    configId: encodeConfig(config),
    fullReturnPct: full.totalReturnPct,
    survivorReturnPct: survivorRun.totalReturnPct,
    dead: dead.length,
    sampled: loaded.length,
    trades: full.trades.length,
  });

  const { trades: _trades, ...survivors } = survivorRun;
  const withCandles = loaded.filter((x) => x.series.candles.length);

  return {
    config,
    ranAt: new Date().toISOString(),
    hash,
    memo,
    anchorToken: signMemo(anchorPayload(memo, poolList)),
    poolList,
    replayed: Boolean(replay),
    full,
    survivors,
    graveyard,
    cohort: cohortTiles,
    coverage: {
      sampled: loaded.length,
      requested: universe.sample,
      withCandles: withCandles.length,
      dead: dead.length,
      candles: loaded.reduce((a, x) => a + x.series.candles.length, 0),
      fromTs: full.equityCurve[0]?.ts ?? null,
      toTs: full.equityCurve.at(-1)?.ts ?? null,
      apiCalls,
    },
  };
}

export class BacktestInputError extends Error {}
