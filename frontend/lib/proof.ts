/**
 * Mock client-side proof generator — the browser stand-in for a real ZK wallet.
 *
 * It produces the exact (a, b, c, pubSignals) shape the on-chain
 * MockAccreditationVerifier accepts:
 *   - pubSignals[0]: nullifier — a fresh per-proof ID (single-use on-chain).
 *   - pubSignals[1]: the user's address, as uint256 — proves "this is me"
 *     without revealing documents.
 *   - a[0] == c[0]: a stand-in "credential ↔ identity" binding the mock
 *     verifier checks (the real circuit enforces this cryptographically).
 *
 * PRODUCTION PATH (documented in README): replace this module with a Circom
 * (snarkjs groth16 fullProve in-browser via wasm) or Noir (bb prove) flow.
 * The on-chain verifier and Aviv.sol stay unchanged; only this generator and
 * the verifier contract change.
 *
 * This module is intentionally dependency-free and isomorphic (no node:crypto)
 * so it runs identically in the browser and in the agent demo script.
 */
export type MockProof = {
  a: [bigint, bigint];
  b: [[bigint, bigint], [bigint, bigint]];
  c: [bigint, bigint];
  pubSignals: [bigint, bigint];
  nullifier: bigint;
};

/** Tiny deterministic string hash (FNV-1a, 64-bit via BigInt). Mock-grade only. */
function fnv1a(input: string): bigint {
  let hash = 0xcbf29ce484222325n; // FNV offset basis
  const prime = 0x100000001b3n; // FNV prime
  for (let i = 0; i < input.length; i++) {
    hash ^= BigInt(input.charCodeAt(i));
    hash = (hash * prime) & 0xffffffffffffffffn;
  }
  return hash;
}

/** Fresh random nullifier: time + random, as a uint256-ish bigint. */
function freshNullifier(): bigint {
  const rand =
    typeof crypto !== "undefined" && "getRandomValues" in crypto
      ? crypto.getRandomValues(new Uint32Array(4))
      : Uint32Array.from([Math.floor(Math.random() * 2 ** 32), Date.now() >>> 0, 0, 0]);
  return (
    (BigInt(rand[0]) << 96n) |
    (BigInt(rand[1]) << 64n) |
    (BigInt(rand[2]) << 32n) |
    BigInt(rand[3] || Date.now())
  ) | 1n; // always non-zero
}

export function generateMockAccreditationProof(userAddress: `0x${string}`): MockProof {
  const nullifier = freshNullifier();

  // Deterministic "credential digest" bound to this user — a[0] must equal c[0]
  // for the mock verifier to accept. Same address always yields the same digest,
  // while the nullifier keeps every proof single-use.
  const digest = fnv1a(userAddress.toLowerCase() + "|accredited|2026") | 0x100000000n; // non-zero

  return {
    a: [digest, 42n],
    b: [
      [1n, 2n],
      [3n, 4n],
    ],
    c: [digest, 7n],
    pubSignals: [nullifier, BigInt(userAddress)],
    nullifier,
  };
}
