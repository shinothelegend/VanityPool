import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The anchor keypair pays for and signs memos, so it must only sign text this
 * server computed. The backtest signs its memo; the anchor route checks it.
 */
export function signMemo(memo: string): string | null {
  const secret = process.env.SOLANA_ANCHOR_KEYPAIR;
  return secret ? createHmac("sha256", secret).update(memo).digest("hex") : null;
}

export function verifyMemo(memo: string, token: string): boolean {
  const expected = signMemo(memo);
  if (!expected || expected.length !== token.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(token));
}
