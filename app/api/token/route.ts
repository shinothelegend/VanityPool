import type { NextRequest } from "next/server";
import { z } from "zod";
import { cgFetch } from "@/lib/coingecko";
import { publicMessage } from "@/lib/errors";

const address = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);

const response = z.object({
  data: z.object({
    attributes: z.object({
      name: z.string().nullable(),
      symbol: z.string().nullable(),
      description: z.string().nullable().optional(),
      websites: z.array(z.string()).nullable().optional(),
      twitter_handle: z.string().nullable().optional(),
      gt_score: z.number().nullable().optional(),
    }),
  }),
});

export async function GET(request: NextRequest) {
  const parsed = address.safeParse(request.nextUrl.searchParams.get("address"));
  if (!parsed.success) return Response.json({ error: "Invalid token address." }, { status: 400 });
  try {
    const raw = await cgFetch<unknown>(`/onchain/networks/solana/tokens/${parsed.data}/info`, {}, 86_400_000);
    return Response.json(response.parse(raw).data.attributes);
  } catch (error) {
    return Response.json({ error: publicMessage(error) }, { status: 502 });
  }
}
