import type { BacktestConfig } from "../config";
import type { Candle, EquityPoint, Metrics, Outcome, PoolSeries, Trade } from "./types";

type Strategy = BacktestConfig["strategy"];

/** A pool with no trade for this long is unsellable: the position is written off. */
export const SILENCE_SECONDS = 48 * 3600;
/** A close this far below the entry price ends the trade as a death. */
export const RUIN_FRACTION = 0.99;

type Position = {
  qty: number;
  sizeUsd: number;
  entryTs: number;
  entryPx: number;
  entryRawPx: number;
  peakClose: number;
};

type PoolState = {
  pool: PoolSeries;
  byTs: Map<number, Candle>;
  seen: Candle[];
  last: Candle | null;
  highSoFar: number;
  position: Position | null;
  /** Orders created on a close, filled on the next traded candle's open. */
  pendingEntry: { signalVolume: number; signalTs: number } | null;
  pendingExit: { reason: Outcome; signalVolume: number } | null;
  done: boolean;
};

/** Price moves against the order in proportion to its size relative to traded volume. */
const impact = (orderUsd: number, volumeUsd: number) => orderUsd / Math.max(volumeUsd, 1);

function sellValue(qty: number, price: number, volume: number, strategy: Strategy) {
  const { poolFeeBps, slippageBps } = strategy.costs;
  const fillPx = (price * (1 - slippageBps / 10_000)) / (1 + impact(qty * price, volume));
  const gross = qty * fillPx;
  const proceeds = gross * (1 - poolFeeBps / 10_000);
  return { fillPx, proceeds };
}

function entrySignal(state: PoolState, candle: Candle, closeTs: number, strategy: Strategy): boolean {
  const { trigger, triggerPct, lookback, minVolume24hUsd, minPoolAgeHours } = strategy.entry;
  if (closeTs - state.pool.createdTs < minPoolAgeHours * 3600) return false;

  const seen = state.seen;
  let volume24h = 0;
  for (let i = seen.length - 1; i >= 0 && seen[i].ts > candle.ts - 86_400; i--) volume24h += seen[i].v;
  if (volume24h < minVolume24hUsd) return false;

  if (trigger === "immediate") return true;
  if (trigger === "dip") return candle.c <= state.highSoFar * (1 - triggerPct / 100);

  const prior = seen.slice(-1 - lookback, -1);
  if (prior.length < lookback) return false;
  if (trigger === "breakout") return candle.c > Math.max(...prior.map((p) => p.h));
  return candle.c >= prior[0].c * (1 + triggerPct / 100);
}

function exitSignal(position: Position, candle: Candle, step: number, strategy: Strategy): Outcome | null {
  const { takeProfitPct, stopLossPct, trailingStopPct, maxHoldingCandles } = strategy.exit;
  const { entryPx, entryTs, peakClose } = position;
  if (candle.c <= entryPx * (1 - RUIN_FRACTION)) return "death";
  if (stopLossPct !== null && candle.c <= entryPx * (1 - stopLossPct / 100)) return "sl";
  if (trailingStopPct !== null && candle.c <= peakClose * (1 - trailingStopPct / 100)) return "trail";
  if (takeProfitPct !== null && candle.c >= entryPx * (1 + takeProfitPct / 100)) return "tp";
  if ((candle.ts - entryTs) / step + 1 >= maxHoldingCandles) return "time";
  return null;
}

/**
 * Replays one strategy over many pools with a shared cash balance.
 * Pure and deterministic: signals use a candle's close, fills use the next
 * traded candle's open, and nothing after the current step is ever read.
 */
