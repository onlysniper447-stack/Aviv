"use client";

import { useCallback, useEffect, useState } from "react";
import { aevumTestnet } from "./chain";

/**
 * Minimal injected-EIP-1193 wallet hook (MetaMask, Rabby, Brave, ...).
 * No wagmi dependency needed for a hackathon demo — the full contract
 * interaction layer is `lib/client.ts`, which takes the provider directly.
 */

type Eip1193Provider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, cb: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, cb: (...args: unknown[]) => void) => void;
};

declare global {
  interface Window {
    ethereum?: Eip1193Provider & { isMetaMask?: boolean };
  }
}

export type WalletStatus =
  | { state: "disconnected" }
  | { state: "connecting" }
  | { state: "connected"; address: `0x${string}`; chainId: number };

export function useWallet() {
  const [status, setStatus] = useState<WalletStatus>({ state: "disconnected" });
  const [provider, setProvider] = useState<Eip1193Provider | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!window.ethereum) return;
    try {
      const [addr] = (await window.ethereum.request({
        method: "eth_accounts",
      })) as string[];
      if (!addr) {
        setStatus({ state: "disconnected" });
        return;
 }
      const chainHex = (await window.ethereum.request({
        method: "eth_chainId",
      })) as string;
      setStatus({
        state: "connected",
        address: addr as `0x${string}`,
        chainId: parseInt(chainHex, 16),
      });
      setProvider(window.ethereum);
    } catch {
      /* keep current state */
    }
  }, []);

  useEffect(() => {
    void refresh();
    const eth = window.ethereum;
    const onAccountsChanged = (...args: unknown[]) => {
      const accounts = args[0] as string[];
      if (!accounts || accounts.length === 0) setStatus({ state: "disconnected" });
      else void refresh();
    };
    const onChainChanged = () => void refresh();
    eth?.on?.("accountsChanged", onAccountsChanged);
    eth?.on?.("chainChanged", onChainChanged);
    return () => {
      eth?.removeListener?.("accountsChanged", onAccountsChanged);
      eth?.removeListener?.("chainChanged", onChainChanged);
    };
  }, [refresh]);

  const connect = useCallback(async () => {
    setError(null);
    if (!window.ethereum) {
      setError(
        "No wallet detected. Install MetaMask (or another browser wallet) and refresh.",
      );
      return;
    }
    try {
      setStatus({ state: "connecting" });
      await window.ethereum.request({ method: "eth_requestAccounts" });
      await refresh();
    } catch (e) {
      setStatus({ state: "disconnected" });
      const msg = (e as Error).message ?? "";
      setError(
        msg.includes("rejected")
          ? "You cancelled connecting your wallet."
          : "Couldn't connect your wallet. Try again.",
      );
    }
  }, [refresh]);

  /** Ask the wallet to switch to Aevum, adding the network if unknown. */
  const ensureAevum = useCallback(async (): Promise<boolean> => {
    if (!window.ethereum) return false;
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: "0x" + aevumTestnet.id.toString(16) }],
      });
      return true;
    } catch (e) {
      const code = (e as { code?: number }).code;
      if (code === 4902) {
        // Chain unknown to the wallet — add it.
        try {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: "0x" + aevumTestnet.id.toString(16),
                chainName: aevumTestnet.name,
                nativeCurrency: aevumTestnet.nativeCurrency,
                rpcUrls: aevumTestnet.rpcUrls.default.http,
                blockExplorerUrls: [aevumTestnet.blockExplorers?.default.url ?? ""],
              },
            ],
          });
          return true;
        } catch {
          setError("Couldn't add QDay Aevum Testnet to your wallet.");
          return false;
        }
      }
      setError("Please switch your wallet to QDay Aevum Testnet.");
      return false;
    }
  }, []);

  return { status, provider, connect, ensureAevum, error, setError, refresh };
}