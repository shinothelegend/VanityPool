import "server-only";

const WINDOW_MS = 10 * 60_000;
const hits = new Map<string, number[]>();

/**
 * A sliding window per visitor and route, so one visitor cannot spend the API
 * budget. It lives in memory: on serverless hosting it applies per instance.
 */
export function limited(request: Request, route: string, max: number): Response | null {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const key = `${route}:${ip}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= max) {
    const wait = Math.ceil((WINDOW_MS - (now - recent[0])) / 1000);
    return Response.json(
      { error: `Too many requests. Try again in ${Math.ceil(wait / 60)} minutes.` },
      { status: 429, headers: { "Retry-After": String(wait) } },
    );
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5_000) hits.clear();
  return null;
}
