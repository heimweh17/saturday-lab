"use client";
import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarDays, ChevronRight, MapPin, Radio } from "lucide-react";
import type { CatalogGame } from "@/lib/server-catalog";
import type { Season, Team } from "@/app/types";
import { asset } from "@/lib/paths";
import { scheduledAwayChance } from "@/lib/scheduled-probability";
import { predict } from "@/lib/predict";
import { gamePath, teamPath, teamSeasonPath } from "@/lib/routes";
import { gamePathFrom, readGameReturn, rememberGameOrigin } from "@/lib/game-navigation";
import { fullModelScore } from "@/lib/projected-score";
import { fetchLiveFeed, type LiveFeed, type LiveGame } from "@/lib/live-feed";
import { Logo, dateLabel, fixed, pct, signed } from "@/app/ui";
import { gameWeekLabel } from "@/lib/game-week";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import manifest from "@/public/data/manifest.json";

type BoxValues = Record<string, number | null>;
type BoxRow = { gameId: string; teamId: string; opponentId: string; own: BoxValues; opponent: BoxValues | null };
type BoxData = { rows: BoxRow[]; source: string };
type PeriodData = { games: Record<string, { away: number[]; home: number[] }> };

const kickoff = (date: string, timeValid: boolean) =>
  timeValid
    ? new Date(date).toLocaleString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: "America/New_York",
        timeZoneName: "short",
      })
    : `${dateLabel(date)} · TBD`;

const boxNumber = (value: number | null | undefined, digits = 0) => (value == null ? "—" : value.toFixed(digits));
const boxPair = (made: number | null | undefined, attempts: number | null | undefined) =>
  made == null || attempts == null ? "—" : `${made.toFixed(0)} / ${attempts.toFixed(0)}`;
const boxPercent = (value: number | null | undefined) => (value == null ? "—" : `${(value * 100).toFixed(1)}%`);

const TeamIdentity = ({
  team,
  name,
  side,
  season,
  latestSeason,
}: {
  team?: Team;
  name: string;
  side: "away" | "home";
  season: number;
  latestSeason: number;
}) => (
  <div className={`game-team ${side}`}>
    {team ? (
      <Link href={season === latestSeason ? teamPath(team) : teamSeasonPath(team, season)}>
        <Logo team={team} size={84} onDark />
        <span>
          #{team.modelRank ?? team.rank} · {team.wins}–{team.losses}
        </span>
        <h2>{team.short}</h2>
        <small>Team →</small>
      </Link>
    ) : (
      <>
        <span className="team-placeholder">{name.slice(0, 2).toUpperCase()}</span>
        <h2>{name}</h2>
        <small>Non-FBS</small>
      </>
    )}
  </div>
);

function GameBack() {
  const router = useRouter();
  const [target, setTarget] = useState(() => ({ path: "/games/", label: "Scores", canHistoryBack: false }));
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setTarget(readGameReturn());
    });
    return () => {
      active = false;
    };
  }, []);
  return (
    <button type="button" className="game-back" onClick={() => (target.canHistoryBack ? window.history.back() : router.push(target.path))}>
      <ArrowLeft size={14} /> {target.label}
    </button>
  );
}

