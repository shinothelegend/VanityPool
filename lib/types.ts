import type { BacktestConfig } from "./config";
import type { EquityPoint, Metrics } from "./engine/types";

export type CohortPool = {
  address: string;
  name: string;
  symbol: string;
  tokenAddress: string;
  imageUrl: string | null;
  dex: string;
  createdAt: string;
  /** Snapshot at discovery time. Used to label survivors, never to pick the sample. */
  reserveUsd: number;
  volume24hUsd: number;
};

export type Grave = {
  address: string;
  symbol: string;
  tokenAddress: string;
  imageUrl: string | null;
  reserveUsd: number;
  /** "silent": stopped trading inside the window. "drained": traded on, but is empty today. */
  kind: "silent" | "drained";
  diedTs: number | null;
  impactOnEquityPct: number;
  traded: boolean;
};

/** One sampled pool as it shows on the cohort map, in birth order. Not part of the result hash. */
export type CohortTile = {
  address: string;
  dead: boolean;
  /** How a dead pool died; null for survivors. */
  kind: "silent" | "drained" | null;
  /** The strategy's profit or loss on this pool in USD, or null when it never traded it. */
  pnlUsd: number | null;
};

export type BacktestResult = {
  config: BacktestConfig;
  ranAt: string;
  hash: string;
  /** Server signature over the memo and pool list, so only computed results can be anchored. */
  anchorToken: string | null;
  /** Sampled pool addresses, sorted: written on chain so a re-run can replay them. */
  poolList: string[];
  /** True when the pools came from the on-chain record rather than a fresh sample. */
  replayed: boolean;
  memo: string;
  full: Metrics;
  survivors: Omit<Metrics, "trades" | "equityCurve"> & { equityCurve: EquityPoint[] };
  graveyard: Grave[];
  cohort: CohortTile[];
  coverage: {
    sampled: number;
    requested: number;
    withCandles: number;
    dead: number;
    candles: number;
    fromTs: number | null;
    toTs: number | null;
    apiCalls: number;
  };
};

export type BacktestEvent =
  | { type: "stage"; stage: "universe" | "candles" | "graveyard" | "engine"; message: string }
  | { type: "universe"; total: number }
  | {
      type: "pool";
      done: number;
      total: number;
      symbol: string;
      candles: number;
      dead: boolean;
      /** Close prices relative to the first open, for the live tape. */
      spark: number[];
    }
  | { type: "result"; result: BacktestResult }
  | { type: "error"; message: string };
