import { configSchema } from "@/lib/config";
import { publicMessage } from "@/lib/errors";
import { limited } from "@/lib/rate-limit";
import { runBacktest } from "@/lib/run";
import { findPoolList } from "@/lib/solana";
import type { BacktestEvent } from "@/lib/types";

export const maxDuration = 300;

/** Streams newline-delimited JSON: real progress events, then the result. */
export async function POST(request: Request) {
  const blocked = limited(request, "backtest", 12);
  if (blocked) return blocked;
  const input = await request.json().catch(() => null);
  const parsed = configSchema.safeParse(input);
  const verify = typeof input?.verify === "string" && /^[0-9a-f]{64}$/.test(input.verify) ? input.verify : null;
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid configuration." }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const abort = new AbortController();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: BacktestEvent) => {
        if (!abort.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      };
      try {
        // If the chain cannot be read, or the anchor predates pool lists, sample afresh and say so.
        const replay = verify ? await findPoolList(verify).catch(() => null) : null;
        const signal = AbortSignal.any([abort.signal, request.signal]);
        const result = await runBacktest(parsed.data, emit, signal, replay ?? undefined);
        emit({ type: "result", result });
      } catch (error) {
        emit({ type: "error", message: publicMessage(error) });
      }
      if (!abort.signal.aborted) controller.close();
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" },
  });
}
