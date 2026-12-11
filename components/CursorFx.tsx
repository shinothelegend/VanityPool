"use client";

import { useEffect, useRef } from "react";

const GLASS = ".card, .panel, .glass, .btn, .pill";
const CLICKABLE = "a[href], button, [role='button'], summary, label[for], input, select, textarea, [data-cursor-link]";
const MAGNET = ".btn, [data-magnetic]";

/**
 * Everything that follows the pointer, in one passive listener and one rAF loop:
 *  - a gold point and a trailing ring that swells into a glass lens over links and buttons
 *  - a soft light in the atmosphere behind the glass (--px/--py)
 *  - on glass surfaces: the light under the pointer (--mx/--my/--spot) and the rim that turns toward it (--rim)
 *  - magnetic buttons (--tx/--ty) and tilting cards (--rx/--ry, [data-tilt])
 *
 * It does nothing on touch screens and for people who ask for reduced motion, and the native cursor is never hidden.
 */
export function CursorFx() {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!fine.matches || calm.matches) return;

    const root = document.documentElement;
    const dotEl = dot.current!;
    const ringEl = ring.current!;
    let x = -100;
    let y = -100;
    let rx = x;
    let ry = y;
    let raf = 0;
    let lit: HTMLElement | null = null;
    let magnet: HTMLElement | null = null;
    let tilt: HTMLElement | null = null;

    const clear = (el: HTMLElement | null, props: string[]) => el && props.forEach((p) => el.style.removeProperty(p));

    const frame = () => {
      rx += (x - rx) * 0.2;
      ry += (y - ry) * 0.2;
      dotEl.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      ringEl.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0)`;
      raf = Math.abs(x - rx) + Math.abs(y - ry) > 0.1 ? requestAnimationFrame(frame) : 0;
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      x = e.clientX;
      y = e.clientY;
      root.style.setProperty("--px", `${x}px`);
      root.style.setProperty("--py", `${y}px`);
      root.style.setProperty("--pointer-on", "1");
      root.dataset.cursor = "on";
      if (!raf) raf = requestAnimationFrame(frame);

      const target = e.target instanceof Element ? e.target : null;
      ringEl.dataset.state = target?.closest(CLICKABLE) ? "link" : "";

      // Light and rim on the glass under the pointer.
      const glass = (target?.closest(GLASS) as HTMLElement | null) ?? null;
      if (glass !== lit) {
        if (lit) lit.style.removeProperty("--spot");
        lit = glass;
      }
      if (glass) {
        const r = glass.getBoundingClientRect();
        const px = x - r.left;
        const py = y - r.top;
        glass.style.setProperty("--mx", `${px.toFixed(0)}px`);
        glass.style.setProperty("--my", `${py.toFixed(0)}px`);
        const deg = (Math.atan2(py - r.height / 2, px - r.width / 2) * 180) / Math.PI + 90;
        glass.style.setProperty("--rim", `${deg.toFixed(0)}deg`);
      }

      // Magnetic buttons pull a few pixels toward the pointer.
      const m = (target?.closest(MAGNET) as HTMLElement | null) ?? null;
      if (m !== magnet) {
        clear(magnet, ["--tx", "--ty"]);
        magnet = m;
      }
      if (m) {
        const r = m.getBoundingClientRect();
        const dx = (x - (r.left + r.width / 2)) / (r.width / 2);
        const dy = (y - (r.top + r.height / 2)) / (r.height / 2);
        m.style.setProperty("--tx", `${(dx * 6).toFixed(1)}px`);
        m.style.setProperty("--ty", `${(dy * 4).toFixed(1)}px`);
      }

      // Tilt a card toward the pointer.
      const t = (target?.closest("[data-tilt]") as HTMLElement | null) ?? null;
      if (t !== tilt) {
        clear(tilt, ["--rx", "--ry"]);
        tilt = t;
      }
      if (t) {
        const r = t.getBoundingClientRect();
        const dx = (x - (r.left + r.width / 2)) / (r.width / 2);
        const dy = (y - (r.top + r.height / 2)) / (r.height / 2);
        t.style.setProperty("--ry", `${(dx * 5).toFixed(1)}deg`);
        t.style.setProperty("--rx", `${(dy * -4).toFixed(1)}deg`);
      }
    };

    const onLeave = () => {
      delete root.dataset.cursor;
      root.style.setProperty("--pointer-on", "0");
      clear(magnet, ["--tx", "--ty"]);
      clear(tilt, ["--rx", "--ry"]);
      lit?.style.removeProperty("--spot");
      lit = magnet = tilt = null;
    };
    const onDown = () => {
      ringEl.dataset.state = "down";
    };
    const onUp = () => {
      ringEl.dataset.state = "";
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(raf);
      onLeave();
    };
  }, []);

  return (
    <div aria-hidden>
      <div ref={ring} className="cursor-ring" />
      <div ref={dot} className="cursor-dot" />
    </div>
  );
}
