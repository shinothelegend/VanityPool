"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import {
  configSchema,
  DEFAULT_CONFIG,
  DEXES,
  encodeConfig,
  HISTORY_FLOOR,
  type BacktestConfig,
} from "@/lib/config";
import { count, usd } from "@/lib/format";
import type { CohortPool } from "@/lib/types";

type Strategy = BacktestConfig["strategy"];

const base = DEFAULT_CONFIG.strategy;
const PRESETS: { name: string; note: string; strategy: Strategy }[] = [
  { name: "Launch sniper", note: "Buy in the first hours", strategy: base },
  {
    name: "Breakout",
    note: "Wait 6h, buy a new high",
    strategy: {
      ...base,
      entry: { ...base.entry, trigger: "breakout", minVolume24hUsd: 25_000, minPoolAgeHours: 6 },
      exit: { takeProfitPct: 100, stopLossPct: 35, trailingStopPct: null, maxHoldingCandles: 72 },
    },
  },
  {
    name: "Dip buyer",
    note: "Buy 50% off the high",
    strategy: {
      ...base,
      entry: { ...base.entry, trigger: "dip", triggerPct: 50, minVolume24hUsd: 25_000, minPoolAgeHours: 12 },
      exit: { takeProfitPct: 60, stopLossPct: 40, trailingStopPct: null, maxHoldingCandles: 96 },
    },
  },
];

function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="label block">
        {label}
      </label>
      <div className="mt-1.5">{children(id)}</div>
      {hint && <p className="mt-1 text-xs text-faint">{hint}</p>}
    </div>
  );
}

function NumberField({ label, hint, value, onChange, step = 1 }: {
  label: string; hint?: string; value: number; onChange: (v: number) => void; step?: number;
}) {
  const [text, setText] = useState(String(value));
  const [seen, setSeen] = useState(value);
  // A preset changed the value from outside: show it.
  if (seen !== value) {
    setSeen(value);
    if (Number(text) !== value) setText(String(value));
  }
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <input id={id} className="field num" type="number" inputMode="decimal" step={step} value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (e.target.value !== "") onChange(Number(e.target.value));
          }}
          onBlur={() => setText(String(value))} />
      )}
    </Field>
  );
}

/** An exit rule that can be switched off. */
function OptionalPct({ label, value, fallback, onChange }: {
  label: string; value: number | null; fallback: number; onChange: (v: number | null) => void;
}) {
  return (
    <div>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" className="size-5 accent-amber" checked={value !== null}
          onChange={(e) => onChange(e.target.checked ? fallback : null)} />
        {label}
      </label>
      {value !== null && <NumberField label={`${label} %`} value={value} onChange={onChange} />}
    </div>
  );
}

