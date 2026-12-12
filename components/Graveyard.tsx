"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { count, day, signedPct, usd } from "@/lib/format";
import type { Grave } from "@/lib/types";

type Info = {
  name?: string | null;
  description?: string | null;
  websites?: string[] | null;
  twitter_handle?: string | null;
  gt_score?: number | null;
  error?: string;
};

function TokenCard({ grave, info }: { grave: Grave; info: Info | null }) {
  const site = info?.websites?.find((w) => w.startsWith("https://"));
  const handle = info?.twitter_handle?.match(/^\w{1,15}$/)?.[0];
  return (
    <div className="card wash mt-4 p-5 md:p-6" aria-live="polite">
      <p className="font-display text-3xl">{info?.name ?? grave.symbol}</p>
      <p className="num mt-1 break-all text-xs text-faint">Pool {grave.address}</p>
      <p className="mt-3 text-sm">
        {grave.kind === "silent" ? "Stopped trading inside the test window" : "Traded on, but is drained today"}
        {grave.diedTs ? `. Last active ${day(grave.diedTs)}.` : "."} Holds <span className="num">{usd(grave.reserveUsd)}</span> now.
      </p>
      {!info ? (
        <p className="mt-3 text-sm text-muted">Loading token details…</p>
      ) : info.error ? (
        <p className="mt-3 text-sm text-muted">{info.error}</p>
      ) : (
        <>
          {info.description && <p className="mt-3 line-clamp-4 text-sm text-muted">{info.description}</p>}
          <p className="mt-3 flex flex-wrap gap-4 text-sm">
            {typeof info.gt_score === "number" && <span>GT Score <span className="num">{info.gt_score.toFixed(0)}</span></span>}
            {site && <a className="link" href={site} target="_blank" rel="noopener noreferrer nofollow">Website</a>}
            {handle && <a className="link" href={`https://x.com/${handle}`} target="_blank" rel="noopener noreferrer nofollow">@{handle}</a>}
          </p>
        </>
      )}
      <a className="link mt-3 inline-block text-sm" target="_blank" rel="noopener noreferrer"
        href={`https://www.geckoterminal.com/solana/pools/${grave.address}`}>
        Check this pool on GeckoTerminal
      </a>
    </div>
  );
}

export function Graveyard({ graves, sampled }: { graves: Grave[]; sampled: number }) {
  const [selected, setSelected] = useState<Grave | null>(null);
  const [info, setInfo] = useState<{ address: string; data: Info } | null>(null);

  const open = (grave: Grave) => {
    setSelected(grave);
    fetch(`/api/token?address=${encodeURIComponent(grave.tokenAddress)}`)
      .then((r) => r.json())
      .then((data: Info) => setInfo({ address: grave.tokenAddress, data }))
      .catch(() => setInfo({ address: grave.tokenAddress, data: { error: "Token details are unavailable." } }));
  };

  // The card sits below every tombstone, far out of view on a big cohort, so bring it on screen.
  // Again once the details arrive, because they make it taller.
  const card = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const loaded = info !== null && info.address === selected?.tokenAddress;
  useEffect(() => {
    card.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" });
  }, [selected, loaded, reduced]);

  const held = graves.filter((g) => g.traded);

  return (
    <section aria-labelledby="graveyard">
      <h2 id="graveyard" className="font-display text-4xl md:text-5xl">The <span className="accent">graveyard</span></h2>
      <p className="mt-2 text-lg text-muted">
        <span className="num text-death">{count(graves.length)}</span> of <span className="num">{count(sampled)}</span> pools
        died. Your rules held <span className="num">{held.length}</span> of them.
      </p>
      {graves.length === 0 ? (
        <p className="card mt-4 p-5 text-base text-muted">No pool in this sample died. Try an older cohort date.</p>
      ) : (
        <motion.ul className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6" initial="hidden"
          whileInView="shown" viewport={{ once: true, amount: 0.05 }} transition={{ staggerChildren: 0.01 }}>
          {graves.map((g) => (
            <motion.li key={g.address} variants={{ hidden: { opacity: 0, y: -6 }, shown: { opacity: 1, y: 0 } }}
              className="">
              <button onClick={() => open(g)} aria-pressed={selected?.address === g.address}
                className={`glass flex h-full min-h-24 w-full flex-col items-start gap-1 !rounded-2xl p-4 text-left transition-transform duration-200 hover:-translate-y-0.5 aria-pressed:!border-amber ${g.traded ? "!border-death/60" : ""}`}>
                <span className="w-full truncate text-sm">
                  <span className="text-death" aria-hidden>† </span>
                  {g.symbol}
                </span>
                <span className="num text-xs text-faint">{g.diedTs ? day(g.diedTs) : "no trades"}</span>
                {g.traded && <span className="num text-xs">{signedPct(g.impactOnEquityPct)} equity</span>}
              </button>
            </motion.li>
          ))}
        </motion.ul>
      )}
      {selected && (
        // No exit animation: a leaving card would shift the new one while the page scrolls to it.
        <motion.div ref={card} key={selected.address} className="scroll-mb-6 scroll-mt-28"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <TokenCard grave={selected} info={info?.address === selected.tokenAddress ? info.data : null} />
        </motion.div>
      )}
    </section>
  );
}
