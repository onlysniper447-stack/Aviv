# ❋ Aviv 

**Let an AI agent move your tUSD8 into a private-credit fund — without your keys, without your documents.**

Built for the QDay Aevum Builder Challenge #1. One coherent end-to-end flow on
QDay Aevum Testnet (chain ID 44005), token tUSD8 (6 decimals).

```
user ─(1) ZK proof: "I am accredited"→ Aviv.sol ←(2) session: agent, cap, expiry─ user
agent ─(3) pay()→ Aviv.sol ─transferFrom(user, fund)→ fund        user ─(4) revoke()→ Aviv.sol
```

| Piece | Location | Status |
|---|---|---|
| Core contract | `foundry/src/Aviv.sol` | compiled for EVM-Shanghai (Aevum) |
| Verifier stub | `foundry/src/MockAccreditationVerifier.sol` | documented mock, swap-in path below |
| Tests | `foundry/test/` | 31 unit tests + 4 fuzz suites — all passing |
| Frontend | `frontend/` | Next.js 14 App Router + viem, no wallet-SDK bloat |
| Agent | `agent/pay.ts` | pre-flight reasoning + real `pay()` call |

---

## Why this exists

Private-credit funds can only accept accredited investors, and verifying
accreditation normally means uploading tax returns or bank statements to
somebody's database. Aviv replaces that with a zero-knowledge proof: the chain
learns *that* you qualify — never *why*. And letting an "AI agent" invest for
you normally means handing over your private key or a custodial API key. Aviv
replaces that with an on-chain session: capped, time-bound, instantly
revocable, and only ever able to send money to one fixed fund address.

## The flow (what the user sees)

1. **Prove** — one click, one transaction. The browser generates a
   zero-knowledge proof of accreditation; nothing is uploaded or stored.
2. **Grant a session** — pick the agent, a spending cap, an expiry. The agent
   gets a session, not your keys.
3. **The agent pays** — when the agent decides to move money, the contract
   re-checks *both* gates on-chain before a single tUSD8 moves. The receipt
   lands in the activity feed.
4. **Revoke anytime** — one click, effective immediately. The agent's next
   payment attempt simply reverts.

## Architecture

```
aviv/
├── foundry/                 # Solidity (Foundry)
│   ├── src/Aviv.sol         # core contract: proofs, sessions, pay(), revoke
│   ├── src/MockAccreditationVerifier.sol
│   ├── test/Aviv.t.sol      # unit tests (31)
│   ├── test/Aviv.invariants.t.sol  # fuzz/invariant tests (4)
│   ├── test/mocks/MockERC20.sol
│   ├── script/Deploy.s.sol  # deploy Aviv (+ mock verifier) to Aevum
│   └── foundry.toml         # solc 0.8.26, evm_version = shanghai
├── frontend/                # Next.js 14 (App Router) + TypeScript + viem
│   ├── app/page.tsx         # homepage: hero, Enter, how-it-works
│   ├── app/app/page.tsx     # the dashboard: prove → grant → pay → revoke → receipts
│   ├── lib/chain.ts         # Aevum chain def (from the official starter kit)
│   ├── lib/abi.ts           # Aviv ABI (kept in sync with Aviv.sol)
│   ├── lib/proof.ts         # browser-side mock proof generator
│   ├── lib/wallet.ts        # minimal EIP-1193 injected-wallet hook
│   ├── lib/client.ts        # typed contract helpers (viem)
│   └── lib/format.ts        # plain-language error translation, formatting
└── agent/pay.ts             # the agent script: pre-flight checks + pay()
```

### Contract design notes

- **Two gates, one transfer path.** `pay()` is the only function that can move
  tUSD8, and it requires (a) the session-owner's accreditation proof and
  (b) an active, in-budget session whose designated agent is the caller.
- **The agent is an address, not a key-holder of yours.** It signs with its own
  key. It cannot redirect funds (`fund` is `immutable`), cannot exceed the cap,
  cannot extend the expiry, and cannot revoke-proof its way into anything.
- **Proof binding happens in Aviv.sol itself** (`pubSignals[1] == msg.sender`),
  so the binding guarantee survives the swap from mock verifier to a real
  circuit. Nullifiers are single-use (`proofIdUsed`).
- **Checks-effects-interactions:** `spent` is incremented before the external
  `transferFrom`, so a hostile token or re-entrant fund cannot overspend.
- **Every state change emits an event** (`AccreditationProven`,
  `SessionCreated`, `SessionRevoked`, `Paid`, `FundWithdrawn`).
- **EVM-Shanghai:** no `PUSH0`/`MCOPY`/`TSTORE` codegen (plain 0.8.26 +
  `evm_version = shanghai` in `foundry.toml`). Aevum has no WebSocket RPC —
  the frontend polls over HTTPS; the agent script sends legacy-style calls.

### Security assumptions & honest limitations

- **The verifier is a documented mock.** `MockAccreditationVerifier` checks
  proof *shape*, not the pairing equation. Everything else (binding, replay
  protection, gating, caps, revocation) is real. Deploying the mock to mainnet
  would mean "accreditation" is unauthenticated — do not.
