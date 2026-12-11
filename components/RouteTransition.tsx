"use client";

import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

const GoContext = createContext<((href: string) => void) | null>(null);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Page-to-page transitions. A tall gradient sweeps up through the screen: it covers the old page, the route
 * changes underneath it, and it carries on upward to uncover the new one. Every internal link is handled here,
 * so no component has to opt in. Reduced motion and same-page links navigate directly.
 */
export function TransitionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const reduced = useReducedMotion();
  const y = useMotionValue(0);
  const [visible, setVisible] = useState(false);
  const busy = useRef(false);
  const arrived = useRef<(() => void) | null>(null);

  useEffect(() => {
    arrived.current?.();
    arrived.current = null;
  }, [pathname]);

  const go = useCallback(
    async (href: string) => {
      const target = new URL(href, location.href);
      if (busy.current) return;
      if (reduced || target.origin !== location.origin || target.pathname === location.pathname) {
        router.push(href);
        return;
      }
      busy.current = true;
      const vh = innerHeight;
      y.set(vh);
      setVisible(true);
      await animate(y, -vh, { duration: 0.6, ease: [0.76, 0, 0.24, 1] }).finished;
      const landed = new Promise<void>((resolve) => (arrived.current = resolve));
      router.push(href);
      await Promise.race([landed, sleep(5000)]);
      await sleep(140);
      window.scrollTo(0, 0);
      await animate(y, -3 * vh, { duration: 0.8, ease: [0.45, 0, 0.2, 1] }).finished;
      setVisible(false);
      busy.current = false;
    },
    [reduced, router, y],
  );

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:")) return;
      const url = new URL(href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      event.preventDefault();
      event.stopPropagation();
      void go(url.pathname + url.search + url.hash);
    };
    // Capture phase, so this runs before Next's own Link handler.
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [go]);

  return (
    <GoContext.Provider value={go}>
      {children}
      <motion.div aria-hidden className="curtain" style={{ y, display: visible ? "block" : "none" }} />
    </GoContext.Provider>
  );
}

/** Navigate with the transition, from code. */
export function useGo() {
  const go = useContext(GoContext);
  const router = useRouter();
  return go ?? ((href: string) => router.push(href));
}
