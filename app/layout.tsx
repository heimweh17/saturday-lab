import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import "./editorial.css";
import { SiteHeader } from "./site-header";
import { BrandMark } from "./brand-mark";
import { AuthorModal } from "./author-modal";

export const metadata: Metadata = {
  metadataBase: new URL("https://heimweh17.github.io/saturday-lab/"),
  title: "Saturday Lab | College Football Analytics",
  description: "Opponent-adjusted NCAA football rankings, scores, team reports and matchup probabilities.",
  icons: {
    icon: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/favicon.svg`,
    shortcut: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/favicon.svg`,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <div className="site-shell">
          <SiteHeader />
          {children}
          <footer className="site-footer">
            <div className="footer-inner">
              <div className="footer-brand">
                <BrandMark size={32} />
                <div>
                  <strong>Saturday Lab</strong>
                  <span>FBS college football rankings, scores &amp; matchup data</span>
                </div>
              </div>
              <nav aria-label="Explore">
                <strong>Explore</strong>
                <Link href="/">Rankings</Link>
                <Link href="/games/">Scores</Link>
                <Link href="/teams/">Teams</Link>
                <Link href="/matchup/">Compare</Link>
                <Link href="/rank-trends/">Trends</Link>
              </nav>
              <nav aria-label="Reference">
                <strong>Reference</strong>
                <Link href="/introduction/">About</Link>
                <Link href="/model/">Model</Link>
                <Link href="/methodology/">Methodology</Link>
                <Link href="/legal/">Sources &amp; legal</Link>
                <a href="https://heimweh17.github.io/court-lab/" target="_blank" rel="noreferrer">
                  Court Lab ↗
                </a>
                <a href="https://github.com/heimweh17/saturday-lab" target="_blank" rel="noreferrer">
                  GitHub
                </a>
              </nav>
              <div className="footer-legal">
                <span>Not affiliated with ESPN, the NCAA or any university. Team names and marks belong to their respective owners.</span>
                <AuthorModal />
              </div>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
