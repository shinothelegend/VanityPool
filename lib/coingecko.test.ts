import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cgFetch } from "./coingecko";

vi.mock("server-only", () => ({}));

describe("what Next may keep from CoinGecko", () => {
  const upstream = vi.fn(async () => Response.json({ data: [] }));
  const options = () => (upstream.mock.calls.at(-1) as unknown[])[1] as { cache?: string; next?: { revalidate: number } };

  beforeEach(() => {
    process.env.CG_API_KEY = "test-key";
    vi.stubGlobal("fetch", upstream);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    upstream.mockClear();
  });

  it("never stores a listing filtered by pool age, because the same URL means other pools later", async () => {
    await cgFetch("/onchain/pools/megafilter", { pool_created_hour_min: 10, pool_created_hour_max: 13 }, 600_000);
    expect(options().cache).toBe("no-store");
    expect(options().next).toBeUndefined();
  });

  it("still stores replies whose URL always means the same thing", async () => {
    await cgFetch("/onchain/networks/solana/pools/abc/ohlcv/hour", { before_timestamp: 1_758_000_000 }, 600_000);
    expect(options().next).toEqual({ revalidate: 600 });
    expect(options().cache).toBeUndefined();
  });
});
