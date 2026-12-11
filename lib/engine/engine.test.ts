import { describe, expect, it } from "vitest";
import { decodeConfig, DEFAULT_CONFIG, encodeConfig, type BacktestConfig } from "../config";
import { formatMemo, parseMemo } from "../memo";
import fixture from "./__fixtures__/pools.json";
import { simulate, wentSilent } from "./engine";
import type { Candle, PoolSeries } from "./types";

const H = 3600;
const T0 = 1_700_000_000 - (1_700_000_000 % H);

/** Hand-built candles for rule tests: [hour offset, open, close, volumeUsd]. */
function series(rows: [number, number, number, number?][], address = "AAA", hours = 400): PoolSeries {
  const candles: Candle[] = rows.map(([i, o, c, v = 1e12]) => ({
    ts: T0 + i * H,
    o,
    h: Math.max(o, c),
    l: Math.min(o, c),
    c,
    v,
  }));
  return { address, symbol: address, createdTs: T0, endTs: T0 + hours * H, candles };
}

function strategy(patch: {
  entry?: Partial<BacktestConfig["strategy"]["entry"]>;
  exit?: Partial<BacktestConfig["strategy"]["exit"]>;
  sizing?: Partial<BacktestConfig["strategy"]["sizing"]>;
  costs?: Partial<BacktestConfig["strategy"]["costs"]>;
}): BacktestConfig["strategy"] {
  return {
    entry: { trigger: "immediate", triggerPct: 10, lookback: 2, minVolume24hUsd: 0, minPoolAgeHours: 0, ...patch.entry },
    exit: { takeProfitPct: null, stopLossPct: null, trailingStopPct: null, maxHoldingCandles: 1000, ...patch.exit },
    sizing: { fractionOfEquity: 0.1, maxVolumePct: 100, ...patch.sizing },
    costs: { poolFeeBps: 0, slippageBps: 0, ...patch.costs },
    startEquity: 10_000,
  };
}

describe("fills", () => {
  it("fills at the next candle's open, never at the signal candle", () => {
    const { trades } = simulate([series([[0, 1, 2], [1, 5, 5], [2, 5, 5]], "AAA", 2)], strategy({}), H);
    expect(trades[0].entryTs).toBe(T0 + H);
    expect(trades[0].entryPx).toBeCloseTo(5, 6);
  });

  it("exits on the open after the take-profit close", () => {
    const pool = series([[0, 1, 1], [1, 1, 3], [2, 2.5, 2.5], [3, 9, 9]]);
    const [trade] = simulate([pool], strategy({ exit: { takeProfitPct: 100 } }), H).trades;
    expect(trade.outcome).toBe("tp");
    expect(trade.exitTs).toBe(T0 + 2 * H);
    expect(trade.exitPx).toBeCloseTo(2.5, 6);
  });

  it("charges the pool fee and slippage on both fills", () => {
    const pool = series([[0, 1, 1], [1, 1, 1], [2, 1, 1]], "AAA", 2);
    const m = simulate([pool], strategy({ costs: { poolFeeBps: 100, slippageBps: 100 } }), H);
    // Buy: 1% fee, then a price 1% worse. Sell: a price 1% worse, then a 1% fee.
    expect(m.trades[0].pnlPct).toBeCloseTo(((0.99 / 1.01) * 0.99 * 0.99 - 1) * 100, 5);
    expect(m.totalCostUsd).toBeCloseTo(-m.trades[0].pnlUsd, 6);
  });

  it("never buys more than the allowed share of the signal candle's volume", () => {
    const pool = series([[0, 1, 1, 500], [1, 1, 1, 1e9], [2, 1, 1, 1e9]], "AAA", 2);
    const [trade] = simulate([pool], strategy({ sizing: { maxVolumePct: 2 } }), H).trades;
    expect(trade.sizeUsd).toBeCloseTo(10, 6);
  });

  it("makes a thin exit pay for its price impact", () => {
    const pool = series([[0, 1, 1], [1, 1, 100, 10], [2, 100, 100]], "AAA");
    const [trade] = simulate([pool], strategy({ exit: { takeProfitPct: 100 } }), H).trades;
    // 1,000 USD grew 100x on paper, but only 10 USD of volume stands behind it.
    expect(trade.pnlUsd).toBeLessThan(0);
  });
});

