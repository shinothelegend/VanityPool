import type { Metadata } from "next";
import { AnchorList } from "@/components/AnchorList";

export const metadata: Metadata = { title: "Anchored results · VanityPool" };

export default function Page() {
  return (
    <div className="shell pt-10">
      <h1 className="font-display text-4xl md:text-5xl">Anchored results</h1>
      <p className="mt-2 mb-8 max-w-xl text-sm text-muted">
        Read straight from Solana devnet. There is no database: the chain is the list. Returns are as recorded when each
        run was anchored.
      </p>
      <AnchorList />
    </div>
  );
}
