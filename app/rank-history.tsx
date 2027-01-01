"use client";
import { useEffect, useState } from "react";
import type { Season } from "./types";
import { dateLabel, download, signed } from "./ui";
import { Button } from "@/components/ui/button";
import { ArrowDownToLine, Expand, Minimize2 } from "lucide-react";

export function RankHistory({ data, teamId, week }: { data: Season; teamId: string; week: string }) {
  const [fullScale, setFullScale] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [expanded]);

  const cutoff = data.weeks.indexOf(Number(week));
  const points = data.weeks.slice(0, cutoff + 1).flatMap((w, i) => {
    const snapshot = data.snapshots[String(w)];
    const team = snapshot.teams.find((t) => t.id === teamId);
    if (!team) return [];
    const priorWeek = i ? data.weeks[i - 1] : null;
    const weekGames =
      priorWeek === null
        ? []
        : data.games
            .filter((g) => g.week === priorWeek && (g.home === teamId || g.away === teamId))
            .map((g) => {
              const home = g.home === teamId;
              const teamScore = home ? g.hs : g.as;
              const opponentScore = home ? g.as : g.hs;
              const opponent = home ? g.awayName : g.homeName;
              const site = g.neutral ? "vs." : home ? "vs." : "at";
              return `${teamScore > opponentScore ? "W" : "L"} ${teamScore}–${opponentScore} ${site} ${opponent}`;
            });
    const result = priorWeek === null ? "Preseason prior" : weekGames.length ? weekGames.join(" · ") : "Bye";
    return [
      {
        label: priorWeek === null ? "Preseason" : priorWeek >= 30 ? `Postseason ${priorWeek - 30}` : `After W${priorWeek}`,
        short: priorWeek === null ? "Pre" : priorWeek >= 30 ? `P${priorWeek - 30}` : `W${priorWeek}`,
        rank: team.modelRank ?? team.rank,
        through: snapshot.through,
        teams: snapshot.teams.length,
        result,
      },
    ];
  });

  if (!points.length) return null;
  const explanation = data.snapshots[week]?.teams.find((t) => t.id === teamId)?.ratingExplanation;
  const last = points[points.length - 1];
  const first = points[0];
  const change = first.rank - last.rank;
  const active = points[Math.min(hovered ?? points.length - 1, points.length - 1)];
  const total = Math.max(...points.map((p) => p.teams));
  const x = (i: number) => 56 + (i / Math.max(1, points.length - 1)) * 672;
  const low = fullScale ? 1 : Math.max(1, Math.floor((Math.min(...points.map((p) => p.rank)) - 5) / 5) * 5);
  const high = fullScale ? total : Math.min(total, Math.max(low + 15, Math.ceil((Math.max(...points.map((p) => p.rank)) + 5) / 5) * 5));
  const bottomY = 250;
  const topY = 28;
  const y = (rank: number) => topY + ((rank - low) / Math.max(1, high - low)) * (bottomY - topY);
  const step = high - low > 60 ? 25 : high - low > 30 ? 10 : 5;
  const ticks = [low, ...Array.from({ length: Math.ceil(high / step) }, (_, i) => (i + 1) * step).filter((n) => n > low + 2 && n < high - 2), high];
  const linePts = points.map((p, i) => `${x(i)},${y(p.rank)}`).join(" ");
  const areaPts = `${x(0)},${bottomY} ${linePts} ${x(points.length - 1)},${bottomY}`;

  return (
    <section
      className={`surface rank-history${expanded ? " rank-history-expanded" : ""}`}
      role={expanded ? "dialog" : undefined}
      aria-modal={expanded || undefined}
      aria-label={expanded ? "Rank history" : undefined}
      style={{ borderTop: "3px solid var(--orange)" }}
    >
      <div className="panel-title">
        <h2>Rank history</h2>
        <div className="rank-history-actions">
          <Button variant="outline" size="sm" onClick={() => setExpanded(!expanded)}>
            {expanded ? <Minimize2 size={13} /> : <Expand size={13} />} {expanded ? "Close" : "Expand"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => download(`rank-history-${teamId}-${data.season}.csv`, points)}>
            <ArrowDownToLine size={13} /> CSV
          </Button>
        </div>
      </div>

      <div className="rank-history-summary">
        <strong>
          #{last.rank}
          <small>{last.label}</small>
        </strong>
        <p style={{ fontSize: 13.5, color: "var(--ink-muted)" }}>
          <span className={`delta-pill ${change > 0 ? "up" : change < 0 ? "down" : "flat"}`} style={{ marginRight: 7 }}>
            {change === 0 ? "—" : `${change > 0 ? "▲" : "▼"}${Math.abs(change)}`}
          </span>
          vs. Pre #{first.rank}
        </p>
      </div>

      <label className="rank-scale">
        <input type="checkbox" checked={fullScale} onChange={(e) => setFullScale(e.target.checked)} /> All {total} ranks
      </label>

      <div className="rank-chart-scroll">
        <svg viewBox="0 0 770 290" className="rank-chart" style={{ minWidth: points.length > 8 ? 540 : undefined }} role="group" aria-label="Weekly rank chart">
          <defs>
            <linearGradient id={`rk-grad-${teamId}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#e86526" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#e86526" stopOpacity="0.01" />
            </linearGradient>
          </defs>
          {ticks.map((n) => (
            <g key={n}>
              <line x1="56" x2="728" y1={y(n)} y2={y(n)} stroke="#dcd3c1" strokeDasharray={n === low ? "0" : "3 6"} />
              <text x="45" y={y(n) + 4} textAnchor="end">
                #{n}
              </text>
            </g>
          ))}
          <polygon points={areaPts} fill={`url(#rk-grad-${teamId})`} />
          <polyline points={linePts} fill="none" stroke="#e86526" strokeWidth="3" strokeLinejoin="round" />
          {points.map((p, i) => (
            <g
              key={p.label}
              tabIndex={0}
              role="img"
              aria-label={`${p.label}: #${p.rank}; ${p.result}`}
              onFocus={() => setHovered(i)}
              onBlur={() => setHovered(null)}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => setHovered(i)}
            >
              <circle cx={x(i)} cy={y(p.rank)} r="13" fill="transparent" />
              <circle cx={x(i)} cy={y(p.rank)} r={active === p ? 6.5 : 4} fill="#e86526" stroke="#fbf8f1" strokeWidth="2" />
              {(points.length <= 10 || i % 2 === 0 || i === points.length - 1) && (
                <text x={x(i)} y="274" textAnchor="middle">
                  {p.short}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>

      <p className="rank-point-readout" aria-live="polite">
        <strong>
          {active.label}: #{active.rank}
        </strong>
        <span>{active.result}</span>
        <span>{dateLabel(active.through)}</span>
      </p>

      {explanation && (
        <details className="rank-values">
          <summary>Rank change breakdown</summary>
          <dl className="stat-list">
            <div><dt>Own rating update</dt><dd>{signed(explanation.ownIndexChange * 100, 2)} pp</dd></div>
            <div><dt>Rest of field</dt><dd>{signed(explanation.fieldIndexChange * 100, 2)} pp</dd></div>
          </dl>
          {explanation.drivers?.length ? (
            <dl className="stat-list" style={{ borderTop: "1px solid var(--paper-line)", paddingTop: 8 }}>
              {explanation.drivers.map((d) => (
                <div key={d.label}><dt>{d.label}</dt><dd>{signed(d.logOddsChange, 3)}</dd></div>
              ))}
            </dl>
          ) : null}
        </details>
      )}

      <details className="rank-values">
        <summary>Weekly table</summary>
        <table>
          <thead>
            <tr>
              <th>Period</th>
              <th>Rank</th>
              <th>Result</th>
              <th>Through</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.label}>
                <td>{p.label}</td>
                <td>#{p.rank}</td>
                <td>{p.result}</td>
                <td>{dateLabel(p.through)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