describe("death", () => {
  it("writes a position off after 48 hours without a trade", () => {
    const pool = series([[0, 1, 1], [1, 1, 1]]);
    const [trade] = simulate([pool], strategy({}), H).trades;
    expect(trade.outcome).toBe("death");
    expect(trade.pnlPct).toBe(-100);
    expect(trade.exitTs).toBe(T0 + 49 * H);
    expect(wentSilent(pool)).toBe(true);
  });

  it("treats a 99% fall from entry as a death", () => {
    const pool = series([[0, 1, 1], [1, 1, 0.005], [2, 0.004, 0.004]]);
    const [trade] = simulate([pool], strategy({}), H).trades;
    expect(trade.outcome).toBe("death");
    expect(trade.exitPx).toBeCloseTo(0.004, 8);
  });
});

describe("entry rules", () => {
  it("waits for pool age and 24h volume using past candles only", () => {
    const pool = series([[0, 1, 1, 10], [1, 1, 1, 10], [2, 1, 1, 10], [3, 1, 1, 10], [4, 1, 1, 10]], "AAA", 4);
    const rules = strategy({ entry: { minPoolAgeHours: 2, minVolume24hUsd: 30 } });
    expect(simulate([pool], rules, H).trades[0].entryTs).toBe(T0 + 3 * H);
  });

  it("buys a breakout above the previous highs", () => {
    const pool = series([[0, 2, 2], [1, 2, 2], [2, 2, 3], [3, 3, 3], [4, 3, 3]], "AAA", 4);
    expect(simulate([pool], strategy({ entry: { trigger: "breakout" } }), H).trades[0].entryTs).toBe(T0 + 3 * H);
  });
});

describe("real pool candles", () => {
  const pools: PoolSeries[] = fixture.pools;
  const rules = DEFAULT_CONFIG.strategy;
  const run = (input: PoolSeries[]) => simulate(input, rules, H);

  it("records where the candles came from", () => {
    expect(fixture.fetchedAt).toMatch(/^\d{4}-/);
    for (const p of fixture.pools) expect(p.sourceUrl).toContain("/ohlcv/hour");
  });

  it("is deterministic and independent of pool order", () => {
    expect(run([...pools].reverse())).toEqual(run(pools));
  });

  it("has no look-ahead: hiding the future leaves finished trades unchanged", () => {
    const full = run(pools);
    expect(full.trades.length).toBeGreaterThan(0);
    for (const trade of full.trades) {
      const cut = trade.exitTs;
      const hidden = pools.map((p) => ({ ...p, candles: p.candles.filter((c) => c.ts <= cut) }));
      const before = run(hidden).trades.filter((t) => t.exitTs <= cut);
      expect(before).toEqual(full.trades.filter((t) => t.exitTs <= cut));
    }
  });

  it("prices every entry off a real candle open", () => {
    for (const trade of run(pools).trades) {
      const candle = pools.find((p) => p.address === trade.pool)!.candles.find((c) => c.ts === trade.entryTs)!;
      expect(trade.entryPx).toBeGreaterThanOrEqual(candle.o);
    }
  });
});

describe("shareable form", () => {
  it("round-trips a config through its URL id", () => {
    expect(decodeConfig(encodeConfig(DEFAULT_CONFIG))).toEqual(DEFAULT_CONFIG);
    expect(decodeConfig("not-a-config")).toBeNull();
  });

  it("round-trips a memo that fits in one transaction", () => {
    const fields = {
      hash: "a".repeat(64),
      configId: encodeConfig(DEFAULT_CONFIG),
      fullReturnPct: -12.34,
      survivorReturnPct: 5.6,
      dead: 82,
      sampled: 100,
      trades: 19,
    };
    const memo = formatMemo(fields);
    expect(Buffer.byteLength(memo)).toBeLessThanOrEqual(566);
    expect(parseMemo(memo)).toEqual(fields);
  });
});
