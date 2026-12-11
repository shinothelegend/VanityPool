"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import { AnchorPanel } from "./AnchorPanel";
import { CohortMap } from "./CohortMap";
import { CountUp } from "./CountUp";
import { EquityChart } from "./EquityChart";
import { Graveyard } from "./Graveyard";
import { useDexHint } from "./DexGuide";
import { SILENCE_SECONDS } from "@/lib/engine/engine";
import type { Outcome, Trade } from "@/lib/engine/types";
import { count, day, dayTime, duration, signedPct, usd } from "@/lib/format";
import type { BacktestResult } from "@/lib/types";

const OUTCOME: Record<Outcome, string> = {
  tp: "Take profit",
  sl: "Stop loss",
  trail: "Trailing stop",
  time: "Time exit",
  death: "Died",
  end: "Window ended",
};

const ratio = (v: number) => v.toFixed(2);
const percent = (v: number) => `${v.toFixed(1)}%`;

function Trades({ trades }: { trades: Trade[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? trades : trades.slice(0, 12);
  return (
    <section aria-labelledby="trades">
      <h2 id="trades" className="font-display text-3xl">Trades</h2>
      {trades.length === 0 ? (
        <p className="card mt-4 p-5 text-base text-muted">
          No pool met the entry rules. Lower the volume or age minimum, or change the trigger.
        </p>
      ) : (
        <>
          <div className="card mt-5 overflow-x-auto">
            <table className="w-full min-w-[680px] text-base">
              <thead>
                <tr className="label border-b border-line text-left [&>th]:px-4 [&>th]:py-3.5 [&>th]:font-medium">
                  <th>Pool</th><th>Bought (UTC)</th><th>Held</th><th>Exit</th>
                  <th className="!text-right">Size</th><th className="!text-right">Costs</th><th className="!text-right">Net</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((t) => (
                  <tr key={`${t.pool}-${t.entryTs}`} className="border-b border-line transition-colors last:border-0 hover:bg-raise/60 [&>td]:px-4 [&>td]:py-3">
                    <td className="max-w-40 truncate">
                      <a className="link max-sm:inline-flex max-sm:min-h-11 max-sm:items-center" href={`https://www.geckoterminal.com/solana/pools/${t.pool}`} target="_blank" rel="noopener noreferrer">
                        {t.symbol}
                      </a>
                    </td>
                    <td className="num text-muted">{dayTime(t.entryTs)}</td>
                    <td className="num text-muted">{duration(t.exitTs - t.entryTs)}</td>
                    <td>{t.outcome === "death" ? <span className="delta delta-down">{OUTCOME[t.outcome]}</span> : OUTCOME[t.outcome]}</td>
                    <td className="num text-right">{usd(t.sizeUsd)}</td>
                    <td className="num text-right text-muted">{usd(t.costUsd)}</td>
                    <td className="num text-right">{signedPct(t.pnlPct, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {trades.length > 12 && (
            <button className="btn mt-4" onClick={() => setAll((v) => !v)}>
              {all ? "Show fewer" : `Show all ${trades.length} trades`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

export function Results({ result, onRerun }: { result: BacktestResult; onRerun: () => void }) {
  const [overlay, setOverlay] = useState(false);
  const { full, survivors, coverage, config } = result;
  const { costs, sizing, entry } = config.strategy;
  const deadPools = new Set(result.graveyard.map((g) => g.address));
  const deaths = full.trades.filter((t) => deadPools.has(t.pool)).map((t) => ({ ts: t.exitTs, label: t.symbol }));
  const gap = survivors.totalReturnPct - full.totalReturnPct;
  const tradeCount = full.trades.length;
  useDexHint(
    tradeCount === 0
      ? "No pool met your rules. Loosen the volume or age minimum, or change the trigger."
      : tradeCount < 30
        ? `Only ${tradeCount} trades. Read this as a sketch, not an edge.`
        : Math.abs(gap) >= 1
          ? `Leaving out the dead ${gap >= 0 ? "flatters" : "understates"} this by ${Math.abs(gap).toFixed(1)} points. Flip the survivors-only switch to see it.`
          : "Dead pools barely moved this one. The graveyard shows what they did.",
    tradeCount < 30 ? "uneasy" : Math.abs(gap) >= 1 ? "curious" : "idle",
  );

  const metrics: { label: string; value: number | null; format: (v: number) => string; note?: string }[] = [
    { label: "Trades", value: full.trades.length, format: (v) => count(Math.round(v)) },
    { label: "Win rate", value: full.winRatePct, format: percent },
    { label: "Profit factor", value: full.profitFactor, format: ratio, note: "Gross wins ÷ gross losses" },
    { label: "Average trade", value: full.avgTradePct, format: (v) => signedPct(v, 1) },
    { label: "Max drawdown", value: full.maxDrawdownPct, format: percent },
    { label: "Sharpe-like", value: full.sharpeLike, format: ratio, note: "Annualised from a short window" },
    { label: "Costs paid", value: full.totalCostUsd, format: usd, note: "Fees, slippage, price impact" },
    { label: "Cost drag", value: full.costDragPct, format: percent, note: "Costs ÷ PnL before costs" },
  ];

  const best = full.trades.reduce<Trade | null>((top, t) => (!top || t.pnlUsd > top.pnlUsd ? t : top), null);
  const withoutBest = best ? ((full.endEquity - best.pnlUsd) / full.startEquity - 1) * 100 : 0;

  const warnings = [
    best &&
      full.totalReturnPct > 0 &&
      withoutBest <= 0 &&
      `One trade carries this result. Without ${best.symbol} (${signedPct(best.pnlPct, 0)}) the return would be ${signedPct(withoutBest)}.`,
    full.trades.length < 30 && `Only ${full.trades.length} trades. That is too few to call this an edge.`,
    config.universe.horizonDays <= 14 &&
      `Short window: each pool is followed for ${config.universe.horizonDays} days, and every pool was born on one day.`,
    coverage.sampled < coverage.requested &&
      `CoinGecko lists ${coverage.sampled} matching pools for that day, not the ${coverage.requested} asked for.`,
  ].filter((w): w is string => Boolean(w));

  return (
    <motion.div className="grid grid-cols-[minmax(0,1fr)] gap-10" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <section className="card wash p-5 md:p-9" style={{ ["--wash-a" as string]: "var(--glow-a)", ["--wash-b" as string]: "var(--glow-b)" }}>
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <p className="label">Return on every sampled pool</p>
            <p className="mt-2 text-5xl text-amber md:text-7xl">
              <CountUp value={full.totalReturnPct} format={signedPct} />
            </p>
            <p className="num mt-3 text-base text-muted">
              {usd(full.startEquity)} → {usd(full.endEquity)}
            </p>
          </div>
          <div aria-live="polite">
            <p className="label">Survivors only</p>
            {overlay ? (
              <>
                <p className="mt-2 text-5xl text-survivor md:text-7xl">
                  <CountUp value={survivors.totalReturnPct} format={signedPct} />
                </p>
                <p className="num mt-3 text-base text-muted">
                  {count(survivors.poolsTraded)} trades, against {count(full.trades.length)} on every pool
                </p>
                <p className="mt-1 text-base text-muted">
                  Leaving out the dead {gap >= 0 ? "flatters" : "understates"} this strategy by{" "}
                  <span className="num text-paper">{Math.abs(gap).toFixed(2)}</span> points.
                </p>
              </>
            ) : (
              <p className="mt-3 max-w-xs text-base text-muted">
                A normal backtester samples pools that still exist. See what it would have told you.
              </p>
            )}
            <div className="seg mt-5" role="group" aria-label="Which pools the chart shows">
              <button aria-pressed={!overlay} onClick={() => setOverlay(false)}>Every pool</button>
              <button aria-pressed={overlay} onClick={() => setOverlay(true)}>Show survivors-only</button>
            </div>
          </div>
        </div>
        <div className="mt-8">
          <EquityChart full={full.equityCurve} survivors={overlay ? survivors.equityCurve : undefined}
            startEquity={full.startEquity} deaths={deaths} />
        </div>
        <p className="num mt-6 text-sm leading-relaxed text-muted">
          Fee {costs.poolFeeBps} bps · slippage {costs.slippageBps} bps · price impact on · max {sizing.maxVolumePct}% of candle
          volume · min 24h volume {usd(entry.minVolume24hUsd)} · written off after {SILENCE_SECONDS / 3600}h without a trade ·{" "}
          {coverage.dead} of {coverage.sampled} pools dead
          {coverage.fromTs && coverage.toTs ? ` · ${day(coverage.fromTs)} to ${day(coverage.toTs)}` : ""} · Data by CoinGecko
        </p>
      </section>

      {warnings.length > 0 && (
        <ul className="card grid gap-3 border-l-4 !border-l-amber p-5 text-base md:p-6">
          {warnings.map((w) => <li key={w}>{w}</li>)}
          <li className="text-muted">
            Pools CoinGecko no longer lists cannot be sampled, so real losses may be worse than shown.
          </li>
        </ul>
      )}

      {result.cohort?.length > 0 && (
        <section className="card wash grid gap-8 p-5 md:p-9 lg:grid-cols-[0.8fr_1.2fr]" aria-labelledby="cohort"
          style={{ ["--wash-a" as string]: "var(--glow-b)" }}>
          <div>
            <p className="label">Your cohort</p>
            <h2 id="cohort" className="mt-3 font-display text-3xl leading-[1.2] md:text-4xl">
              {count(coverage.dead)} of {count(coverage.sampled)} pools <span className="accent">died.</span>
            </h2>
            <p className="mt-4 text-lg text-muted">
              Each tile is one pool, in the order it was born. Rings mark the pools your rules actually bought.
            </p>
          </div>
          <CohortMap tiles={result.cohort} columns={result.cohort.length > 60 ? 10 : 8} startEquity={full.startEquity} />
        </section>
      )}

      <section aria-label="Metrics">
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {metrics.map((m) => (
            <div key={m.label} className="card p-5 md:p-6">
              <dt className="label">{m.label}</dt>
              <dd className="mt-3 text-3xl">
                {m.value === null ? <span className="num text-faint">—</span> : <CountUp value={m.value} format={m.format} />}
              </dd>
              {m.note && <dd className="mt-2 text-sm text-faint">{m.note}</dd>}
            </div>
          ))}
        </dl>
      </section>

      <Trades trades={full.trades} />
      <Graveyard graves={result.graveyard} sampled={coverage.sampled} />
      <AnchorPanel result={result} />

      <div className="flex flex-wrap items-center justify-between gap-3 text-base text-muted">
        <p>
          Run {result.ranAt.slice(0, 16).replace("T", " ")} UTC · {count(coverage.candles)} candles ·{" "}
          {coverage.apiCalls} CoinGecko requests
        </p>
        <button className="btn" onClick={onRerun}>Run again</button>
      </div>
    </motion.div>
  );
}
