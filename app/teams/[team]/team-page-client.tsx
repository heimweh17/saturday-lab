"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Manifest, Report, Season } from "@/app/types";
import { Scouting } from "@/app/scouting";
import { Picker, dateLabel, weekName } from "@/app/ui";
import { asset } from "@/lib/paths";
import { teamPath, teamSeasonPath } from "@/lib/routes";
import { fetchLiveFeed, type LiveFeed } from "@/lib/live-feed";

export function TeamPageClient({
  teamId,
  initialSeason,
  latestSeason,
  seasonRoutes,
  routePath,
}: {
  teamId: string;
  initialSeason: number;
  latestSeason: number;
  seasonRoutes: Record<string, string>;
  routePath: string;
}) {
  const router = useRouter();
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [data, setData] = useState<Season | null>(null);
  const [liveFeed, setLiveFeed] = useState<LiveFeed | null>(null);
  const [week, setWeek] = useState("99");
  const [error, setError] = useState("");
  const season = String(initialSeason);

  useEffect(() => {
    Promise.all([fetch(asset("/data/manifest.json")).then((r) => r.json()), fetch(asset("/data/report.json")).then((r) => r.json())])
      .then(([m, r]) => {
        setManifest(m as Manifest);
        setReport(r as Report);
      })
      .catch(() => setError("Team data could not load."));
  }, []);

  useEffect(() => {
    const c = new AbortController();
    fetch(asset(`/data/${season}.json`), { signal: c.signal })
      .then((r) => r.json())
      .then((d) => {
        setData(d as Season);
        setWeek("99");
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError("Season could not load.");
      });
    return () => c.abort();
  }, [season]);

  useEffect(() => {
    if (Number(season) !== latestSeason) return;
    const c = new AbortController();
    fetchLiveFeed(Number(season), c.signal)
      .then(setLiveFeed)
      .catch(() => {});
    return () => c.abort();
  }, [season, latestSeason]);

  const currentData = data?.season === Number(season) ? data : null;
  const snapshot = currentData?.snapshots[week];
  const team = snapshot?.teams.find((t) => t.id === teamId);
  const availableSeasons = Object.keys(seasonRoutes).map(Number);

  return (
    <main>
      <div className="context-toolbar">
        <div className="context-pickers">
          <Picker
            label="Season"
            value={season}
            onChange={(value) => {
              const path = seasonRoutes[value];
              if (path) router.push(path);
            }}
            options={(manifest?.seasons ?? availableSeasons)
              .filter((y) => availableSeasons.includes(y))
              .slice()
              .reverse()
              .map((y) => ({ value: String(y), label: String(y) }))}
          />
          {currentData && <Picker label="Week" value={week} onChange={setWeek} options={currentData.weeks.map((w) => ({ value: String(w), label: weekName(w) }))} />}
          {snapshot && (
            <Picker
              label="Team"
              value={teamId}
              onChange={(id) => {
                const next = snapshot.teams.find((t) => t.id === id);
                if (next) router.push(Number(season) === latestSeason ? teamPath(next) : teamSeasonPath(next, Number(season)));
              }}
              options={snapshot.teams
                .slice()
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((t) => ({ value: t.id, label: t.name }))}
            />
          )}
        </div>
        {snapshot && (
          <div className="snapshot-note">
            Through <strong>{dateLabel(snapshot.through)}</strong>
          </div>
        )}
      </div>

      {error ? (
        <div className="notice">{error}</div>
      ) : !currentData || !report || !snapshot ? (
        <div>
          <div className="skeleton" style={{ height: 140, marginBottom: 14 }} />
          <div className="skeleton" style={{ height: 42, marginBottom: 14 }} />
          <div className="skeleton" style={{ height: 300 }} />
        </div>
      ) : !team ? (
        <section className="surface empty-state">
          <h1>Not in {season} FBS</h1>
        </section>
      ) : (
        <Scouting
          key={`${season}-${week}-${teamId}`}
          config={report.config}
          data={currentData}
          snapshot={snapshot}
          week={week}
          latestSeason={latestSeason}
          liveFeed={liveFeed?.season === currentData.season ? liveFeed : null}
          routePath={routePath}
          selected={teamId}
          onSelect={(id) => {
            const next = snapshot.teams.find((t) => t.id === id);
            if (next) router.push(Number(season) === latestSeason ? teamPath(next) : teamSeasonPath(next, Number(season)));
          }}
          onCompare={(id) => router.push(`/matchup/?a=${id}`)}
        />
      )}
    </main>
  );
}
