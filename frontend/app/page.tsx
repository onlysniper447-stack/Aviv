import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";

/**
 * Homepage: hero + prominent "Enter" + how-it-works.
 * Server component: no client JS needed for the landing page itself.
 */
export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        {/* ---------------- hero ---------------- */}
        <section className="hero wrap">
          <p className="kicker">
            <span aria-hidden="true">❋</span> Live on QDay Aevum Testnet · tUSD8
          </p>
          <h1>
            Your AI agent can invest for you, <em>without your keys</em>.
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
            Real contracts on Aevum testnet. The accreditation proof uses a
            documented mock verifier; the README covers the Circom/Noir path.
          </p>
        </section>

        {/* ---------------- how it works ---------------- */}
        <section className="how" id="how">
          <div className="wrap">
            <h2>Three steps, plus a kill switch.</h2>
            <div className="step-grid">
              <article className="step-card">
                <div className="num" aria-hidden="true">1</div>
                <h3>Prove you&apos;re accredited</h3>
                <p>
                  Generate a zero-knowledge proof that says &ldquo;I qualify as
                  an accredited investor&rdquo; and nothing else. The chain
                  learns you&apos;re eligible, never <em>why</em>. No documents
                  are uploaded or stored.
                </p>
                <span className="tag">zero-knowledge proof</span>
              </article>

              <article className="step-card">
                <div className="num" aria-hidden="true">2</div>
                <h3>Grant your agent a session</h3>
                <p>
                  Pick the agent, a spending cap, and an expiry. The agent gets
                  a session, not your private keys. Its wallet can do one thing:
                  pay into the fund, up to the cap, before the session expires.
                </p>
                <span className="tag">max amount + expiry</span>
              </article>

              <article className="step-card">
                <div className="num" aria-hidden="true">3</div>
                <h3>The agent pays the fund</h3>
                <p>
                  When the agent calls <code>pay()</code>, the contract checks
                  your accreditation and the session&apos;s limits on-chain.
                  Only then does tUSD8 move, straight from your wallet to the
                  fund, never through the agent.
                </p>
                <span className="tag">on-chain checks · agent gets nothing</span>
              </article>
            </div>

            <p className="small muted mt">
              Changed your mind? <strong>Revoke the session</strong> and it
              takes effect as soon as the transaction is mined. Any agent
              payment after that fails.
            </p>
          </div>
        </section>

        {/* ---------------- trust strip ---------------- */}
        <section className="flow wrap">
          <div className="grid-2">
            <div className="panel">
              <h2>The agent never holds your keys</h2>
              <p>
                A session works like a spending limit on a card. The agent has
                its own address and acts <em>within</em> your rules: it
                can&apos;t sign as you, can&apos;t redirect funds, and can&apos;t
                extend its own permissions. The fund address is fixed in the
                contract.
              </p>
            </div>
            <div className="panel">
              <h2>The fund never sees your documents</h2>
              <p>
                Accreditation arrives as a proof, not paperwork. The contract
                stores one boolean per wallet. The fund gets paid and learns
                nothing about your income or your ID.
              </p>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
