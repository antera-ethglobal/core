"use client";

import { AnimatePresence, motion } from "motion/react";

export function pointIn(box, e) {
  const rect = box.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

export function Tip({ at, children }) {
  return (
    <AnimatePresence>
      {at ? (
        <motion.div
          className="viz-tip"
          style={{ left: at.x, top: at.y }}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
