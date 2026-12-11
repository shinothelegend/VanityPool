import type { Metadata } from "next";
import { AnchorList } from "@/components/AnchorList";

export const metadata: Metadata = { title: "Anchored results · VanityPool" };

export default function Page() {
  return (
    <div className="shell pt-10 md:pt-16">
      <p className="label">On-chain record</p>
      <h1 className="mt-3 font-display text-4xl leading-[1.15] md:text-6xl">Anchored <span className="accent">results</span></h1>
      <p className="mb-10 mt-4 max-w-2xl text-lg text-muted">
        Read straight from Solana devnet. There is no database: the chain is the list. Returns are as recorded when each
        run was anchored.
      </p>
      <AnchorList />
    </div>
  );
}
