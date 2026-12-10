import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Aviv — invest with your AI agent, without handing over your keys",
  description:
    "Aviv lets an AI agent move your tUSD8 into a private-credit fund on QDay Aevum testnet — gated by a zero-knowledge accreditation proof and a time-bound, spend-capped session you can revoke anytime.",
  openGraph: {
    title: "Aviv",
    description:
      "Prove you're accredited with zero knowledge. Grant your AI agent a capped session. Revoke anytime.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Fraunces (display serif) + Space Grotesk (UI) + IBM Plex Mono.
            Self-hostable; here via Google Fonts CDN for the demo. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@0,400;0,600;0,700;1,400;1,600&family=Space+Grotesk:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
