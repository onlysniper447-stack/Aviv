import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";

/**
 * Homepage: hero + prominent "Enter" + how-it-works.
 * Server component — no client JS needed for the landing page itself.
 */
export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        {/* ---------------- hero ---------------- */}
        <section className="hero wrap">
          <p className="kicker">
            <span aria-hidden="true">❋</span> QDay Aevum Testnet · tUSD8
          </p>
          <h1>
            Your AI agent can invest for you — <em>without your keys</em>.
          </h1>
          <p className="sub">
            Aviv lets an AI agent move your tUSD8 into a private-credit fund on
            QDay Aevum. Two things protect you: a zero-knowledge proof that
            you&apos;re accredited (no documents stored anywhere), and a
            time-bound, spend-capped session you can revoke in one click.
          </p>
          <div className="cta-row">
            <Link href="/app" className="btn btn-accent">
              Enter →
            </Link>
            <a href="#how" className="btn btn-ghost">
              How it works
            </a>
          </div>
          <p className="small muted mt">
            Everything runs on real contracts on Aevum testnet. This is a
            hackathon demo — the accreditation proof uses a documented mock
            verifier (see README for the Circom/Noir migration path).
          </p>
        </section>

        {/* ---------------- how it works ---------------- */}
        <section className="how" id="how">
          <div className="wrap">
            <h2>Three steps. That&apos;s the whole flow.</h2>
            <div className="step-grid">
              <article className="step-card">
                <div className="num" aria-hidden="true">1</div>
                <h3>Prove you&apos;re accredited</h3>
                <p>
                  Generate a zero-knowledge proof that says &ldquo;I qualify as
                  an accredited investor&rdquo; — and nothing else. The chain
                  learns you&apos;re eligible, never <em>why</em>. No documents
                  are uploaded, stored, or hashed-in.
                </p>
                <span className="tag">zero-knowledge proof</span>
              </article>

              <article className="step-card">
                <div className="num" aria-hidden="true">2</div>
                <h3>Grant your agent a session</h3>
                <p>
                  Pick the agent, a spending cap, and an expiry. The agent gets
                  a session — not your private keys. Its own wallet can only do
                  one thing: pay into the fund, up to the cap, before it expires.
                </p>
                <span className="tag">max amount + expiry</span>
              </article>

              <article className="step-card">
                <div className="num" aria-hidden="true">3</div>
                <h3>The agent pays the fund</h3>
                <p>
                  When the agent calls <code>pay()</code>, the contract checks
                  <em> both</em> gates on-chain: your accreditation and the
                  session&apos;s limits. Only then does tUSD8 move — straight
                  from your wallet to the fund, never through the agent.
                </p>
                <span className="tag">on-chain checks · agent gets nothing</span>
              </article>
            </div>

            <p className="small muted mt">
              Changed your mind? <strong>Revoke the session instantly</strong> —
              it takes effect the moment the transaction is mined. Any agent
              payment after that simply fails.
            </p>
          </div>
        </section>

        {/* ---------------- trust strip ---------------- */}
        <section className="flow wrap">
          <div className="grid-2">
            <div className="panel">
              <h2>The agent never holds your keys</h2>
              <p>
                Aviv sessions work like a spending limit on a card: the agent
                has its own address and can act <em>within</em> your rules — but
                it can&apos;t sign as you, can&apos;t redirect funds, and can&apos;t
                extend its own permissions. The fund address is immutable in the
                contract.
              </p>
            </div>
            <div className="panel">
              <h2>The fund never sees your documents</h2>
              <p>
                Accreditation arrives as a proof, not paperwork. The contract
                stores one boolean per user; the fund gets paid and knows nothing
                about your income, your ID, or your address. That&apos;s the
                point of zero-knowledge.
              </p>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
