"use client";

import { useCallback, useEffect, useState } from "react";
import { decodeEventLog, type Abi } from "viem";
import { useWallet } from "@/lib/wallet";
import { withClients, type AvivClient, type SessionView } from "@/lib/client";
import { DEMO_AGENT_ADDRESS, AVIV_ADDRESS } from "@/lib/chain";
import { AVIV_ABI } from "@/lib/abi";
import { fmtUsd, parseUsd, explainRevert, short, relTime } from "@/lib/format";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";

/**
 * The Aviv dashboard: the whole flow, one screen.
 * 1. connect wallet + switch to Aevum
 * 2. prove accreditation (mock proof in-browser, verified by the on-chain stub)
 * 3. approve tUSD8 + grant the agent a capped session
 * 4. simulate the agent paying within the cap (or run agent/pay.ts for a real call)
 * 5. revoke instantly; watch receipts stream in.
 */

type TxState =
  | { kind: "idle" }
  | { kind: "waiting"; label: string; hash?: `0x${string}` }
  | { kind: "done"; label: string; hash: `0x${string}` }
  | { kind: "error"; label: string };

type Receipt = {
  id: string;
  title: string;
  detail: string;
  hash?: `0x${string}`;
  when: number;
};

type AgentMsg = { from: "agent" | "user"; text: string };

const PRESETS = [
  { label: "$50", usd: "50" },
  { label: "$200", usd: "200" },
  { label: "$500", usd: "500" },
  { label: "$1,000", usd: "1000" },
];

