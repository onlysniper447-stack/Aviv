import Link from "next/link";

/** Shared chrome: header + footer used by every page. */
export function SiteHeader({ walletLabel }: { walletLabel?: React.ReactNode }) {
  return (
    <header className="site-header">
      <div className="wrap inner">
        <a className="brand" href="/">
          <span className="logo-mark" aria-hidden="true">❋</span>
          <span className="logo-text">aviv</span>
        </a>
        <div className="row">
          {walletLabel}
          <Link className="btn btn-ghost" href="/app">
            Dashboard
          </Link>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap cols">
        <div>
          <span className="mono">aviv</span> · Aevum Builder Challenge #1 demo
        </div>
        <div className="row">
          <a href="https://explorer-test.qday.info" target="_blank" rel="noreferrer">
            Explorer
          </a>
          <a href="https://faucet.qday.info/en" target="_blank" rel="noreferrer">
            Faucet
          </a>
          <a href="https://community.qday.io/guide/" target="_blank" rel="noreferrer">
            QDay docs
          </a>
        </div>
      </div>
    </footer>
  );
}
