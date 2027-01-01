"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, Search } from "lucide-react";
import type { CatalogGame } from "@/lib/server-catalog";
import type { Season, Team } from "@/app/types";
import { asset } from "@/lib/paths";
import { gamePathFrom, rememberGameOrigin } from "@/lib/game-navigation";
import { modelPredict } from "@/lib/model";
import { fetchLiveFeed, type LiveFeed } from "@/lib/live-feed";
import { Logo, Picker, dateLabel, pct } from "@/app/ui";
import { gameWeekLabel } from "@/lib/game-week";

type FixtureFeed = { games: CatalogGame[]; fetchedAt: string };
type HubGame = CatalogGame & { awayProbability?: number | null; state?: "pre" | "in" | "post"; statusDetail?: string };
type StatusFilter = "all" | "live" | "upcoming" | "final";

const kickoff = (date: string, timeValid: boolean) =>
  timeValid
    ? new Date(date)
        .toLocaleString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          timeZone: "America/New_York",
        })
        .replace(",", " ·")
    : `${dateLabel(date)} · TBD`;

const dayLabel = (date: string) =>
  new Date(date).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/New_York",
  });

const isGameLive = (g: HubGame) => g.status === "STATUS_IN_PROGRESS" || g.state === "in";

function FallbackLogo({ name }: { name: string }) {
  return (
    <span className="team-logo" style={{ width: 30, height: 30 }}>
      <span className="team-logo-fallback" style={{ background: "#4f6159", fontSize: 10 }} aria-hidden="true">
        {name.slice(0, 2).toUpperCase()}
      </span>
    </span>
  );
}

function TeamLine({ team, name, value, winner, loser }: { team?: Team; name: string; value: string; winner?: boolean; loser?: boolean }) {
  return (
    <div className={`scores-team-line${winner ? " winner" : loser ? " loser" : ""}`}>
      {team ? <Logo team={team} size={30} /> : <FallbackLogo name={name} />}
      <span>
        <strong>{team?.short ?? name}</strong>
        {team && (
          <small>
            #{team.modelRank ?? team.rank} · {team.wins}–{team.losses}
          </small>
        )}
      </span>
      <b>{value}</b>
    </div>
  );
}

function ScoreCard({ game, away, home, origin }: { game: HubGame; away?: Team; home?: Team; origin: { path: string; label: string } }) {
  const isLive = isGameLive(game);
  const hasScore = game.as != null && game.hs != null;
  const awayWon = game.completed && hasScore && game.as! > game.hs!;
  const homeWon = game.completed && hasScore && game.hs! > game.as!;
  const awayValue = game.completed || isLive ? (game.as == null ? "—" : String(game.as)) : game.awayProbability == null ? "—" : pct(game.awayProbability);
  const homeValue = game.completed || isLive ? (game.hs == null ? "—" : String(game.hs)) : game.awayProbability == null ? "—" : pct(1 - game.awayProbability);
  const href = gamePathFrom(game, origin);

  return (
    <Link href={href} onClick={() => rememberGameOrigin(href, origin)} className={`score-card${isLive ? " score-card-live" : ""}`}>
      <div className="score-card-top">
        {isLive ? (
          <span className="live-label">
            <i className="live-dot" aria-hidden="true" />
            LIVE · {game.statusDetail ?? "In progress"}
          </span>
        ) : (
          <span>{game.completed ? "Final" : kickoff(game.date, game.timeValid)}</span>
        )}
        {!game.completed && !isLive && game.awayProbability != null && Math.abs(game.awayProbability - 0.5) <= 0.1 && (
          <span className="close-pill">Close</span>
        )}
        {game.completed && game.awayProbability != null && <span className="locked-tag">Locked</span>}
      </div>
      <div className="scores-team-lines">
        <TeamLine team={away} name={game.awayName} value={awayValue} winner={awayWon} loser={homeWon} />
        <TeamLine team={home} name={game.homeName} value={homeValue} winner={homeWon} loser={awayWon} />
      </div>
      {!game.completed && !isLive && game.awayProbability != null && (
        <div className="score-card-prob" aria-hidden="true">
          <i style={{ width: `${game.awayProbability * 100}%`, background: away?.color ?? "#526372" }} />
          <i style={{ width: `${(1 - game.awayProbability) * 100}%`, background: home?.color ?? "#9aa8b4" }} />
        </div>
      )}
      <div className="score-card-bottom">
        <span>{game.neutral ? "Neutral" : `${home?.abbr ?? game.homeName}`}</span>
        <strong>
          {game.completed ? "Box" : isLive ? "Live" : "Preview"} <ChevronRight size={12} />
        </strong>
      </div>
    </Link>
  );
}