export function simulate(pools: PoolSeries[], strategy: Strategy, step: number): Metrics {
  const { startEquity } = strategy;
  const { fractionOfEquity, maxVolumePct } = strategy.sizing;
  const { poolFeeBps, slippageBps } = strategy.costs;
  const bucket = (ts: number) => Math.floor(ts / step) * step;

  const states: PoolState[] = [...pools]
    .sort((a, b) => (a.address < b.address ? -1 : 1))
    .map((pool) => ({
      pool,
      byTs: new Map(pool.candles.map((c) => [bucket(c.ts), c])),
      seen: [],
      last: null,
      highSoFar: 0,
      position: null,
      pendingEntry: null,
      pendingExit: null,
      done: false,
    }));

  let cash = startEquity;
  let equity = startEquity;
  const trades: Trade[] = [];
  const equityCurve: EquityPoint[] = [];

  const close = (s: PoolState, exitTs: number, exitPx: number, proceeds: number, rawExitPx: number, outcome: Outcome) => {
    const p = s.position!;
    const grossPnl = p.sizeUsd * (rawExitPx / p.entryRawPx - 1);
    const pnlUsd = proceeds - p.sizeUsd;
    cash += proceeds;
    trades.push({
      pool: s.pool.address,
      symbol: s.pool.symbol,
      entryTs: p.entryTs,
      entryPx: p.entryPx,
      exitTs,
      exitPx,
      sizeUsd: p.sizeUsd,
      pnlUsd,
      pnlPct: (pnlUsd / p.sizeUsd) * 100,
      costUsd: grossPnl - pnlUsd,
      outcome,
    });
    s.position = null;
    s.pendingExit = null;
    s.done = true; // one trade per pool
  };

  const starts = states.flatMap((s) => (s.pool.candles.length ? [bucket(s.pool.candles[0].ts)] : []));
  const start = starts.length ? Math.min(...starts) : 0;
  const end = starts.length ? bucket(Math.max(...states.map((s) => s.pool.endTs))) : -1;

  for (let t = start; t <= end; t += step) {
    // 1. Fill orders at this candle's open. Exits go first so their cash is usable.
    for (const s of states) {
      const candle = s.byTs.get(t);
      if (!candle || !s.position || !s.pendingExit) continue;
      const { fillPx, proceeds } = sellValue(s.position.qty, candle.o, s.pendingExit.signalVolume, strategy);
      close(s, t, fillPx, proceeds, candle.o, s.pendingExit.reason);
    }
    for (const s of states) {
      const candle = s.byTs.get(t);
      const order = s.pendingEntry;
      if (!candle || !order) continue;
      s.pendingEntry = null;
      if (t - order.signalTs >= SILENCE_SECONDS) continue;
      const size = Math.min(equity * fractionOfEquity, cash, (order.signalVolume * maxVolumePct) / 100);
      if (size < 1) continue;
      const fillPx = candle.o * (1 + slippageBps / 10_000 + impact(size, order.signalVolume));
      const qty = (size * (1 - poolFeeBps / 10_000)) / fillPx;
      cash -= size;
      s.position = { qty, sizeUsd: size, entryTs: t, entryPx: fillPx, entryRawPx: candle.o, peakClose: candle.o };
    }

    // 2. Observe closes and raise signals for the next candle.
    for (const s of states) {
      const candle = s.byTs.get(t);
      if (!candle) continue;
      s.seen.push(candle);
      s.last = candle;
      s.highSoFar = Math.max(s.highSoFar, candle.h);
      if (s.position) {
        s.position.peakClose = Math.max(s.position.peakClose, candle.c);
        const reason = exitSignal(s.position, candle, step, strategy);
        if (reason) s.pendingExit = { reason, signalVolume: candle.v };
      } else if (!s.done && !s.pendingEntry && entrySignal(s, candle, t + step, strategy)) {
        s.pendingEntry = { signalVolume: candle.v, signalTs: t };
      }
    }

    // 3. Write off silent pools; close what is still open when a window ends.
    for (const s of states) {
      if (!s.position || !s.last) continue;
      if (t - s.last.ts >= SILENCE_SECONDS) {
        close(s, t, 0, 0, 0, "death");
      } else if (t >= bucket(s.pool.endTs)) {
        const { fillPx, proceeds } = sellValue(s.position.qty, s.last.c, s.last.v, strategy);
        close(s, t, fillPx, proceeds, s.last.c, "end");
      }
    }

    // 4. Equity is liquidation value, so a thin spike cannot inflate the curve.
    equity = cash;
    for (const s of states) {
      if (s.position && s.last) equity += sellValue(s.position.qty, s.last.c, s.last.v, strategy).proceeds;
    }
    equityCurve.push({ ts: t, equity });
  }

  return summarise(startEquity, step, trades, equityCurve);
}

function summarise(startEquity: number, step: number, trades: Trade[], equityCurve: EquityPoint[]): Metrics {
  const endEquity = equityCurve.at(-1)?.equity ?? startEquity;

  let peak = startEquity;
  let maxDrawdown = 0;
  const returns: number[] = [];
  let previous = startEquity;
  for (const point of equityCurve) {
    peak = Math.max(peak, point.equity);
    maxDrawdown = Math.max(maxDrawdown, (peak - point.equity) / peak);
    if (previous > 0) returns.push(point.equity / previous - 1);
    previous = point.equity;
  }
  const mean = returns.reduce((a, b) => a + b, 0) / (returns.length || 1);
  const std = Math.sqrt(returns.reduce((a, b) => a + (b - mean) ** 2, 0) / (returns.length || 1));

  const wins = trades.filter((t) => t.pnlUsd > 0);
  const grossWin = wins.reduce((a, t) => a + t.pnlUsd, 0);
  const grossLoss = -trades.filter((t) => t.pnlUsd < 0).reduce((a, t) => a + t.pnlUsd, 0);
  const totalCostUsd = trades.reduce((a, t) => a + t.costUsd, 0);
  const grossPnlUsd = trades.reduce((a, t) => a + t.pnlUsd + t.costUsd, 0);

  return {
    startEquity,
    endEquity,
    totalReturnPct: (endEquity / startEquity - 1) * 100,
    winRatePct: trades.length ? (wins.length / trades.length) * 100 : null,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : null,
    maxDrawdownPct: maxDrawdown * 100,
    sharpeLike: std > 0 ? (mean / std) * Math.sqrt((365 * 86_400) / step) : null,
    costDragPct: Math.abs(grossPnlUsd) >= 0.01 ? (totalCostUsd / Math.abs(grossPnlUsd)) * 100 : null,
    totalCostUsd,
    grossPnlUsd,
    avgTradePct: trades.length ? trades.reduce((a, t) => a + t.pnlPct, 0) / trades.length : null,
    poolsTraded: new Set(trades.map((t) => t.pool)).size,
    trades,
    equityCurve,
  };
}

/** True when the pool stopped trading for a full silence period inside its window. */
export function wentSilent(pool: PoolSeries): boolean {
  const { candles, endTs } = pool;
  if (!candles.length) return true;
  for (let i = 1; i < candles.length; i++) {
    if (candles[i].ts - candles[i - 1].ts >= SILENCE_SECONDS) return true;
  }
  return endTs - candles[candles.length - 1].ts >= SILENCE_SECONDS;
}
