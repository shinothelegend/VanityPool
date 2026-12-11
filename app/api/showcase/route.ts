import { DEFAULT_CONFIG, encodeConfig } from "@/lib/config";
import { publicMessage } from "@/lib/errors";
import { runBacktest } from "@/lib/run";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Showcase = Awaited<ReturnType<typeof build>>;
const TTL_MS = 6 * 3600_000;
let cached: { at: number; value: Promise<Showcase> } | null = null;

async function build() {
  const result = await runBacktest(DEFAULT_CONFIG, () => {});
  const thin = (points: { ts: number; equity: number }[]) =>
    points.filter((_, i) => i % 4 === 0 || i === points.length - 1);
  return {
    configId: encodeConfig(DEFAULT_CONFIG),
    universe: DEFAULT_CONFIG.universe,
    ranAt: result.ranAt,
    coverage: result.coverage,
    fullReturnPct: result.full.totalReturnPct,
    survivorReturnPct: result.survivors.totalReturnPct,
    trades: result.full.trades.length,
    survivorTrades: result.survivors.poolsTraded,
    cohort: result.cohort,
    full: thin(result.full.equityCurve),
    survivors: thin(result.survivors.equityCurve),
  };
}

/** A real run of the default strategy, so the landing page never shows invented numbers. */
export async function GET() {
  if (!cached || Date.now() - cached.at > TTL_MS) cached = { at: Date.now(), value: build() };
  try {
    return Response.json(await cached.value, {
      headers: {
        // The CDN may keep it for hours. Browsers must ask again, or a deploy
        // could leave them holding a response with the old shape.
        "Cache-Control": "no-store",
        "CDN-Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    cached = null;
    return Response.json({ error: publicMessage(error) }, { status: 502 });
  }
}
