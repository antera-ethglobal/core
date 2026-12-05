"use client";

import { AnimatePresence, motion } from "motion/react";

export function EventFeed({ events, clock }) {
  return (
    <ul className="feed">
      <AnimatePresence initial={false}>
        {events.map((e) => (
          <motion.li
            key={e.id}
            layout
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
            className={`feed-row ${e.kind}`}
          >
            <span className="feed-dot" />
            <span className="mono">{clock(e.t)}</span>
            <span>{e.text}</span>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
