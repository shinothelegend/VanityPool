import { listAnchors, SolanaError } from "@/lib/solana";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    return Response.json(await listAnchors());
  } catch (error) {
    const message = error instanceof SolanaError ? error.message : "The devnet RPC did not respond. Try again.";
    return Response.json({ error: message }, { status: 502 });
  }
}
