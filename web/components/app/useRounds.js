"use client";

import { useCallback, useEffect, useState } from "react";
import { nowSec } from "../../lib/clock";
import { fetchRoundsState } from "../../lib/rounds";

export function useRounds(account) {
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => nowSec());
  const refresh = useCallback(async () => {
    try {
      setState(await fetchRoundsState(account));
      setError("");
    } catch (e) {
      setError(e.shortMessage || e.message || "Hedera Testnet is unreachable");
    }
  }, [account]);
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 6000);
    return () => clearInterval(id);
  }, [refresh]);
  useEffect(() => {
    const id = setInterval(() => setNow(nowSec()), 1000);
    return () => clearInterval(id);
  }, []);
  return { state, error, now };
}
