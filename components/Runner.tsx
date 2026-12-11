"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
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
    <svg viewBox="0 0 60 24" className="h-6 w-full" aria-hidden>
      <polyline points={line} fill="none" stroke={dead ? "#e5484d" : "#a29e92"} strokeWidth={1.5} />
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
      const res = await fetch("/api/backtest", { method: "POST", body: JSON.stringify(config), signal: abort.signal });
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
  }, [config, attempt]);

  const { result, error, tiles, total, message } = progress;
  const rerun = () => setAttempt((a) => a + 1);
  const { universe } = config;
  const candles = tiles.reduce((a, t) => a + t.candles, 0);

  return (
    <div className="shell pt-10">
      <p className="label">Backtest</p>
      <h1 className="mt-2 font-display text-4xl md:text-5xl">
        {dexLabel(universe.dex)} pools born {day(Date.parse(universe.date) / 1000)}
      </h1>
      <p className="mt-2 text-sm text-muted">
        {universe.sample} pools · {universe.horizonDays} days each · {universe.timeframe} candles ·{" "}
        <Link href="/builder" className="link">change the rules</Link>
      </p>

      {expectedHash && result && (
        <p role="status" className={`mt-4 border-l-2 pl-4 text-sm ${result.hash === expectedHash ? "border-amber" : "border-death"}`}>
          {result.hash === expectedHash
            ? "Verified: this re-run produces the same hash that was anchored on devnet."
            : "This re-run does not match the anchored hash. The pool listing or candle history may have changed since."}
        </p>
      )}

      <div className="mt-8">
        {error ? (
          <div className="panel p-6" role="alert">
            <p className="font-display text-2xl">The run stopped</p>
            <p className="mt-2 text-sm text-muted">{error}</p>
            <button className="btn btn-primary mt-4" onClick={rerun}>Try again</button>
          </div>
        ) : result ? (
          <Results key={result.ranAt} result={result} onRerun={rerun} />
        ) : (
          <div className="panel p-4 md:p-6" key={id}>
            <p aria-live="polite" className="text-sm">{message}</p>
            <p className="mt-3">
              <span className="num text-4xl">{tiles.length}</span>
              <span className="num text-muted"> / {total || "…"} pools</span>
              <span className="num ml-6 text-muted">{count(candles)} candles</span>
              <span className="num ml-6 text-death">{tiles.filter((t) => t.dead).length} dead</span>
            </p>
            <div className="mt-3 h-1 bg-raise" role="progressbar" aria-label="Pools loaded" aria-valuemin={0}
              aria-valuemax={total || 1} aria-valuenow={tiles.length}>
              <div className="h-full bg-amber transition-[width] duration-200"
                style={{ width: `${total ? (tiles.length / total) * 100 : 0}%` }} />
            </div>
            <ul className="mt-5 grid grid-cols-3 gap-px bg-line sm:grid-cols-6 lg:grid-cols-10">
              {tiles.map((t) => (
                <motion.li key={t.done} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-panel p-2">
                  <p className={`truncate text-xs ${t.dead ? "text-death" : "text-muted"}`}>{t.symbol}</p>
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
