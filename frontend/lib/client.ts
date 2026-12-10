"use client";

import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  type PublicClient,
  type WalletClient,
} from "viem";
import { aevumTestnet, AVIV_ADDRESS, TUSD8_ADDRESS } from "./chain";
import { AVIV_ABI, ERC20_ABI } from "./abi";
import { generateMockAccreditationProof } from "./proof";

/**
 * Contract-interaction layer. `withClients()` wires a viem public client
 * (reads, via the Aevum RPC) and a wallet client (writes, via the injected
 * provider) into a bundle of strongly-typed helpers covering the entire
 * Aviv flow: prove -> grant session -> (agent pays) -> revoke.
 */

export type SessionView = {
  exists: boolean;
  revoked: boolean;
  active: boolean;
  owner: `0x${string}`;
  agent: `0x${string}`;
  maxAmount: bigint;
  spent: bigint;
  remaining: bigint;
  expiry: bigint;
};

export type Eip1193Provider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
};

/**
 * The surface the UI uses. Declared explicitly (not via ReturnType) so the
 * type is stable and non-circular.
 */
export type AvivClient = {
  public: PublicClient;
  wallet: WalletClient | null;
  getAccreditation: (user: `0x${string}`) => Promise<{ valid: boolean; proofId: bigint; provenAt: bigint }>;
  getSession: (id: bigint) => Promise<SessionView>;
  proveAccreditation: (user: `0x${string}`) => Promise<{ hash: `0x${string}` }>;
  approveTusd8: () => Promise<{ hash: `0x${string}` }>;
  getAllowance: (user: `0x${string}`) => Promise<bigint>;
  getBalance: (user: `0x${string}`) => Promise<bigint>;
  getFund: () => Promise<`0x${string}`>;
  createSession: (agent: `0x${string}`, maxAmount: bigint, durationSeconds: bigint) => Promise<{ hash: `0x${string}` }>;
  revokeSession: (sessionId: bigint) => Promise<{ hash: `0x${string}` }>;
  pay: (sessionId: bigint, amount: bigint) => Promise<{ hash: `0x${string}` }>;
  wait: (hash: `0x${string}`) => Promise<unknown>;
};

export function withClients(provider: Eip1193Provider): AvivClient {
  const publicClient = createPublicClient({ chain: aevumTestnet, transport: http(aevumTestnet.rpcUrls.default.http[0]) });
  const walletClient = createWalletClient({ chain: aevumTestnet, transport: custom(provider) });
  return buildAviv(publicClient, walletClient);
}
export function buildAviv(
  publicClient: PublicClient,
  walletClient: WalletClient | null,
): AvivClient {
  async function account(): Promise<`0x${string}`> {
    if (!walletClient) throw new Error("Wallet not connected");
    const [addr] = await walletClient.getAddresses();
    return addr;
  }

  return {
    public: publicClient,
    wallet: walletClient,

    /** Read: accreditation state of a user. */
    getAccreditation: (user: `0x${string}`) =>
      publicClient.readContract({
        address: AVIV_ADDRESS,
        abi: AVIV_ABI,
        functionName: "accreditationOf",
        args: [user],
      }) as unknown as Promise<{ valid: boolean; proofId: bigint; provenAt: bigint }>,

    /** Read: full session state. */
    getSession: (id: bigint) =>
      publicClient.readContract({
        address: AVIV_ADDRESS,
        abi: AVIV_ABI,
        functionName: "sessionOf",
        args: [id],
      }) as unknown as Promise<SessionView>,

    /** Write: prove accreditation with a freshly generated mock proof. */
    proveAccreditation: async (user: `0x${string}`) => {
      const proof = generateMockAccreditationProof(user);
      const hash = await walletClient!.writeContract({
        address: AVIV_ADDRESS,
        abi: AVIV_ABI,
        functionName: "proveAccreditation",
        account: await account(),
        chain: aevumTestnet,
        args: [proof.a, proof.b, proof.c, proof.pubSignals],
      });
      return { hash };
    },

    /** Write: approve tUSD8 for Aviv to pull (max allowance). */
    approveTusd8: async () => {
      const hash = await walletClient!.writeContract({
        address: TUSD8_ADDRESS,
        abi: ERC20_ABI,
        functionName: "approve",
        account: await account(),
        chain: aevumTestnet,
        args: [AVIV_ADDRESS, 2n ** 256n - 2n],
      });
      return { hash };
    },

    /** Read: current tUSD8 allowance user -> Aviv. */
    getAllowance: (user: `0x${string}`) =>
      publicClient.readContract({
        address: TUSD8_ADDRESS,
        abi: ERC20_ABI,
        functionName: "allowance",
        args: [user, AVIV_ADDRESS],
      }) as unknown as Promise<bigint>,

    /** Read: tUSD8 balance of an address. */
    getBalance: (user: `0x${string}`) =>
      publicClient.readContract({
        address: TUSD8_ADDRESS,
        abi: ERC20_ABI,
        functionName: "balanceOf",
        args: [user],
      }) as unknown as Promise<bigint>,

    /** Read: Aviv's configured fund treasury. */
    getFund: () =>
      publicClient.readContract({
        address: AVIV_ADDRESS,
        abi: AVIV_ABI,
        functionName: "fund",
      }) as unknown as Promise<`0x${string}`>,

    /** Write: grant a session to an agent. */
    createSession: async (
      agent: `0x${string}`,
      maxAmount: bigint,
      durationSeconds: bigint,
    ) => {
      const hash = await walletClient!.writeContract({
        address: AVIV_ADDRESS,
        abi: AVIV_ABI,
        functionName: "createSession",
        account: await account(),
        chain: aevumTestnet,
        args: [agent, maxAmount, durationSeconds],
      });
      return { hash };
    },

    /** Write: instantly revoke a session. */
    revokeSession: async (sessionId: bigint) => {
      const hash = await walletClient!.writeContract({
        address: AVIV_ADDRESS,
        abi: AVIV_ABI,
        functionName: "revokeSession",
        account: await account(),
        chain: aevumTestnet,
        args: [sessionId],
      });
      return { hash };
    },

    /**
     * Write: the agent's pay() call. In the demo UI this is sent through the
     * demo agent hot-wallet (simulated agent); on-chain enforcement is
     * identical whichever key signs — only the session's designated agent
     * succeeds. The real agent flow lives in agent/pay.ts.
     */
    pay: async (sessionId: bigint, amount: bigint) => {
      const hash = await walletClient!.writeContract({
        address: AVIV_ADDRESS,
        abi: AVIV_ABI,
        functionName: "pay",
        account: await account(),
        chain: aevumTestnet,
        args: [sessionId, amount],
      });
      return { hash };
    },

    /** Wait for a receipt (Aevum has no websockets: poll over HTTPS). */
    wait: (hash: `0x${string}`) =>
      publicClient.waitForTransactionReceipt({
        hash,
        timeout: 90_000,
        confirmations: 1,
      }),
  };
}