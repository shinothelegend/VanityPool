/**
 * The sampled pool list, written on chain next to a result so a re-run can replay exactly those pools.
 *
 * Sampling again is not reproducible: CoinGecko drops pools from its filtered listing over time, even
 * though it still serves them (and their candles) by address. The result hash covers the pool list,
 * so a list that is wrong or tampered with can never verify.
 */
import bs58 from "bs58";

const PREFIX = "VPL1";
/** Addresses per memo: keeps each transaction comfortably under Solana's 1232 byte limit. */
export const POOLS_PER_PART = 20;

export function formatSnapshot(hash: string, pools: string[]): string[] {
  const total = Math.ceil(pools.length / POOLS_PER_PART);
  return Array.from({ length: total }, (_, i) => {
    const bytes = pools.slice(i * POOLS_PER_PART, (i + 1) * POOLS_PER_PART).map((address) => {
      const key = bs58.decode(address);
      if (key.length !== 32) throw new Error("Not a Solana address.");
      return key;
    });
    return [PREFIX, hash, `${i + 1}/${total}`, Buffer.concat(bytes).toString("base64")].join("|");
  });
}

export function parseSnapshotPart(text: string): { hash: string; part: number; total: number; pools: string[] } | null {
  const match = /VPL1\|([0-9a-f]{64})\|(\d{1,2})\/(\d{1,2})\|([A-Za-z0-9+/]+={0,2})/.exec(text);
  if (!match) return null;
  const bytes = Buffer.from(match[4], "base64");
  const part = Number(match[2]);
  const total = Number(match[3]);
  if (!bytes.length || bytes.length % 32 !== 0 || part < 1 || part > total) return null;
  const pools = Array.from({ length: bytes.length / 32 }, (_, i) => bs58.encode(bytes.subarray(i * 32, (i + 1) * 32)));
  return { hash: match[1], part, total, pools };
}

/** What the server signs: the memo and the pool list together, so neither can be swapped. */
export const anchorPayload = (memo: string, pools: string[]) => `${memo}\n${pools.join(",")}`;
