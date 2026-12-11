"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Dex, type DexMood } from "./Dex";

export type DexHint = { text: string; mood?: DexMood; action?: { label: string; href: string } };

/* ---- what a page can tell Dex: a tiny external store, so pages never re-render the guide's parents ---- */
let pageHint: DexHint | null = null;
const hintListeners = new Set<() => void>();
const subscribeHint = (cb: () => void) => {
  hintListeners.add(cb);
  return () => void hintListeners.delete(cb);
};
const readHint = () => pageHint;

/** A page says something true about what is on screen right now. Cleared when the page unmounts. */
export function useDexHint(text: string | null, mood?: DexMood) {
  useEffect(() => {
    if (!text) return;
    pageHint = { text, mood };
    hintListeners.forEach((cb) => cb());
    return () => {
      pageHint = null;
      hintListeners.forEach((cb) => cb());
    };
  }, [text, mood]);
}

/* ---- the on/off switch, remembered in the browser ---- */
const STORAGE = "vp-dex";
const prefListeners = new Set<() => void>();
const subscribePref = (cb: () => void) => {
  prefListeners.add(cb);
  return () => void prefListeners.delete(cb);
};
const readPref = (): "on" | "off" => {
  try {
    return localStorage.getItem(STORAGE) === "off" ? "off" : "on";
  } catch {
    return "on";
  }
};
function setPref(value: "on" | "off") {
  try {
    localStorage.setItem(STORAGE, value);
  } catch {}
  prefListeners.forEach((cb) => cb());
}
const usePref = () => useSyncExternalStore<"on" | "off" | null>(subscribePref, readPref, () => null);

/** Footer control: Dex is a guide, never a requirement. */
export function DexToggle() {
  const pref = usePref();
  if (!pref) return null;
  return (
    <button className="link text-left text-base" onClick={() => setPref(pref === "on" ? "off" : "on")} aria-pressed={pref === "on"}>
      {pref === "on" ? "Hide Dex, the guide" : "Bring Dex back"}
    </button>
  );
}

function routeHint(pathname: string): DexHint {
  if (pathname === "/") {
    return {
      text: "Hi, I'm Dex, your guide. Hover any tile in the cohort map to meet a real pool.",
      mood: "curious",
      action: { label: "Build a backtest", href: "/builder" },
    };
  }
  if (pathname.startsWith("/builder")) {
    return { text: "Pick a preset, then tweak it. The sample on the right is exactly the set of pools your rules will replay.", mood: "idle" };
  }
  if (pathname.startsWith("/results")) {
    return { text: "Every row is read from Solana devnet. Press Re-run and verify to check one yourself.", mood: "happy" };
  }
  if (pathname.startsWith("/backtest/")) {
    return { text: "I'm replaying every pool candle by candle, the dead ones too. A cold run takes 20 to 30 seconds.", mood: "thinking" };
  }
  return { text: "Need a hand? Start with the builder.", mood: "idle", action: { label: "Open the builder", href: "/builder" } };
}

const SEEN = "vp-dex-seen";
const wasSeen = (key: string) => {
  try {
    return (JSON.parse(sessionStorage.getItem(SEEN) ?? "[]") as string[]).includes(key);
  } catch {
    return false;
  }
};
const markSeen = (key: string) => {
  try {
    const list = JSON.parse(sessionStorage.getItem(SEEN) ?? "[]") as string[];
    sessionStorage.setItem(SEEN, JSON.stringify([...list.slice(-30), key]));
  } catch {}
};

