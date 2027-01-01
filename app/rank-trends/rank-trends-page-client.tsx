"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { Season } from "@/app/types";
import { RankTrends } from "@/app/rank-trends";
import { asset } from "@/lib/paths";
import { teamPath } from "@/lib/routes";

export function RankTrendsPageClient() {
  const router = useRouter();
  const [data, setData] = useState<Season | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch(asset("/data/2026.json"), { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        setError(false);
        setData(d as Season);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(true);
      });
    return () => controller.abort();
  }, [attempt]);

  const retry = () => {
    setError(false);
    setData(null);
    setAttempt((n) => n + 1);
  };

  return (
    <main>
      {error ? (
        <div className="notice notice-row" role="alert">
          <span>Ranking history could not load.</span>
          <Button variant="outline" size="sm" className="btn-on-dark" onClick={retry}>
            Retry
          </Button>
        </div>
      ) : data ? (
        <RankTrends
          data={data}
          onOpenTeam={(id) => {
            const team = data.snapshots["99"].teams.find((t) => t.id === id);
            if (team) router.push(teamPath(team));
          }}
        />
      ) : (
        <div className="loading">Loading ranking history…</div>
      )}
    </main>
  );
}
