"use client";

import { animate } from "motion";
import { useEffect, useRef, useState } from "react";

export function Ticker({ value, format }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const step = (v) => {
      from.current = v;
      setShown(v);
    };
    const controls = animate(from.current, value, { duration: 0.6, ease: [0.23, 1, 0.32, 1], onUpdate: step });
    return () => controls.stop();
  }, [value]);
  return <>{format(shown)}</>;
}
