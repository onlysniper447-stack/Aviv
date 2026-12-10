# Aviv — Live Deployment Runbook (Aevum Testnet)

This is the exact sequence to take Aviv from "verified locally" to "live on
chain 44005". Everything except **Step 1** (a human-only CAPTCHA step) can be
run from the terminal, and every command here has been dry-checked.

## Wallets used in this demo (throwaway, testnet-only)

| Role | Address | Purpose |
|---|---|---|
| Deployer | `0x5eB0B204ef35CFC889500251146C0aF3d12566B4` | deploys contracts, also set as `FUND_ADDRESS` |
| Agent | `0x2507a75164B38B0FB82b53256Bfd6Da43dd96cFe` | the AI agent's own key (never sees the user's key) |
| User | *your MetaMask* | proves accreditation, grants the session, holds tUSD8 |

> The Deployer/Agent keypairs are testnet throwaways generated with
> `cast wallet new` (addresses only are shown above). Private keys live in
> your local shell/secret manager, never in this repo. Rotate after the
> hackathon; never fund these wallets with real value.

## Step 0 — verify local state (already done, re-runnable)

```bash
export PATH=/tmp/foundry-bin:$PATH
cd foundry
forge test                 # 31 unit + 4 fuzz, all pass
```

## Step 1 — fund the deployer (HUMAN, ~1 min)

The faucet at <https://faucet.qday.info/en> is protected by Cloudflare
Turnstile + email verification. This is the one step a script cannot (and
should not) do for you:

1. Open <https://faucet.qday.info/en>
2. Paste the **Deployer** address: `0x5eB0B204ef35CFC889500251146C0aF3d12566B4`
3. Complete the CAPTCHA + email; claim. (It sends tUSD8; if the UI asks
   whether you also want tQDAY for gas, take it — the deployer needs gas.)
4. Repeat for the **Agent** address: `0x2507a75164B38B0FB82b53256Bfd6Da43dd96cFe`

Note: if your *user* wallet is the one that needs tUSD8 (for the demo, the
user holds the tUSD8 that flows to the fund), claim there too.

## Step 2 — deploy (scripted, after funding)

```bash
export PATH=/tmp/foundry-bin:$PATH FOUNDRY_DISABLE_NIGHTLY_WARNING=1
cd foundry
export DEPLOYER_PK=<deployer private key>          # testnet throwaway only
export FUND_ADDRESS=0x5eB0B204ef35CFC889500251146C0aF3d12566B4
forge script script/Deploy.s.sol --broadcast --rpc-url aevum --private-key $DEPLOYER_PK
```

The console prints `Verifier:`, `Fund:`, `Aviv:` addresses. Record the **Aviv**
address.

## Step 3 — frontend wiring

```bash
cd ../frontend
pnpm install
cp .env.example .env.local
# .env.local:
#   NEXT_PUBLIC_AVIV_ADDRESS=<Aviv address from Step 2>
#   NEXT_PUBLIC_DEMO_AGENT_ADDRESS=0x2507a75164B38B0FB82b53256Bfd6Da43dd96cFe
pnpm dev        # or: vercel deploy
```

## Step 4 — end-to-end demo run (record this for submission)

With your user wallet in MetaMask (holding tUSD8 from the faucet):

1. Homepage → **Enter** → connect → switch to Aevum
2. **Prove accreditation** (1 tx) → **Approve tUSD8** → **Grant session**
   (cap e.g. $250 / 24h, agent = the Agent address above)
3. In the UI's step-3 panel, **Ask agent to pay** (simulated agent with real
   on-chain `pay()`); or run the real agent:

```bash
cd ..
export AGENT_PRIVATE_KEY=<agent private key>      # testnet throwaway only
export AVIV_ADDRESS=<Aviv address from Step 2>
export SESSION_ID=1
export AMOUNT=50
npx tsx agent/pay.ts
```

4. **Revoke** the session in the UI, then try paying again → frozen.
5. Screenshots/record each receipt's explorer link.

## Step 5 — verify on explorer (optional, nice for judges)

Flatten + verify the Aviv source on <https://explorer-test.qday.info>:

```bash
cd foundry
forge verify-contract --chain-id 44005 --verifier-url "https://explorer-test.qday.info/api" \
  --verifier blockscout --constructor-args "$(cast abi-encode 'constructor(address,address,address)' 0x456569838f1d43009A91ebA4263147Afd7233483 $FUND_ADDRESS <verifier-address>)" \
  <aviv-address> src/Aviv.sol:Aviv --etherscan-api-key "" --watch
```

## Post-hackathon hygiene

- Rotate both throwaway keys.
- Replace the mock verifier with a real circuit (README → "Swapping in a real
  ZK circuit").
- If you ever take this beyond a demo, the deployer key must not be the fund.
