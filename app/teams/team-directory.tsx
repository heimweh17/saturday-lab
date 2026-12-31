"use client";
import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import type { Season, Team } from "@/app/types";
import { asset } from "@/lib/paths";
import { teamPath } from "@/lib/routes";
import { Logo, pct, shortConf } from "@/app/ui";

const featured = ["87", "194", "333", "61", "251", "130", "57", "30"];

function TeamCard({ team }: { team: Team }) {
  return (
    <Link href={teamPath(team)} className="directory-team-card" style={{ "--team-color": team.color } as CSSProperties}>
      <Logo team={team} size={44} />
      <div>
        <span className="dir-meta">
          #{team.modelRank ?? team.rank} · {shortConf(team.conference)}
        </span>
        <h2>{team.short}</h2>
        <p>
          {team.wins}–{team.losses} · {pct(team.winIndex)}
        </p>
      </div>
      <ArrowRight size={15} />
    </Link>
  );
}

export function TeamDirectory() {
  const [data, setData] = useState<Season | null>(null);
  const [query, setQuery] = useState("");
  const [conference, setConference] = useState("all");
  const [error, setError] = useState(false);

  useEffect(() => {
    const c = new AbortController();
    fetch(asset("/data/2026.json"), { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((d) => setData(d as Season))
      .catch((e) => {
        if (e.name !== "AbortError") setError(true);
      });
    return () => c.abort();
  }, []);

  const teams = useMemo(() => data?.snapshots["99"].teams.slice().sort((a, b) => a.name.localeCompare(b.name)) ?? [], [data]);
  const conferences = useMemo(() => Array.from(new Set(teams.map((t) => t.conference))).sort(), [teams]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return teams.filter((t) => {
      if (conference !== "all" && t.conference !== conference) return false;
      if (!q) return true;
      return `${t.name} ${t.short} ${t.abbr} ${t.conference}`.toLowerCase().includes(q);
    });
  }, [query, conference, teams]);

  const isFiltered = Boolean(query.trim()) || conference !== "all";
  const popular = featured.map((id) => teams.find((t) => t.id === id)).filter((t): t is Team => Boolean(t));

  return (
    <main>
      <header className="route-intro">
        <h1>Teams</h1>
      </header>

      <section className="team-search-hero">
        <Search size={18} />
        <input
          aria-label="Search teams"
          placeholder="School, mascot, abbreviation or conference…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <span aria-live="polite">{isFiltered ? `${filtered.length}` : `${teams.length || 138} FBS`}</span>
      </section>

      {conferences.length > 0 && (
        <div className="conf-filter-row" role="group" aria-label="Conference filter">
          <button type="button" className={`filter-pill${conference === "all" ? " active" : ""}`} aria-pressed={conference === "all"} onClick={() => setConference("all")}>
            All
          </button>
          {conferences.map((conf) => (
            <button key={conf} type="button" className={`filter-pill${conference === conf ? " active" : ""}`} aria-pressed={conference === conf} onClick={() => setConference(conf)}>
              {shortConf(conf)}
            </button>
          ))}
        </div>
      )}

      {error ? (
        <div className="notice">Directory could not load.</div>
      ) : !data ? (
        <div className="team-directory-grid" aria-hidden="true">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="skeleton" style={{ height: 74 }} />
          ))}
        </div>
      ) : isFiltered ? (
        <section>
          <div className="directory-heading">
            <h2>{conference === "all" ? "Matches" : shortConf(conference)}</h2>
            <span>{filtered.length}</span>
          </div>
          <div className="team-directory-grid">
            {filtered.map((team) => (
              <TeamCard key={team.id} team={team} />
            ))}
          </div>
          {!filtered.length && (
            <div className="surface empty-state">
              <h2>No team found</h2>
            </div>
          )}
        </section>
      ) : (
        <>
          <section>
            <div className="directory-heading">
              <h2>Featured</h2>
            </div>
            <div className="team-directory-grid">
              {popular.map((team) => (
                <TeamCard key={team.id} team={team} />
              ))}
            </div>
          </section>
          <section>
            <div className="directory-heading">
              <h2>All FBS</h2>
              <span>A–Z · {teams.length}</span>
            </div>
            <div className="team-directory-grid">
              {teams.map((team) => (
                <TeamCard key={team.id} team={team} />
              ))}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
