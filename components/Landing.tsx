"use client";

import {
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CohortMap } from "./CohortMap";
import { CountUp } from "./CountUp";
import { Reveal } from "./Reveal";
import { dexLabel, type BacktestConfig } from "@/lib/config";
import type { EquityPoint } from "@/lib/engine/types";
import { count, day, dayTime, signedPct, usd } from "@/lib/format";
import type { Anchor } from "@/lib/solana";
import type { BacktestResult, CohortTile } from "@/lib/types";

type Showcase = {
  configId: string;
  universe: BacktestConfig["universe"];
  ranAt: string;
  coverage: BacktestResult["coverage"];
  fullReturnPct: number;
  survivorReturnPct: number;
  trades: number;
  survivorTrades: number;
  cohort: CohortTile[];
  full: EquityPoint[];
  survivors: EquityPoint[];
};

const ease = [0.2, 0.8, 0.2, 1] as const;

/** Each word slides up out of its own mask, one after another. */
function Headline() {
  const reduced = useReducedMotion();
  const words = ["Your", "backtest", "only", "met", "the", "pools", "that"];
  return (
    <h1 className="font-display text-[clamp(3.1rem,7.4vw,6.2rem)] leading-[0.96] tracking-[-0.01em]">
      {words.map((w, i) => (
        <span key={w + i} className="inline-block overflow-hidden pb-[0.14em] align-bottom">
          <motion.span className="inline-block" initial={reduced ? false : { y: "115%" }} animate={{ y: 0 }}
            transition={{ duration: 0.9, delay: 0.1 + i * 0.07, ease }}>
            {w}&nbsp;
          </motion.span>
        </span>
      ))}
      <span className="inline-block overflow-hidden pb-[0.14em] align-bottom">
        <motion.span className="gradient-text inline-block italic" initial={reduced ? false : { y: "115%" }} animate={{ y: 0 }}
          transition={{ duration: 1, delay: 0.1 + words.length * 0.07, ease }}>
          survived.
        </motion.span>
      </span>
    </h1>
  );
}

