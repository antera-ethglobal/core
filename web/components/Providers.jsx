"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { LIVE_COORDINATES, fetchLiveChainSnapshot } from "../lib/hederaDirect";
import { stringToHex } from "viem";
import { fetchVaultExtras, hbarToWeiHex, waitForReceipt } from "../lib/chain";

const LiveContext = createContext(null);
const WalletContext = createContext(null);
const ThemeContext = createContext(null);

const HEDERA_TESTNET = {
  chainId: "0x128",
  chainName: "Hedera Testnet",
  nativeCurrency: { name: "HBAR", symbol: "HBAR", decimals: 18 },
  rpcUrls: [LIVE_COORDINATES.rpcUrl],
  blockExplorerUrls: [LIVE_COORDINATES.explorerBaseUrl],
};

function LiveProvider({ children }) {
  const [snap, setSnap] = useState(null);
  const [extras, setExtras] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  const refresh = useCallback(async () => {
    try {
      const [s, e] = await Promise.all([fetchLiveChainSnapshot(), fetchVaultExtras()]);
      setSnap(s);
      setExtras(e);
      setError("");
    } catch (err) {
      setError(err.message || "Hedera Testnet is unreachable");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const ms = snap?.activeRoundId ? 5000 : 20000;
    const id = setInterval(refresh, ms);
    return () => clearInterval(id);
  }, [snap?.activeRoundId, refresh]);

  useEffect(() => {
    const id = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <LiveContext.Provider value={{ snap, extras, error, loading, refresh, nowSec }}>
      {children}
    </LiveContext.Provider>
  );
}

function WalletProvider({ children }) {
  const [account, setAccount] = useState("");
  const [chainOk, setChainOk] = useState(false);
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    const eth = typeof window !== "undefined" ? window.ethereum : null;
    if (!eth) return undefined;
    setAvailable(true);
    eth.request({ method: "eth_accounts" }).then((a) => setAccount((a[0] || "").toLowerCase()));
    eth.request({ method: "eth_chainId" }).then((c) => setChainOk(c === HEDERA_TESTNET.chainId));
    const onAccounts = (a) => setAccount((a[0] || "").toLowerCase());
    const onChain = (c) => setChainOk(c === HEDERA_TESTNET.chainId);
    eth.on?.("accountsChanged", onAccounts);
    eth.on?.("chainChanged", onChain);
    return () => {
      eth.removeListener?.("accountsChanged", onAccounts);
      eth.removeListener?.("chainChanged", onChain);
    };
  }, []);

  const ensureChain = useCallback(async () => {
    const eth = window.ethereum;
    try {
      await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: HEDERA_TESTNET.chainId }] });
    } catch (err) {
      if (err?.code !== 4902) throw err;
      await eth.request({ method: "wallet_addEthereumChain", params: [HEDERA_TESTNET] });
    }
    setChainOk(true);
  }, []);

  const connect = useCallback(async () => {
    const eth = window.ethereum;
    if (!eth) throw new Error("No browser wallet found. Install MetaMask or a similar wallet.");
    const accounts = await eth.request({ method: "eth_requestAccounts" });
    setAccount((accounts[0] || "").toLowerCase());
    await ensureChain();
  }, [ensureChain]);

  const send = useCallback(
    async ({ data, valueHbar = 0, to = LIVE_COORDINATES.vaultAddress }) => {
      if (!account) await connect();
      if (!chainOk) await ensureChain();
      const tx = { from: account || (await window.ethereum.request({ method: "eth_accounts" }))[0], to, data };
      if (Number(valueHbar) > 0) tx.value = hbarToWeiHex(valueHbar);
      const hash = await window.ethereum.request({ method: "eth_sendTransaction", params: [tx] });
      const { ok } = await waitForReceipt(hash);
      if (!ok) throw new Error(`Transaction reverted (${hash.slice(0, 10)}…)`);
      return hash;
    },
    [account, chainOk, connect, ensureChain],
  );

  const sign = useCallback(
    async (message) => {
      if (!account) await connect();
      const from = account || (await window.ethereum.request({ method: "eth_accounts" }))[0];
      return window.ethereum.request({ method: "personal_sign", params: [stringToHex(message), from] });
    },
    [account, connect],
  );

  return (
    <WalletContext.Provider value={{ account, chainOk, available, connect, send, sign }}>
      {children}
    </WalletContext.Provider>
  );
}

function ThemeProvider({ children }) {
  const [theme, setTheme] = useState("light");
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);
  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function Providers({ children }) {
  return (
    <ThemeProvider>
      <LiveProvider>
        <WalletProvider>{children}</WalletProvider>
      </LiveProvider>
    </ThemeProvider>
  );
}

export const useLive = () => useContext(LiveContext);
export const useWallet = () => useContext(WalletContext);
export const useTheme = () => useContext(ThemeContext);
