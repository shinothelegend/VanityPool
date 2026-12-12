"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useDexHint } from "./DexGuide";
import { Dex } from "./Dex";
import { Results } from "./Results";
import { dexLabel, type BacktestConfig } from "@/lib/config";
import { count, day } from "@/lib/format";
import type { BacktestEvent, BacktestResult } from "@/lib/types";

type Tile = Extract<BacktestEvent, { type: "pool" }>;
type Progress = {
  message: string;
  total: number;
  tiles: Tile[];
  result: BacktestResult | null;
  error: string | null;
};

const EMPTY: Progress = { message: "Starting", total: 0, tiles: [], result: null, error: null };

function Spark({ points, dead }: { points: number[]; dead: boolean }) {
  const hi = Math.max(...points, 1);
  const lo = Math.min(...points, 1);
  const line = points
    .map((p, i) => {
      // Log scale, so a 100x spike does not flatten everything else.
      const y = (Math.log(p) - Math.log(lo)) / (Math.log(hi) - Math.log(lo) || 1);
      return `${(i / Math.max(points.length - 1, 1)) * 60},${22 - y * 20}`;
    })
    .join(" ");
  return (
    <svg viewBox="0 0 60 24" className="h-7 w-full" aria-hidden>
      <polyline points={line} fill="none" stroke={dead ? "var(--c-death)" : "var(--c-muted)"} strokeWidth={2} />
    </svg>
  );
}

export function Runner({ id, config, expectedHash }: { id: string; config: BacktestConfig; expectedHash: string | null }) {
  const [progress, setProgress] = useState<Progress>(EMPTY);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    const apply = (event: BacktestEvent) =>
      setProgress((p) => {
        switch (event.type) {
          case "stage": return { ...p, message: event.message };
          case "universe": return { ...p, total: event.total };
          case "pool": return { ...p, tiles: [...p.tiles, event] };
          case "result": return { ...p, result: event.result };
          case "error": return { ...p, error: event.message };
        }
      });

    (async () => {
      setProgress(EMPTY);
      const res = await fetch("/api/backtest", { method: "POST", body: JSON.stringify({ ...config, verify: expectedHash ?? undefined }), signal: abort.signal });
      if (!res.ok || !res.body) throw new Error((await res.json()).error);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let finished = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const lines = (buffer + value).split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines.filter(Boolean)) {
          const event = JSON.parse(line) as BacktestEvent;
          finished ||= event.type === "result" || event.type === "error";
          apply(event);
        }
      }
      if (!finished) throw new Error("The server stopped before finishing. Try a smaller sample.");
    })().catch((error: Error) => {
      if (!abort.signal.aborted) apply({ type: "error", message: error.message });
    });

    return () => abort.abort();
  }, [config, expectedHash, attempt]);

  const { result, error, tiles, total, message } = progress;
  const rerun = () => setAttempt((a) => a + 1);
  const { universe } = config;
  const candles = tiles.reduce((a, t) => a + t.candles, 0);
  const verified = expectedHash && result ? result.hash === expectedHash : null;
  useDexHint(
    error
      ? "That run stopped. Press Try again; if CoinGecko is rate limiting, wait a minute first."
      : verified === null
        ? null
        : verified
          ? "Verified. This re-run gives the same hash that was written to devnet."
          : "The hash differs from the anchored one. The note above says why.",
    error || verified === false ? "uneasy" : "happy",
  );

  return (
    <div className="shell pt-10 md:pt-16">
      <p className="label">Backtest</p>
      <h1 className="mt-3 font-display text-5xl leading-[1.02] md:text-7xl">
        {dexLabel(universe.dex)} pools born <span className="accent">{day(Date.parse(universe.date) / 1000)}</span>
      </h1>
      <p className="mt-4 text-lg text-muted">
        {universe.sample} pools · {universe.horizonDays} days each · {universe.timeframe} candles ·{" "}
        <Link href="/builder" className="link">change the rules</Link>
      </p>

      {expectedHash && result && (
        <p role="status" className={`card mt-6 flex items-center gap-4 border-l-4 p-4 text-base md:p-5 ${result.hash === expectedHash ? "!border-l-survivor" : "!border-l-death"}`}>
          <Dex mood={result.hash === expectedHash ? "happy" : "uneasy"} size={56} />
          <span>
            {result.hash === expectedHash
              ? result.replayed
                ? `Verified: replaying the ${result.poolList.length} pools recorded on devnet produces the anchored hash.`
                : "Verified: this re-run produces the same hash that was anchored on devnet."
              : result.replayed
                ? "The recorded pools were replayed, but the hash differs: CoinGecko's history for them has changed since."
                : "No pool list is recorded for this anchor, so the pools were sampled again and CoinGecko's listing has changed."}
          </span>
        </p>
      )}

      <div className="mt-8">
        {error ? (
          <div className="card flex flex-wrap items-center gap-6 p-6 md:p-8" role="alert">
            <Dex mood="uneasy" size={110} />
            <div className="min-w-0 flex-1">
              <p className="font-display text-3xl">The run stopped</p>
              <p className="mt-2 text-base text-muted">{error}</p>
              <button className="btn btn-primary mt-4" onClick={rerun}>Try again</button>
            </div>
          </div>
        ) : result ? (
          <Results key={result.ranAt} result={result} onRerun={rerun} />
        ) : (
          <div className="card wash relative p-5 md:p-9" key={id}>
            <div aria-hidden className="absolute right-5 top-4 hidden sm:block md:right-9 md:top-6">
              <Dex mood="thinking" size={92} />
            </div>
            <p aria-live="polite" className="max-w-[calc(100%-7rem)] text-lg">{message}</p>
            <p className="mt-3">
              <span className="num text-5xl">{tiles.length}</span>
              <span className="num text-muted"> / {total || "…"} pools</span>
              <span className="num ml-6 text-muted">{count(candles)} candles</span>
              <span className="num ml-6 text-death">{tiles.filter((t) => t.dead).length} dead</span>
            </p>
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-raise" role="progressbar" aria-label="Pools loaded" aria-valuemin={0}
              aria-valuemax={total || 1} aria-valuenow={tiles.length}>
              <div className="h-full rounded-full bg-[linear-gradient(90deg,var(--c-amber),var(--accent-2))] transition-[width] duration-200"
                style={{ width: `${total ? (tiles.length / total) * 100 : 0}%` }} />
            </div>
            <ul className="mt-6 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-10">
              {tiles.map((t) => (
                <motion.li key={t.done} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-xl border border-line bg-raise/60 p-2.5">
                  <p className={`truncate text-sm ${t.dead ? "text-death" : "text-muted"}`}>{t.symbol}</p>
                  <Spark points={t.spark} dead={t.dead} />
                </motion.li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
