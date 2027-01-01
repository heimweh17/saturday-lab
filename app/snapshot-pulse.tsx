"use client";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { Team } from "./types";
import { Logo } from "./ui";

export function SnapshotPulse({
  teams,
  onSelect,
  onTrends,
}: {
  teams: Team[];
  onSelect: (id: string) => void;
  onTrends: () => void;
}) {
  const withMoves = teams.filter((t) => (t.modelChange ?? t.change) !== 0);
  const risers = withMoves
    .filter((t) => (t.modelChange ?? t.change) > 0)
    .sort((a, b) => (b.modelChange ?? b.change) - (a.modelChange ?? a.change))
    .slice(0, 4);
  const fallers = withMoves
    .filter((t) => (t.modelChange ?? t.change) < 0)
    .sort((a, b) => (a.modelChange ?? a.change) - (b.modelChange ?? b.change))
    .slice(0, 4);

  return (
    <section className="snapshot-pulse" aria-label="Weekly rank movers">
      <div className="pulse-head">
        <h2>This week’s movers</h2>
        <button type="button" onClick={onTrends}>
          Trends →
        </button>
      </div>
      <div className="pulse-columns">
        <div className="pulse-col">
          <div className="pulse-col-label up">
            <ArrowUp size={11} /> Up
          </div>
          {risers.map((team) => {
            const delta = team.modelChange ?? team.change;
            return (
              <button key={`up-${team.id}`} type="button" className="pulse-item up" onClick={() => onSelect(team.id)}>
                <Logo team={team} size={28} onDark />
                <span className="pulse-item-info">
                  <strong>{team.short}</strong>
                  <em>#{team.modelRank ?? team.rank}</em>
                </span>
                <span className="pulse-badge">+{delta}</span>
              </button>
            );
          })}
        </div>
        <div className="pulse-col">
          <div className="pulse-col-label down">
            <ArrowDown size={11} /> Down
          </div>
          {fallers.map((team) => {
            const delta = team.modelChange ?? team.change;
            return (
              <button key={`down-${team.id}`} type="button" className="pulse-item down" onClick={() => onSelect(team.id)}>
                <Logo team={team} size={28} onDark />
                <span className="pulse-item-info">
                  <strong>{team.short}</strong>
                  <em>#{team.modelRank ?? team.rank}</em>
                </span>
                <span className="pulse-badge">{delta}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
