"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import { useEffect, useRef } from "react";

export type DexMood = "idle" | "curious" | "thinking" | "uneasy" | "happy";

/**
 * Dex: a small green dinosaur modelled and rendered as 3D art for this project (see docs/ART-3D.md). The six
 * sprites in /public/dino are one character in six faces. Dex's colours are fixed, so it looks the same in both themes.
 *
 * The sprites are flat images, so the 3D feel comes from the page: Dex turns toward the pointer on a perspective,
 * bobs on a soft floor shadow, and pops when its mood changes. Moods only swap the face, never the layout.
 */
export function Dex({
  mood = "idle",
  size = 120,
  follow = false,
  wave = false,
  title,
  className,
}: {
  mood?: DexMood;
  size?: number;
  /** Dex turns its head and body toward the pointer. */
  follow?: boolean;
  wave?: boolean;
  /** Accessible name. Without it the drawing is hidden from screen readers. */
  title?: string;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const turn = useRef<HTMLSpanElement>(null);
  const sprite = wave && (mood === "idle" || mood === "curious") ? "wave" : mood;

  useEffect(() => {
    const el = turn.current;
    if (!follow || reduced || !el) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let raf = 0;
    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    const loop = () => {
      x += (tx - x) * 0.12;
      y += (ty - y) * 0.12;
      el.style.transform = `perspective(520px) rotateY(${x.toFixed(2)}deg) rotateX(${y.toFixed(2)}deg) translateZ(0)`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.02 ? requestAnimationFrame(loop) : 0;
    };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / Math.max(window.innerWidth * 0.5, 1);
      const dy = (e.clientY - (r.top + r.height / 2)) / Math.max(window.innerHeight * 0.5, 1);
      tx = Math.max(-1, Math.min(1, dx)) * 16;
      ty = Math.max(-1, Math.min(1, dy)) * -10;
      if (!raf) raf = requestAnimationFrame(loop);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [follow, reduced]);

  return (
    <span
      className={`dex ${className ?? ""}`}
      style={{ width: size, height: size }}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <span className="dex-floor" />
      <span className="dex-bob">
        <span ref={turn} className="dex-turn">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={sprite}
              className="dex-art"
              initial={reduced ? false : { opacity: 0, scale: 0.9, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 420, damping: 24 }}
            >
              <Image src={`/dino/${sprite}.webp`} alt="" width={size} height={size} sizes={`${size}px`} unoptimized draggable={false} loading="eager" />
            </motion.span>
          </AnimatePresence>
        </span>
      </span>
    </span>
  );
}
