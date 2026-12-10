/**
 * Aviv agent — "move the user's tUSD8 into the private-credit fund."
 *
 * The agent holds ONLY its own key (AGENT_PRIVATE_KEY). It can never touch
 * the user's wallet: on-chain, pay() checks that this key's address is the
 * session's designated agent, that the session is alive and under its cap,
 * and that the user is still accredited. Anything else reverts.
 *
 * Usage:
 *   AGENT_PRIVATE_KEY=0x... \
 *   AVIV_ADDRESS=0x... \
 *   SESSION_ID=1 AMOUNT=50000000 \
 *   npx tsx agent/pay.ts
 *
 * Optional: RPC_URL (defaults to Aevum testnet), MAX_GAS_GWEI.
 * Aevum quirks honored: legacy (type-0) transactions, HTTPS polling only.
 */

import { createWalletClient, createPublicClient, http, formatUnits, parseUnits } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { aevumTestnet } from "../frontend/lib/chain";
import { AVIV_ABI } from "../frontend/lib/abi";

const TUSD8_ADDRESS = "0x456569838f1d43009A91ebA4263147Afd7233483" as const;
const EXPLORER = "https://explorer-test.qday.info";

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`Missing ${name}. Set it and try again.`);
    process.exit(1);
  }
  return v;
}

async function main() {
  const pk = requireEnv("AGENT_PRIVATE_KEY");
  const aviv = requireEnv("AVIV_ADDRESS") as `0x${string}`;
  const sessionId = BigInt(requireEnv("SESSION_ID"));
  const amount = parseUnits(requireEnv("AMOUNT"), 6); // tUSD8, 6 decimals

  const rpc = process.env.RPC_URL ?? aevumTestnet.rpcUrls.default.http[0];
  const agentKey = privateKeyToAccount(pk as `0x${string}`);

  console.log(`aviv agent · ${agentKey.address}`);
  console.log(`chain    · ${aevumTestnet.name} (${aevumTestnet.id})`);
  console.log(`session  · #${sessionId}`);
  console.log(`amount   · ${formatUnits(amount, 6)} tUSD8`);

  const publicClient = createPublicClient({
    chain: aevumTestnet,
    transport: http(rpc),
  });
  const walletClient = createWalletClient({
    chain: aevumTestnet,
    account: agentKey,
    transport: http(rpc),
  });

  // ---- pre-flight: read the session so the agent "thinks" before acting ----
  const session = (await publicClient.readContract({
    address: aviv,
    abi: AVIV_ABI,
    functionName: "sessionOf",
    args: [sessionId],
  })) as [boolean, boolean, boolean, `0x${string}`, `0x${string}`, bigint, bigint, bigint, bigint];

  const [exists, revoked, active, owner, agent, maxAmount, spent, remaining, expiry] = session;

  if (!exists) throw new Error("session not found");
  if (agent.toLowerCase() !== agentKey.address.toLowerCase())
    throw new Error("I am not the designated agent for this session");
  if (revoked) throw new Error("session revoked by the user — refusing to pay");
  if (!active) throw new Error("session expired — refusing to pay");
  if (amount > remaining) throw new Error(`amount ${formatUnits(amount, 6)} exceeds remaining ${formatUnits(remaining, 6)}`);

  const accredited = (await publicClient.readContract({
    address: aviv,
    abi: AVIV_ABI,
    functionName: "accreditationOf",
    args: [owner],
  })) as [boolean, bigint, bigint];
  if (!accredited[0]) throw new Error("user accreditation proof missing — refusing to pay");

  console.log("agent reasoning:");
  console.log(`  ✓ I am the designated agent`);
  console.log(`  ✓ session active: cap ${formatUnits(maxAmount, 6)}, spent ${formatUnits(spent, 6)}, remaining ${formatUnits(remaining, 6)}`);
  console.log(`  ✓ user accredited (proof #${accredited[1]})`);
  console.log(`  → paying ${formatUnits(amount, 6)} tUSD8 from ${owner} to the fund`);

  // ---- the real call -------------------------------------------------
  const hash = await walletClient.writeContract({
    address: aviv,
    abi: AVIV_ABI,
    functionName: "pay",
    account: agentKey,
    chain: aevumTestnet,
    args: [sessionId, amount],
  });

  console.log(`tx sent: ${hash}`);
  const receipt = await publicClient.waitForTransactionReceipt({ hash, confirmations: 1 });
  if (receipt.status !== "success") throw new Error("pay() reverted on-chain");
  console.log(`✓ paid · ${EXPLORER}/tx/${hash}`);

  // Double-check where the tokens went: user -> fund, never the agent.
  const [fundBal, agentBal] = (await Promise.all([
    publicClient.readContract({
      address: TUSD8_ADDRESS,
      abi: [{ name: "balanceOf", type: "function", stateMutability: "view", inputs: [{ name: "", type: "address" }], outputs: [{ name: "", type: "uint256" }] }],
      functionName: "balanceOf",
      args: [await readFund(publicClient, aviv)],
    }),
    publicClient.readContract({
      address: TUSD8_ADDRESS,
      abi: [{ name: "balanceOf", type: "function", stateMutability: "view", inputs: [{ name: "", type: "address" }], outputs: [{ name: "", type: "uint256" }] }],
      functionName: "balanceOf",
      args: [agentKey.address],
    }),
  ])) as [bigint, bigint];
  console.log(`fund tUSD8 balance: ${formatUnits(fundBal, 6)}`);
  console.log(`agent tUSD8 balance: ${formatUnits(agentBal, 6)} (agents are never paid)`);
}

async function readFund(publicClient: any, aviv: `0x${string}`): Promise<`0x${string}`> {
  return publicClient.readContract({
    address: aviv,
    abi: AVIV_ABI,
    functionName: "fund",
  });
}

main().catch((e) => {
  console.error("agent failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
