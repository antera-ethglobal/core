"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { nowSec } from "../../lib/clock";
import { fetchState, type State } from "../../lib/live";
import { useWallet } from "./wallet";

type Live = { state: State | null; error: string; now: number; refresh: () => Promise<void> };

const Context = createContext<Live | null>(null);

export function LiveProvider({ children }: { children: ReactNode }) {
  const { account } = useWallet();
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(0);

  const refresh = useCallback(async () => {
    try {
      setState(await fetchState(account || undefined));
      setError("");
    } catch (e) {
      const known = e as { shortMessage?: string; message?: string };
      setError(known.shortMessage ?? known.message ?? "Hedera Testnet is unreachable");
    }
  }, [account]);

  useEffect(() => {
    void refresh();
    const id = setInterval(refresh, 8000);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    setNow(nowSec());
    const id = setInterval(() => setNow(nowSec()), 1000);
    return () => clearInterval(id);
  }, []);

  return <Context.Provider value={{ state, error, now, refresh }}>{children}</Context.Provider>;
}

export const useLive = () => useContext(Context)!;

export function Waiting({ error }: { error: string }) {
  return <p className="px-6 type-body-sm text-fg-muted">{error || "Reading the contract on Hedera Testnet…"}</p>;
}
