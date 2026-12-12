import { createHash } from "node:crypto";
import { Connection, Keypair } from "@solana/web3.js";
import bs58 from "bs58";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findPoolList } from "./solana";
import { formatSnapshot } from "./snapshot";

vi.mock("server-only", () => ({}));

const signer = Keypair.generate();
const digest = (s: string) => createHash("sha256").update(s).digest();
const pools = Array.from({ length: 30 }, (_, i) => bs58.encode(digest(`pool ${i}`)));

/** A tiny chain: our key's history holds the pool list memos for one hash. */
function chain(hash: string) {
  const history = formatSnapshot(hash, pools).map((memo, i) => ({ signature: `${hash}-${i}`, memo, err: null }));
  vi.spyOn(Connection.prototype, "getSignaturesForAddress").mockResolvedValue(history as never);
  return vi.spyOn(Connection.prototype, "getParsedTransaction").mockResolvedValue({
    meta: { err: null },
    transaction: { message: { accountKeys: [{ signer: true, pubkey: signer.publicKey }] } },
  } as never);
}

/** Runs the retry delays instantly. */
async function settle<T>(promise: Promise<T>) {
  const outcome = promise.then((value) => ({ value }), (error: Error) => ({ error: error.message }));
  await vi.runAllTimersAsync();
  return outcome;
}

describe("reading a recorded pool list", () => {
  beforeEach(() => {
    process.env.SOLANA_ANCHOR_KEYPAIR = bs58.encode(signer.secretKey);
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("returns the list, and remembers it without asking the chain again", async () => {
    const hash = digest("ok").toString("hex");
    const read = chain(hash);
    expect(await settle(findPoolList(hash))).toEqual({ value: pools });
    read.mockRejectedValue(new Error("429 Too Many Requests"));
    expect(await settle(findPoolList(hash))).toEqual({ value: pools });
  });

  it("returns null only when the chain holds no list for the hash", async () => {
    chain(digest("other").toString("hex"));
    expect(await settle(findPoolList(digest("missing").toString("hex")))).toEqual({ value: null });
  });

  it("retries a failed or lagging read", async () => {
    const hash = digest("retry").toString("hex");
    chain(hash).mockRejectedValueOnce(new Error("429 Too Many Requests")).mockResolvedValueOnce(null);
    expect(await settle(findPoolList(hash))).toEqual({ value: pools });
  });

  it("throws rather than reporting no list when devnet stays unreadable", async () => {
    const hash = digest("down").toString("hex");
    chain(hash).mockRejectedValue(new Error("429 Too Many Requests"));
    expect(await settle(findPoolList(hash))).toEqual({
      error: "Could not read the recorded pool list from devnet. Try again in a minute.",
    });
  });
});
