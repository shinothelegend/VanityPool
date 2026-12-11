"use client";

import { useEffect, useId, useRef, useState } from "react";

export type PipMood = "idle" | "curious" | "thinking" | "uneasy" | "happy";

const INK = "#1b2b25";
const WHITE = "#f7fbf8";
const OUTLINE = "#2c5a49";
const SAND = "#f0cc9c";
const ROSE = "#e58d93";

/**
 * Pip: a survivor tile with a face, the same rounded square as one tile of the cohort map. The drop on its
 * head is a pool. Pip's colours are fixed, so the character looks the same in both themes.
 *
 * Moods only change the face, never the layout, so a mood swap can't shift the page.
 */
export function Pip({
  mood = "idle",
  size = 120,
  follow = false,
  wave = false,
  title,
  className,
}: {
  mood?: PipMood;
  size?: number;
  /** Pupils track the pointer. */
  follow?: boolean;
  wave?: boolean;
  /** Accessible name. Without it the drawing is hidden from screen readers. */
  title?: string;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const ref = useRef<SVGSVGElement>(null);
  const [look, setLook] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (!follow) return;
    let frame = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = ref.current?.getBoundingClientRect();
        if (!box) return;
        const dx = e.clientX - (box.left + box.width / 2);
        const dy = e.clientY - (box.top + box.height / 2);
        const dist = Math.hypot(dx, dy) || 1;
        const pull = Math.min(1, dist / 260);
        setLook({ x: (dx / dist) * pull, y: (dy / dist) * pull });
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(frame);
    };
  }, [follow]);

  // Fixed gaze for the moods that have one; otherwise the pointer decides.
  const gaze =
    mood === "thinking" ? { x: 0.8, y: -0.8 } : mood === "uneasy" ? { x: -0.7, y: 0.3 } : mood === "curious" && !follow ? { x: 0.5, y: 0.1 } : look;
  const px = gaze.x * 3.4;
  const py = gaze.y * 2.8;
  const lid = mood === "idle" ? 0.46 : mood === "thinking" ? 0.34 : mood === "uneasy" ? 0.3 : 0.08;

  const eye = (cx: number, slant: number) => (
    <g key={cx}>
      <clipPath id={`${uid}-e${cx}`}>
        <ellipse cx={cx} cy={78} rx={11.5} ry={12.5} />
      </clipPath>
      <ellipse cx={cx} cy={78} rx={11.5} ry={12.5} fill={WHITE} />
      <circle cx={cx + px} cy={78 + py} r={5.8} fill={INK} style={{ transition: "cx 140ms ease-out, cy 140ms ease-out" }} />
      <circle cx={cx + px + 1.8} cy={78 + py - 2} r={1.7} fill={WHITE} />
      <g clipPath={`url(#${uid}-e${cx})`}>
        <rect x={cx - 14} y={64} width={28} height={lid * 25 + 1.5} fill={`url(#${uid}-body)`} transform={`rotate(${slant} ${cx} 78)`} />
        <line x1={cx - 13} x2={cx + 13} y1={65.2 + lid * 25} y2={65.2 + lid * 25} stroke={INK} strokeWidth={2.4} transform={`rotate(${slant} ${cx} 78)`} />
      </g>
    </g>
  );

  const mouth =
    mood === "happy" ? (
      <path d="M57 96 Q70 113 83 96 Z" fill={INK} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
    ) : mood === "curious" ? (
      <ellipse cx={72} cy={100} rx={3.6} ry={4.4} fill="none" stroke={INK} strokeWidth={2.6} />
    ) : mood === "thinking" ? (
      <path d="M62 100 H79" stroke={INK} strokeWidth={2.8} strokeLinecap="round" />
    ) : mood === "uneasy" ? (
      <path d="M60 102 q5 -5 10 0 t10 0" fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round" />
    ) : (
      <path d="M61 99 Q70 104 82 97" fill="none" stroke={INK} strokeWidth={2.8} strokeLinecap="round" />
    );

  return (
    <svg
      ref={ref}
      viewBox="0 0 140 150"
      width={size}
      height={(size * 150) / 140}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={className}
      style={{ overflow: "visible" }}
    >
      <defs>
        <linearGradient id={`${uid}-body`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#b9ead2" />
          <stop offset="1" stopColor="#7fcaa8" />
        </linearGradient>
      </defs>

      <ellipse cx={70} cy={141} rx={36} ry={6} fill="#000" opacity={0.16} />

      <g className="pip-bob">
        {/* feet */}
        <rect x={44} y={124} width={19} height={14} rx={7} fill="#6fbd9b" stroke={OUTLINE} strokeWidth={2} />
        <rect x={77} y={124} width={19} height={14} rx={7} fill="#6fbd9b" stroke={OUTLINE} strokeWidth={2} />

        {/* arms */}
        <ellipse cx={17} cy={92} rx={9} ry={13} fill="#8fd6b6" stroke={OUTLINE} strokeWidth={2} transform="rotate(14 17 92)" />
        <g className={wave ? "pip-wave" : undefined} style={{ transformOrigin: "123px 84px", transformBox: "view-box" }}>
          <ellipse cx={123} cy={wave ? 84 : 92} rx={9} ry={13} fill="#8fd6b6" stroke={OUTLINE} strokeWidth={2} transform={wave ? undefined : "rotate(-14 123 92)"} />
        </g>

        {/* body */}
        <rect x={22} y={36} width={96} height={94} rx={34} fill={`url(#${uid}-body)`} stroke={OUTLINE} strokeWidth={2.4} />
        <path d="M36 62 Q38 48 52 44" fill="none" stroke="#fff" strokeWidth={5} strokeLinecap="round" opacity={0.45} />

        {/* the drop: one small pool on its head */}
        <path d="M70 37 C70 31 72 27 75 23" fill="none" stroke={OUTLINE} strokeWidth={2.4} strokeLinecap="round" />
        <path d="M76 6 C80 12 85 16 85 21.5 a9 9 0 1 1 -18 0 C67 16 72 12 76 6 Z" fill={SAND} stroke={OUTLINE} strokeWidth={2.2} strokeLinejoin="round" />
        <path d="M72 21 q0 4 3 5" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" opacity={0.7} />

        {/* face */}
        <circle cx={41} cy={95} r={6.5} fill={ROSE} opacity={0.38} />
        <circle cx={99} cy={95} r={6.5} fill={ROSE} opacity={0.38} />

        {mood === "happy" ? (
          <g fill="none" stroke={INK} strokeWidth={3.6} strokeLinecap="round">
            <path d="M40 80 q11 -13 22 0" />
            <path d="M78 80 q11 -13 22 0" />
          </g>
        ) : (
          <g className="pip-blink">
            {eye(51, mood === "uneasy" ? -9 : 0)}
            {eye(89, mood === "uneasy" ? 9 : 0)}
          </g>
        )}
        {mood === "uneasy" && (
          <g stroke={INK} strokeWidth={2.6} strokeLinecap="round" fill="none">
            <path d="M40 60 l20 -5" />
            <path d="M100 60 l-20 -5" />
          </g>
        )}
        {mood === "curious" && (
          <g stroke={INK} strokeWidth={2.6} strokeLinecap="round" fill="none">
            <path d="M40 60 q10 -6 20 -1" />
            <path d="M80 57 q10 -5 20 1" transform="translate(0 -3)" />
          </g>
        )}
        {mouth}
      </g>

      {mood === "thinking" && (
        <g fill={SAND} stroke={OUTLINE} strokeWidth={1.6}>
          <circle className="pip-dot" cx={112} cy={34} r={3.4} style={{ animationDelay: "0ms" }} />
          <circle className="pip-dot" cx={123} cy={25} r={4.4} style={{ animationDelay: "180ms" }} />
          <circle className="pip-dot" cx={136} cy={14} r={5.6} style={{ animationDelay: "360ms" }} />
        </g>
      )}
      {mood === "uneasy" && <path d="M112 44 q-6 9 0 13 q6 -4 0 -13 Z" fill={ROSE} stroke={OUTLINE} strokeWidth={1.6} strokeLinejoin="round" />}
      {mood === "happy" && (
        <g fill={SAND} stroke={OUTLINE} strokeWidth={1.4} strokeLinejoin="round">
          <path className="pip-twinkle" d="M118 30 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 l7 -3 Z" />
          <path className="pip-twinkle" d="M20 44 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2 Z" style={{ animationDelay: "500ms" }} />
        </g>
      )}
    </svg>
  );
}
