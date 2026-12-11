// Creates a devnet-only keypair and stores it in .env.local. Prints the public key only.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";

const FILE = ".env.local";
const NAME = "SOLANA_ANCHOR_KEYPAIR";
const text = existsSync(FILE) ? readFileSync(FILE, "utf8") : "";
const current = text.match(new RegExp(`^${NAME}=(.+)$`, "m"))?.[1].trim();

let keypair;
if (current) {
  keypair = Keypair.fromSecretKey(bs58.decode(current));
  console.log("A keypair is already configured; keeping it.");
} else {
  keypair = Keypair.generate();
  const line = `${NAME}=${bs58.encode(keypair.secretKey)}`;
  const next = new RegExp(`^${NAME}=.*$`, "m").test(text)
    ? text.replace(new RegExp(`^${NAME}=.*$`, "m"), line)
    : `${text}${text && !text.endsWith("\n") ? "\n" : ""}${line}\n`;
  writeFileSync(FILE, next);
  console.log(`New devnet keypair saved to ${FILE}.`);
}

console.log(`Public key: ${keypair.publicKey.toBase58()}`);
console.log("Fund it with free devnet SOL: https://faucet.solana.com");
