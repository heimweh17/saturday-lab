"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Season, Team } from "./types";
import { asset } from "@/lib/paths";
import { modelPredict } from "@/lib/model";
import { Logo, pct } from "./ui";
import { gameWeekLabel } from "@/lib/game-week";
import { fetchLiveFeed, type LiveFeed } from "@/lib/live-feed";

type Fixture = {
  id: string;
  date: string;
  week: number;
  home: string;
  away: string;
  homeName: string;
  awayName: string;
  neutral: boolean;
  completed: boolean;
  status: string;
  fbs: boolean;
};
type Fixtures = { games: Fixture[] };
export type MatchupSeed = {
  a: string;
  b: string;
  venue: "a" | "b" | "neutral";
  fixtureId?: string;
  date?: string;
  awayName?: string;
  homeName?: string;
  neutral?: boolean;
};
type BoardGame = Fixture & {
  awayTeam: Team;
  homeTeam: Team;
  awayProbability: number | null;
  marqueeScore: number;
  close: boolean;
};

const kickoff = (date: string) =>
  new Date(date)
    .toLocaleString("en-US", {
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "America/New_York",
    })
    .replace(",", " ·");

export function GameStrip({
  data,
  onOpenTeam,
  onOpenMatchup,
}: {
  data: Season;
  onOpenTeam: (id: string) => void;
  onOpenMatchup: (seed: MatchupSeed) => void;
}) {
  const [fixtures, setFixtures] = useState<Fixtures | null>(null);
  const [live, setLive] = useState<LiveFeed | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  useEffect(() => {
    const c = new AbortController();
    fetch(asset("/data/fixtures.json"), { signal: c.signal })
      .then((r) => r.json())
      .then((d) => setFixtures(d as Fixtures))
      .catch(() => {});
    return () => c.abort();
  }, []);

  useEffect(() => {
    const c = new AbortController();
    const refresh = () => fetchLiveFeed(2026, c.signal).then(setLive).catch(() => {});
    refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 60_000);
    return () => {
      c.abort();
      clearInterval(timer);
    };
  }, []);

  const board = useMemo(() => {
    if ((!fixtures && !live) || data.season !== 2026) return { week: null, games: [] as BoardGame[] };
    const latest = data.snapshots["99"];
    const byId = new Map(latest.teams.map((t) => [t.id, t]));
    const future = (live?.games ?? fixtures?.games ?? []).filter(
      (g) => !g.completed && g.fbs && g.status === "STATUS_SCHEDULED" && g.date > String(latest.through) && byId.has(g.home) && byId.has(g.away)
    );
    const next = future.slice().sort((a, b) => a.date.localeCompare(b.date))[0];
    if (!next) return { week: null, games: [] as BoardGame[] };
    const week = next.week;
    const candidates = future
      .filter((g) => g.week === week && (week < 30 || Date.parse(g.date) < Date.parse(next.date) + 7 * 86400000))
      .map((g) => {
        const awayTeam = byId.get(g.away)!;
        const homeTeam = byId.get(g.home)!;
        const awayProbability =
          data.model && awayTeam.modelState && homeTeam.modelState
            ? modelPredict(awayTeam.modelState, homeTeam.modelState, g.neutral ? 0 : -1, data.model, g.date).probability
            : null;
        const awayRank = awayTeam.modelRank ?? awayTeam.rank;
        const homeRank = homeTeam.modelRank ?? homeTeam.rank;
        const quality = 100 - ((awayRank + homeRank - 2) / Math.max(2, 2 * (latest.teams.length - 1))) * 100;
        const closeness = awayProbability == null ? 0 : 100 - Math.abs(awayProbability - 0.5) * 200;
        return {
          ...g,
          awayTeam,
          homeTeam,
          awayProbability,
          marqueeScore: 0.6 * quality + 0.4 * closeness,
          close: awayProbability != null && awayProbability >= 0.4 && awayProbability <= 0.6,
        };
      });
    const eligible = candidates.filter((g) => {
      const ranks = [g.awayTeam.modelRank ?? g.awayTeam.rank, g.homeTeam.modelRank ?? g.homeTeam.rank].sort((a, b) => a - b);
      return ranks[0] <= 25 || ranks[1] <= 50;
    });
    const games = (eligible.length >= 8 ? eligible : candidates).sort((a, b) => b.marqueeScore - a.marqueeScore).slice(0, 10);
    return { week, games };
  }, [fixtures, live, data]);

  const updateScrollButtons = () => {
    const el = scrollRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    updateScrollButtons();
    window.addEventListener("resize", updateScrollButtons);
    return () => window.removeEventListener("resize", updateScrollButtons);
  }, [board.games.length]);

  if (!board.games.length) return null;

  const slide = (dir: -1 | 1) => scrollRef.current?.scrollBy({ left: dir * 440, behavior: "smooth" });

  return (
    <section className="game-strip" aria-label={`Featured ${gameWeekLabel(board.week!)} games`}>
      <div className="game-strip-head">
        <div className="game-strip-head-left">
          <strong>{gameWeekLabel(board.week!)}</strong>
          <small>{board.games.length} featured</small>
        </div>
        <div className="game-strip-controls">
          <button type="button" className="strip-arrow" aria-label="Scroll left" disabled={!canPrev} onClick={() => slide(-1)}>
            <ChevronLeft size={14} />
          </button>
          <button type="button" className="strip-arrow" aria-label="Scroll right" disabled={!canNext} onClick={() => slide(1)}>
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
      <div className="game-strip-scroll" ref={scrollRef} onScroll={updateScrollButtons}>
        {board.games.map((g) => {
          const awayProb = g.awayProbability;
          const homeProb = awayProb == null ? null : 1 - awayProb;
          const openGame = () =>
            onOpenMatchup({
              a: g.awayTeam.id,
              b: g.homeTeam.id,
              venue: g.neutral ? "neutral" : "b",
              fixtureId: g.id,
              date: g.date,
              awayName: g.awayName,
              homeName: g.homeName,
              neutral: g.neutral,
            });
          return (
            <article className="ticker-game" key={g.id}>
              <div className="ticker-time">
                <span>{kickoff(g.date)} ET</span>
                <button type="button" className="ticker-game-link" onClick={openGame} aria-label={`Open ${g.awayTeam.short} vs ${g.homeTeam.short}`}>
                  Game <ChevronRight size={11} />
                </button>
              </div>
              <div className="ticker-teams">
                <button type="button" className={`ticker-team${awayProb != null && awayProb > 0.5 ? " favored" : ""}`} onClick={() => onOpenTeam(g.awayTeam.id)}>
                  <Logo team={g.awayTeam} size={22} />
                  <strong>
                    <i>#{g.awayTeam.modelRank ?? g.awayTeam.rank}</i>
                    {g.awayTeam.abbr}
                  </strong>
                  <b>{awayProb == null ? "—" : pct(awayProb)}</b>
                </button>
                <button type="button" className={`ticker-team${homeProb != null && homeProb > 0.5 ? " favored" : ""}`} onClick={() => onOpenTeam(g.homeTeam.id)}>
                  <Logo team={g.homeTeam} size={22} />
                  <strong>
                    <i>#{g.homeTeam.modelRank ?? g.homeTeam.rank}</i>
                    {g.homeTeam.abbr}
                  </strong>
                  <b>{homeProb == null ? "—" : pct(homeProb)}</b>
                </button>
              </div>
              <div className="ticker-foot">
                <span className="ticker-venue">{g.neutral ? "Neutral" : `${g.homeTeam.abbr} home`}</span>
                {g.close && <span className="close-pill">Close</span>}
              </div>
              {awayProb != null && (
                <div className="ticker-prob" aria-hidden="true">
                  <i style={{ width: `${awayProb * 100}%`, background: g.awayTeam.color }} />
                  <i style={{ width: `${(1 - awayProb) * 100}%`, background: g.homeTeam.color }} />
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
