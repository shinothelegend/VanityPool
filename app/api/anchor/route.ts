import type { NextRequest } from "next/server";
import { z } from "zod";
import { verifyMemo } from "@/lib/anchor-token";
import { limited } from "@/lib/rate-limit";
import { parseMemo } from "@/lib/memo";
import { anchorPayload } from "@/lib/snapshot";
import { explorerUrl, readAnchor, sendMemo, sendPoolList, SolanaError } from "@/lib/solana";

export const maxDuration = 60;

const body = z.object({
  memo: z.string().max(566),
  token: z.string().max(128),
  pools: z.array(z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)).min(1).max(150),
});
const signaturePattern = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;

function failure(error: unknown) {
  const message = error instanceof SolanaError ? error.message : "The devnet RPC did not respond. Try again.";
  if (!(error instanceof SolanaError)) console.error(error instanceof Error ? error.message : "Unknown error");
  return Response.json({ error: message }, { status: 502 });
}

/** Memos already sent by this instance, so a repeat does not pay for a second one. */
const sentMemos = new Map<string, { signature: string; signer: string }>();

export async function POST(request: NextRequest) {
  const blocked = limited(request, "anchor", 6);
  if (blocked) return blocked;
  const parsed = body.safeParse(await request.json().catch(() => null));
  const fields = parsed.success ? parseMemo(parsed.data.memo) : null;
  if (!parsed.success || !fields || !verifyMemo(anchorPayload(parsed.data.memo, parsed.data.pools), parsed.data.token)) {
    return Response.json({ error: "Only a result computed by this server can be anchored." }, { status: 403 });
  }
  try {
    // Pool list first: a result memo never appears without the pools needed to check it.
    await sendPoolList(fields.hash, parsed.data.pools);
    const sent = sentMemos.get(parsed.data.memo) ?? (await sendMemo(parsed.data.memo));
    sentMemos.set(parsed.data.memo, sent);
    const { signature, signer } = sent;
    return Response.json({ signature, signer, explorerUrl: explorerUrl(signature) });
  } catch (error) {
    return failure(error);
  }
}

/** Read-back: fetch the transaction and return the memo actually stored on chain. */
export async function GET(request: NextRequest) {
  const signature = request.nextUrl.searchParams.get("signature") ?? "";
  if (!signaturePattern.test(signature)) return Response.json({ error: "Invalid signature." }, { status: 400 });
  try {
    const anchor = await readAnchor(signature);
    return anchor
      ? Response.json(anchor)
      : Response.json({ error: "No VanityPool memo found for that signature yet." }, { status: 404 });
  } catch (error) {
    return failure(error);
  }
}
