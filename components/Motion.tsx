"use client";

import { MotionConfig } from "framer-motion";

/** Turns motion off for visitors who ask for reduced motion. */
export function Motion({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ ease: "easeOut", duration: 0.3 }}>
      {children}
    </MotionConfig>
  );
}
