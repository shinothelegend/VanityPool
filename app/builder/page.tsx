import type { Metadata } from "next";
import { Builder } from "@/components/Builder";

export const metadata: Metadata = { title: "Build a backtest · VanityPool" };

export default function Page() {
  return <Builder />;
}