function Section({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <section className="panel p-4 md:p-6">
      <h2 className="flex items-baseline gap-3 font-display text-2xl">
        <span className="num text-xs text-faint">{n}</span>
        {title}
      </h2>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function rules(c: BacktestConfig): string[] {
  const { entry: e, exit: x, sizing: s, costs: k } = c.strategy;
  const trigger = {
    immediate: "Buy as soon as the filters pass",
    breakout: `Buy a close above the last ${e.lookback} highs`,
    momentum: `Buy after +${e.triggerPct}% over ${e.lookback} candles`,
    dip: `Buy ${e.triggerPct}% below the high`,
  }[e.trigger];
  return [
    trigger,
    `Pool at least ${e.minPoolAgeHours}h old`,
    `24h volume ≥ ${usd(e.minVolume24hUsd)}`,
    x.takeProfitPct !== null ? `Take profit +${x.takeProfitPct}%` : "No take profit",
    x.stopLossPct !== null ? `Stop loss −${x.stopLossPct}%` : "No stop loss",
    ...(x.trailingStopPct !== null ? [`Trail ${x.trailingStopPct}%`] : []),
    `Sell after ${x.maxHoldingCandles} × ${c.universe.timeframe}`,
    `${+(s.fractionOfEquity * 100).toFixed(2)}% of equity per trade`,
    `Max ${s.maxVolumePct}% of candle volume`,
    `Fee ${k.poolFeeBps} bps + slippage ${k.slippageBps} bps`,
  ];
}

type Preview = { key: string; pools?: CohortPool[]; dead?: number; deadThresholdUsd?: number; error?: string };

function CohortPreview({ config, valid }: { config: BacktestConfig; valid: boolean }) {
  const { dex, date, sample, quote } = config.universe;
  const key = new URLSearchParams({ dex, date, sample: String(sample), quote }).toString();
  const [preview, setPreview] = useState<Preview | null>(null);

  useEffect(() => {
    if (!valid) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/pools?${key}`, { signal: abort.signal })
        .then(async (res) => setPreview({ key, ...(await res.json()) }))
        .catch(() => {
          if (!abort.signal.aborted) setPreview({ key, error: "Could not reach the server." });
        });
    }, 700);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [key, valid]);

  const current = preview?.key === key ? preview : null;

  return (
    <div className="panel p-4" aria-live="polite">
      <p className="label">Your sample, live from CoinGecko</p>
      {!valid ? (
        <p className="mt-3 text-sm text-muted">Fix the settings to see the pools.</p>
      ) : !current ? (
        <p className="mt-3 text-sm text-muted">Listing pools…</p>
      ) : current.error || !current.pools ? (
        <p className="mt-3 text-sm text-death">{current.error ?? "No data."}</p>
      ) : current.pools.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No pools listed for that day. Try another date or DEX.</p>
      ) : (
        <>
          <p className="mt-3 text-sm">
            <span className="num text-3xl">{current.pools.length}</span> pools,{" "}
            <span className="num text-death">{current.dead}</span> now hold under{" "}
            <span className="num">{usd(current.deadThresholdUsd ?? 0)}</span>
          </p>
          {current.pools.length < sample && (
            <p className="mt-1 text-xs text-muted">
              You asked for {sample}. CoinGecko lists only {current.pools.length} for this day.
            </p>
          )}
          <ul className="mt-3 max-h-56 divide-y divide-line overflow-y-auto text-sm">
            {current.pools.map((p) => (
              <li key={p.address} className="flex justify-between gap-3 py-1.5">
                <span className="truncate">{p.symbol}</span>
                <span className={`num shrink-0 ${p.reserveUsd < (current.deadThresholdUsd ?? 0) ? "text-death" : "text-muted"}`}>
                  {usd(p.reserveUsd)} now
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function Builder() {
  const router = useRouter();
  const [config, setConfig] = useState<BacktestConfig>(DEFAULT_CONFIG);
  const parsed = configSchema.safeParse(config);
  const issue = parsed.success ? null : parsed.error.issues[0];
  const issueText = issue ? `${String(issue.path.at(-1) ?? "Settings")}: ${issue.message}` : null;
  const { universe: u, strategy: s } = config;

  const setU = (patch: Partial<BacktestConfig["universe"]>) =>
    setConfig((c) => ({ ...c, universe: { ...c.universe, ...patch } }));
  const setS = <K extends "entry" | "exit" | "sizing" | "costs">(key: K, patch: Partial<Strategy[K]>) =>
    setConfig((c) => ({ ...c, strategy: { ...c.strategy, [key]: { ...c.strategy[key], ...patch } } }));

  return (
    <div className="shell pt-10">
      <h1 className="font-display text-4xl md:text-5xl">Build a backtest</h1>
      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Strategy presets">
        {PRESETS.map((p) => {
          const active = JSON.stringify(p.strategy) === JSON.stringify(s);
          return (
            <button key={p.name} aria-pressed={active} onClick={() => setConfig((c) => ({ ...c, strategy: p.strategy }))}
              className={`btn flex-col !items-start !gap-0 py-2 text-left ${active ? "!border-amber" : ""}`}>
              {p.name}
              <span className="text-xs font-normal text-muted">{p.note}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-6">
          <Section n="01" title="Which pools">
            <Field label="DEX">
              {(id) => (
                <select id={id} className="field" value={u.dex} onChange={(e) => setU({ dex: e.target.value })}>
                  {DEXES.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                </select>
              )}
            </Field>
            <Field label="Created on (UTC)" hint="Pools born that day form the sample.">
              {(id) => (
                <input id={id} type="date" className="field num" min={HISTORY_FLOOR} value={u.date}
                  onChange={(e) => setU({ date: e.target.value })} />
              )}
            </Field>
            <NumberField label="Pools to sample" hint="12 to 150" value={u.sample} onChange={(sample) => setU({ sample })} />
            <NumberField label="Days to follow each pool" hint="2 to 30" value={u.horizonDays} onChange={(horizonDays) => setU({ horizonDays })} />
            <Field label="Candle">
              {(id) => (
                <select id={id} className="field" value={u.timeframe}
                  onChange={(e) => setU({ timeframe: e.target.value as BacktestConfig["universe"]["timeframe"] })}>
                  <option value="15m">15 minutes</option>
                  <option value="1h">1 hour</option>
                  <option value="4h">4 hours</option>
                </select>
              )}
            </Field>
            <Field label="Quote token">
              {(id) => (
                <select id={id} className="field" value={u.quote}
                  onChange={(e) => setU({ quote: e.target.value as BacktestConfig["universe"]["quote"] })}>
                  <option value="SOL">SOL</option>
                  <option value="USDC">USDC</option>
                  <option value="any">Any</option>
                </select>
              )}
            </Field>
          </Section>

          <Section n="02" title="When to buy">
            <Field label="Trigger">
              {(id) => (
                <select id={id} className="field" value={s.entry.trigger}
                  onChange={(e) => setS("entry", { trigger: e.target.value as Strategy["entry"]["trigger"] })}>
                  <option value="breakout">Breakout above recent highs</option>
                  <option value="momentum">Momentum over recent candles</option>
                  <option value="dip">Dip below the high</option>
                  <option value="immediate">Immediately</option>
                </select>
              )}
            </Field>
            {(s.entry.trigger === "momentum" || s.entry.trigger === "dip") && (
              <NumberField label={s.entry.trigger === "dip" ? "Dip size %" : "Rise %"} value={s.entry.triggerPct}
                onChange={(triggerPct) => setS("entry", { triggerPct })} />
            )}
            {(s.entry.trigger === "momentum" || s.entry.trigger === "breakout") && (
              <NumberField label="Candles to look back" value={s.entry.lookback} onChange={(lookback) => setS("entry", { lookback })} />
            )}
            <NumberField label="Minimum 24h volume $" hint="Measured at the time of the signal." step={1000}
              value={s.entry.minVolume24hUsd} onChange={(minVolume24hUsd) => setS("entry", { minVolume24hUsd })} />
            <NumberField label="Minimum pool age (hours)" value={s.entry.minPoolAgeHours}
              onChange={(minPoolAgeHours) => setS("entry", { minPoolAgeHours })} />
          </Section>

          <Section n="03" title="When to sell">
            <OptionalPct label="Take profit" value={s.exit.takeProfitPct} fallback={100}
              onChange={(takeProfitPct) => setS("exit", { takeProfitPct })} />
            <OptionalPct label="Stop loss" value={s.exit.stopLossPct} fallback={35}
              onChange={(stopLossPct) => setS("exit", { stopLossPct })} />
            <OptionalPct label="Trailing stop" value={s.exit.trailingStopPct} fallback={30}
              onChange={(trailingStopPct) => setS("exit", { trailingStopPct })} />
            <NumberField label="Sell after N candles" value={s.exit.maxHoldingCandles}
              onChange={(maxHoldingCandles) => setS("exit", { maxHoldingCandles })} />
          </Section>

          <Section n="04" title="Money and costs">
            <NumberField label="Starting equity $" step={1000} value={s.startEquity}
              onChange={(startEquity) => setConfig((c) => ({ ...c, strategy: { ...c.strategy, startEquity } }))} />
            <NumberField label="Equity per trade %" value={+(s.sizing.fractionOfEquity * 100).toFixed(2)}
              onChange={(v) => setS("sizing", { fractionOfEquity: v / 100 })} />
            <NumberField label="Max % of candle volume" hint="Caps order size in thin pools." value={s.sizing.maxVolumePct}
              onChange={(maxVolumePct) => setS("sizing", { maxVolumePct })} />
            <NumberField label="Pool fee (bps per swap)" value={s.costs.poolFeeBps} onChange={(poolFeeBps) => setS("costs", { poolFeeBps })} />
            <NumberField label="Slippage (bps per swap)" value={s.costs.slippageBps} onChange={(slippageBps) => setS("costs", { slippageBps })} />
          </Section>
        </div>

        <aside className="grid content-start gap-4 lg:sticky lg:top-4 lg:self-start">
          <div className="panel p-4">
            <p className="label">The rules</p>
            <motion.ul layout className="mt-3 flex flex-wrap gap-2">
              <AnimatePresence mode="popLayout">
                {rules(config).map((r) => (
                  <motion.li key={r} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0 }} className="border border-line bg-raise px-2.5 py-1 text-xs">
                    {r}
                  </motion.li>
                ))}
              </AnimatePresence>
            </motion.ul>
            {issueText && <p role="alert" className="mt-3 text-sm text-death">{issueText}</p>}
            <button className="btn btn-primary mt-4 w-full" disabled={!parsed.success}
              onClick={() => router.push(`/backtest/${encodeConfig(config)}`)}>
              Run backtest
            </button>
            <p className="mt-2 text-xs text-faint">
              Takes about {count(Math.ceil((Math.min(u.sample, 150) * 1.3 + 12) * 0.15))} seconds on a cold cache.
            </p>
          </div>
          <CohortPreview config={config} valid={parsed.success} />
        </aside>
      </div>
    </div>
  );
}
