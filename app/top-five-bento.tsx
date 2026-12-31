"use client";
import type { CSSProperties } from "react";
import type { Team } from "./types";
import { Logo, pct, shortConf, signed } from "./ui";

function contrastInk(hex: string | undefined): string {
  const h = (hex || "#142b22").replace("#", "");
  if (h.length !== 6) return "#ffffff";
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.56 ? "#102019" : "#ffffff";
}

export function TopFiveBento({
  teams,
  onSelect,
}: {
  teams: Team[];
  onSelect: (id: string) => void;
}) {
  const ordered = teams
    .slice()
    .sort((a, b) => (a.modelRank ?? a.rank) - (b.modelRank ?? b.rank))
    .slice(0, 5);
  if (ordered.length < 5) return null;

  return (
    <section className="rafters" aria-label="Top 5 ranked teams">
      <div className="flags">
        {ordered.map((t, idx) => {
          const rank = t.modelRank ?? t.rank;
          const isChamp = idx === 0;
          const fg = contrastInk(t.color);
          const isLong = t.short.length >= 11;
          return (
            <button
              key={t.id}
              type="button"
              className={`hanger${isChamp ? " hanger-champ" : ""}`}
              onClick={() => onSelect(t.id)}
              aria-label={`#${rank} ${t.name}, ${pct(t.winIndex)} strength`}
            >
              <div
                className={`flag${fg === "#102019" ? " flag-light-ink" : ""}`}
                style={
                  {
                    "--flag-bg": t.color || "#173026",
                    "--flag-ink": fg,
                  } as CSSProperties
                }
              >
                <span className="flag-rank">{isChamp ? "No. 1" : `#${rank}`}</span>
                <div className="flag-badge">
                  <Logo team={t} size={isChamp ? 72 : 62} onDark />
                </div>
                <div className="flag-info">
                  <b className={isLong ? "long" : undefined}>{t.short}</b>
                  <span className="flag-sub">
                    {t.wins}–{t.losses} · {shortConf(t.conference)}
                  </span>
                  <div className="flag-stats">
                    <span>{pct(t.winIndex)}</span>
                    <span className="sep" aria-hidden="true">·</span>
                    <span>Off {signed(t.offense)}</span>
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
