import "server-only";
import { z } from "zod";
import { cgFetch } from "./coingecko";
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
      const raw = await cgFetch<unknown>(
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
      calls++;
      const { data, included = [] } = response.parse(raw);
      const lookup = new Map(included.map((x) => [x.id, x.attributes]));

      for (const { attributes: a, relationships: r } of data) {
        const created = Date.parse(a.pool_created_at) / 1000;
        if (created < from || created >= to || seen.has(a.address)) continue;
        const base = lookup.get(r.base_token.data.id);
        const quoteSymbol = lookup.get(r.quote_token.data.id)?.symbol ?? a.name.split(" / ")[1] ?? "";
        if (quote !== "any" && quoteSymbol.toUpperCase() !== quote) continue;
        const image = base?.image_url;
        seen.add(a.address);
        found.push({
          address: a.address,
          name: a.name,
          symbol: base?.symbol ?? a.name.split(" / ")[0],
          tokenAddress: base?.address ?? r.base_token.data.id.replace(/^solana_/, ""),
          imageUrl: image?.startsWith("https://") ? image : null,
          dex: r.dex.data.id,
          createdAt: a.pool_created_at,
          reserveUsd: Number(a.reserve_in_usd ?? 0),
          volume24hUsd: Number(a.volume_usd.h24 ?? 0),
        });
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