export function GamesPageClient() {
  const [data, setData] = useState<Season | null>(null);
  const [fixtures, setFixtures] = useState<FixtureFeed | null>(null);
  const [live, setLive] = useState<LiveFeed | null>(null);
  const [view, setView] = useState("recent");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [lastRefresh, setLastRefresh] = useState<string | null>(null);

  useEffect(() => {
    const c = new AbortController();
    Promise.all([
      fetch(asset("/data/2026.json"), { signal: c.signal }).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }),
      fetch(asset("/data/fixtures.json"), { signal: c.signal }).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }),
      fetchLiveFeed(2026, c.signal).catch(() => null),
    ])
      .then(([season, schedule, current]) => {
        setData(season as Season);
        setFixtures(schedule as FixtureFeed);
        setLive(current);
        const source = current?.games ?? (schedule as FixtureFeed).games;
        const future = source.filter((g) => !g.completed && g.status === "STATUS_SCHEDULED").sort((a, b) => a.date.localeCompare(b.date));
        const active = source
          .filter((g) => g.status === "STATUS_IN_PROGRESS" || ("state" in g && g.state === "in"))
          .sort((a, b) => a.date.localeCompare(b.date));
        const weeks = [...new Set(source.map((g) => g.week))];
        const params = new URLSearchParams(window.location.search);
        const requested = params.get("view");
        const nextView =
          requested === "recent" || (requested?.startsWith("week-") && weeks.includes(Number(requested.slice(5))))
            ? requested
            : active.length
              ? `week-${active[0].week}`
              : future.length
                ? `week-${future[0].week}`
                : "recent";
        const requestedStatus = params.get("status");
        setView(nextView);
        setStatusFilter(
          nextView !== "recent" && (requestedStatus === "live" || requestedStatus === "upcoming" || requestedStatus === "final")
            ? requestedStatus
            : "all"
        );
        setQuery(params.get("q") ?? "");
        setReady(true);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError("Scores could not load.");
      });
    const ticker = window.setInterval(() => {
      if (document.visibilityState === "visible") fetchLiveFeed(2026, c.signal).then(setLive).catch(() => {});
    }, 60_000);
    return () => {
      c.abort();
      clearInterval(ticker);
    };
  }, []);

  useEffect(() => {
    const c = new AbortController();
    fetch("https://api.github.com/repos/heimweh17/saturday-lab/actions/workflows/live-game-refresh.yml/runs?status=success&per_page=1", {
      signal: c.signal,
      cache: "no-store",
      headers: { Accept: "application/vnd.github+json" },
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return (await r.json()) as { workflow_runs?: Array<{ updated_at?: string }> };
      })
      .then((payload) => setLastRefresh(payload.workflow_runs?.[0]?.updated_at ?? null))
      .catch(() => {});
    return () => c.abort();
  }, []);

  useEffect(() => {
    if (!ready) return;
    const url = new URL(window.location.href);
    if (view === "recent") url.searchParams.delete("view");
    else url.searchParams.set("view", view);
    if (view === "recent" || statusFilter === "all") url.searchParams.delete("status");
    else url.searchParams.set("status", statusFilter);
    if (query.trim()) url.searchParams.set("q", query.trim());
    else url.searchParams.delete("q");
    window.history.replaceState(window.history.state, "", url);
  }, [view, statusFilter, query, ready]);

  const model = useMemo(() => {
    if (!data || !fixtures) return { teams: new Map<string, Team>(), games: [] as HubGame[], weeks: [] as number[] };
    const snapshot = data.snapshots["99"];
    const teams = new Map(snapshot.teams.map((team) => [team.id, team]));
    const schedule = live?.games ?? fixtures.games;
    const scheduledState = (team: Team, date: string) => {
      const prior = schedule
        .filter((f) => f.date < date && (f.completed || f.status === "STATUS_SCHEDULED") && (f.home === team.id || f.away === team.id))
        .map((f) => f.date)
        .sort()
        .at(-1);
      return { ...team.modelState!, lastDate: prior ?? team.modelState!.lastDate };
    };
    const future = schedule
      .filter((g) => !g.completed && g.status === "STATUS_SCHEDULED")
      .map((game) => {
        const away = teams.get(game.away);
        const home = teams.get(game.home);
        const awayProbability =
          data.model && away?.modelState && home?.modelState
            ? modelPredict(scheduledState(away, game.date), scheduledState(home, game.date), game.neutral ? 0 : -1, data.model, game.date).probability
            : null;
        return { ...game, season: 2026, awayProbability };
      });
    const active = schedule
      .filter((g) => g.status === "STATUS_IN_PROGRESS" || ("state" in g && g.state === "in"))
      .map((game) => ({ ...game, season: 2026 } as HubGame));
    const completed = new Map(data.games.map((game) => [game.id, { ...game, completed: true, status: "STATUS_FINAL", timeValid: true } as HubGame]));
    for (const game of schedule) if (game.completed) completed.set(game.id, { ...game, season: 2026 } as HubGame);
    return {
      teams,
      games: [...completed.values(), ...active, ...future],
      weeks: [...new Set(schedule.map((g) => g.week).filter(Boolean))].sort((a, b) => a - b),
    };
  }, [data, fixtures, live]);

  const baseGames = useMemo(() => {
    const q = query.trim().toLowerCase();
    let selected =
      view === "recent"
        ? model.games.filter((g) => g.completed).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 24)
        : model.games.filter((g) => g.week === Number(view.replace("week-", ""))).sort((a, b) => a.date.localeCompare(b.date));
    if (q) selected = selected.filter((g) => `${g.awayName} ${g.homeName}`.toLowerCase().includes(q));
    return selected;
  }, [model.games, query, view]);

  const counts = useMemo(
    () => ({
      all: baseGames.length,
      live: baseGames.filter((g) => isGameLive(g)).length,
      upcoming: baseGames.filter((g) => !g.completed && !isGameLive(g)).length,
      final: baseGames.filter((g) => g.completed).length,
    }),
    [baseGames]
  );

  const games = useMemo(() => {
    if (statusFilter === "live") return baseGames.filter((g) => isGameLive(g));
    if (statusFilter === "final") return baseGames.filter((g) => g.completed);
    if (statusFilter === "upcoming") return baseGames.filter((g) => !g.completed && !isGameLive(g));
    if (view !== "recent" && counts.live + counts.upcoming > 0 && counts.final > 0) {
      return [...baseGames.filter((g) => !g.completed), ...baseGames.filter((g) => g.completed).sort((a, b) => b.date.localeCompare(a.date))];
    }
    return baseGames;
  }, [baseGames, statusFilter, view, counts]);

  const groups = useMemo(
    () =>
      Object.entries(
        games.reduce<Record<string, HubGame[]>>((acc, game) => {
          const key = dayLabel(game.date);
          (acc[key] ??= []).push(game);
          return acc;
        }, {})
      ),
    [games]
  );

  const returnParams = new URLSearchParams();
  if (view !== "recent") returnParams.set("view", view);
  if (view !== "recent" && statusFilter !== "all") returnParams.set("status", statusFilter);
  if (query.trim()) returnParams.set("q", query.trim());
  const gameReturn = { path: `/games/${returnParams.size ? `?${returnParams}` : ""}`, label: "Scores" };
  const refreshTime = lastRefresh ?? live?.updatedAt ?? null;

  return (
    <main>
      <header className="route-intro">
        <h1>Scores &amp; schedule</h1>
        {refreshTime && (
          <span className="status-pill">
            <i aria-hidden="true" />
            {new Date(refreshTime).toLocaleString("en-US", {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
              timeZone: "America/New_York",
            })}{" "}
            ET
          </span>
        )}
      </header>

      <section className="scores-toolbar" aria-label="Filter scores">
        <Picker
          label="Show"
          value={view}
          onChange={(v) => {
            setView(v);
            setStatusFilter("all");
          }}
          options={[{ value: "recent", label: "Latest finals" }, ...model.weeks.map((week) => ({ value: `week-${week}`, label: gameWeekLabel(week) }))]}
        />
        <label className="scores-search">
          <Search size={15} />
          <input aria-label="Find games by team" placeholder="Find a team…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        {view !== "recent" && (statusFilter !== "all" || counts.live > 0 || (counts.upcoming > 0 && counts.final > 0)) && (
          <div className="filter-pills" role="group" aria-label="Status">
            {(
              [
                ["all", `All ${counts.all}`],
                counts.live > 0 ? ["live", `Live ${counts.live}`] : null,
                counts.upcoming > 0 ? ["upcoming", `Up next ${counts.upcoming}`] : null,
                counts.final > 0 ? ["final", `Final ${counts.final}`] : null,
              ].filter(Boolean) as Array<[StatusFilter, string]>
            ).map(([key, label]) => (
              <button key={key} type="button" className={`filter-pill${statusFilter === key ? " active" : ""}`} aria-pressed={statusFilter === key} onClick={() => setStatusFilter(key)}>
                {label}
              </button>
            ))}
          </div>
        )}
        <span className="scores-count">{games.length}</span>
      </section>

      {error ? (
        <div className="notice" role="alert">
          {error}
        </div>
      ) : !data || !fixtures ? (
        <div className="score-card-grid" aria-hidden="true">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="skeleton" style={{ height: 140 }} />
          ))}
        </div>
      ) : groups.length ? (
        groups.map(([date, dateGames]) => (
          <section className="score-day" key={date}>
            <div className="score-day-heading">
              <CalendarDays size={16} />
              <h2>{date}</h2>
              <span>{dateGames.length}</span>
            </div>
            <div className="score-card-grid">
              {dateGames.map((game) => (
                <ScoreCard key={game.id} game={game} away={model.teams.get(game.away)} home={model.teams.get(game.home)} origin={gameReturn} />
              ))}
            </div>
          </section>
        ))
      ) : (
        <section className="surface empty-state">
          <h2>No games found</h2>
        </section>
      )}
    </main>
  );
}
