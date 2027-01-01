"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "./brand-mark";

const primaryItems: Array<[string, string]> = [
  ["/", "Rankings"],
  ["/games/", "Scores"],
  ["/teams/", "Teams"],
  ["/matchup/", "Compare"],
  ["/rank-trends/", "Trends"],
];

export function SiteHeader() {
  const pathname = usePathname() || "/";
  const isActive = (href: string, label?: string) => {
    if (label === "Rankings") return pathname === "/" || pathname.startsWith("/rankings");
    const base = href.replace(/\/$/, "");
    return pathname === base || pathname === href || pathname.startsWith(`${base}/`);
  };

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <div className="brand-group">
          <Link className="brand" href="/" aria-label="Saturday Lab home">
            <BrandMark size={32} />
            <span className="brand-word">Saturday Lab</span>
          </Link>
          <a
            className="sister-link"
            href="https://heimweh17.github.io/court-lab/"
            target="_blank"
            rel="noreferrer"
            aria-label="Court Lab college basketball sister site"
          >
            Basketball ↗
          </a>
        </div>
        <nav className="route-nav" aria-label="Primary navigation">
          {primaryItems.map(([href, label]) => {
            const active = isActive(href, label);
            return (
              <Link
                key={href}
                href={href}
                className={active ? "active" : undefined}
                aria-current={active ? "page" : undefined}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="masthead-right" aria-label="Info links">
          <Link href="/model/" className={`hide-mobile${isActive("/model/") ? " active" : ""}`}>Model</Link>
          <Link href="/methodology/" className={`hide-mobile${isActive("/methodology/") ? " active" : ""}`}>Methodology</Link>
          <Link href="/introduction/" className={isActive("/introduction/") ? "active" : undefined}>About</Link>
        </div>
      </div>
    </header>
  );
}
