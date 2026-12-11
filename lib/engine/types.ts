export type Candle = { ts: number; o: number; h: number; l: number; c: number; v: number };

export type PoolSeries = {
  address: string;
  symbol: string;
  createdTs: number;
  /** End of this pool's observation window (unix seconds). */
  endTs: number;
  /** Traded candles only, ascending. A missing interval means nobody traded. */
  candles: Candle[];
};

export type Outcome = "tp" | "sl" | "trail" | "time" | "death" | "end";

export type Trade = {
  pool: string;
  symbol: string;
  entryTs: number;
  entryPx: number;
  exitTs: number;
  exitPx: number;
  sizeUsd: number;
  pnlUsd: number;
  /** Net of fees, slippage and price impact. */
  pnlPct: number;
  costUsd: number;
  outcome: Outcome;
};

export type EquityPoint = { ts: number; equity: number };

export type Metrics = {
  startEquity: number;
  endEquity: number;
  totalReturnPct: number;
  winRatePct: number | null;
  profitFactor: number | null;
  maxDrawdownPct: number;
  sharpeLike: number | null;
  /** Fees + slippage + impact as a share of the absolute frictionless PnL. */
  costDragPct: number | null;
  totalCostUsd: number;
  grossPnlUsd: number;
  avgTradePct: number | null;
  poolsTraded: number;
  trades: Trade[];
  equityCurve: EquityPoint[];
};
