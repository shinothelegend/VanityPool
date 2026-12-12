"use client";

import { animate, AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import type { BacktestResult } from "@/lib/types";

type State =
  | { step: "idle" }
  | { step: "confirm" }
  | { step: "pending" }
  | { step: "done"; signature: string; explorerUrl: string; signer: string; readBack: "checking" | "match" | "differs" | "unavailable" }
  | { step: "failed"; message: string };

const HEX = "0123456789abcdef";

/** Settles from left to right into the real hash. */
function MorphingHash({ hash }: { hash: string }) {
  const reduced = useReducedMotion();
  const [settled, setSettled] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const controls = animate(0, hash.length, { duration: 0.4, ease: "easeOut", onUpdate: (v) => setSettled(Math.round(v)) });
    return () => controls.stop();
  }, [hash, reduced]);
  const shown = reduced
    ? hash
    : hash.slice(0, settled) + [...hash.slice(settled)].map((_, i) => HEX[(settled * 7 + i * 5) % 16]).join("");
  return (
    <p className="num mt-3 break-all text-lg leading-snug" aria-label={`Result hash ${hash}`}>
      {shown}
    </p>
  );
}

export function AnchorPanel({ result }: { result: BacktestResult }) {
  const [state, setState] = useState<State>({ step: "idle" });

  const anchor = async () => {
    setState({ step: "pending" });
    try {
      const res = await fetch("/api/anchor", {
        method: "POST",
        body: JSON.stringify({ memo: result.memo, token: result.anchorToken, pools: result.poolList }),
      });
      const sent = await res.json();
      if (!res.ok) throw new Error(sent.error);
      setState({ step: "done", ...sent, readBack: "checking" });
      const back = await fetch(`/api/anchor?signature=${sent.signature}`);
      const read = await back.json();
      const readBack = !back.ok ? "unavailable" : read.memo === result.memo ? "match" : "differs";
      setState({ step: "done", ...sent, readBack });
    } catch (error) {
      setState({ step: "failed", message: error instanceof Error ? error.message : "Anchoring failed." });
    }
  };

  return (
    <section className="card wash p-5 md:p-9" aria-labelledby="anchor" style={{ ["--wash-a" as string]: "var(--glow-b)" }}>
      <h2 id="anchor" className="font-display text-4xl md:text-5xl">Anchor on <span className="accent">Solana</span></h2>
      <p className="mt-3 max-w-xl text-lg text-muted">
        Writes this result&apos;s SHA-256 hash, settings and sampled pools to devnet as memos. Anyone can replay them and compare.
      </p>
      <p className="label mt-4">Result hash</p>
      <MorphingHash hash={result.hash} />

      <div className="mt-4" aria-live="polite">
        {!result.anchorToken ? (
          <p className="text-base text-muted">Anchoring needs a keypair on the server. Run <code>npm run keypair</code>.</p>
        ) : state.step === "idle" ? (
          <button className="btn" onClick={() => setState({ step: "confirm" })}>Anchor on devnet</button>
        ) : state.step === "confirm" ? (
          <div>
            <p className="text-base">This memo, and the addresses of the {result.poolList.length} sampled pools, will be public on devnet:</p>
            <p className="num mt-3 break-all rounded-2xl border border-line bg-raise p-4 text-sm text-muted">{result.memo}</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button className="btn btn-primary" onClick={anchor}>Write to devnet</button>
              <button className="btn" onClick={() => setState({ step: "idle" })}>Cancel</button>
            </div>
          </div>
        ) : state.step === "pending" ? (
          <button className="btn" disabled>Waiting for devnet…</button>
        ) : state.step === "failed" ? (
          <div role="alert">
            <p className="break-words text-base text-death">{state.message}</p>
            <button className="btn mt-3" onClick={anchor}>Try again</button>
          </div>
        ) : (
          <AnimatePresence>
            <motion.div initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }}>
              <p className="text-lg font-medium text-amber">Confirmed on devnet</p>
              <p className="num mt-2 break-all text-sm text-muted">{state.signature}</p>
              <p className="mt-3 text-base">
                {state.readBack === "checking" && "Reading the memo back from chain…"}
                {state.readBack === "match" && "Read back from chain: the stored memo matches this result."}
                {state.readBack === "differs" && "Read back from chain: the stored memo does not match."}
                {state.readBack === "unavailable" && "The transaction is not readable yet. Check the explorer."}
              </p>
              <a className="btn mt-3" href={state.explorerUrl} target="_blank" rel="noopener noreferrer">
                View in Solana Explorer
              </a>
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </section>
  );
}
