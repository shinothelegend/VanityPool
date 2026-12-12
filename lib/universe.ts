import "server-only";
import { z } from "zod";
import { cgFetch, CoinGeckoError } from "./coingecko";
import type { BacktestConfig } from "./config";
import type { CohortPool } from "./types";

const SLICES = 12;
const SLICE_SECONDS = 86_400 / SLICES;
const PAGE_SIZE = 20;
const MAX_PAGES_PER_SLICE = 6;

const ref = z.object({ data: z.object({ id: z.string() }) });
const response = z.object({
  data: z.array(
    z.object({
      attributes: z.object({
        address: z.string(),
        name: z.string(),
        pool_created_at: z.string(),
        reserve_in_usd: z.string().nullable(),
        volume_usd: z.object({ h24: z.string().nullable() }),
      }),
      relationships: z.object({ base_token: ref, quote_token: ref, dex: ref }),
    }),
  ),
  included: z
    .array(
      z.object({
        id: z.string(),
        type: z.string(),
        attributes: z.object({
          address: z.string().optional(),
          symbol: z.string().optional(),
          image_url: z.string().nullable().optional(),
        }),
      }),
    )
    .optional(),
});

function fetchWindow(dex: string, hourMin: number, hourMax: number, page: number) {
  return cgFetch<unknown>(
    "/onchain/pools/megafilter",
    {
      networks: "solana",
      dexes: dex,
      sort: "pool_created_at_desc",
      pool_created_hour_min: hourMin,
      pool_created_hour_max: hourMax,
      include: "base_token,quote_token,dex",
      page,
    },
    600_000,
  );
}

/** True when every pool was created between hourMax and hourMin hours ago (ten minutes of slack for clock skew). */
export function insideWindow(
  data: { attributes: { pool_created_at: string } }[],
  nowSeconds: number,
  hourMin: number,
  hourMax: number,
): boolean {
  const oldest = nowSeconds - hourMax * 3600 - 600;
  const newest = nowSeconds - hourMin * 3600 + 600;
  return data.every((p) => {
    const created = Date.parse(p.attributes.pool_created_at) / 1000;
    return created >= oldest && created <= newest;
  });
}

/** CoinGecko's multi-pool endpoint takes this many addresses per call on every paid plan. */
const POOLS_PER_LOOKUP = 30;

/**
 * Loads a recorded sample by address, for verifying an anchor. Pools that drop out of the filtered
 * listing are still served here, so a re-run replays the same pools. Any CoinGecko no longer serves
 * are simply absent, which the result hash then reports as a mismatch.
 */
export async function loadCohort(addresses: string[]): Promise<{ pools: CohortPool[]; calls: number }> {
  const pools: CohortPool[] = [];
  let calls = 0;
  for (let i = 0; i < addresses.length; i += POOLS_PER_LOOKUP) {
    const batch = addresses.slice(i, i + POOLS_PER_LOOKUP);
    const raw = await cgFetch<unknown>(
      `/onchain/networks/solana/pools/multi/${batch.map(encodeURIComponent).join(",")}`,
      { include: "base_token,quote_token,dex" },
      600_000,
    );
    calls++;
    const reply = response.parse(raw);
    const lookup = new Map((reply.included ?? []).map((x) => [x.id, x.attributes]));
    for (const row of reply.data) {
      if (batch.includes(row.attributes.address)) pools.push(toPool(row, lookup));
    }
  }
  return { pools, calls };
}

type Row = z.infer<typeof response>["data"][number];
type Included = NonNullable<z.infer<typeof response>["included"]>[number]["attributes"];

function toPool({ attributes: a, relationships: r }: Row, lookup: Map<string, Included>): CohortPool {
  const base = lookup.get(r.base_token.data.id);
  const image = base?.image_url;
  return {
    address: a.address,
    name: a.name,
    symbol: base?.symbol ?? a.name.split(" / ")[0],
    tokenAddress: base?.address ?? r.base_token.data.id.replace(/^solana_/, ""),
    imageUrl: image?.startsWith("https://") ? image : null,
    dex: r.dex.data.id,
    createdAt: a.pool_created_at,
    reserveUsd: Number(a.reserve_in_usd ?? 0),
    volume24hUsd: Number(a.volume_usd.h24 ?? 0),
  };
}

/**
 * The sample is defined only by when a pool was created, never by how it is doing
 * now: every liquidity or volume filter on today's values would drop dead pools.
 * The day is split into two-hour slices and each contributes its newest pools,
 * which spreads the sample across bursts of bot launches.
 */
export async function discoverCohort(
  universe: BacktestConfig["universe"],
  onSlice?: (done: number, total: number) => void,
): Promise<{ pools: CohortPool[]; calls: number }> {
  const { dex, date, sample, quote } = universe;
  const dayStart = Date.parse(`${date}T00:00:00Z`) / 1000;
  const now = Date.now() / 1000;
  // Collect up to twice a slice's share, so busy hours can fill in for quiet ones.
  const target = Math.ceil((2 * sample) / SLICES);
  const slices: CohortPool[][] = [];
  const seen = new Set<string>();
  let calls = 0;

  for (let i = 0; i < SLICES; i++) {
    onSlice?.(i, SLICES);
    const from = dayStart + i * SLICE_SECONDS;
    const to = from + SLICE_SECONDS;
    // Pool age is relative to now. Round outward, then filter on the exact timestamps.
    const hourMin = Math.floor(((now - to) / 3600) * 10) / 10;
    const hourMax = Math.ceil((now - from) / 3600) + 1;
    const found: CohortPool[] = [];
    slices.push(found);

    for (let page = 1; page <= MAX_PAGES_PER_SLICE && found.length < target; page++) {
      // CoinGecko has been seen answering one hour window with another window's pools.
      // Every pool in a reply must fall inside the window that was asked for; if not,
      // ask again with a wider upper bound (a different request) before trusting it.
      let reply = response.parse(await fetchWindow(dex, hourMin, hourMax, page));
      calls++;
      if (!insideWindow(reply.data, now, hourMin, hourMax)) {
        reply = response.parse(await fetchWindow(dex, hourMin, hourMax + 1, page));
        calls++;
        if (!insideWindow(reply.data, now, hourMin, hourMax + 1)) {
          throw new CoinGeckoError(502, "CoinGecko returned pools outside the requested hours twice, so none were used. Try again in a minute.");
        }
      }
      const { data, included = [] } = reply;
      const lookup = new Map(included.map((x) => [x.id, x.attributes]));

      for (const row of data) {
        const { attributes: a, relationships: r } = row;
        const created = Date.parse(a.pool_created_at) / 1000;
        if (created < from || created >= to || seen.has(a.address)) continue;
        const quoteSymbol = lookup.get(r.quote_token.data.id)?.symbol ?? a.name.split(" / ")[1] ?? "";
        if (quote !== "any" && quoteSymbol.toUpperCase() !== quote) continue;
        seen.add(a.address);
        found.push(toPool(row, lookup));
      }
      if (data.length < PAGE_SIZE) break;
    }
  }

  const pools: CohortPool[] = [];
  for (let k = 0; pools.length < sample && slices.some((s) => k < s.length); k++) {
    for (const slice of slices) if (slice[k] && pools.length < sample) pools.push(slice[k]);
  }
  return { pools, calls };
}
