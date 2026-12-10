import { defineChain } from "viem";

/**
 * QDay Aevum testnet, as configured in the official aevum-starter-kit
 * (packages/aevum/src/chain.ts). Aevum quirks honored by this app:
 *  - EVM is Shanghai.
 *  - No WebSocket RPC: we poll over HTTPS.
 *  - Legacy (type-0) transactions are safest for scripts.
 */
export const aevumTestnet = defineChain({
  id: 44005,
  name: "QDay Aevum Testnet",
  nativeCurrency: { name: "Test QDAY", symbol: "tQDAY", decimals: 18 },
  rpcUrls: {
    default: { http: [process.env.NEXT_PUBLIC_AEVUM_RPC ?? "https://rpc-test.qday.info"] },
  },
  blockExplorers: {
    default: { name: "Aevum Explorer", url: "https://explorer-test.qday.info" },
  },
  testnet: true,
});

export const EXPLORER = "https://explorer-test.qday.info";
export const FAUCET = "https://faucet.qday.info/en";

/** tUSD8 on Aevum testnet (6 decimals). */
export const TUSD8_ADDRESS = "0x456569838f1d43009A91ebA4263147Afd7233483" as const;
export const TUSD8_DECIMALS = 6;

/** Aviv contract address, set after deployment (see README). */
export const AVIV_ADDRESS = (process.env.NEXT_PUBLIC_AVIV_ADDRESS ??
  "0x0000000000000000000000000000000000000000") as `0x${string}`;

export const txUrl = (hash: `0x${string}`) => `${EXPLORER}/tx/${hash}`;
export const addressUrl = (addr: `0x${string}`) => `${EXPLORER}/address/${addr}`;

/**
 * The demo agent address (a hot wallet the agent controls, NOT the user's key).
 * Defaults to the agent wallet documented in docs/DEPLOYMENT.md. The frontend
 * only ever shows it; the agent script uses its own key from env.
 */
export const DEMO_AGENT_ADDRESS = (process.env.NEXT_PUBLIC_DEMO_AGENT_ADDRESS ??
  "0x2507a75164B38B0FB82b53256Bfd6Da43dd96cFe") as `0x${string}`;