export function GamePageClient({ game: catalog, meetings: archivedMeetings, latestSeason }: { game: CatalogGame; meetings: CatalogGame[]; latestSeason: number }) {
  const [data, setData] = useState<Season | null>(null);

  const [live, setLive] = useState<LiveFeed | null>(null);
  const [box, setBox] = useState<BoxData | null>(null);
  const [periods, setPeriods] = useState<PeriodData | null>(null);
  const [currentReturnPath, setCurrentReturnPath] = useState(gamePath(catalog));
  const [error, setError] = useState("");

  useEffect(() => {
    const c = new AbortController();
    const jobs: Promise<unknown>[] = [
      fetch(asset(`/data/${catalog.season}.json`), { signal: c.signal })
        .then((r) => r.json())
        .then((d) => setData(d as Season)),
    ];
    if (catalog.season === 2026) {
      jobs.push(fetchLiveFeed(2026, c.signal).then(setLive).catch(() => undefined));
    }
    if (catalog.completed) {
      jobs.push(fetch(asset(`/data/box-${catalog.season}.json`), { signal: c.signal }).then((r) => r.json()).then((d) => setBox(d as BoxData)));
      jobs.push(fetch(asset(`/data/periods-${catalog.season}.json`), { signal: c.signal }).then((r) => r.json()).then((d) => setPeriods(d as PeriodData)));
    }
    Promise.all(jobs).catch((e) => {
      if (e.name !== "AbortError") setError("Game data could not load.");
    });
    return () => c.abort();
  }, [catalog.season, catalog.completed]);

  useEffect(() => {
    if (catalog.season !== 2026) return;
    const c = new AbortController();
    const ticker = window.setInterval(() => {
      if (document.visibilityState === "visible") fetchLiveFeed(2026, c.signal).then(setLive).catch(() => {});
    }, 60_000);
    return () => {
      c.abort();
      clearInterval(ticker);
    };
  }, [catalog.season]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
      const path = window.location.pathname.startsWith(base) ? window.location.pathname.slice(base.length) : window.location.pathname;
      setCurrentReturnPath(`${path}${window.location.search}`);
    });
    return () => {
      active = false;
    };
  }, [catalog.id]);

  const game=live?.games.find(row=>row.id===catalog.id)??catalog;
  const samePair=(game.home===catalog.home&&game.away===catalog.away)||
    (game.home===catalog.away&&game.away===catalog.home);
  const [history,setHistory]=useState<{key:string;games:CatalogGame[]}|null>(null);
  const {home:homeId,away:awayId,season,date,id}=game;
  const key=[season,id,homeId,awayId,date].join(':');
  useEffect(()=>{
    if(samePair||!data||homeId.startsWith('-')||awayId.startsWith('-'))return;
    // Only a bracket change after export invalidates the precomputed meetings.
    const c=new AbortController();
    const years=manifest.seasons.filter(y=>y>=season-4&&y<season);
    Promise.all(years.map(async year=>{
      const r=await fetch(asset(`/data/${year}.json`),{signal:c.signal});
      if(!r.ok)throw Error('Missing season');
      return ((await r.json()) as Season).games;
    })).then(past=>{
      const games=[...data.games,...past.flat()].filter(g=>g.id!==id&&g.date<date&&
        ((g.home===homeId&&g.away===awayId)||(g.home===awayId&&g.away===homeId)))
        .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,4)
        .map(g=>({...g,completed:true,timeValid:true,status:'STATUS_FINAL'}));
      if(!c.signal.aborted)setHistory({key,games});
    }).catch(()=>{if(!c.signal.aborted)setHistory({key,games:[]})});
    return ()=>c.abort();
  },[samePair,data,key,id,date,season,homeId,awayId]);
  const meetings=samePair?archivedMeetings:history?.key===key?history.games:[];
  useEffect(()=>{
    if(game.season===2026)document.title=`${game.awayName} vs. ${game.homeName} | Saturday Lab`;
  },[game.season,game.awayName,game.homeName]);
  const view = useMemo(() => {
    if (!data) return null;
    const current = game as CatalogGame | LiveGame;
    const snapshot = data.snapshots["99"];
    const away = snapshot.teams.find((t) => t.id === game.away);
    const home = snapshot.teams.find((t) => t.id === game.home);
    const played = data.games.find((g) => g.id === game.id && g.home === game.home && g.away === game.away);
    const frozen = data.predictions.find((p) => p.id === game.id);
    const prediction = frozen?.home === game.home && frozen.away === game.away ? frozen
      : frozen?.home === game.away && frozen.away === game.home
        ? { ...frozen, prob: 1 - frozen.prob, margin: -frozen.margin } : undefined;
    let awayProbability: number | null = prediction
      ? 1 - prediction.prob
      : current && "pregame" in current && current.pregame
        ? 1 - current.pregame.homeWinProbability
        : null;
    const score: null | ReturnType<typeof predict> =
      away && home ? predict(away, home, snapshot.mu, game.neutral ? "neutral" : "b", data.scoringConfig ?? manifest.config) : null;
    if (!current.completed && current.status === "STATUS_SCHEDULED") {
      awayProbability = scheduledAwayChance(current, away, home, data.model);
    }
    return { snapshot, away, home, played, prediction, awayProbability, score, current };
  }, [data, game]);

  if (error) return <main className="game-page"><div className="notice">{error}</div></main>;
  if (!view) {
    return (
      <main className="game-page game-page-loading">
        <div className="skeleton" style={{ height: 22, width: 160, margin: "8px 0 12px" }} />
        <div className="skeleton" style={{ height: 250, marginBottom: 16 }} />
        <div className="skeleton" style={{ height: 120 }} />
      </main>
    );
  }

  const { away, home, played, prediction, awayProbability, score, current } = view;
  const liveGame = "state" in current ? current : null;
  const projectedScore = score && awayProbability != null ? fullModelScore(awayProbability, score.aScore, score.bScore) : null;
  const awayScore = liveGame?.as ?? played?.as ?? game.as;
  const homeScore = liveGame?.hs ?? played?.hs ?? game.hs;
  const completed = Boolean(liveGame?.completed || played || game.completed);
  const inProgress = liveGame?.state === "in";
  const scoreAvailable = (completed || inProgress) && awayScore !== null && homeScore !== null;
  const winner = completed && awayScore !== null && homeScore !== null ? (awayScore > homeScore ? "away" : "home") : null;

  const metrics: Array<[string, string, string]> =
    away && home
      ? [
          ["Record", `${away.wins}–${away.losses}`, `${home.wins}–${home.losses}`],
          ["Rank", `#${away.modelRank ?? away.rank}`, `#${home.modelRank ?? home.rank}`],
          ["Strength", pct(away.winIndex), pct(home.winIndex)],
          ["Net power", signed(away.power), signed(home.power)],
          ["Adj. offense", signed(away.offense), signed(home.offense)],
          ["Adj. defense", signed(away.defense), signed(home.defense)],
          ["SOS", signed(away.sos), signed(home.sos)],
          ["EPA / play", fixed(away.modelState?.q?.[1], 3), fixed(home.modelState?.q?.[1], 3)],
          ["Yards / play", fixed(away.modelState?.q?.[11], 2), fixed(home.modelState?.q?.[11], 2)],
          ["Points / gm", fixed(away.pf, 1), fixed(home.pf, 1)],
          ["Allowed / gm", fixed(away.pa, 1), fixed(home.pa, 1)],
          ["Total yds", fixed(away.yards, 1), fixed(home.yards, 1)],
          ["Pass yds", fixed(away.passYards, 1), fixed(home.passYards, 1)],
          ["Rush yds", fixed(away.rushYards, 1), fixed(home.rushYards, 1)],
          ["Yds allowed", fixed(away.yardsAllowed, 1), fixed(home.yardsAllowed, 1)],
          ["3rd down", pct(away.thirdDown), pct(home.thirdDown)],
          ["Completion", pct(away.completion), pct(home.completion)],
          ["Turnovers", fixed(away.turnovers, 1), fixed(home.turnovers, 1)],
          ["Takeaways", fixed(away.takeaways, 1), fixed(home.takeaways, 1)],
        ]
      : [];

  const rawBox = box?.rows.find((r) => r.gameId === game.id && ((r.teamId === game.away && r.opponentId === game.home) || (r.teamId === game.home && r.opponentId === game.away)));
  const liveBox = liveGame?.detail?.box;
  const awayBox = liveBox?.[game.away] ?? (rawBox?.teamId === game.away ? rawBox.own : rawBox?.opponent);
  const homeBox = liveBox?.[game.home] ?? (rawBox?.teamId === game.home ? rawBox.own : rawBox?.opponent);
  const periodScore = liveGame?.detail?.periods ?? (played ? periods?.games[game.id] : undefined);
  const periodCount = periodScore ? Math.max(periodScore.away.length, periodScore.home.length) : 0;
  const periodLabels = Array.from({ length: periodCount }, (_, index) => (index < 4 ? `Q${index + 1}` : index === 4 ? "OT" : `${index - 3}OT`));

  const boxMetrics =
    awayBox && homeBox
      ? [
          ["First downs", boxNumber(awayBox.firstDowns), boxNumber(homeBox.firstDowns)],
          ["Total yards", boxNumber(awayBox.totalYards), boxNumber(homeBox.totalYards)],
          ["Pass yards", boxNumber(awayBox.passYards), boxNumber(homeBox.passYards)],
          ["Rush yards", boxNumber(awayBox.rushYards), boxNumber(homeBox.rushYards)],
          ["Comp / att", boxPair(awayBox.passCompletions, awayBox.passAttempts), boxPair(homeBox.passCompletions, homeBox.passAttempts)],
          ["Rush attempts", boxNumber(awayBox.rushAttempts), boxNumber(homeBox.rushAttempts)],
          ["Play volume*", boxNumber(awayBox.plays), boxNumber(homeBox.plays)],
          ["Yds / play*", boxNumber(awayBox.yardsPerPlay, 2), boxNumber(homeBox.yardsPerPlay, 2)],
          ["3rd downs", boxPair(awayBox.thirdMade, awayBox.thirdAttempts), boxPair(homeBox.thirdMade, homeBox.thirdAttempts)],
          ["3rd-down %", boxPercent(awayBox.thirdRate), boxPercent(homeBox.thirdRate)],
          ["4th downs", boxPair(awayBox.fourthMade, awayBox.fourthAttempts), boxPair(homeBox.fourthMade, homeBox.fourthAttempts)],
          ["Turnovers", boxNumber(awayBox.turnovers), boxNumber(homeBox.turnovers)],
          ["Penalties / yds", boxPair(awayBox.penalties, awayBox.penaltyYards), boxPair(homeBox.penalties, homeBox.penaltyYards)],
          ["Possession", `${boxNumber(awayBox.possessionMinutes, 1)}m`, `${boxNumber(homeBox.possessionMinutes, 1)}m`],
        ]
      : [];

  const pregameHome = prediction?.prob ?? liveGame?.pregame?.homeWinProbability ?? null;
  const venue = liveGame?.detail?.venue;
  const venueLabel = venue?.name
    ? [venue.name, [venue.city, venue.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")
    : game.neutral
      ? "Neutral site"
      : `${home?.name ?? game.homeName}`;
  const coverageLabel = liveGame?.detail?.broadcast ?? liveGame?.broadcast ?? (game.fbs ? "FBS" : "Non-FBS");

  return (
    <main className="game-page">
      <div className="game-kicker">
        <GameBack />
        <span>
          {game.season} · {gameWeekLabel(game.week)}
        </span>
        <strong className={inProgress ? "game-status-live" : completed ? "game-status-final" : "game-status-upcoming"}>
          {inProgress && <i className="live-dot" aria-hidden="true" />}
          {completed ? "Final" : inProgress ? "Live" : "Upcoming"}
        </strong>
      </div>

      <section className="game-hero" style={{ "--away-color": away?.color ?? "#142b22", "--home-color": home?.color ?? "#142b22" } as CSSProperties}>
        <TeamIdentity team={away} name={game.awayName} side="away" season={game.season} latestSeason={latestSeason} />
        <div className="game-center" aria-live="polite">
          {scoreAvailable || inProgress ? (
            <>
              <span>{completed ? "Final" : liveGame?.statusDetail ?? "Live"}</span>
              <div>
                <strong className={winner === "away" ? "winner" : ""}>{awayScore ?? "—"}</strong>
                <i>–</i>
                <strong className={winner === "home" ? "winner" : ""}>{homeScore ?? "—"}</strong>
              </div>
            </>
          ) : (
            <>
              <span>Win probability</span>
              <div>
                <strong>{awayProbability == null ? "—" : pct(awayProbability)}</strong>
                <i aria-hidden="true">–</i>
                <strong>{awayProbability == null ? "—" : pct(1 - awayProbability)}</strong>
              </div>
              <p>
                {awayProbability == null
                  ? "—"
                  : Math.abs(awayProbability - 0.5) < 0.1
                    ? "Close"
                    : awayProbability > 0.5
                      ? `${away?.short ?? game.awayName} favored`
                      : `${home?.short ?? game.homeName} favored`}
              </p>
            </>
          )}
          <small>{game.neutral ? "Neutral" : `${home?.short ?? game.homeName} home`}</small>
          {inProgress && live?.updatedAt && (
            <small className="game-feed-time">
              {new Date(live.updatedAt).toLocaleString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })} ET
            </small>
          )}
        </div>
        <TeamIdentity team={home} name={game.homeName} side="home" season={game.season} latestSeason={latestSeason} />
        <div className="probability-track" aria-hidden="true">
          {awayProbability != null && (
            <>
              <span style={{ width: `${awayProbability * 100}%`, background: away?.color ?? "#526372" }} />
              <span style={{ flex: 1, background: home?.color ?? "#9aa8b4" }} />
            </>
          )}
        </div>
      </section>

      <section className="game-facts">
        <div>
          <CalendarDays />
          <span>
            <small>Kickoff</small>
            <strong>{kickoff(current.date, current.timeValid)}</strong>
          </span>
        </div>
        <div>
          <MapPin />
          <span>
            <small>Venue</small>
            <strong>{venueLabel}</strong>
          </span>
        </div>
        <div>
          <Radio />
          <span>
            <small>Coverage</small>
            <strong>{coverageLabel}</strong>
          </span>
        </div>
      </section>

      {scoreAvailable && (
        <section className="surface period-score">
          <div className="panel-title">
            <h2>Score</h2>
            <span>{completed ? "Final" : liveGame?.statusDetail ?? "Live"}</span>
          </div>
          {periodScore ? (
            <div className="period-score-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Team</th>
                    {periodLabels.map((label) => (
                      <th key={label}>{label}</th>
                    ))}
                    <th>{completed ? "Final" : "Tot"}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th>{away?.abbr ?? game.awayName}</th>
                    {periodLabels.map((_, index) => (
                      <td key={index}>{periodScore.away[index] ?? "—"}</td>
                    ))}
                    <td>{awayScore}</td>
                  </tr>
                  <tr>
                    <th>{home?.abbr ?? game.homeName}</th>
                    {periodLabels.map((_, index) => (
                      <td key={index}>{periodScore.home[index] ?? "—"}</td>
                    ))}
                    <td>{homeScore}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <p className="subcopy period-unavailable">Period scoring unavailable.</p>
          )}
        </section>
      )}

      {!completed && !inProgress && projectedScore && (
        <section className="surface game-projection">
          <div>
            <span>Expected score</span>
            <strong>
              {away?.abbr} {projectedScore.aScore.toFixed(1)} – {home?.abbr} {projectedScore.bScore.toFixed(1)}
            </strong>
          </div>
          <div>
            <span>Margin</span>
            <strong>
              {projectedScore.margin >= 0 ? away?.short : home?.short} by {Math.abs(projectedScore.margin).toFixed(1)}
            </strong>
          </div>
          <div>
            <span>Total</span>
            <strong>{(projectedScore.aScore + projectedScore.bScore).toFixed(1)}</strong>
          </div>
        </section>
      )}

      {scoreAvailable && pregameHome != null && (
        <section className="surface game-projection">
          <div>
            <span>Pregame home win%</span>
            <strong>{pct(pregameHome)}</strong>
          </div>
          {prediction && (
            <>
              <div>
                <span>Pregame margin</span>
                <strong>
                  {prediction.margin >= 0 ? home?.short ?? game.homeName : away?.short ?? game.awayName} by {Math.abs(prediction.margin).toFixed(1)}
                </strong>
              </div>
              <div>
                <span>Error</span>
                <strong>{Math.abs(prediction.margin - Number(homeScore! - awayScore!)).toFixed(1)} pts</strong>
              </div>
            </>
          )}
          <p>Frozen pregame snapshot prior to kickoff.</p>
        </section>
      )}

      {scoreAvailable && (
        <section className="surface game-box-score">
          <div className="panel-title">
            <h2>Box score</h2>
          </div>
          {boxMetrics.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Stat</TableHead>
                  <TableHead>{away?.abbr ?? game.awayName}</TableHead>
                  <TableHead>{home?.abbr ?? game.homeName}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {boxMetrics.map((row) => (
                  <TableRow key={row[0]}>
                    <TableCell>{row[0]}</TableCell>
                    <TableCell>{row[1]}</TableCell>
                    <TableCell>{row[2]}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="subcopy">Box score unavailable.</p>
          )}
          <p className="fine-print">*Pass + rush attempts proxy; missing values shown as —.</p>
        </section>
      )}

      {away && home && (
        <section className="surface compare-surface">
          <div className="panel-title">
            <h2>Team profile</h2>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Metric</TableHead>
                <TableHead>{away.abbr}</TableHead>
                <TableHead>{home.abbr}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {metrics.map((row) => (
                <TableRow key={row[0]}>
                  <TableCell>{row[0]}</TableCell>
                  <TableCell className="compare-val">{row[1]}</TableCell>
                  <TableCell className="compare-val">{row[2]}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}

      <section className="surface meeting-history">
        <div className="panel-title">
          <h2>Previous meetings</h2>
          <span className="surface-chip">5 seasons</span>
        </div>
        {meetings.length ? (
          meetings.map((g) => {
            const source = {
              path: currentReturnPath,
              label: `${away?.short ?? game.awayName} ${game.neutral ? "vs." : "at"} ${home?.short ?? game.homeName}`,
            };
            const href = gamePathFrom(g, source);
            return (
              <Link className="meeting-link" href={href} onClick={() => rememberGameOrigin(href, source)} key={g.id}>
                <span>
                  <small>
                    {g.season} · {dateLabel(g.date)}
                    {g.neutral ? " · Neutral" : ""}
                  </small>
                  <strong>
                    {g.awayName} {g.as} – {g.hs} {g.homeName}
                  </strong>
                </span>
                <ChevronRight size={16} />
              </Link>
            );
          })
        ) : (
          <p className="subcopy" style={{ marginTop: 10 }}>None in archive window.</p>
        )}
      </section>
    </main>
  );
}
