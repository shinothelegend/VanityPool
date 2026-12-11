"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CountUp } from "./CountUp";
import { dexLabel, type BacktestConfig } from "@/lib/config";
import type { EquityPoint } from "@/lib/engine/types";
import { count, day, signedPct, usd } from "@/lib/format";
import type { BacktestResult } from "@/lib/types";

type Showcase = {
  configId: string;
  universe: BacktestConfig["universe"];
  ranAt: string;
  coverage: BacktestResult["coverage"];
  fullReturnPct: number;
  survivorReturnPct: number;
  trades: number;
  survivorTrades: number;
  full: EquityPoint[];
  survivors: EquityPoint[];
};

const rise = { hidden: { opacity: 0, y: 16 }, shown: { opacity: 1, y: 0 } };

/** The two curves from one real run: the full one draws first, then they split. */
function SplitChart({ data }: { data: Showcase }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.95", "end 0.7"] });
  const fullLength = useTransform(scrollYProgress, [0, 0.55], [0.05, 1]);
  const survivorLength = useTransform(scrollYProgress, [0.45, 1], [0, 1]);
  const survivorOpacity = useTransform(scrollYProgress, [0.45, 0.5], [0, 1]);

  const all = [...data.full, ...data.survivors];
  const [t0, t1] = [data.full[0].ts, data.full[data.full.length - 1].ts];
  const lo = Math.min(...all.map((p) => p.equity));
  const hi = Math.max(...all.map((p) => p.equity));
  const path = (points: EquityPoint[]) =>
    points
      .map((p, i) => {
        const x = ((p.ts - t0) / (t1 - t0 || 1)) * 1000;
        const y = 290 - ((p.equity - lo) / (hi - lo || 1)) * 280;
        return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");

  return (
    <div ref={ref}>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        <li className="flex items-center gap-2"><span className="h-0.5 w-5 bg-amber" /> Every sampled pool</li>
        <li className="flex items-center gap-2"><span className="h-0.5 w-5 bg-survivor" /> Survivors only</li>
        <li className="num ml-auto">
          {usd(lo)} to {usd(hi)}
        </li>
      </ul>
      <svg viewBox="0 0 1000 300" preserveAspectRatio="none" className="h-56 w-full md:h-80" role="img"
        aria-label={`Equity of one strategy: ${signedPct(data.fullReturnPct)} on every pool, ${signedPct(data.survivorReturnPct)} on survivors only`}>
        <motion.path d={path(data.full)} fill="none" stroke="#cf8a12" strokeWidth={2} vectorEffect="non-scaling-stroke"
          style={reduced ? undefined : { pathLength: fullLength }} />
        <motion.path d={path(data.survivors)} fill="none" stroke="#4c8fd6" strokeWidth={2} vectorEffect="non-scaling-stroke"
          style={reduced ? undefined : { pathLength: survivorLength, opacity: survivorOpacity }} />
      </svg>
    </div>
  );
}

export function Landing() {
  const [data, setData] = useState<Showcase | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/showcase", { signal: abort.signal, cache: "no-store" })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error);
        setData(body);
      })
      .catch((e: Error) => {
        if (!abort.signal.aborted) setError(e.message);
      });
    return () => abort.abort();
  }, [attempt]);

  const stats = data
    ? [
        { label: "Pools sampled", value: data.coverage.sampled },
        { label: "Dead today or gone quiet", value: data.coverage.dead },
        { label: "Candles replayed", value: data.coverage.candles },
        { label: "CoinGecko calls", value: data.coverage.apiCalls },
      ]
    : [];

  return (
    <>
      <motion.section className="shell pt-14 md:pt-24" initial="hidden" animate="shown"
        transition={{ staggerChildren: 0.08 }}>
        <motion.p variants={rise} className="label">
          Solana DEX strategy backtester
        </motion.p>
        <motion.h1 variants={rise} className="mt-4 max-w-4xl font-display text-5xl leading-[1.02] md:text-7xl">
          Your backtest only met the pools that <em className="text-amber">survived</em>.
        </motion.h1>
        <motion.p variants={rise} className="mt-6 max-w-xl text-base text-muted md:text-lg">
          VanityPool picks pools by the day they were born, not by how they are doing now. Then it replays your rules on
          all of them, including the ones that went to zero.
        </motion.p>
        <motion.div variants={rise} className="mt-8 flex flex-wrap gap-3">
          <Link href="/builder" className="btn btn-primary">
            Build a backtest
          </Link>
          <Link href="/results" className="btn">
            See anchored results
          </Link>
        </motion.div>
      </motion.section>

      <section className="shell mt-16" aria-live="polite">
        {error ? (
          <div className="panel p-6">
            <p className="font-medium">The live example could not load.</p>
            <p className="mt-1 text-sm text-muted">{error}</p>
            <button className="btn mt-4" onClick={() => { setError(null); setAttempt((a) => a + 1); }}>
              Try again
            </button>
          </div>
        ) : !data ? (
          <div className="panel p-6">
            <p className="label">Running the example now</p>
            <p className="mt-2 text-sm text-muted">
              Fetching real pools and candles from CoinGecko. The first visit takes up to half a minute.
            </p>
          </div>
        ) : (
          <>
            <dl className="grid grid-cols-2 border-l border-t border-line md:grid-cols-4">
              {stats.map((s) => (
                <div key={s.label} className="border-b border-r border-line p-4 md:p-5">
                  <dt className="label">{s.label}</dt>
                  <dd className="mt-2 text-2xl md:text-3xl">
                    <CountUp value={s.value} format={(v) => count(Math.round(v))} />
                  </dd>
                </div>
              ))}
            </dl>

            <div className="panel mt-8 p-4 md:p-8">
              <p className="label">
                Launch sniper on {dexLabel(data.universe.dex)} pools born {day(Date.parse(data.universe.date) / 1000)},{" "}
                {data.universe.horizonDays} days each
              </p>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <div>
                  <p className="num text-4xl text-amber md:text-5xl">{signedPct(data.fullReturnPct)}</p>
                  <p className="mt-1 text-sm text-muted">Every sampled pool, {count(data.trades)} trades</p>
                </div>
                <div>
                  <p className="num text-4xl text-survivor md:text-5xl">{signedPct(data.survivorReturnPct)}</p>
                  <p className="mt-1 text-sm text-muted">What a survivors-only test reports, {count(data.survivorTrades)} trades</p>
                </div>
              </div>
              <div className="mt-6">
                <SplitChart data={data} />
              </div>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="max-w-xl text-sm text-muted">
                  A real run, computed {new Date(data.ranAt).toISOString().slice(0, 10)}. Buys in each pool&apos;s first hours,
                  where dead pools hurt most; slower rules show a smaller gap.
                </p>
                <Link href={`/backtest/${data.configId}`} className="btn">
                  Open this run
                </Link>
              </div>
            </div>
          </>
        )}
      </section>

      <section className="shell mt-20 grid gap-8 md:grid-cols-3">
        {[
          ["Born, not chosen", "The sample is drawn from the pools a DEX created that day. No filter on today's liquidity or volume."],
          ["Costs on every fill", "Pool fee, slippage and price impact against the candle's volume. Fills happen on the next candle."],
          ["Checkable later", "Anchor the result hash on Solana devnet, then re-run it and compare."],
        ].map(([title, body], i) => (
          <div key={title} className="border-t border-line pt-4">
            <p className="num text-xs text-faint">0{i + 1}</p>
            <h2 className="mt-2 font-display text-2xl">{title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
          </div>
        ))}
      </section>
    </>
  );
}