/** The product window: a real run, tilting slightly toward the pointer. */
function RunWindow({ data }: { data: Showcase | null }) {
  const reduced = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-5, 5]), { stiffness: 110, damping: 18 });
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [4, -4]), { stiffness: 110, damping: 18 });

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  };
  const onLeave = () => {
    mx.set(0);
    my.set(0);
  };

  return (
    <motion.div className="relative" initial={reduced ? false : { opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 1, delay: 0.35, ease }} onPointerMove={onMove} onPointerLeave={onLeave} style={{ perspective: 1400 }}>
      {/* Two cards behind the run, offset like a stack of past tests. */}
      <div aria-hidden className="absolute inset-x-6 -top-4 h-full rounded-[26px] border border-line bg-panel/40" />
      <div aria-hidden className="absolute inset-x-12 -top-8 h-full rounded-[26px] border border-line/70 bg-panel/20" />

      <motion.div style={reduced ? undefined : { rotateX, rotateY }} className="card wash relative p-5 pb-16 sm:p-7 sm:pb-16">
        {!data ? (
          <div aria-live="polite">
            <p className="label">Running the example now</p>
            <p className="mt-2 text-base text-muted">
              Fetching real pools and candles from CoinGecko. The first visit takes up to half a minute.
            </p>
            <div className="mt-6 grid grid-cols-10 gap-2" aria-hidden>
              {Array.from({ length: 100 }, (_, i) => (
                <span key={i} className="tile" style={{ opacity: 0.5 + ((i * 37) % 10) / 20 }} />
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="label">
                Launch sniper · {dexLabel(data.universe.dex)} · {day(Date.parse(data.universe.date) / 1000)}
              </p>
              <span className="pill">
                <span className="size-2 rounded-full bg-survivor shadow-[0_0_10px_var(--c-survivor)]" />
                Real run, {new Date(data.ranAt).toISOString().slice(0, 10)}
              </span>
            </div>
            <div className="mt-5">
              <CohortMap tiles={data.cohort} compact />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-5">
              <div>
                <p className="num text-3xl text-amber sm:text-4xl">{signedPct(data.fullReturnPct)}</p>
                <p className="mt-1 text-sm text-muted">Every sampled pool · {count(data.trades)} trades</p>
              </div>
              <div>
                <p className="num text-3xl text-survivor sm:text-4xl">{signedPct(data.survivorReturnPct)}</p>
                <p className="mt-1 text-sm text-muted">Survivors only · {count(data.survivorTrades)} trades</p>
              </div>
            </div>
          </>
        )}
      </motion.div>

      {data && (
        <motion.p initial={reduced ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 1.4, ease }}
          className="absolute -bottom-5 left-4 right-4 z-10 max-w-[20rem] rounded-2xl border border-amber/60 bg-[linear-gradient(180deg,#ffc255,#f0960a)] px-4 py-3 text-[0.95rem] font-medium leading-snug text-amber-ink shadow-[0_18px_40px_-14px_rgba(240,150,10,0.7)] sm:-left-6 sm:right-auto sm:max-w-[22rem]">
          A survivors-only test would have called this {signedPct(data.survivorReturnPct)}.
        </motion.p>
      )}
    </motion.div>
  );
}

/** Both equity curves, drawn once when they scroll into view. */
function SplitChart({ data }: { data: Showcase }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const inView = useInView(ref, { once: true, amount: 0.35 });
  const show = reduced || inView;

  const all = [...data.full, ...data.survivors];
  const [t0, t1] = [data.full[0].ts, data.full[data.full.length - 1].ts];
  const start = 10_000;
  const lo = Math.min(...all.map((p) => p.equity), start);
  const hi = Math.max(...all.map((p) => p.equity), start);
  const X = (ts: number) => ((ts - t0) / (t1 - t0 || 1)) * 1000;
  const Y = (v: number) => 300 - ((v - lo) / (hi - lo || 1)) * 280 - 10;
  const line = (pts: EquityPoint[]) => pts.map((p, i) => `${i ? "L" : "M"}${X(p.ts).toFixed(1)} ${Y(p.equity).toFixed(1)}`).join(" ");
  const fullEnd = data.full[data.full.length - 1];
  const area = `${line(data.full)} L${X(fullEnd.ts).toFixed(1)} ${Y(start).toFixed(1)} L0 ${Y(start).toFixed(1)} Z`;

  return (
    <div ref={ref}>
      <ul className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted">
        <li className="flex items-center gap-2"><span className="h-1 w-6 rounded-full bg-amber" /> Every sampled pool</li>
        <li className="flex items-center gap-2"><span className="h-1 w-6 rounded-full bg-survivor" /> Survivors only</li>
        <li className="num ml-auto text-faint">{usd(lo)} to {usd(hi)}</li>
      </ul>
      <svg viewBox="0 0 1000 300" preserveAspectRatio="none" className="h-64 w-full md:h-96" role="img"
        aria-label={`Equity of one strategy: ${signedPct(data.fullReturnPct)} on every pool, ${signedPct(data.survivorReturnPct)} on survivors only`}>
        <defs>
          <linearGradient id="fall" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--chart-amber)" stopOpacity="0" />
            <stop offset="1" stopColor="var(--chart-amber)" stopOpacity="0.28" />
          </linearGradient>
        </defs>
        <line x1="0" x2="1000" y1={Y(start)} y2={Y(start)} stroke="var(--c-faint)" strokeDasharray="3 7" vectorEffect="non-scaling-stroke" />
        <motion.path d={area} fill="url(#fall)" initial={false} animate={{ opacity: show ? 1 : 0 }} transition={{ duration: 1.2, delay: 0.5 }} />
        <motion.path d={line(data.full)} fill="none" stroke="var(--chart-amber)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"
          vectorEffect="non-scaling-stroke" initial={false} animate={{ pathLength: show ? 1 : 0.02 }} transition={{ duration: 1.8, ease: [0.45, 0, 0.2, 1] }} />
        <motion.path d={line(data.survivors)} fill="none" stroke="var(--chart-blue)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"
          vectorEffect="non-scaling-stroke" initial={false} animate={{ pathLength: show ? 1 : 0 }} transition={{ duration: 1.8, delay: 0.9, ease: [0.45, 0, 0.2, 1] }} />
      </svg>
      <div className="num mt-3 flex justify-between text-sm text-faint">
        <span>{day(t0)}</span>
        <span>{usd(start)} start</span>
        <span>{day(t1)}</span>
      </div>
    </div>
  );
}