function Guide({ hint, hintKey, onHide, belowHero }: { hint: DexHint; hintKey: string; onHide: () => void; belowHero: boolean }) {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(() => !wasSeen(hintKey));
  const [nudge, setNudge] = useState(false);

  // A page that has something to say gets a small chip beside Dex for a few seconds, once. The tip itself
  // opens only when asked for, so Dex never covers the controls on its own.
  useEffect(() => {
    if (!belowHero || wasSeen(hintKey)) return;
    let close: ReturnType<typeof setTimeout>;
    const start = setTimeout(() => {
      setNudge(true);
      markSeen(hintKey);
      close = setTimeout(() => setNudge(false), 6000);
    }, 1600);
    return () => {
      clearTimeout(start);
      clearTimeout(close);
    };
  }, [belowHero, hintKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!belowHero) return null;
  const mood = hint.mood ?? "idle";

  return (
    <div className="pointer-events-none fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-3 z-40 flex flex-col items-end md:bottom-6 md:right-6">
      <AnimatePresence>
        {open && (
          <motion.div
            id="dex-bubble"
            role="status"
            aria-live="polite"
            className="card pointer-events-auto relative mb-3 w-[min(19.5rem,calc(100vw-1.5rem))] p-4"
            style={{ transformOrigin: "bottom right" }}
            initial={reduced ? false : { opacity: 0, scale: 0.9, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 6 }}
            transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <p className="label">Dex says</p>
            <p className="mt-1.5 text-base leading-snug">{hint.text}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
              {hint.action && (
                <a className="btn btn-primary !min-h-11 !px-4" href={hint.action.href}>
                  {hint.action.label} <span className="arrow">→</span>
                </a>
              )}
              <button className="link inline-flex min-h-11 items-center text-sm" onClick={() => setOpen(false)}>
                Got it
              </button>
              <button className="link inline-flex min-h-11 items-center text-sm text-faint" onClick={onHide}>
                Hide Dex
              </button>
            </div>
            <span aria-hidden className="absolute -bottom-2 right-6 size-4 rotate-45 border-b border-r border-[var(--glass-edge)] bg-[color-mix(in_oklab,var(--c-panel)_80%,transparent)]" />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {nudge && !open && (
          <motion.button
            key="nudge"
            className="pill pointer-events-auto absolute bottom-3 right-[4.6rem] whitespace-nowrap md:bottom-4 md:right-[5.1rem]"
            initial={reduced ? false : { opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 6 }}
            transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
            onClick={() => {
              setNudge(false);
              setOpen(true);
              setUnread(false);
            }}
          >
            Dex has a tip
          </motion.button>
        )}
      </AnimatePresence>

      <button
        className="glass pointer-events-auto relative grid size-16 place-items-center rounded-full transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-2 md:size-[4.5rem]"
        aria-expanded={open}
        aria-controls="dex-bubble"
        aria-label={open ? "Close Dex's tip" : "Ask Dex, the guide"}
        onClick={() => {
          setOpen((v) => !v);
          setNudge(false);
          setUnread(false);
          markSeen(hintKey);
        }}
      >
        <Dex mood={open ? mood : "idle"} size={76} follow className="-mt-3 max-md:!size-[66px]" />
        {(unread || nudge) && !open && <span className="absolute right-0.5 top-0.5 size-3 rounded-full border-2 border-ink bg-amber" aria-hidden />}
      </button>
    </div>
  );
}

/** Dex, parked in a corner. It never takes focus, never covers the controls for long, and can be switched off. */
export function DexGuide() {
  const pathname = usePathname();
  const pref = usePref();
  const fromPage = useSyncExternalStore(subscribeHint, readHint, () => null);
  const [past, setPast] = useState(false);

  useEffect(() => {
    const onScroll = () => setPast(window.scrollY > 520);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (pref !== "on") return null;
  const hint = fromPage ? { ...routeHint(pathname), ...fromPage, action: undefined } : routeHint(pathname);
  const key = fromPage ? `h:${pathname}:${fromPage.text}` : `r:${pathname}`;
  // On the landing page Dex already stands in the hero, so the floating guide waits until you scroll past it.
  const belowHero = pathname !== "/" || past;

  return <Guide key={key} hint={hint} hintKey={key} belowHero={belowHero} onHide={() => setPref("off")} />;
}
