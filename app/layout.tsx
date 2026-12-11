import type { Metadata, Viewport } from "next";
import { Great_Vibes, IBM_Plex_Mono, IBM_Plex_Sans, Instrument_Serif } from "next/font/google";
import Link from "next/link";
import { CursorFx } from "@/components/CursorFx";
import { Motion } from "@/components/Motion";
import { Nav } from "@/components/Nav";
import { DexGuide, DexToggle } from "@/components/DexGuide";
import { TransitionProvider } from "@/components/RouteTransition";
import "./globals.css";

/** Instrument Serif for headings; Great Vibes is the cursive hand for coloured words. */
const display = Instrument_Serif({ variable: "--font-instrument", subsets: ["latin"], weight: "400" });
const script = Great_Vibes({ variable: "--font-vibes", subsets: ["latin"], weight: "400" });
const sans = IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"], weight: ["400", "500", "600"] });
const mono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "VanityPool: backtest Solana pools, dead ones included",
  description:
    "A survivorship-bias-free backtester for Solana DEX pools, built on CoinGecko onchain data and anchored on Solana devnet.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
    { media: "(prefers-color-scheme: light)", color: "#f5f5f4" },
  ],
};

/** Runs before first paint so a returning visitor never sees the wrong theme flash. */
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('vp-theme');if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme='dark'}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${script.variable} ${sans.variable} ${mono.variable} antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col">
        <div className="atmosphere" aria-hidden>
          <i />
          <i />
          <i />
        </div>
        <TransitionProvider>
          <Nav />
          <Motion>
            <main className="flex-1 pb-28 md:pb-0">{children}</main>
          </Motion>
          <footer className="mt-24 border-t border-line">
            <div className="shell grid gap-8 py-12 md:grid-cols-[1.3fr_1fr_1fr]">
              <div>
                <p className="font-display text-3xl">
                  VanityPool
                </p>
                <p className="mt-3 max-w-sm text-base text-muted">
                  Backtests that include the pools that died. Simulation on past data. Not financial advice.
                </p>
              </div>
              <nav aria-label="Footer" className="flex flex-col gap-1 text-base">
                <p className="text-muted">Explore</p>
                <Link href="/builder" className="inline-flex min-h-11 items-center transition-colors hover:text-amber">
                  Build a backtest
                </Link>
                <Link href="/results" className="inline-flex min-h-11 items-center transition-colors hover:text-amber">
                  Anchored results
                </Link>
              </nav>
              <div className="text-base">
                <p className="text-muted">Market data</p>
                <a className="link mt-1 inline-flex min-h-11 items-center" href="https://www.coingecko.com" target="_blank" rel="noopener noreferrer">
                  Data by CoinGecko
                </a>
                <p className="mt-1 text-muted">Anchored on Solana devnet.</p>
                <div className="mt-1 flex min-h-11 items-center">
                  <DexToggle />
                </div>
              </div>
            </div>
          </footer>
          <DexGuide />
          <CursorFx />
        </TransitionProvider>
      </body>
    </html>
  );
}
