"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import { decodeConfig, dexLabel } from "@/lib/config";
import { day, signedPct } from "@/lib/format";
import type { Anchor } from "@/lib/solana";

type Data = { signer: string; anchors: Anchor[] };

export function AnchorList() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/anchors", { signal: abort.signal })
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

  if (error) {
    return (
      <div className="card p-6" role="alert">
        <p className="text-base">{error}</p>
        <button className="btn mt-4" onClick={() => { setError(null); setData(null); setAttempt((a) => a + 1); }}>
          Try again
        </button>
      </div>
    );
  }
  if (!data) return <p className="card p-6 text-base text-muted">Reading devnet…</p>;
  if (!data.anchors.length) {
    return (
      <div className="card p-6">
        <p className="text-base text-muted">Nothing anchored yet.</p>
        <Link href="/builder" className="btn btn-primary mt-4">Run the first backtest</Link>
      </div>
    );
  }

  return (
    <>
      <p className="num mb-5 break-all text-sm text-faint">Signed by {data.signer}</p>
      <ul className="grid gap-4">
        {data.anchors.map((a, i) => {
          const config = decodeConfig(a.fields.configId);
          return (
            <motion.li key={a.signature} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }} className="card wash grid gap-4 p-5 transition-transform duration-200 hover:-translate-y-0.5 md:grid-cols-[1fr_auto_auto] md:items-center md:gap-10 md:p-6">
              <div>
                <p className="text-lg">
                  {config ? `${dexLabel(config.universe.dex)} pools born ${day(Date.parse(config.universe.date) / 1000)}` : "Unreadable settings"}
                </p>
                <p className="num mt-1.5 text-sm text-muted">
                  {a.fields.dead}/{a.fields.sampled} dead · {a.fields.trades} trades
                  {a.blockTime ? ` · anchored ${day(a.blockTime)}` : ""}
                </p>
              </div>
              <p className="num text-xl">
                <span className="text-amber">{signedPct(a.fields.fullReturnPct)}</span>
                <span className="text-faint"> vs </span>
                <span className="text-survivor">{signedPct(a.fields.survivorReturnPct)}</span>
                <span className="block text-sm text-faint">every pool vs survivors</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {config && <Link className="btn" href={`/backtest/${a.fields.configId}?verify=${a.fields.hash}`}>Re-run and verify</Link>}
                <a className="btn" href={a.explorerUrl} target="_blank" rel="noopener noreferrer">Explorer</a>
              </div>
            </motion.li>
          );
        })}
      </ul>
    </>
  );
}
