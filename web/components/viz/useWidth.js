"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useWidth(initial = 640) {
  const box = useRef(null);
  const [node, setNode] = useState(null);
  const [width, setWidth] = useState(initial);
  const attach = useCallback((el) => {
    box.current = el;
    setNode(el);
  }, []);
  useEffect(() => {
    if (!node) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  return [attach, width, box];
}