- **The frontend's proof generator is a browser stub** mirroring the mock.
  Production path below.
- **Session granularity is per-transaction**: the cap bounds the *sum* of
  payments, not per-payment pacing. A rate limit (min block gap, TWAP) would be
  a natural extension.
- **No frontend fee sponsorship**: the user pays gas; the agent pays its own
  gas. An ERC-4337 passkey-style account would be a nice upgrade.
- **Trust model:** the user trusts the *contract*, not the agent. The contract
  guarantees the agent can only move money to the fund within the cap before
  expiry — worst case is bounded, transparent, and revocable in one tx.
- **Upgrade path:** if a real circuit ever changes public-signal semantics,
  deploy a new verifier + new Aviv; immutability keeps old state safe (sessions
  cannot be drained by a new deployment, since allowances must be re-granted).

### Swapping in a real ZK circuit (Circom or Noir)

The contract only depends on `verifyProof(a, b, c, pubSignals) returns (bool)`,
the snarkjs `Groth16Verifier` shape. Migration is intentionally boring:

1. **Circom**: write a circuit with public signals `[nullifier, userAddress]`
   and private income/asset inputs; `snarkjs groth16 setup/prove`; deploy the
   generated `Groth16Verifier.sol`.
2. **Noir**: same public signals; `bb prove`; deploy the barretenberg verifier
   (use a thin adapter exposing `verifyProof(a,b,c,pubSignals)` if needed).
3. Deploy the real verifier, then set `VERIFIER_ADDRESS` in `.env` — the
   `Deploy.s.sol` script will use it instead of deploying the mock.
4. Replace `frontend/lib/proof.ts` with snarkjs in-browser proving (wasm +
   zkey) or a Noir bbjs bundle. Nothing in `Aviv.sol`, the ABI, or the UI flow
   changes.

## Setup

### Prerequisites

- Node 18+ and pnpm (frontend + agent)
- Foundry (`curl -L https://foundry.paradigm.xyz | bash && foundryup`)
- A wallet with tQDAY for gas — top up at the [Aevum faucet](https://faucet.qday.info/en)

### 1. Contracts

```bash
cd foundry
forge install foundry-rs/forge-std --no-commit   # if not vendored
forge build
forge test                                       # 35 tests, all green
```

Deploy to Aevum testnet:

```bash
export DEPLOYER_PK=0x...          # your deployer key
export FUND_ADDRESS=0x...         # where paid tUSD8 lands (can be your multisig)
forge script script/Deploy.s.sol --broadcast --rpc-url aevum --private-key $DEPLOYER_PK
# Console prints: Verifier, Fund, Aviv addresses.
```

### 2. Frontend

```bash
cd ../frontend
pnpm install
cp .env.example .env.local
# set NEXT_PUBLIC_AVIV_ADDRESS=<deployed Aviv address>
pnpm dev          # http://localhost:3000
```

### 3. Agent

The agent runs with **its own** key (a fresh hot wallet, funded with a little
tQDAY for gas). Generate one: `cast wallet new`.

```bash
cd ..
export AGENT_PRIVATE_KEY=0x...
export AVIV_ADDRESS=0x...
export SESSION_ID=1
export AMOUNT=50          # tUSD8 units, human (50.0)
npx tsx agent/pay.ts
```

The script performs the same pre-flight checks the UI simulates: designated
agent? session alive and under cap? user still accredited? Then it sends the
real `pay()` and prints the receipt + a custody proof (fund balance up, agent
balance unchanged).

### 4. Demo run (judge path)

1. Open the homepage, read "How it works", click **Enter**.
2. Connect wallet, switch to Aevum.
3. **Prove accreditation** (mock proof, one tx).
4. **Approve tUSD8**, set a cap (e.g. 250) + hours, **Grant session**.
5. In step 3 panel, "Ask agent to pay" — watch the simulated agent reasoning
   and the on-chain `pay()` receipt. (Or run `agent/pay.ts` for the real agent.)
6. Try paying over the cap → clean plain-language error.
7. **Revoke** → try paying again → frozen.
8. Receipts panel has every tx hash, linked to the explorer.

## QDay / Aevum notes honored in this repo

- Chain ID 44005, RPC `https://rpc-test.qday.info`, explorer
  `https://explorer-test.qday.info`.
- EVM is **Shanghai**: `evm_version = "shanghai"` in `foundry.toml`; no
  `PUSH0`-dependent code.
- No WebSocket RPC: the frontend polls; `waitForTransactionReceipt` uses HTTPS.
- `eth_getLogs` caps at 1,000 blocks/call: the UI only queries recent logs and
  stores receipts locally.
- Legacy (type-0) transactions preferred in scripts.
- tUSD8 at `0x456569838f1d43009A91ebA4263147Afd7233483`, 6 decimals — all
  amounts in the codebase use 6-decimal base units.

## License

MIT.
