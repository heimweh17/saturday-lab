"use client";
import type { CSSProperties } from "react";
import type { Team } from "./types";
import { Logo, pct, shortConf, signed } from "./ui";

function contrastInk(hex: string | undefined): string {
  const h = (hex || "#142b22").replace("#", "");
  if (h.length !== 6) return "#fbf8f1";
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.56 ? "#102019" : "#fbf8f1";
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

  const leader = ordered[0];
  const runners = ordered.slice(1, 5);
  const leaderFg = contrastInk(leader.color);
  const leaderIsDarkText = leaderFg === "#102019";

  return (
    <section className="top-bento" aria-label="Top 5 ranked teams">
      <button
        type="button"
        className={`top-bento-hero${leaderIsDarkText ? " light-ink-bg" : ""}`}
        style={
          {
            "--hero-bg": leader.color || "#142b22",
            "--hero-fg": leaderFg,
          } as CSSProperties
        }
        onClick={() => onSelect(leader.id)}
        aria-label={`Open ${leader.name} team report`}
      >
        <span className="top-bento-wm" aria-hidden="true">
          01
        </span>
        <span className="top-bento-pill">
          No. 1 · {shortConf(leader.conference)}
        </span>
        <div className="top-bento-main">
          <Logo team={leader} size={74} onDark />
          <div>
            <h2>{leader.short}</h2>
            <p>
              {leader.wins}–{leader.losses} · {leader.name}
            </p>
          </div>
        </div>
        <div className="top-bento-stats">
          <div>
            <span>Strength</span>
            <strong>{pct(leader.winIndex)}</strong>
          </div>
          <div>
            <span>Offense</span>
            <strong>{signed(leader.offense)}</strong>
          </div>
          <div>
            <span>Defense</span>
            <strong>{signed(leader.defense)}</strong>
          </div>
          <div>
            <span>SOS</span>
            <strong>{signed(leader.sos)}</strong>
          </div>
        </div>
      </button>

      <div className="top-bento-runners">
        {runners.map((t) => {
          const rank = t.modelRank ?? t.rank;
          const chg = t.modelChange ?? t.change;
          return (
            <button
              key={t.id}
              type="button"
              className="top-runner"
              style={
                {
                  "--team-color": t.color || "#142b22",
                  "--team-fg": contrastInk(t.color),
                } as CSSProperties
              }
              onClick={() => onSelect(t.id)}
              aria-label={`Open ${t.name} team report`}
            >
              <span className="top-runner-rank">{rank}</span>
              <Logo team={t} size={34} />
              <span className="top-runner-info">
                <strong>{t.short}</strong>
                <small>
                  {t.wins}–{t.losses} · {shortConf(t.conference)} · Off{" "}
                  {signed(t.offense)} · Def {signed(t.defense)}
                </small>
              </span>
              <span className="top-runner-val">
                <b>{pct(t.winIndex)}</b>
                <small
                  className={chg > 0 ? "up" : chg < 0 ? "down" : "flat"}
                >
                  {chg ? `${chg > 0 ? "▲" : "▼"}${Math.abs(chg)}` : "—"}
                </small>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
