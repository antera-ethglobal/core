"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";

type Ethereum = {
  request: (args: { method: string; params?: unknown[] }) => Promise<any>;
  on?: (event: string, handler: (value: any) => void) => void;
  removeListener?: (event: string, handler: (value: any) => void) => void;
};

const chain = {
  chainId: "0x128",
  chainName: "Hedera Testnet",
  nativeCurrency: { name: "HBAR", symbol: "HBAR", decimals: 18 },
  rpcUrls: ["https://testnet.hashio.io/api"],
  blockExplorerUrls: ["https://hashscan.io/testnet"],
};

const provider = () => (typeof window === "undefined" ? undefined : (window as unknown as { ethereum?: Ethereum }).ethereum);

function weibarHex(hbar: string) {
  const [whole, part = ""] = hbar.trim().split(".");
  return `0x${(BigInt(whole || "0") * 10n ** 18n + BigInt(part.padEnd(18, "0").slice(0, 18))).toString(16)}`;
}

async function ensureChain(eth: Ethereum) {
  try {
    await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: chain.chainId }] });
  } catch (error) {
    if ((error as { code?: number }).code !== 4902) throw error;
    await eth.request({ method: "wallet_addEthereumChain", params: [chain] });
  }
}

async function confirmed(eth: Ethereum, hash: string) {
  for (let i = 0; i < 60; i++) {
    const receipt = await eth.request({ method: "eth_getTransactionReceipt", params: [hash] });
    if (receipt) return receipt.status === "0x1";
    await new Promise((done) => setTimeout(done, 1500));
  }
  throw new Error("The transaction was sent but not confirmed yet.");
}

type Wallet = {
  account: string;
  available: boolean;
  connect: () => Promise<string>;
  send: (tx: { to: string; data: string; value?: string }) => Promise<string>;
  sign: (message: string) => Promise<string>;
};

const Context = createContext<Wallet | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState("");
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    const eth = provider();
    if (!eth) return;
    setAvailable(true);
    const use = (list: string[]) => setAccount((list[0] ?? "").toLowerCase());
    void eth.request({ method: "eth_accounts" }).then(use);
    eth.on?.("accountsChanged", use);
    return () => eth.removeListener?.("accountsChanged", use);
  }, []);

  const connect = useCallback(async () => {
    const eth = provider();
    if (!eth) throw new Error("No browser wallet found. Install MetaMask or a similar wallet.");
    const list: string[] = await eth.request({ method: "eth_requestAccounts" });
    const next = (list[0] ?? "").toLowerCase();
    setAccount(next);
    await ensureChain(eth);
    return next;
  }, []);

  const send = useCallback(
    async ({ to, data, value }: { to: string; data: string; value?: string }) => {
      const from = account || (await connect());
      const eth = provider()!;
      await ensureChain(eth);
      const tx = { from, to, data, ...(value && Number(value) > 0 ? { value: weibarHex(value) } : {}) };
      const hash: string = await eth.request({ method: "eth_sendTransaction", params: [tx] });
      if (!(await confirmed(eth, hash))) throw new Error(`Transaction reverted (${hash.slice(0, 10)}…)`);
      return hash;
    },
    [account, connect],
  );

  const sign = useCallback(
    async (message: string) => {
      const from = account || (await connect());
      const hex = `0x${Array.from(new TextEncoder().encode(message), (b) => b.toString(16).padStart(2, "0")).join("")}`;
      return provider()!.request({ method: "personal_sign", params: [hex, from] }) as Promise<string>;
    },
    [account, connect],
  );

  return <Context.Provider value={{ account, available, connect, send, sign }}>{children}</Context.Provider>;
}

export const useWallet = () => useContext(Context)!;
