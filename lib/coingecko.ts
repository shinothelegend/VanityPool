import "server-only";

const BASE = "https://pro-api.coingecko.com/api/v3";
/** Spacing between upstream requests: about 400 a minute, under the 500 limit. */
const SPACING_MS = 150;
const MAX_ENTRIES = 600;
const RETRIES = 3;

/**
 * Pool-age filters count back from now, so two hours later another time window asks for the very same URL.
 * Next's data cache serves an expired reply once while it refreshes, which would hand that window the wrong pools.
 */
const AGE_RELATIVE = /[?&]pool_created_hour_/;

const cache = new Map<string, { expires: number; body: unknown }>();
const inflight = new Map<string, Promise<unknown>>();
let nextSlot = 0;

export class CoinGeckoError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "CoinGeckoError";
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function throttle() {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + SPACING_MS;
  if (at > now) await sleep(at - now);
}

async function request(url: string, ttlMs: number): Promise<unknown> {
  const key = process.env.CG_API_KEY;
  if (!key) throw new CoinGeckoError(500, "CG_API_KEY is not set. Add it to .env.local and restart.");

  for (let attempt = 0; ; attempt++) {
    await throttle();
    const res = await fetch(url, {
      headers: { "x-cg-pro-api-key": key },
      ...(AGE_RELATIVE.test(url)
        ? { cache: "no-store" as const }
        : { next: { revalidate: Math.ceil(ttlMs / 1000) } }),
    });
    if (res.ok) return res.json();
    if ((res.status === 429 || res.status >= 500) && attempt < RETRIES) {
      await sleep(1200 * 2 ** attempt);
      continue;
    }
    if (res.status === 429) throw new CoinGeckoError(429, "CoinGecko rate limit reached. Wait a minute and retry.");
    if (res.status === 401 || res.status === 403) {
      throw new CoinGeckoError(res.status, "CoinGecko rejected the API key or this plan cannot use the endpoint.");
    }
    throw new CoinGeckoError(res.status, `CoinGecko returned HTTP ${res.status}.`);
  }
}

export async function cgFetch<T>(
  path: string,
  params: Record<string, string | number | boolean> = {},
  ttlMs = 60_000,
): Promise<T> {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const key = url.toString();

  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.body as T;

  let pending = inflight.get(key);
  if (!pending) {
    pending = request(key, ttlMs)
      .then((body) => {
        cache.delete(key);
        cache.set(key, { expires: Date.now() + ttlMs, body });
        if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value!);
        return body;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, pending);
  }
  return (await pending) as T;
}
