import "server-only";
import {
  clusterApiUrl,
  ComputeBudgetProgram,
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import bs58 from "bs58";
import { parseMemo, type MemoFields } from "./memo";
import { formatSnapshot, parseSnapshotPart } from "./snapshot";

const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
/** Devnet only: this app has no way to point at mainnet. */
const connection = () => {
  const url = process.env.SOLANA_RPC_URL || clusterApiUrl("devnet");
  return new Connection(url, "confirmed");
};

export const explorerUrl = (signature: string) => `https://explorer.solana.com/tx/${signature}?cluster=devnet`;

export class SolanaError extends Error {}

/** A short, secret-free reason for an RPC failure: the RPC URL may carry an API key, so links are dropped. */
function rpcReason(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim().slice(0, 120) || "no detail";
}

function keypair(): Keypair {
  const secret = process.env.SOLANA_ANCHOR_KEYPAIR;
  if (!secret) throw new SolanaError("No anchor keypair. Run `npm run keypair`, then restart.");
  try {
    return Keypair.fromSecretKey(bs58.decode(secret.trim().replace(/^["']|["']$/g, "")));
  } catch {
    throw new SolanaError("SOLANA_ANCHOR_KEYPAIR is set but is not a base58 secret key. Check for quotes or spaces.");
  }
}

/** Devnet genesis hash. Checked before signing, whatever the RPC URL says. */
const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";

async function assertDevnet(conn: Connection) {
  if ((await conn.getGenesisHash()) !== DEVNET_GENESIS) {
    throw new SolanaError("SOLANA_RPC_URL is not a devnet endpoint. Refusing to sign.");
  }
}

export async function sendMemo(memo: string): Promise<{ signature: string; signer: string }> {
  const conn = connection();
  const payer = keypair();
  await assertDevnet(conn);

  if ((await conn.getBalance(payer.publicKey)) < 0.001 * LAMPORTS_PER_SOL) {
    try {
      const drop = await conn.requestAirdrop(payer.publicKey, LAMPORTS_PER_SOL);
      await conn.confirmTransaction({ signature: drop, ...(await conn.getLatestBlockhash()) }, "confirmed");
    } catch {
      throw new SolanaError(
        `The devnet faucet refused an airdrop. Send test SOL to ${payer.publicKey.toBase58()} at faucet.solana.com and retry.`,
      );
    }
  }

  const latest = await conn.getLatestBlockhash();
  const tx = new Transaction({ feePayer: payer.publicKey, ...latest }).add(
    // The memo program's cost grows with the text, so a pool list needs more than the default budget.
    ComputeBudgetProgram.setComputeUnitLimit({ units: 600_000 }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 5_000 }),
    new TransactionInstruction({
      programId: MEMO_PROGRAM_ID,
      keys: [{ pubkey: payer.publicKey, isSigner: true, isWritable: true }],
      data: Buffer.from(memo, "utf8"),
    }),
  );
  tx.sign(payer);
  const signature = await conn.sendRawTransaction(tx.serialize());
  const { value } = await conn.confirmTransaction({ signature, ...latest }, "confirmed");
  if (value.err) throw new SolanaError("Devnet rejected the transaction.");
  return { signature, signer: payer.publicKey.toBase58() };
}

export type Anchor = {
  signature: string;
  explorerUrl: string;
  blockTime: number | null;
  signer: string;
  memo: string;
  fields: MemoFields;
};

const signedByUs = new Map<string, boolean>();

/** Anyone can send a transaction that mentions our address, so check that we actually signed it. */
async function isOurs(conn: Connection, signature: string, signer: string): Promise<boolean> {
  const hit = signedByUs.get(signature);
  if (hit !== undefined) return hit;
  const tx = await conn.getParsedTransaction(signature, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
  // The node listed this signature, so failing to return it is a failed read, not someone else's memo.
  if (!tx) throw new SolanaError("A devnet record is not readable yet.");
  const ours = !tx.meta?.err && tx.transaction.message.accountKeys.some((k) => k.signer && k.pubkey.toBase58() === signer);
  signedByUs.set(signature, ours);
  return ours;
}

async function recentSignatures() {
  const { publicKey } = keypair();
  return connection()
    .getSignaturesForAddress(publicKey, { limit: 1000 })
    .catch((error: unknown) => {
      throw new SolanaError(`The devnet RPC refused the request: ${rpcReason(error)}`);
    });
}

async function readPoolList(hash: string): Promise<string[] | null> {
  const conn = connection();
  const signer = keypair().publicKey.toBase58();
  const parts = new Map<number, string[]>();
  let total = 0;
  for (const entry of await recentSignatures()) {
    if (entry.err || !entry.memo?.includes(`VPL1|${hash}|`)) continue;
    const part = parseSnapshotPart(entry.memo);
    if (!part || parts.has(part.part) || !(await isOurs(conn, entry.signature, signer))) continue;
    parts.set(part.part, part.pools);
    total = part.total;
    if (parts.size === total) break;
  }
  if (!total || parts.size !== total) return null;
  return Array.from({ length: total }, (_, i) => parts.get(i + 1)!).flat();
}

const poolLists = new Map<string, string[]>();
const READ_ATTEMPTS = 3;

/**
 * The pool list recorded for a result hash, or null if none (or only part of one) is on chain.
 * A failed read throws instead, so it is never mistaken for "no list" and sampled around.
 */
export async function findPoolList(hash: string): Promise<string[] | null> {
  const known = poolLists.get(hash);
  if (known) return known;
  for (let attempt = 1; ; attempt++) {
    try {
      const pools = await readPoolList(hash);
      if (pools) poolLists.set(hash, pools);
      return pools;
    } catch (error) {
      console.error(`Pool list read ${attempt} of ${READ_ATTEMPTS} failed: ${rpcReason(error)}`);
      if (attempt === READ_ATTEMPTS) {
        throw new SolanaError("Could not read the recorded pool list from devnet. Try again in a minute.");
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
    }
  }
}

/** Writes the pool list for a hash, unless it is already on chain. */
export async function sendPoolList(hash: string, pools: string[]): Promise<void> {
  if (await findPoolList(hash)) return;
  for (const part of formatSnapshot(hash, pools)) await sendMemo(part);
}

const verified = new Map<string, Anchor>();

/** Reads a memo back from the chain and checks that our key signed it. */
export async function readAnchor(signature: string): Promise<Anchor | null> {
  const hit = verified.get(signature);
  if (hit) return hit;

  const signer = keypair().publicKey.toBase58();
  const tx = await connection().getParsedTransaction(signature, {
    maxSupportedTransactionVersion: 0,
    commitment: "confirmed",
  });
  if (!tx || tx.meta?.err) return null;
  if (!tx.transaction.message.accountKeys.some((k) => k.signer && k.pubkey.toBase58() === signer)) return null;

  for (const instruction of tx.transaction.message.instructions) {
    if (!instruction.programId.equals(MEMO_PROGRAM_ID) || !("parsed" in instruction)) continue;
    const memo = String(instruction.parsed);
    const fields = parseMemo(memo);
    if (!fields) continue;
    const anchor = {
      signature,
      explorerUrl: explorerUrl(signature),
      blockTime: tx.blockTime ?? null,
      signer,
      memo,
      fields,
    };
    verified.set(signature, anchor);
    return anchor;
  }
  return null;
}

/** The chain is the database: recent anchors are our key's own transactions. */
export async function listAnchors(limit = 12): Promise<{ signer: string; anchors: Anchor[] }> {
  const { publicKey } = keypair();
  const signatures = await recentSignatures();
  const anchors: Anchor[] = [];
  for (const entry of signatures) {
    if (anchors.length >= limit) break;
    if (entry.err || !entry.memo?.includes("VP1|")) continue;
    const anchor = await readAnchor(entry.signature);
    if (anchor) anchors.push(anchor);
  }
  return { signer: publicKey.toBase58(), anchors };
}
