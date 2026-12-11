"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "./ThemeToggle";

const LINKS = [
  { href: "/", label: "Home", match: (p: string) => p === "/" },
  { href: "/builder", label: "Backtest", match: (p: string) => p.startsWith("/builder") || p.startsWith("/backtest") },
  { href: "/results", label: "Anchored", match: (p: string) => p.startsWith("/results") },
];

/** Nine tiles, six of them gone: the cohort map in miniature. */
function Mark() {
  const alive = new Set([0, 4, 8]);
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden className="group-hover:[&_rect]:opacity-100">
      {Array.from({ length: 9 }, (_, i) => (
        <rect
          key={i}
          x={(i % 3) * 10 + 0.5}
          y={Math.floor(i / 3) * 10 + 0.5}
          width="8"
          height="8"
          rx="2.4"
          fill={alive.has(i) ? "var(--c-amber)" : "var(--c-paper)"}
          opacity={alive.has(i) ? 1 : 0.22}
          style={{ transition: "opacity 300ms", transitionDelay: `${i * 30}ms` }}
        />
      ))}
    </svg>
  );
}

export function Nav() {
  const pathname = usePathname();
  return (
    <>
      <header className="sticky top-3 z-40 mx-3 mt-3 md:mx-6">
        <div className="glass mx-auto flex h-[64px] max-w-[1240px] items-center justify-between gap-3 rounded-full pl-5 pr-3 md:pl-6">
          <Link href="/" className="group inline-flex min-h-11 items-center gap-3 font-display text-[22px] leading-none md:text-[24px]">
            <Mark />
            <span>
              Vanity<span className="font-script text-[1.5em] font-normal text-amber">Pool</span>
            </span>
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {LINKS.slice(1).map((l) => {
              const active = l.match(pathname);
              return (
                <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
                  className={`relative inline-flex min-h-11 items-center rounded-full px-5 text-base transition-colors ${active ? "text-paper" : "text-muted hover:text-paper"}`}>
                  {active && (
                    <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full border border-[var(--glass-edge)] bg-white/10"
                      transition={{ type: "spring", stiffness: 420, damping: 36 }} />
                  )}
                  <span className="relative">{l.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3">
            <span className="pill hidden lg:inline-flex">
              <span className="size-2 rounded-full bg-survivor shadow-[0_0_10px_var(--c-survivor)]" /> Solana devnet
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Phones get a floating pill bar at the thumb, as in the mobile references. */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 md:hidden">
        <div className="flex items-center gap-1 glass rounded-full p-1.5">
          {LINKS.map((l) => {
            const active = l.match(pathname);
            return (
              <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
                className={`relative inline-flex min-h-12 min-w-24 items-center justify-center rounded-full px-5 text-base font-medium transition-colors ${active ? "text-amber-ink" : "text-muted"}`}>
                {active && (
                  <motion.span layoutId="nav-pill-mobile" className="absolute inset-0 rounded-full bg-[linear-gradient(180deg,var(--cta-a),var(--cta-b))]"
                    transition={{ type: "spring", stiffness: 420, damping: 36 }} />
                )}
                <span className="relative">{l.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
