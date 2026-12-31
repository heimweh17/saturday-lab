"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownToLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from "@/components/ui/table";
import { predict } from "@/lib/predict";
import { modelPredict, winDistribution } from "@/lib/model";
import { asset } from "@/lib/paths";
import { pct, dateLabel, download } from "./ui";
import type { Season, Config } from "./types";
import { teamPath, teamSeasonPath } from "@/lib/routes";
import { gamePathFrom, rememberGameOrigin, type GameReturn } from "@/lib/game-navigation";
import type { LiveFeed } from "@/lib/live-feed";

type Fixture = {
  id: string;
  date: string;
  home: string;
  away: string;
  homeName: string;
  awayName: string;
  neutral: boolean;
  completed: boolean;
  status: string;
  fbs: boolean;
  timeValid: boolean;
  source: string;
};
type Fixtures = {
  season: number;
  fetchedAt: string;
  ratingThrough: string;
  teamsExpected: number;
  teamsCovered: number;
  failedTeams: { team: string; error: string }[];
  games: Fixture[];
};

export function Forecast({
  data,
  teamId,
  config,
  returnTo,
  liveFeed,
  latestSeason,
}: {
  data: Season;
  teamId: string;
  config: Config;
  returnTo: GameReturn;
  liveFeed?: LiveFeed | null;
  latestSeason: number;
}) {
  const router = useRouter();
  const [fixtures, setFixtures] = useState<Fixtures | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(asset("/data/fixtures.json"), { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((d) => setFixtures(d as Fixtures))
      .catch((e) => {
        if (e.name !== "AbortError") setError(true);
      });
    return () => controller.abort();
  }, []);

  if (error) return <section className="surface"><h2>Upcoming</h2><p className="subcopy">Schedule unavailable.</p></section>;
  if (!fixtures) return <section className="surface"><div className="skeleton-paper" style={{ height: 120 }} /></section>;
  if (data.season !== fixtures.season) {
    return (
      <section className="surface">
        <h2>Upcoming</h2>
        <p className="subcopy">Available for {fixtures.season} only.</p>
      </section>
    );
  }

  const latest = data.snapshots["99"];
  const team = latest.teams.find((t) => t.id === teamId);
  if (!team) return null;
  const schedule = liveFeed?.season === data.season ? liveFeed.games : fixtures.games;
  const rows = schedule
    .filter((g) => !g.completed && (g.home === teamId || g.away === teamId))
    .map((g) => {
      const home = g.home === teamId;
      const opponent = latest.teams.find((t) => t.id === (home ? g.away : g.home));
      const eligible = g.status === "STATUS_SCHEDULED" && g.date > String(latest.through) && opponent && g.fbs;
      const v1 = eligible ? predict(team, opponent, latest.mu, g.neutral ? "neutral" : home ? "a" : "b", config) : null;
      const scheduledState = (t: typeof team) => {
        const prior = schedule
          .filter((f) => f.date < g.date && (f.completed || f.status === "STATUS_SCHEDULED") && (f.home === t!.id || f.away === t!.id))
          .map((f) => f.date)
          .sort()
          .at(-1);
        return { ...t!.modelState!, lastDate: prior ?? t!.modelState!.lastDate };
      };
      const official =
        eligible && team.modelState && opponent.modelState && data.model
          ? modelPredict(scheduledState(team), scheduledState(opponent), g.neutral ? 0 : home ? 1 : -1, data.model, g.date)
          : null;
      const probability = official?.probability ?? v1?.probability;
      return {
        ...g,
        opponent: home ? g.awayName : g.homeName,
        opponentTeam: opponent,
        site: g.neutral ? "Neutral" : home ? "Home" : "Away",
        probability: probability ?? null,
        pick: probability == null ? "—" : probability >= 0.5 ? "W" : "L",
        reason: !g.fbs ? "Non-FBS" : g.status !== "STATUS_SCHEDULED" ? g.status.replace("STATUS_", "") : "—",
      };
    });

  const modeled = rows.filter((r) => r.probability !== null);
  const expected = modeled.reduce((sum, r) => sum + r.probability!, 0);
  const distribution = winDistribution(modeled.map((r) => r.probability!));
  const picks = modeled.filter((r) => r.probability! >= 0.5).length;

  return (
    <section className="surface" style={{ borderTop: "3px solid var(--orange)" }}>
      <div className="panel-title">
        <h2>Upcoming</h2>
        <span className="surface-chip">Through {dateLabel(latest.through)}</span>
      </div>
      <div className="forecast-summary">
        <div>
          <strong>{expected.toFixed(1)}</strong>
          <span>Expected wins</span>
          <small>{modeled.length} modeled</small>
        </div>
        <div>
          <strong>
            {picks}–{modeled.length - picks}
          </strong>
          <span>Favored W–L</span>
          <small>Pick count</small>
        </div>
        <div>
          <strong>{rows.length}</strong>
          <span>Scheduled</span>
          <small>{rows.length - modeled.length} unmodeled</small>
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            {["Date", "Opponent", "Site", "Lean", "Win%"].map((s) => (
              <TableHead key={s}>{s}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((g) => {
            const href = gamePathFrom({ id: g.id, season: data.season, awayName: g.awayName, homeName: g.homeName, neutral: g.neutral }, returnTo);
            const opponentPath = g.opponentTeam
              ? data.season === latestSeason
                ? teamPath(g.opponentTeam)
                : teamSeasonPath(g.opponentTeam, data.season)
              : null;
            const open = () => {
              rememberGameOrigin(href, returnTo);
              router.push(href);
            };
            return (
              <TableRow
                key={g.id}
                className="clickable-game-row"
                tabIndex={0}
                role="link"
                onClick={open}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    open();
                  }
                }}
              >
                <TableCell>{dateLabel(g.date)}</TableCell>
                <TableCell>
                  {g.opponentTeam && opponentPath ? (
                    <Link href={opponentPath} className="hover:underline" onClick={(e) => e.stopPropagation()}>
                      <strong>{g.opponent}</strong>
                    </Link>
                  ) : (
                    <strong>{g.opponent}</strong>
                  )}
                </TableCell>
                <TableCell>{g.site}</TableCell>
                <TableCell>
                  {g.probability === null ? <span className="muted">{g.reason}</span> : <span className={g.probability >= 0.5 ? "result-win" : "result-loss"}>{g.pick}</span>}
                </TableCell>
                <TableCell>
                  {g.probability === null ? (
                    "—"
                  ) : (
                    <div className="forecast-chance">
                      <strong>{pct(g.probability)}</strong>
                      <span>
                        <i style={{ width: `${g.probability * 100}%` }} />
                      </span>
                      {g.probability > 0.4 && g.probability < 0.6 && <small>Close</small>}
                    </div>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {!rows.length && <p className="empty">No scheduled games.</p>}

      {modeled.length > 0 && (
        <details className="season-distribution">
          <summary>Win-count distribution</summary>
          <div className="distribution-bars">
            {distribution.map((p, k) => (
              <div key={k}>
                <span>{k} W</span>
                <div>
                  <i style={{ width: `${(p / Math.max(...distribution)) * 100}%` }} />
                </div>
                <strong>{pct(p)}</strong>
              </div>
            ))}
          </div>
          <p className="fine-print">Assumes fixed strength and independent outcomes.</p>
        </details>
      )}

      <div className="panel-title" style={{ marginTop: 10, alignItems: "center" }}>
        <span className="fine-print" style={{ margin: 0 }}>Updated {dateLabel(liveFeed?.updatedAt ?? fixtures.fetchedAt)}</span>
        <Button variant="outline" size="sm" onClick={() => download(`${team.abbr}-remaining-schedule.csv`, rows)}>
          <ArrowDownToLine size={14} /> CSV
        </Button>
      </div>
    </section>
  );
}