/** Small schematic diagrams for the three rules. They explain; they carry no data. */
function Diagram({ kind }: { kind: "born" | "next" | "death" }) {
  const stroke = { stroke: "var(--c-paper)", strokeOpacity: 0.55, fill: "none", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const draw = { initial: { pathLength: 0 }, whileInView: { pathLength: 1 }, viewport: { once: true, amount: 0.6 }, transition: { duration: 1.2, ease } };
  return (
    <svg viewBox="0 0 240 110" className="h-28 w-full" role="img" aria-label={`Diagram: ${kind}`}>
      {kind === "born" &&
        Array.from({ length: 12 }, (_, i) => {
          const h = 22 + ((i * 53) % 46);
          return (
            <motion.rect key={i} x={6 + i * 19.5} width="13" rx="4" fill={i % 4 === 1 ? "var(--c-amber)" : "var(--c-paper)"}
              fillOpacity={i % 4 === 1 ? 1 : 0.22} initial={{ y: 100, height: 0 }}
              whileInView={{ y: 100 - h, height: h }} viewport={{ once: true, amount: 0.6 }} transition={{ duration: 0.7, delay: i * 0.05, ease }} />
          );
        })}
      {kind === "next" && (
        <>
          {[
            [26, 60, 80, 48, 90],
            [66, 70, 50, 40, 60],
            [106, 50, 30, 24, 58],
            [146, 42, 56, 30, 64],
            [186, 52, 38, 28, 60],
          ].map(([x, o, c, h, l], i) => (
            <motion.g key={x} initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true, amount: 0.6 }} transition={{ delay: i * 0.12 }}>
              <line x1={x + 7} x2={x + 7} y1={h} y2={l} stroke="var(--c-paper)" strokeOpacity={0.45} strokeWidth="2" />
              <rect x={x} y={Math.min(o, c)} width="14" height={Math.abs(o - c) || 2} rx="3" fill="var(--c-paper)" fillOpacity={i === 2 ? 0.7 : 0.3} />
            </motion.g>
          ))}
          <motion.path d="M113 24 V8 M105 14 l8 -8 l8 8" {...stroke} stroke="var(--c-survivor)" strokeOpacity={1} {...draw} />
          <motion.circle cx="153" cy="56" r="6" fill="var(--c-amber)" initial={{ scale: 0 }} whileInView={{ scale: 1 }} viewport={{ once: true }} transition={{ delay: 1, type: "spring" }} />
        </>
      )}
      {kind === "death" && (
        <>
          <motion.path d="M6 70 C40 58 52 30 80 36 S126 70 150 64 S176 96 204 100" {...stroke} {...draw} />
          <motion.path d="M204 100 L236 100" {...stroke} strokeDasharray="2 7" strokeOpacity={0.35} {...draw} />
          <motion.g initial={{ opacity: 0, scale: 0.4 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ delay: 1.1, type: "spring" }}>
            <circle cx="204" cy="100" r="10" fill="var(--c-death)" fillOpacity="0.2" />
            <path d="M199 95 L209 105 M209 95 L199 105" stroke="var(--c-death)" strokeWidth="2.4" strokeLinecap="round" />
          </motion.g>
        </>
      )}
    </svg>
  );
}

const RULES = [
  {
    kind: "born" as const,
    title: "Born, not chosen",
    body: "The sample is every kind of pool a DEX created on one day, spread over twelve two-hour windows. Nothing filters on how a pool is doing today.",
  },
  {
    kind: "next" as const,
    title: "Next candle, always",
    body: "A rule reads a candle's close. The order fills at the next candle's open, after the pool fee, slippage and price impact.",
  },
  {
    kind: "death" as const,
    title: "Death is a trade",
    body: "A pool that goes 48 hours without a trade is written off at zero, so a position in it cannot be flattered by a price nobody could sell at.",
  },
];

