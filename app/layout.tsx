import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Instrument_Serif } from "next/font/google";
import Link from "next/link";
import { Motion } from "@/components/Motion";
import "./globals.css";

const display = Instrument_Serif({ variable: "--font-instrument", subsets: ["latin"], weight: "400" });
const sans = IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"], weight: ["400", "500", "600"] });
const mono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "VanityPool: backtest Solana pools, dead ones included",
  description:
    "A survivorship-bias-free backtester for Solana DEX pools, built on CoinGecko onchain data and anchored on Solana devnet.",
};

const nav = "inline-flex min-h-11 items-center px-2 text-sm text-muted hover:text-paper";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable} antialiased`}>
      <body className="flex min-h-screen flex-col">
        <header className="border-b border-line">
          <div className="shell flex h-14 items-center justify-between gap-3">
            <Link href="/" className="inline-flex min-h-11 items-center font-display text-2xl">
              Vanity<span className="text-amber">Pool</span>
            </Link>
            <nav className="flex items-center gap-1 sm:gap-4">
              <Link href="/builder" className={nav}>
                Backtest
              </Link>
              <Link href="/results" className={nav}>
                Anchored
              </Link>
              <span className="label hidden border border-line px-2 py-1 sm:inline">Solana devnet</span>
            </nav>
          </div>
        </header>
        <Motion>
          <main className="flex-1">{children}</main>
        </Motion>
        <footer className="mt-20 border-t border-line">
          <div className="shell flex flex-col gap-2 py-6 text-sm text-muted sm:flex-row sm:justify-between">
            <p>
              Data by{" "}
              <a className="link text-paper" href="https://www.coingecko.com" target="_blank" rel="noopener noreferrer">
                CoinGecko
              </a>
            </p>
            <p>Simulation on past data. Not financial advice.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
