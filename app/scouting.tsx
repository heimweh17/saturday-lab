"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CSSProperties } from "react";
import { ArrowDownToLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from "@/components/ui/table";
import { Picker, Logo, signed, fixed, pct, dateLabel, shortConf, download } from "./ui";
import { DataExplorer } from "./data-explorer";
import { RankHistory } from "./rank-history";
import { Forecast } from "./forecast";
import type { Season, Snapshot, Config } from "./types";
import { teamPath, teamSeasonPath } from "@/lib/routes";
import { gamePathFrom, rememberGameOrigin } from "@/lib/game-navigation";
import type { LiveFeed } from "@/lib/live-feed";

export function Scouting({
  data,
  snapshot,
  week,
  selected,
  onCompare,
  config,
  liveFeed,
  routePath,
  latestSeason,
}: {
  config: Config;
  data: Season;
  snapshot: Snapshot;
  week: string;
  latestSeason: number;
  liveFeed?: LiveFeed | null;
  routePath: string;
  selected: string;
  onSelect: (v: string) => void;
  onCompare: (v: string) => void;
}) {
  const router = useRouter();
  const [section, setSection] = useState("overview");
  const [split, setSplit] = useState("all");
  const team = snapshot.teams.find((t) => t.id === selected) ?? snapshot.teams[0];

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const q = new URLSearchParams(window.location.search);
      const nextSection = q.get("section");
      const nextSplit = q.get("split");
      if (["overview", "upcoming", "results", "stats"].includes(nextSection ?? "")) setSection(nextSection!);
      if (["all", "fbs", "home", "away", "neutral"].includes(nextSplit ?? "")) setSplit(nextSplit!);
    });
    return () => {
      active = false;
    };
  }, [team.id]);

  const setReportView = (nextSection: string, nextSplit = split) => {
    setSection(nextSection);
    setSplit(nextSplit);
    const url = new URL(window.location.href);
    if (nextSection === "overview") url.searchParams.delete("section");
    else url.searchParams.set("section", nextSection);
    if (nextSplit === "all") url.searchParams.delete("split");
    else url.searchParams.set("split", nextSplit);
    window.history.replaceState(window.history.state, "", url);
  };

  const cutoff = data.weeks.indexOf(Number(week));
  const allowed = new Set(data.weeks.slice(0, cutoff));
  const snapshotGames = data.games.filter((g) => allowed.has(g.week));
  const liveFinals =
    week === "99" && liveFeed?.season === data.season
      ? liveFeed.games.filter((g) => g.completed && g.hs !== null && g.as !== null).map((g) => ({ ...g, hs: g.hs!, as: g.as! }))
      : [];
  const games = Array.from(new Map([...snapshotGames, ...liveFinals].map((g) => [g.id, g])).values())
    .filter((g) => g.home === team.id || g.away === team.id)
    .sort((a, b) => a.date.localeCompare(b.date));
  const filtered = games.filter(
    (g) =>
      split === "all" ||
      (split === "fbs" && g.fbs) ||
      (split === "home" && !g.neutral && g.home === team.id) ||
      (split === "away" && !g.neutral && g.away === team.id) ||
      (split === "neutral" && g.neutral)
  );
  const trend = data.weeks
    .slice(0, cutoff + 1)
    .map((w) => ({ week: w, team: data.snapshots[String(w)].teams.find((t) => t.id === team.id) }))
    .filter((x) => x.team);
  const max = Math.max(20, ...trend.map((t) => Math.abs(t.team!.power))) + 3;
  const tx = (i: number) => 42 + (i / Math.max(1, trend.length - 1)) * 670;
  const ty = (v: number) => 125 - (v / max) * 85;
  const offenseRank = snapshot.teams.slice().sort((a, b) => b.offense - a.offense).findIndex((t) => t.id === team.id) + 1;
  const defenseRank = snapshot.teams.slice().sort((a, b) => b.defense - a.defense).findIndex((t) => t.id === team.id) + 1;

  return (
    <>
      <section className="team-banner" style={{ "--team-color": team.color } as CSSProperties}>
        <div className="team-identity">
          <Logo team={team} size={74} onDark />
          <div>
            <p>{shortConf(team.conference)}</p>
            <h1>{team.name}</h1>
            <span>
              {team.wins}–{team.losses} · {team.modelGames} FBS
            </span>
          </div>
        </div>
        <div className="team-national">
          <strong>#{team.modelRank ?? team.rank}</strong>
          <span>Rank</span>
        </div>
        <Button className="team-banner-action" onClick={() => onCompare(team.id)}>
          Compare
        </Button>
      </section>

      <section className="team-vitals" aria-label="Team summary">
        <div>
          <span>Strength</span>
          <strong>{pct(team.winIndex)}</strong>
          <small>Neutral vs. FBS</small>
        </div>
        <div>
          <span>Offense</span>
          <strong>{signed(team.offense)}</strong>
          <small>#{offenseRank}</small>
        </div>
        <div>
          <span>Defense</span>
          <strong>{signed(team.defense)}</strong>
          <small>#{defenseRank}</small>
        </div>
        <div>
          <span>SOS</span>
          <strong>{signed(team.sos)}</strong>
          <small>Avg opp</small>
        </div>
      </section>

      <nav className="team-sections" aria-label="Sections">
        {[
          ["overview", "Overview"],
          ["upcoming", "Upcoming"],
          ["results", "Results"],
          ["stats", "Stats"],
        ].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={section === id} onClick={() => setReportView(id)}>
            {label}
          </button>
        ))}
      </nav>

      {section === "overview" && (
        <>
          <RankHistory data={data} teamId={team.id} week={week} />
          <details className="advanced-details">
            <summary>Ratings &amp; inputs</summary>
            <div className="stat-strip">
              <Stat label="Scoring power" value={signed(team.power)} note="Pts vs. avg" />
              <Stat label="Offense" value={signed(team.offense)} note="Pts / gm" />
              <Stat label="Defense" value={signed(team.defense)} note="Pts prevented" />
              <Stat label="SOS" value={signed(team.sos)} note="Mean opp" />
            </div>
            {team.modelGames < 4 && (
              <p className="callout">Small sample: {team.modelGames} FBS games. Preseason prior still carries meaningful weight.</p>
            )}
            <div className="two-col">
              <section className="surface">
                <div className="panel-title">
                  <h3>Scoring power</h3>
                  <span className="surface-chip">Pts</span>
                </div>
                <svg viewBox="0 0 760 255" className="trend-chart" role="img" aria-label={`${team.short} scoring power trend`}>
                  {[-20, -10, 0, 10, 20].map((n) => (
                    <g key={n}>
                      <line x1="42" x2="712" y1={ty(n)} y2={ty(n)} stroke="#d9ceba" strokeDasharray={n === 0 ? "0" : "4 5"} />
                      <text x="30" y={ty(n) + 4} textAnchor="end">
                        {n}
                      </text>
                    </g>
                  ))}
                  <polyline points={trend.map((p, i) => `${tx(i)},${ty(p.team!.power)}`).join(" ")} fill="none" stroke="var(--orange)" strokeWidth="3" />
                  {trend.map((p, i) => (
                    <g key={p.week}>
                      <circle cx={tx(i)} cy={ty(p.team!.power)} r="4" fill="var(--orange)" stroke="#fbf8f1" strokeWidth="1.5">
                        <title>
                          {p.week === 99 ? "Latest" : `W${p.week}`}: {signed(p.team!.power)} (#{p.team!.modelRank ?? p.team!.rank})
                        </title>
                      </circle>
                      {(i === 0 || i === trend.length - 1 || i % 3 === 0) && (
                        <text x={tx(i)} y="236" textAnchor="middle">
                          {p.week === 99 ? "Latest" : p.week >= 30 ? "Post" : "W" + p.week}
                        </text>
                      )}
                    </g>
                  ))}
                </svg>
              </section>

              <section className="surface">
                <h3>Box averages</h3>
                <dl className="stat-list">
                  {[
                    ["Points", fixed(team.pf)],
                    ["Allowed", fixed(team.pa)],
                    ["Total yards", fixed(team.yards)],
                    ["Pass / rush", `${fixed(team.passYards)} / ${fixed(team.rushYards)}`],
                    ["Opp yards", fixed(team.yardsAllowed)],
                    ["3rd down", pct(team.thirdDown)],
                    ["Completion", pct(team.completion)],
                    ["TO / takeaway", `${fixed(team.turnovers)} / ${fixed(team.takeaways)}`],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            </div>

            {team.modelState?.q && (
              <section className="surface">
                <h3>Unit ratings</h3>
                <dl className="stat-list">
                  <div><dt>Net EPA / play</dt><dd>{team.modelState.q[1].toFixed(3)}</dd></div>
                  <div><dt>Special teams EPA / gm</dt><dd>{team.modelState.q[2].toFixed(3)}</dd></div>
                  <div><dt>Results Elo</dt><dd>{(1500 + team.modelState.q[3] * 100).toFixed(1)}</dd></div>
                  <div><dt>Non-explosive EPA / play</dt><dd>{team.modelState.q[6].toFixed(3)}</dd></div>
                  <div><dt>Turnover control</dt><dd>{signed(team.modelState.q[7], 2)}</dd></div>
                  {team.modelState.q.length > 12 && (
                    <>
                      <div><dt>First-down creation</dt><dd>{signed(team.modelState.q[8], 3)}</dd></div>
                      <div><dt>Passing EPA</dt><dd>{signed(team.modelState.q[9], 3)}</dd></div>
                      <div><dt>Rushing EPA</dt><dd>{signed(team.modelState.q[10], 3)}</dd></div>
                      <div><dt>Yards / play</dt><dd>{signed(team.modelState.q[11], 2)}</dd></div>
                      <div><dt>Explosive rate</dt><dd>{signed(team.modelState.q[12], 3)}</dd></div>
                    </>
                  )}
                  <div><dt>Recruiting z-score</dt><dd>{team.modelState.talentMissing ? "Missing" : signed(team.modelState.q[4], 2)}</dd></div>
                  {team.modelState.passerContext && (
                    <div>
                      <dt>Prior passer efficiency</dt>
                      <dd>{team.modelState.passerContext.available ? signed(team.modelState.passerContext.values[0], 2) : "—"}</dd>
                    </div>
                  )}
                </dl>
              </section>
            )}
          </details>
        </>
      )}

      {section === "upcoming" && (
        <Forecast
          data={data}
          teamId={team.id}
          config={config}
          latestSeason={latestSeason}
          liveFeed={liveFeed}
          returnTo={{ path: `${routePath}?section=upcoming`, label: team.short }}
        />
      )}

      {section === "stats" && <DataExplorer data={data} snapshot={snapshot} week={week} teamId={team.id} />}

      {section === "results" && (
        <section className="surface ledger">
          <div className="panel-title">
            <h2>Results</h2>
            <Button variant="outline" size="sm" onClick={() => download(`${team.abbr}-${data.season}-games.csv`, filtered)}>
              <ArrowDownToLine size={14} /> CSV
            </Button>
          </div>
          <div className="ledger-filters">
            <Picker
              label="Split"
              value={split}
              onChange={(value) => setReportView("results", value)}
              options={[
                { value: "all", label: "All" },
                { value: "fbs", label: "FBS" },
                { value: "home", label: "Home" },
                { value: "away", label: "Away" },
                { value: "neutral", label: "Neutral" },
              ]}
            />
            <span>{filtered.length}</span>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                {["Date", "Opponent", "Site", "Result", "Pregame win%", "Error"].map((x) => (
                  <TableHead key={x}>{x}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((g) => {
                const home = g.home === team.id;
                const won = g.hs > g.as === home;
                const p = data.predictions.find((p) => p.id === g.id);
                const live = liveFeed?.games.find((item) => item.id === g.id);
                const frozenProb = live?.pregame?.homeWinProbability;
                const opponent = snapshot.teams.find((t) => t.id === (home ? g.away : g.home));
                const source = { path: `${routePath}?section=results${split === "all" ? "" : `&split=${split}`}`, label: team.short };
                const href = gamePathFrom({ id: g.id, week: g.week, season: data.season, awayName: g.awayName, homeName: g.homeName, neutral: g.neutral }, source);
                const openOpponent = opponent ? (data.season === latestSeason ? teamPath(opponent) : teamSeasonPath(opponent, data.season)) : null;
                const open = () => {
                  rememberGameOrigin(href, source);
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
                      {opponent && openOpponent ? (
                        <Link href={openOpponent} className="hover:underline" onClick={(e) => e.stopPropagation()}>
                          <strong>{home ? g.awayName : g.homeName}</strong>
                        </Link>
                      ) : (
                        <strong>{home ? g.awayName : g.homeName}</strong>
                      )}
                      {!g.fbs && <small className="muted block">Non-FBS</small>}
                    </TableCell>
                    <TableCell>{g.neutral ? "Neutral" : home ? "Home" : "Away"}</TableCell>
                    <TableCell>
                      <span className={won ? "result-win" : "result-loss"}>{won ? "W" : "L"}</span>
                      <strong>
                        {home ? g.hs : g.as}–{home ? g.as : g.hs}
                      </strong>
                    </TableCell>
                    <TableCell>{p ? pct(home ? p.prob : 1 - p.prob) : frozenProb !== undefined ? pct(home ? frozenProb : 1 - frozenProb) : "—"}</TableCell>
                    <TableCell>{p ? `${Math.abs(p.margin - (g.hs - g.as)).toFixed(1)}` : "—"}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {!filtered.length && <p className="empty">No games.</p>}
        </section>
      )}
    </>
  );
}

export function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="stat-item">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}