/** The newest real memo on devnet, or an honest empty state. */
function Receipt() {
  const [state, setState] = useState<{ anchor: Anchor | null } | { error: string } | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/anchors", { signal: abort.signal, cache: "no-store" })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error);
        setState({ anchor: body.anchors?.[0] ?? null });
      })
      .catch((e: Error) => {
        if (!abort.signal.aborted) setState({ error: e.message });
      });
    return () => abort.abort();
  }, []);

  const anchor = state && "anchor" in state ? state.anchor : null;
  return (
    <div className="card wash p-6 sm:p-8">
      <p className="label">Latest anchor on Solana devnet</p>
      {!state ? (
        <p className="mt-4 text-base text-muted">Reading devnet…</p>
      ) : "error" in state ? (
        <p className="mt-4 text-base text-muted">The devnet RPC could not be reached right now. {state.error}</p>
      ) : !anchor ? (
        <p className="mt-4 text-base text-muted">Nothing has been anchored yet. Run a backtest and write the first memo.</p>
      ) : (
        <>
          <p className="num mt-5 break-all text-lg leading-snug">
            <span className="text-amber">{anchor.fields.hash.slice(0, 12)}</span>
            <span className="text-faint">{anchor.fields.hash.slice(12, -12)}</span>
            <span className="text-amber">{anchor.fields.hash.slice(-12)}</span>
          </p>
          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 text-base">
            <div><dt className="text-muted">Every pool</dt><dd className="num text-amber">{signedPct(anchor.fields.fullReturnPct)}</dd></div>
            <div><dt className="text-muted">Survivors only</dt><dd className="num text-survivor">{signedPct(anchor.fields.survivorReturnPct)}</dd></div>
            <div><dt className="text-muted">Dead pools</dt><dd className="num">{anchor.fields.dead} of {anchor.fields.sampled}</dd></div>
            <div><dt className="text-muted">Written</dt><dd className="num">{anchor.blockTime ? dayTime(anchor.blockTime) + " UTC" : "n/a"}</dd></div>
          </dl>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link className="btn btn-primary" href={`/backtest/${anchor.fields.configId}?verify=${anchor.fields.hash}`}>
              Re-run and verify <span className="arrow">→</span>
            </Link>
            <a className="btn" href={anchor.explorerUrl} target="_blank" rel="noopener noreferrer">Open in Explorer</a>
          </div>
        </>
      )}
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
      {/* ---------- hero ---------- */}
      <section className="relative">
        <div aria-hidden className="dot-grid pointer-events-none absolute inset-x-0 top-0 h-[44rem] opacity-60" />
        <div className="shell relative grid items-center gap-14 pb-16 pt-10 md:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-10 lg:pb-24 lg:pt-24">
          <div>
            <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }} className="pill">
              <span className="size-2 rounded-full bg-amber shadow-[0_0_10px_var(--c-amber)]" /> Survivorship-free backtesting for Solana pools
            </motion.p>
            <div className="mt-6">
              <Headline />
            </div>
            <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.9, ease }}
              className="mt-7 max-w-xl text-lg text-muted md:text-xl">
              VanityPool picks pools by the day they were born, not by how they are doing now. Then it replays your rules on all of them,
              including the ones that went to zero.
            </motion.p>
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 1.05, ease }}
              className="mt-9 flex flex-wrap gap-3">
              <Link href="/builder" className="btn btn-primary">
                Build a backtest <span className="arrow">→</span>
              </Link>
              <Link href="/results" className="btn">See anchored results</Link>
            </motion.div>
          </div>

          <div className="lg:pl-6">
            {error ? (
              <div className="card p-6" role="alert">
                <p className="text-lg font-medium">The live example could not load.</p>
                <p className="mt-2 text-base text-muted">{error}</p>
                <button className="btn mt-5" onClick={() => { setError(null); setAttempt((a) => a + 1); }}>Try again</button>
              </div>
            ) : (
              <RunWindow data={data} />
            )}
          </div>
        </div>
      </section>

      {/* ---------- real figures ---------- */}
      {data && (
        <Reveal>
          <section className="shell mt-6 lg:mt-2" aria-label="This example in numbers">
            <dl className="grid grid-cols-2 overflow-hidden rounded-[22px] border border-line bg-panel/60 backdrop-blur md:grid-cols-4">
              {stats.map((s, i) => (
                <div key={s.label} className={`p-5 md:p-7 ${i % 2 === 0 ? "border-r" : ""} ${i < 2 ? "border-b md:border-b-0" : ""} ${i === 1 ? "md:border-r" : ""} border-line`}>
                  <dd className="text-3xl md:text-4xl"><CountUp value={s.value} format={(v) => count(Math.round(v))} /></dd>
                  <dt className="mt-2 text-sm text-muted">{s.label}</dt>
                </div>
              ))}
            </dl>
          </section>
        </Reveal>
      )}

      {/* ---------- the gap ---------- */}
      {data && (
        <section className="shell mt-28 grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <Reveal>
            <p className="label">Same rules, two samples</p>
            <h2 className="mt-4 font-display text-5xl leading-[1.02] md:text-6xl">
              Survivors only said <span className="text-survivor">{signedPct(data.survivorReturnPct)}</span>. The whole cohort said{" "}
              <span className="text-amber">{signedPct(data.fullReturnPct)}</span>.
            </h2>
            <p className="mt-6 max-w-md text-lg text-muted">
              Buying each pool in its first hours is where dead pools hurt most. Slower rules show a smaller gap, and the builder lets you try them.
            </p>
            <Link href={`/backtest/${data.configId}`} className="btn mt-8">
              Open this run <span className="arrow">→</span>
            </Link>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="card wash p-5 sm:p-8" style={{ ["--wash-a" as string]: "var(--glow-a)", ["--wash-b" as string]: "var(--glow-b)" }}>
              <SplitChart data={data} />
            </div>
          </Reveal>
        </section>
      )}

      {/* ---------- three rules ---------- */}
      <section className="shell mt-28">
        <Reveal>
          <p className="label">How it stays honest</p>
          <h2 className="mt-4 max-w-3xl font-display text-5xl leading-[1.02] md:text-6xl">Three rules the engine never breaks.</h2>
        </Reveal>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {RULES.map((r, i) => (
            <Reveal key={r.title} delay={i * 0.1} className="h-full">
              <motion.article whileHover={{ y: -6 }} transition={{ type: "spring", stiffness: 300, damping: 22 }} className="card wash h-full p-6 sm:p-7">
                <p className="num text-base text-faint">0{i + 1}</p>
                <div className="mt-4"><Diagram kind={r.kind} /></div>
                <h3 className="mt-6 font-display text-3xl">{r.title}</h3>
                <p className="mt-3 text-base leading-relaxed text-muted">{r.body}</p>
              </motion.article>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ---------- anchor ---------- */}
      <section className="shell mt-28 grid items-center gap-10 lg:grid-cols-[1fr_1fr] lg:gap-16">
        <Reveal>
          <p className="label">Checkable later</p>
          <h2 className="mt-4 font-display text-5xl leading-[1.02] md:text-6xl">Write the result down where nobody can edit it.</h2>
          <ol className="mt-8 space-y-4 text-lg">
            {[
              ["Anchor", "The result hash and the settings go to Solana devnet as one memo."],
              ["Read back", "The app fetches the transaction and checks the stored memo against the result."],
              ["Re-run and verify", "Run the stored settings again. The same hash means the same result."],
            ].map(([t, b], i) => (
              <li key={t} className="flex gap-4">
                <span className="num mt-1 grid size-8 shrink-0 place-items-center rounded-full border border-line text-base text-amber">{i + 1}</span>
                <p><span className="font-medium">{t}.</span> <span className="text-muted">{b}</span></p>
              </li>
            ))}
          </ol>
        </Reveal>
        <Reveal delay={0.1}>
          <Receipt />
        </Reveal>
      </section>

      {/* ---------- closing ---------- */}
      <Reveal>
        <section className="shell mt-28">
          <div className="card relative overflow-hidden px-6 py-16 text-center sm:px-12 sm:py-24">
            <div aria-hidden className="absolute inset-0 bg-[radial-gradient(60%_90%_at_15%_110%,var(--glow-a),transparent),radial-gradient(60%_90%_at_90%_-10%,var(--glow-b),transparent)]" />
            <div className="relative">
              <h2 className="mx-auto max-w-3xl font-display text-5xl leading-[1.02] md:text-7xl">
                Run your own rules on <span className="gradient-text italic">all of them.</span>
              </h2>
              <p className="mx-auto mt-6 max-w-xl text-lg text-muted">
                Pick a DEX and a day, set the rules, and watch every pool load from CoinGecko, the dead ones included.
              </p>
              <Link href="/builder" className="btn btn-primary mt-10">
                Build a backtest <span className="arrow">→</span>
              </Link>
            </div>
          </div>
        </section>
      </Reveal>
    </>
  );
}
