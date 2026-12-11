import "server-only";
import { CoinGeckoError } from "./coingecko";
import { BacktestInputError } from "./run";

/** Only messages we wrote ourselves reach the browser. */
export function publicMessage(error: unknown): string {
  if (error instanceof CoinGeckoError || error instanceof BacktestInputError) return error.message;
  console.error(error instanceof Error ? error.message : "Unknown error");
  return "Something failed on the server. Try again.";
}
