import Link from "next/link";

/** Shared chrome: header + footer used by every page. */
export function SiteHeader({
  walletLabel,
  current,
}: {
  walletLabel?: React.ReactNode;
  current?: "dashboard";
}) {
  return (
    <header className="site-header">
      <div className="wrap inner">
        <nav className="nav-left" aria-label="Primary">
          <a className="brand" href="/">
            <span className="logo-mark" aria-hidden="true">❋</span>
            <span className="logo-text">aviv</span>
          </a>
          <Link
            className="nav-link"
            href="/app"
            aria-current={current === "dashboard" ? "page" : undefined}
          >
            Dashboard
          </Link>
        </nav>
        {walletLabel && <div className="header-wallet">{walletLabel}</div>}
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap cols">
        <div>
          <span className="mono">aviv</span> · Aevum Builder Challenge #1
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
