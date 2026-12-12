import { createHash } from "node:crypto";
import bs58 from "bs58";
import { describe, expect, it } from "vitest";
import { anchorPayload, formatSnapshot, parseSnapshotPart, POOLS_PER_PART } from "./snapshot";

const hash = createHash("sha256").update("result").digest("hex");
const pools = Array.from({ length: 150 }, (_, i) => bs58.encode(createHash("sha256").update(`pool ${i}`).digest()));

describe("on-chain pool list", () => {
  it("splits the largest sample into memos that fit one transaction", () => {
    const parts = formatSnapshot(hash, pools);
    expect(parts).toHaveLength(Math.ceil(150 / POOLS_PER_PART));
    // 1232 byte transaction limit, less signature, keys, blockhash and the two budget instructions.
    for (const part of parts) expect(Buffer.byteLength(part)).toBeLessThanOrEqual(950);
  });

  it("reads back every address in order, including from an RPC's '[length] memo' form", () => {
    const read = formatSnapshot(hash, pools).map((p) => parseSnapshotPart(`[${p.length}] ${p}`)!);
    expect(read.map((p) => p.part)).toEqual(read.map((_, i) => i + 1));
    expect(read.every((p) => p.hash === hash && p.total === read.length)).toBe(true);
    expect(read.flatMap((p) => p.pools)).toEqual(pools);
  });

  it("rejects other memos and damaged parts", () => {
    const [first] = formatSnapshot(hash, pools);
    expect(parseSnapshotPart("VP1|h=abc")).toBeNull();
    expect(parseSnapshotPart(first.slice(0, -8))).toBeNull();
    expect(parseSnapshotPart(first.replace("|1/8|", "|9/8|"))).toBeNull();
    expect(() => formatSnapshot(hash, ["abc"])).toThrow();
  });

  it("signs the memo together with its pools", () => {
    expect(anchorPayload("m", pools.slice(0, 2))).not.toBe(anchorPayload("m", pools.slice(0, 1)));
  });
});