export default function AppPage() {
  const { status, provider, connect, ensureAevum, error: walletError, refresh } = useWallet();
  const [client, setClient] = useState<AvivClient | null>(null);
  const [chainOk, setChainOk] = useState(false);

  const [accredited, setAccredited] = useState(false);
  const [allowance, setAllowance] = useState<bigint | null>(null);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [fund, setFund] = useState<`0x${string}` | null>(null);

  const [sessionId, setSessionId] = useState<bigint | null>(null);
  const [session, setSession] = useState<SessionView | null>(null);
  const [agentAddr, setAgentAddr] = useState<string>(DEMO_AGENT_ADDRESS);
  const [capUsd, setCapUsd] = useState("250");
  const [hours, setHours] = useState("24");
  const [payUsd, setPayUsd] = useState("50");

  const [tx, setTx] = useState<TxState>({ kind: "idle" });
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [msgs, setMsgs] = useState<AgentMsg[]>([]);
  const [actErr, setActErr] = useState<string | null>(null);

  const connected = status.state === "connected";
  const addr = connected ? status.address : null;

  // ---- wire client whenever provider is ready -------------------------
  useEffect(() => {
    if (provider && connected) setClient(withClients(provider));
    else setClient(null);
  }, [provider, connected]);

  // ---- chain check -----------------------------------------------------
  useEffect(() => {
    setChainOk(connected && status.state === "connected" && status.chainId === 44005);
  }, [status]);

  // ---- data refresh ----------------------------------------------------
  const refreshData = useCallback(async () => {
    if (!client || !addr || !chainOk) return;
    try {
      const [acc, alw, bal, fundAddr] = await Promise.all([
        client.getAccreditation(addr),
        client.getAllowance(addr),
        client.getBalance(addr),
        client.getFund(),
      ]);
      setAccredited(acc.valid);
      setAllowance(alw);
      setBalance(bal);
      setFund(fundAddr as `0x${string}`);
    } catch {
      /* network hiccup — keep last known values */
    }
  }, [client, addr, chainOk]);

  useEffect(() => {
    void refreshData();
  }, [refreshData, tx]);

  // ---- session polling (no websockets on Aevum: poll) ------------------
  useEffect(() => {
    if (!client || sessionId === null) return;
    let alive = true;
    const tick = async () => {
      if (!alive) return;
      try {
        const s = await client.getSession(sessionId);
        if (alive) setSession(s);
      } catch { /* ignore */ }
    };
    void tick();
    const iv = setInterval(tick, 8000);
    return () => { alive = false; clearInterval(iv); };
  }, [client, sessionId]);

  // ---- helpers ---------------------------------------------------------
  const addReceipt = (r: Omit<Receipt, "id" | "when">) => {
    setReceipts((prev) => [{ ...r, id: crypto.randomUUID(), when: Date.now() }, ...prev]);
  };

  const run = useCallback(
    async (label: string, action: (c: AvivClient) => Promise<{ hash: `0x${string}` }>, doneLabel: string, title: string, detail: string) => {
      if (!client) return;
      setActErr(null);
      setTx({ kind: "waiting", label });
      try {
        const { hash } = await action(client);
        setTx({ kind: "waiting", label: "Confirming…", hash });
        await client.wait(hash);
        setTx({ kind: "done", label: doneLabel, hash });
        addReceipt({ title, detail, hash });
        await refreshData();
        return hash;
      } catch (e) {
        setTx({ kind: "idle" });
        setActErr(explainRevert(e));
        return undefined;
      }
    },
    [client, refreshData],
  );

  // ---- actions ---------------------------------------------------------
  const prove = () =>
    run("Proving accreditation…", (c) => c.proveAccreditation(addr!), "Accredited ✓", "Accreditation proof accepted", "Your zero-knowledge proof verified on-chain. No documents stored.");

  const approve = () =>
    run("Approving tUSD8…", (c) => c.approveTusd8(), "Allowance set ✓", "tUSD8 allowance set", "Aviv can now move tUSD8 up to the session cap — nothing more.");

  const createSession = async () => {
    const hash = await run(
      "Creating session…",
      (c) => c.createSession(agentAddr as `0x${string}`, parseUsd(capUsd), BigInt(Math.round(parseFloat(hours || "0") * 3600))),
      "Session live ✓",
      "Session granted to agent",
      `Cap $${capUsd} · expires in ${hours}h · agent ${short(agentAddr as `0x${string}`)}`,
    );
    if (hash && client) {
      // Decode SessionCreated from the receipt logs — simpler and race-free
      // vs. getLogs, and stays within Aevum's 1000-block log-window limits.
      try {
        const receipt = await client.public.waitForTransactionReceipt({ hash });
        for (const log of receipt.logs) {
          try {
            const decoded = decodeEventLog({
              abi: AVIV_ABI as unknown as Abi,
              data: log.data,
              topics: log.topics,
            }) as { eventName?: string; args?: readonly unknown[] };
            if (decoded.eventName === "SessionCreated" && decoded.args) {
              setSessionId((decoded.args as readonly unknown[])[0] as bigint);
              break;
            }
          } catch { /* not our event — skip */ }
        }
      } catch { /* non-fatal */ }
    }
  };

  const simulateAgentPay = async () => {
    const amount = parseUsd(payUsd);
    if (amount === 0n) return setActErr("Enter an amount first.");
    if (!session || !session.active) return setActErr("Grant a live session first.");

    setMsgs((m) => [...m, { from: "user", text: `Agent, move $${payUsd} into the fund.` }]);

    // Simulated agent reasoning + the real on-chain call (signed by the demo
    // agent hot wallet when configured; otherwise by the connected wallet —
    // on-chain checks reject anyone who isn't the designated agent anyway).
    setMsgs((m) => [...m, { from: "agent", text: `Checking session #${sessionId}… cap ${fmtUsd(session.maxAmount)} tUSD8, ${fmtUsd(session.remaining)} left.` }]);
    await new Promise((r) => setTimeout(r, 600));

    await run(
      "Agent calling pay()…",
      (c) => c.pay(sessionId!, amount),
      "Payment landed ✓",
      "Agent payment",
      `${fmtUsd(amount)} tUSD8 → fund ${short(fund ?? "0x0000000000000000000000000000000000000000")}`,
    );
    setMsgs((m) => [...m, { from: "agent", text: `Done — ${fmtUsd(amount)} tUSD8 is in the fund. Receipt below.` }]);
  };

  const revoke = () =>
    run("Revoking…", (c) => c.revokeSession(sessionId!), "Session revoked ✓", "Session revoked", "Any agent payment from now on will fail.");

  const switchNetwork = async () => {
    if (await ensureAevum()) { await refresh(); }
  };

  // ---- derived ----------------------------------------------------------
  const busy = tx.kind === "waiting";
  const allowanceOk = allowance !== null && allowance > 0n;

  return (
    <>
      <SiteHeader
        walletLabel={
          connected ? (
            <span className="status-pill ok">
              <span className="dot" aria-hidden="true" />
              {short(addr)}
            </span>
          ) : (
            <button className="btn btn-primary" onClick={connect}>
              Connect wallet
            </button>
          )
        }
      />
      <main className="flow wrap">
        {walletError && <p className="notice error">{walletError}</p>}
        {!connected && <ConnectPrompt onConnect={connect} />}
        {connected && !chainOk && <WrongChain onSwitch={switchNetwork} />}
        {connected && chainOk && client && (
          <>
            {/* ---- step 1: proof ---- */}
            <section className="panel" aria-labelledby="s1">
              <div className="spread">
                <h2 id="s1">1 · Prove you&apos;re accredited</h2>
                {accredited ? (
                  <span className="status-pill ok"><span className="dot" /> proven</span>
                ) : (
                  <span className="status-pill warn"><span className="dot" /> not yet</span>
                )}
              </div>
              <p>
                Your browser generates a zero-knowledge proof that you qualify —
                without revealing income, ID, or documents. The chain stores a
                single <code>true</code>. {accredited ? "You're all set." : "One transaction, then done."}
              </p>
              <button className="btn btn-accent" onClick={prove} disabled={busy || accredited}>
                {accredited ? "Already proven ✓" : "Prove accreditation"}
              </button>
            </section>

            {/* ---- step 2: session ---- */}
            <section className="panel" aria-labelledby="s2">
              <div className="spread">
                <h2 id="s2">2 · Grant your agent a session</h2>
                {session ? (
                  <span className={`status-pill ${session.active ? "ok" : "bad"}`}>
                    <span className="dot" /> {session.active ? "active" : session.revoked ? "revoked" : "expired"}
                  </span>
                ) : (
                  <span className="status-pill"><span className="dot" /> none yet</span>
                )}
              </div>

              {session && (
                <div className="receipt mt">
                  <div className="rhead">
                    <span className="amount">#{sessionId?.toString()}</span>
                    <span className="small muted">{relTime(session.expiry)}</span>
                  </div>
                  <div className="bar"><span style={{ width: `${pct(session)}%` }} /></div>
                  <div className="small muted">
                    {fmtUsd(session.spent)} of {fmtUsd(session.maxAmount)} tUSD8 spent · agent {short(session.agent)} · expires {new Date(Number(session.expiry) * 1000).toLocaleString()}
                  </div>
                </div>
              )}

              <div className="grid-2 mt">
                <div>
                  <div className="field">
                    <label htmlFor="agent">Agent address</label>
                    <input id="agent" type="text" value={agentAddr} onChange={(e) => setAgentAddr(e.target.value)} />
                    <p className="hint">The agent&apos;s own wallet. Never yours.</p>
                  </div>
                  <div className="field">
                    <label htmlFor="cap">Spending cap (tUSD8)</label>
                    <input id="cap" type="text" inputMode="decimal" value={capUsd} onChange={(e) => setCapUsd(e.target.value)} />
                    <div className="preset-row">
                      {PRESETS.map((p) => (
                        <button key={p.usd} onClick={() => setCapUsd(p.usd)} type="button">{p.label}</button>
                      ))}
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="hours">Session length (hours)</label>
                    <input id="hours" type="number" min="1" value={hours} onChange={(e) => setHours(e.target.value)} />
                  </div>
                  <div className="row">
                    <button className="btn btn-accent" onClick={createSession} disabled={busy || !accredited}>
                      Grant session
                    </button>
                    {!allowanceOk && (
                      <button className="btn btn-ghost" onClick={approve} disabled={busy}>
                        Approve tUSD8 first
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <p className="small muted">
                    Balance: <strong>{balance !== null ? fmtUsd(balance) : "…"}</strong> tUSD8<br />
                    Allowance: <strong>{allowance !== null ? (allowance > 0n ? "unlimited" : "0") : "…"}</strong> to Aviv<br />
                    Fund: <strong>{fund ? short(fund) : "…"}</strong> (immutable)
                  </p>
                  <p className="small muted">
                    The session caps the agent&apos;s spending and expires by itself.
                    Aviv pulls tokens only up to the cap, only to the fund — the
                    agent holds no keys and receives nothing.
                  </p>
                </div>
              </div>
            </section>

            {/* ---- step 3: agent pays ---- */}
            <section className="panel" aria-labelledby="s3">
              <div className="spread">
                <h2 id="s3">3 · Watch the agent pay</h2>
                {session?.active ? (
                  <span className="status-pill ok"><span className="dot" /> can pay</span>
                ) : (
                  <span className="status-pill"><span className="dot" /> waiting for session</span>
                )}
              </div>
              <p>
                This simulates the agent&apos;s decision loop. The real script is{" "}
                <code>agent/pay.ts</code> — same contract call, signed by the
                agent&apos;s own key.
              </p>
              <div className="agent-chat">
                {msgs.map((m, i) => (
                  <div key={i} className={`agent-msg ${m.from === "user" ? "user" : ""}`}>
                    {m.from === "agent" && <span className="agent-face" aria-hidden="true">⌾</span>}
                    <div className="bubble">{m.text}</div>
                  </div>
                ))}
              </div>
              <div className="row">
                <div className="field" style={{ marginBottom: 0, flexGrow: 1, minWidth: "12rem" }}>
                  <input type="text" inputMode="decimal" value={payUsd} onChange={(e) => setPayUsd(e.target.value)} aria-label="Amount for the agent to pay" />
                </div>
                <button className="btn btn-primary" onClick={simulateAgentPay} disabled={busy || !session?.active}>
                  Ask agent to pay
                </button>
              </div>
            </section>

            {/* ---- step 4: revoke ---- */}
            <section className="panel" aria-labelledby="s4">
              <div className="spread">
                <h2 id="s4">4 · The kill switch</h2>
                {session && !session.revoked && session.active && (
                  <button className="btn btn-danger" onClick={revoke} disabled={busy}>
                    Revoke session now
                  </button>
                )}
                {session && (session.revoked || !session.active) && (
                  <span className="status-pill bad"><span className="dot" /> frozen</span>
                )}
              </div>
              <p className="small muted">
                Revocation is one transaction and takes effect instantly — the
                agent&apos;s very next payment attempt reverts.
              </p>
            </section>

            {/* ---- receipts ---- */}
            <section className="panel" aria-labelledby="s5">
              <h2 id="s5">Receipts &amp; activity</h2>
              {receipts.length === 0 ? (
                <p className="small muted">Nothing yet — your receipts will appear here.</p>
              ) : (
                receipts.map((r) => (
                  <div key={r.id} className="receipt">
                    <div className="rhead">
                      <strong>{r.title}</strong>
                      <span className="small muted">{new Date(r.when).toLocaleTimeString()}</span>
                    </div>
                    <div className="small">{r.detail}</div>
                    {r.hash && (
                      <a className="meta" href={`https://explorer-test.qday.info/tx/${r.hash}`} target="_blank" rel="noreferrer">
                        tx {short(r.hash)}
                      </a>
                    )}
                  </div>
                ))
              )}
            </section>

            {/* ---- status line ---- */}
            {tx.kind === "waiting" && (
              <p className="notice" role="status">
                <span className="spin" aria-hidden="true" /> {tx.label}
                {tx.hash && <> · <a href={`https://explorer-test.qday.info/tx/${tx.hash}`} target="_blank" rel="noreferrer">view tx</a></>}
              </p>
            )}
            {tx.kind === "done" && (
              <p className="notice ok" role="status">
                {tx.label} · <a href={`https://explorer-test.qday.info/tx/${tx.hash}`} target="_blank" rel="noreferrer">receipt</a>
              </p>
            )}
            {actErr && <p className="notice error" role="alert">{actErr}</p>}
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

function pct(s: SessionView): number {
  if (s.maxAmount === 0n) return 0;
  return Math.min(100, Number((s.spent * 10000n) / s.maxAmount) / 100);
}

function ConnectPrompt({ onConnect }: { onConnect: () => void }) {
  return (
    <section className="panel center">
      <h2>Connect your wallet to begin</h2>
      <p>
        You&apos;ll need a browser wallet and a little tQDAY for gas (the{" "}
        <a href="https://faucet.qday.info/en" target="_blank" rel="noreferrer">faucet</a>{" "}
        has you covered). tUSD8 comes from the fund demo setup.
      </p>
      <button className="btn btn-accent" onClick={onConnect}>Connect wallet</button>
    </section>
  );
}

function WrongChain({ onSwitch }: { onSwitch: () => void }) {
  return (
    <section className="panel center">
      <h2>Wrong network</h2>
      <p>Your wallet is on a different chain. Aviv lives on QDay Aevum Testnet (44005).</p>
      <button className="btn btn-primary" onClick={onSwitch}>Switch to Aevum</button>
    </section>
  );
}