"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownToLine, Search } from "lucide-react";
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { Team, Season, Manifest } from "./types";
import { Picker, Logo, signed, pct, dateLabel, weekName, shortConf, download } from "./ui";
import { StrengthMap } from "./strength-map";
import { GameStrip } from "./game-strip";
import { SnapshotPulse } from "./snapshot-pulse";
import { TopFiveBento } from "./top-five-bento";
import { asset } from "@/lib/paths";
import { rankingsPath, teamPath, teamSeasonPath } from "@/lib/routes";
import { gamePathFrom, rememberGameOrigin } from "@/lib/game-navigation";

const rankingDate = (through: string | null | undefined) => {
  if (!through) return "—";
  const date = new Date(through);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
};

function RankingsSkeleton() {
  return (
    <div className="rankings-route" aria-hidden="true">
      <div className="ranking-panel" style={{ padding: 16 }}>
        <div className="skeleton-paper" style={{ height: 34, marginBottom: 12 }} />
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="skeleton-paper" style={{ height: 40, marginBottom: 8 }} />
        ))}
      </div>
      <div className="rankings-rail">
        <div className="skeleton" style={{ height: 420 }} />
        <div className="skeleton" style={{ height: 220 }} />
      </div>
    </div>
  );
}

export function RankingsClient({
  initialSeason,
  initialWeek,
  latestSeason,
  routePath,
}: {
  initialSeason: number;
  initialWeek: number;
  latestSeason: number;
  routePath: string;
}) {
  const router = useRouter();
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [data, setData] = useState<Season | null>(null);
  const [advanced, setAdvanced] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [search, setSearch] = useState("");
  const [conference, setConference] = useState("all");
  const [sort, setSort] = useState("winIndex");
  const [error, setError] = useState("");
  const season = String(initialSeason);
  const week = String(initialWeek);

  useEffect(() => {
    fetch(asset("/data/manifest.json"))
      .then((r) => r.json())
      .then((m) => setManifest(m as Manifest))
      .catch(() => setError("Data could not load."));
  }, []);

  useEffect(() => {
    const c = new AbortController();
    fetch(asset(`/data/${season}.json`), { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((d) => setData(d as Season))
      .catch((e) => {
        if (e.name !== "AbortError") setError("Season could not load.");
      });
    return () => c.abort();
  }, [season]);

  const currentData = data?.season === Number(season) ? data : null;
  const snapshot = currentData?.snapshots[week];
  const teams = useMemo(() => snapshot?.teams ?? [], [snapshot]);
  const visible = useMemo(
    () =>
      teams
        .filter(
          (t) =>
            (conference === "all" || t.conference === conference) &&
            `${t.name} ${t.short} ${t.abbr}`.toLowerCase().includes(search.toLowerCase())
        )
        .sort(
          (a, b) =>
            Number(b[sort as keyof Team] ?? (sort === "winIndex" ? b.power : -999)) -
            Number(a[sort as keyof Team] ?? (sort === "winIndex" ? a.power : -999))
        ),
    [teams, conference, search, sort]
  );

  const isFiltered = Boolean(search) || conference !== "all" || sort !== "winIndex";
  const displayed = showAll || isFiltered ? visible : visible.slice(0, 25);

  const openTeam = (id: string) => {
    const team = teams.find((t) => t.id === id);
    if (team) router.push(initialSeason === latestSeason ? teamPath(team) : teamSeasonPath(team, initialSeason));
  };

  useEffect(() => {
    const context = (
      document as unknown as {
        modelContext?: { registerTool: (t: unknown, o: { signal: AbortSignal }) => unknown };
      }
    ).modelContext;
    if (!context?.registerTool || !snapshot) return;
    const life = new AbortController();
    try {
      Promise.resolve(
        context.registerTool(
          {
            name: "get_football_rankings",
            description: "Read the current season and week model rankings and neutral win indices.",
            inputSchema: { type: "object", properties: {}, additionalProperties: false },
            annotations: { readOnlyHint: true },
            execute: () => ({
              season: Number(season),
              week: Number(week),
              teams: snapshot.teams.map((t) => ({
                id: t.id,
                name: t.name,
                rank: t.modelRank ?? t.rank,
                winIndex: t.winIndex ?? null,
                scoringPower: t.power,
              })),
            }),
          },
          { signal: life.signal }
        )
      ).catch(() => {});
    } catch {}
    return () => life.abort();
  }, [snapshot, season, week]);

  const isCurrent = initialSeason === latestSeason && initialWeek === 99;
  const cols: Array<[string, string, boolean]> = advanced
    ? [
        ["winIndex", "Strength", false],
        ["power", "Net", true],
        ["offense", "Off", true],
        ["defense", "Def", true],
        ["sos", "SOS", true],
      ]
    : [
        ["offense", "Off", true],
        ["defense", "Def", true],
        ["winIndex", "Strength", false],
      ];

  return (
    <div className="rankings-layout">
      <main>
        <div className="rankings-heading">
          <h1>{initialSeason} Rankings</h1>
          <div className="flex items-center gap-2.5 flex-wrap">
            {snapshot && (
              <span className={`status-pill${isCurrent ? "" : " archived"}`}>
                <i aria-hidden="true" />
                {isCurrent ? `Updated ${rankingDate(snapshot.through)}` : weekName(initialWeek)}
              </span>
            )}
            <Button
              variant="outline"
              size="sm"
              className="btn-on-dark"
              disabled={!visible.length}
              onClick={() => download(`saturday-rankings-${season}-${week}.csv`, visible)}
            >
              <ArrowDownToLine size={14} /> CSV
            </Button>
          </div>
        </div>

        <div className="context-toolbar">
          <div className="context-pickers">
            <Picker
              label="Season"
              value={season}
              onChange={(v) => {
                setError("");
                setConference("all");
                router.push(rankingsPath(Number(v), latestSeason));
              }}
              options={(manifest?.seasons ?? [latestSeason])
                .slice()
                .reverse()
                .map((y) => ({ value: String(y), label: String(y) }))}
            />
            <Picker
              label="Week"
              value={week}
              onChange={(v) => router.push(rankingsPath(initialSeason, latestSeason, Number(v)))}
              options={(currentData?.weeks ?? [99]).map((w) => ({ value: String(w), label: weekName(w) }))}
            />
          </div>
          {snapshot && (
            <div className="snapshot-note">
              <span>
                Through <strong>{dateLabel(snapshot.through)}</strong>
              </span>
              <span>·</span>
              <span>{teams.length} FBS</span>
            </div>
          )}
        </div>

        {snapshot && !error && <TopFiveBento teams={teams} onSelect={openTeam} />}

        {initialWeek === 99 && currentData && (
          <div className="inline-marquee-wrap">
            <GameStrip
              data={currentData}
              onOpenTeam={openTeam}
              onOpenMatchup={(game) => {
                if (game.fixtureId && game.awayName && game.homeName) {
                  const source = { path: routePath, label: `${initialSeason} ${weekName(initialWeek)}` };
                  const href = gamePathFrom(
                    {
                      id: game.fixtureId,
                      week: game.week,
                      season: currentData.season,
                      awayName: game.awayName,
                      homeName: game.homeName,
                      neutral: Boolean(game.neutral),
                    },
                    source
                  );
                  rememberGameOrigin(href, source);
                  router.push(href);
                }
              }}
            />
          </div>
        )}

        {error ? (
          <div className="notice" role="alert">
            {error}
          </div>
        ) : !snapshot ? (
          <div role="status" aria-label="Loading rankings">
            <RankingsSkeleton />
          </div>
        ) : (
          <div className="rankings-route">
            <section className="ranking-panel" aria-label="FBS rankings table">
              <div className="ranking-panel-head">
                <div className="ranking-search-wrap">
                  <Search size={15} />
                  <Input
                    aria-label="Find a team"
                    placeholder="Find a team…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <Picker
                  label="Conference"
                  value={conference}
                  onChange={setConference}
                  options={[
                    { value: "all", label: "All conferences" },
                    ...Array.from(new Set(teams.map((t) => t.conference)))
                      .sort()
                      .map((c) => ({ value: c, label: shortConf(c) })),
                  ]}
                />
              </div>

              <div className="ranking-options">
                <span>{isFiltered ? `${visible.length} shown` : showAll ? `All ${visible.length}` : "Top 25"}</span>
                <div className="segmented-toggle" role="group" aria-label="Columns">
                  <button
                    type="button"
                    aria-pressed={!advanced}
                    onClick={() => {
                      setAdvanced(false);
                      if (!["winIndex", "offense", "defense"].includes(sort)) setSort("winIndex");
                    }}
                  >
                    Compact
                  </button>
                  <button
                    type="button"
                    aria-pressed={advanced}
                    onClick={() => {
                      setAdvanced(true);
                      setSort("winIndex");
                    }}
                  >
                    Full
                  </button>
                </div>
              </div>

              <Table className="ranking-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>Team</TableHead>
                    {cols.map(([k, l, hideMobile]) => (
                      <TableHead key={k} className={`col-num${hideMobile ? " hide-mobile-col" : ""}`}>
                        <button
                          type="button"
                          className={sort === k ? "sort-active" : ""}
                          onClick={() => setSort(k)}
                          aria-label={`Sort by ${l}`}
                        >
                          {l}
                          {sort === k ? " ↓" : ""}
                        </button>
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {displayed.map((t) => {
                    const rank = t.modelRank ?? t.rank;
                    const chg = t.modelChange ?? t.change;
                    const s = t.winIndex ?? 0;
                    return (
                      <TableRow key={t.id}>
                        <TableCell>
                          <div className="rank-cell">
                            <span className={`rank-badge${rank <= 5 ? " top5" : ""}`}>{rank}</span>
                            <span className={`delta-pill ${chg > 0 ? "up" : chg < 0 ? "down" : "flat"}`}>
                              {chg ? `${chg > 0 ? "▲" : "▼"}${Math.abs(chg)}` : "—"}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <button type="button" className="team-cell" onClick={() => openTeam(t.id)}>
                            <span className="team-cell-bar" style={{ background: t.color || "#556a62" }} aria-hidden="true" />
                            <Logo team={t} size={30} />
                            <span className="team-cell-name">
                              <strong>{t.short}</strong>
                              <small>
                                {t.wins}–{t.losses} · {shortConf(t.conference)}
                              </small>
                            </span>
                          </button>
                        </TableCell>
                        {cols.map(([k, , hideMobile]) => {
                          const isSorted = sort === k;
                          if (k === "winIndex") {
                            return (
                              <TableCell key={k} className={`col-num${isSorted ? " sorted-col" : ""}`}>
                                <div className="strength-cell">
                                  <span className="power-number">{pct(t.winIndex)}</span>
                                  <span className="strength-track" aria-hidden="true">
                                    <i
                                      style={{
                                        width: `${Math.max(4, Math.min(100, s * 100))}%`,
                                        background: rank <= 25 ? t.color || "var(--orange)" : "#7f8f88",
                                      }}
                                    />
                                  </span>
                                </div>
                              </TableCell>
                            );
                          }
                          const val = Number(t[k as keyof Team] ?? 0);
                          const toned = k === "offense" || k === "defense" ? (val >= 8 ? " hi" : val <= -8 ? " lo" : "") : "";
                          return (
                            <TableCell key={k} className={`col-num${hideMobile ? " hide-mobile-col" : ""}${isSorted ? " sorted-col" : ""}`}>
                              <span className={`metric-num${toned}`}>{signed(val)}</span>
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              {!displayed.length && (
                <div className="empty" role="status">
                  No matches.{" "}
                  <button
                    type="button"
                    className="reset-filters"
                    onClick={() => {
                      setSearch("");
                      setConference("all");
                    }}
                  >
                    Reset
                  </button>
                </div>
              )}

              {!isFiltered && visible.length > 25 && (
                <button type="button" className="show-all-rankings" onClick={() => setShowAll(!showAll)}>
                  {showAll ? "Top 25 only" : `All ${visible.length} FBS teams`}
                </button>
              )}
            </section>

            <aside className="rankings-rail" aria-label="Efficiency map and weekly movers">
              <StrengthMap teams={teams} onSelect={openTeam} />
              <SnapshotPulse teams={teams} onSelect={openTeam} onTrends={() => router.push("/rank-trends/")} />
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
