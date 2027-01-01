"use client";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { Report, Season } from "@/app/types";
import { Matchup } from "@/app/matchup";
import { asset } from "@/lib/paths";

type Defaults = { a: string; b: string; venue: "a" | "b" | "neutral"; label: string };
const storageKey = "saturday-lab-matchup";

export function MatchupPageClient() {
  const query = useSearchParams();
  const [data, setData] = useState<Season | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [defaults, setDefaults] = useState<Defaults | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const remember = useCallback((a: string, b: string, venue: "a" | "b" | "neutral") => {
    if (b !== "__choose__") localStorage.setItem(storageKey, JSON.stringify({ a, b, venue }));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const loadJson = (path: string) =>
      fetch(asset(path), { signal: controller.signal }).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      });

    Promise.all([loadJson("/data/2026.json"), loadJson("/data/report.json")])
      .then(([rawData, rawReport]) => {
        const season = rawData as Season;
        const snapshot = season.snapshots["99"];
        const valid = (id: string | null) => Boolean(id && snapshot.teams.some((t) => t.id === id));
        const qa = query.get("a");
        const qb = query.get("b");
        const qv = query.get("venue");
        const venue = qv === "a" || qv === "b" ? qv : "neutral";
        const ranked = snapshot.teams.slice().sort((x, y) => (x.modelRank ?? x.rank) - (y.modelRank ?? y.rank));
        let next: Defaults;
        if (valid(qa)) next = { a: qa!, b: valid(qb) && qb !== qa ? qb! : "__choose__", venue, label: valid(qb) && qb !== qa ? "Linked" : "Pick opponent" };
        else {
          let saved: Partial<Defaults> | null = null;
          try {
            saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Partial<Defaults> | null;
          } catch {}
          if (valid(saved?.a ?? null) && valid(saved?.b ?? null) && saved?.a !== saved?.b)
            next = { a: saved!.a!, b: saved!.b!, venue: saved?.venue === "a" || saved?.venue === "b" ? saved.venue : "neutral", label: "Recent" };
          else next = { a: ranked[0].id, b: ranked[1].id, venue: "neutral", label: "Top two" };
        }
        setError(false);
        setData(season);
        setReport(rawReport as Report);
        setDefaults(next);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(true);
      });
    return () => controller.abort();
  }, [query, attempt]);

  const retry = () => {
    setError(false);
    setData(null);
    setReport(null);
    setDefaults(null);
    setAttempt((n) => n + 1);
  };

  if (error) {
    return (
      <main>
        <div className="route-intro">
          <h1>Compare</h1>
        </div>
        <div className="notice notice-row" role="alert">
          <span>Matchup data could not load.</span>
          <Button variant="outline" size="sm" className="btn-on-dark" onClick={retry}>
            Retry
          </Button>
        </div>
      </main>
    );
  }

  if (!data || !report || !defaults) {
    return (
      <main>
        <div className="skeleton" style={{ height: 52, width: 220, marginBottom: 16 }} />
        <div className="skeleton" style={{ height: 320 }} />
      </main>
    );
  }

  const snapshot = data.snapshots["99"];
  return (
    <main className="matchup-page">
      <div className="route-intro">
        <h1>Compare</h1>
        <span className="status-pill">{defaults.label}</span>
      </div>
      <Matchup key={`${defaults.a}-${defaults.b}-${defaults.venue}`} data={data} snapshot={snapshot} report={report} initial={defaults.a} initialB={defaults.b} initialVenue={defaults.venue} week="99" onSelectionChange={remember} />
    </main>
  );
}
