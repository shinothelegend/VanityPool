"use client";

import { useInView, useReducedMotion } from "framer-motion";
import { useRef, useState } from "react";
import { count, signedPct, usd } from "@/lib/format";
import type { CohortTile } from "@/lib/types";

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

function describe(tile: CohortTile) {
  const fate = !tile.dead
    ? "Still trading"
    : tile.kind === "silent"
      ? "Died: stopped trading inside the test window"
      : "Died: traded on, but is drained today";
  const pnl = tile.pnlUsd === null ? "The strategy never bought it" : `The strategy ${tile.pnlUsd >= 0 ? "made" : "lost"} ${usd(Math.abs(tile.pnlUsd))}`;
  return { fate, pnl };
}

/**
 * Every sampled pool as one tile, in birth order. Tiles start identical, then the ones that died go dark one
 * after another. An amber ring marks a pool the strategy actually traded. Nothing here is decorative data:
 * one tile is one real pool.
 */
export function CohortMap({ tiles, columns = 10, compact = false, startEquity = 10_000 }: { tiles: CohortTile[]; columns?: number; compact?: boolean; startEquity?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const reduced = useReducedMotion();
  const run = reduced || inView;
  const [hover, setHover] = useState<number | null>(null);

  const dead = tiles.filter((t) => t.dead).length;
  const traded = tiles.filter((t) => t.pnlUsd !== null).length;
  const shown = hover !== null ? tiles[hover] : null;
  const info = shown ? describe(shown) : null;

  return (
    <div ref={ref}>
      <div
        className={`grid ${compact ? "gap-1.5" : "gap-2"}`}
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        data-run={run}
        role="img"
        aria-label={`${count(tiles.length)} sampled pools: ${count(tiles.length - dead)} still trading, ${count(dead)} dead. The strategy traded ${count(traded)} of them.`}
      >
        {tiles.map((tile, i) => (
          <span
            key={tile.address}
            className="tile"
            data-fate={tile.dead ? "dead" : "alive"}
            data-traded={tile.pnlUsd !== null}
            data-hover={hover === i}
            style={{ transitionDelay: run ? `${(i % columns) * 22 + Math.floor(i / columns) * 38}ms` : "0ms" }}
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover((h) => (h === i ? null : h))}
            onClick={() => setHover(i)}
          />
        ))}
      </div>

      <div className="mt-4 min-h-[3.25rem]" aria-live="polite">
        {shown && info ? (
          <p className="text-sm">
            <span className="num text-muted">{short(shown.address)}</span>
            <span className="ml-3">{info.fate}.</span>{" "}
            <span className="text-muted">
              {info.pnl}
              {shown.pnlUsd !== null && <> ({signedPct((shown.pnlUsd / startEquity) * 100)} of equity)</>}.
            </span>
          </p>
        ) : (
          <p className="text-sm text-muted">Hover or tap a tile to see that pool.</p>
        )}
      </div>

      <ul className="mt-1 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
        <li className="flex items-center gap-2">
          <span className="legend-tile bg-[linear-gradient(135deg,color-mix(in_oklab,var(--c-survivor)_80%,white),var(--c-survivor))]" />
          Still trading ({count(tiles.length - dead)})
        </li>
        <li className="flex items-center gap-2">
          <span className="legend-tile relative bg-paper/10">
            <span className="absolute inset-0 grid place-items-center text-sm leading-none text-death">×</span>
          </span>
          Died ({count(dead)})
        </li>
        <li className="flex items-center gap-2">
          <span className="legend-tile bg-paper/20 outline-2 outline-offset-1 outline-amber" />
          Traded by the strategy ({count(traded)})
        </li>
      </ul>
    </div>
  );
}
