import type { NextRequest } from "next/server";
import { configSchema, DEFAULT_CONFIG } from "@/lib/config";
import { publicMessage } from "@/lib/errors";
import { limited } from "@/lib/rate-limit";
import { DEAD_RESERVE_USD } from "@/lib/run";
import { discoverCohort } from "@/lib/universe";

export const maxDuration = 60;

/** The cohort for a DEX and creation date, with how many of those pools are dead today. */
export async function GET(request: NextRequest) {
  const blocked = limited(request, "pools", 40);
  if (blocked) return blocked;
  const q = request.nextUrl.searchParams;
  const parsed = configSchema.safeParse({
    ...DEFAULT_CONFIG,
    universe: {
      ...DEFAULT_CONFIG.universe,
      dex: q.get("dex") ?? DEFAULT_CONFIG.universe.dex,
      date: q.get("date") ?? DEFAULT_CONFIG.universe.date,
      sample: Number(q.get("sample") ?? DEFAULT_CONFIG.universe.sample),
      quote: q.get("quote") ?? DEFAULT_CONFIG.universe.quote,
    },
  });
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid query." }, { status: 400 });
  }
  try {
    const { pools } = await discoverCohort(parsed.data.universe);
    return Response.json({
      universe: parsed.data.universe,
      dead: pools.filter((p) => p.reserveUsd < DEAD_RESERVE_USD).length,
      deadThresholdUsd: DEAD_RESERVE_USD,
      pools,
    });
  } catch (error) {
    return Response.json({ error: publicMessage(error) }, { status: 502 });
  }
}
