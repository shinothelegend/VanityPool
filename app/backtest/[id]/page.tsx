import type { Metadata } from "next";
import Link from "next/link";
import { Runner } from "@/components/Runner";
import { decodeConfig } from "@/lib/config";

export const metadata: Metadata = { title: "Backtest · VanityPool" };

export default async function Page({ params, searchParams }: PageProps<"/backtest/[id]">) {
  const { id } = await params;
  const { verify } = await searchParams;
  const config = decodeConfig(id);
  if (!config) {
    return (
      <div className="shell pt-16">
        <h1 className="font-display text-4xl">That link does not describe a backtest</h1>
        <p className="mt-2 text-muted">It may be cut off, or its date window has not finished.</p>
        <Link href="/builder" className="btn btn-primary mt-6">Build a backtest</Link>
      </div>
    );
  }
  const expected = typeof verify === "string" && /^[0-9a-f]{64}$/.test(verify) ? verify : null;
  return <Runner id={id} config={config} expectedHash={expected} />;
}
