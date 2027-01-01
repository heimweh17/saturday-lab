"use client";
import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowDownToLine, ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from "@/components/ui/table";
import type { Team, Season, Snapshot, Report } from "./types";
import { Picker, SearchPicker, Logo, signed, fixed, pct, dateLabel, download } from "./ui";
import { modelPredict, featureNames } from "@/lib/model";
import { predict } from "@/lib/predict";
import { teamPath } from "@/lib/routes";
import { fullModelScore } from "@/lib/projected-score";

export function Matchup({
  data,
  snapshot,
  report,
  initial,
  initialB,
  initialVenue = "neutral",
  fixtureDate,
  week,
  onSelectionChange,
}: {
  data: Season;
  snapshot: Snapshot;
  report: Report;
  initial: string;
  initialB?: string;
  initialVenue?: "a" | "b" | "neutral";
  fixtureDate?: string;
  week: string;
  onSelectionChange?: (a: string, b: string, venue: "a" | "b" | "neutral") => void;
}) {
  const fallbackB = initial === "333" ? "194" : "333";
  const [aid, setA] = useState(initial);
  const [bid, setB] = useState(initialB ?? fallbackB);
  const [venue, setVenue] = useState<"a" | "b" | "neutral">(initialVenue);
  const [gameDate, setGameDate] = useState<string | undefined>(fixtureDate);

  const a = snapshot.teams.find((t) => t.id === aid) ?? snapshot.teams[0];
  const b = snapshot.teams.find((t) => t.id === bid);

  useEffect(() => {
    onSelectionChange?.(aid, bid, venue);
  }, [aid, bid, venue, onSelectionChange]);

  const result = useMemo(
    () => (!b || a.id === b.id ? null : predict(a, b, snapshot.mu, venue, data.scoringConfig ?? report.config)),
    [a, b, snapshot.mu, venue, report.config, data.scoringConfig]
  );

  const r = result;
  const official =
    b && a.modelState && b.modelState && data.model
      ? modelPredict(a.modelState, b.modelState, venue === "neutral" ? 0 : venue === "a" ? 1 : -1, data.model, gameDate)
      : null;
  const probability = official?.probability ?? r?.probability;
  const projected = r && probability != null ? fullModelScore(probability, r.aScore, r.bScore) : null;
  const opts = snapshot.teams
    .slice()
    .sort((x, y) => x.name.localeCompare(y.name))
    .map((t) => ({ value: t.id, label: t.name }));
  const history = b ? data.games.filter((g) => ((g.home === a.id && g.away === b.id) || (g.home === b.id && g.away === a.id)) && snapshot.through && g.date <= snapshot.through) : [];

  const comps: {
    label: string;
    value: (team: Team) => number | null | undefined;
    higher: boolean;
    format: "rank" | "percent" | "d1" | "d2" | "d3" | "signed1";
    offset?: number;
  }[] = [
    { label: "National rank", value: (t) => t.modelRank ?? t.rank, higher: false, format: "rank" },
    { label: "Strength", value: (t) => t.winIndex, higher: true, format: "percent" },
    { label: "Net power", value: (t) => t.power, higher: true, format: "signed1", offset: 40 },
    { label: "Adj. offense", value: (t) => t.offense, higher: true, format: "signed1", offset: 30 },
    { label: "Adj. defense", value: (t) => t.defense, higher: true, format: "signed1", offset: 30 },
    { label: "SOS", value: (t) => t.sos, higher: true, format: "signed1", offset: 20 },
    { label: "Net EPA / play", value: (t) => t.modelState?.q?.[1], higher: true, format: "d3", offset: 0.4 },
    { label: "1st-down creation", value: (t) => t.modelState?.q?.[8], higher: true, format: "d3", offset: 0.2 },
    { label: "Passing EPA", value: (t) => t.modelState?.q?.[9], higher: true, format: "d3", offset: 0.4 },
    { label: "Rushing EPA", value: (t) => t.modelState?.q?.[10], higher: true, format: "d3", offset: 0.4 },
    { label: "Adj. yds / play", value: (t) => t.modelState?.q?.[11], higher: true, format: "d2", offset: 2 },
    { label: "Explosive rate", value: (t) => t.modelState?.q?.[12], higher: true, format: "d3", offset: 0.2 },
    { label: "Points / gm", value: (t) => t.pf, higher: true, format: "d1" },
    { label: "Allowed / gm", value: (t) => t.pa, higher: false, format: "d1" },
    { label: "Total yds / gm", value: (t) => t.yards, higher: true, format: "d1" },
    { label: "Yds allowed / gm", value: (t) => t.yardsAllowed, higher: false, format: "d1" },
    { label: "3rd-down %", value: (t) => t.thirdDown, higher: true, format: "percent" },
    { label: "Turnovers / gm", value: (t) => t.turnovers, higher: false, format: "d1" },
  ];

  const displayMetric = (value: number | null | undefined, format: (typeof comps)[number]["format"]) => {
    if (format === "rank") return value == null ? "—" : `#${value}`;
    if (format === "percent") return pct(value);
    if (format === "signed1") return signed(value ?? null, 1);
    if (format === "d1") return fixed(value, 1);
    if (format === "d2") return fixed(value, 2);
    return fixed(value, 3);
  };

  return (
    <>
      <section className="matchup-setup">
        <div className="section-heading">
          <h2>Matchup</h2>
          <Button
            variant="outline"
            size="sm"
            disabled={!r}
            onClick={() =>
              r &&
              download("saturday-matchup.csv", [
                { season: data.season, week, ...r, projectedAScore: projected?.aScore, projectedBScore: projected?.bScore, projectedMargin: projected?.margin, probability, modelVersion: data.model?.version },
              ])
            }
          >
            <ArrowDownToLine size={14} /> CSV
          </Button>
        </div>
        <div className="matchup-controls">
          <SearchPicker
            label="Team A"
            value={a.id}
            onChange={(v) => {
              setA(v);
              setGameDate(undefined);
            }}
            options={opts}
          />
          <Button
            variant="outline"
            className="matchup-swap-btn"
            aria-label="Swap teams"
            disabled={!b}
            onClick={() => {
              if (!b) return;
              setA(b.id);
              setB(a.id);
              setVenue(venue === "a" ? "b" : venue === "b" ? "a" : "neutral");
            }}
          >
            <ArrowLeftRight size={16} />
          </Button>
          <SearchPicker
            label="Team B"
            value={bid}
            onChange={(v) => {
              setB(v);
              setGameDate(undefined);
            }}
            options={opts}
            placeholder="Choose opponent…"
          />
          <Picker
            label="Venue"
            value={venue}
            onChange={(v) => {
              setVenue(v as typeof venue);
              setGameDate(undefined);
            }}
            options={[
              { value: "neutral", label: "Neutral" },
              { value: "a", label: `${a.short} home` },
              { value: "b", label: `${b?.short ?? "Team B"} home` },
            ]}
          />
        </div>
      </section>

      {!b ? (
        <section className="surface matchup-empty">
          <span className="eyebrow">Team A</span>
          <h2>{a.name}</h2>
          <p className="subcopy" style={{ marginInline: "auto" }}>Select an opponent above.</p>
        </section>
      ) : !r || !projected ? (
        <div className="notice">Pick two different teams.</div>
      ) : (
        <>
          <section className="matchup-scoreboard" style={{ "--away-color": a.color, "--home-color": b.color } as CSSProperties}>
            <Link href={teamPath(a)} className="matchup-team">
              <Logo team={a} size={78} onDark />
              <span>
                #{a.modelRank ?? a.rank} · {a.wins}–{a.losses}
              </span>
              <h2>{a.short}</h2>
              <strong>{pct(probability ?? 0)}</strong>
              <small>Team →</small>
            </Link>
            <div className="matchup-center">
              <span>Expected</span>
              <h2>
                {projected.aScore.toFixed(1)}–{projected.bScore.toFixed(1)}
              </h2>
              <p>{Math.abs((probability ?? 0.5) - 0.5) < 0.1 ? "Close" : `${(probability ?? 0) >= 0.5 ? a.short : b.short} by ${Math.abs(projected.margin).toFixed(1)}`}</p>
              <small>{venue === "neutral" ? "Neutral" : `${venue === "a" ? a.short : b.short} home`}</small>
            </div>
            <Link href={teamPath(b)} className="matchup-team">
              <Logo team={b} size={78} onDark />
              <span>
                #{b.modelRank ?? b.rank} · {b.wins}–{b.losses}
              </span>
              <h2>{b.short}</h2>
              <strong>{pct(1 - (probability ?? 0))}</strong>
              <small>Team →</small>
            </Link>
            <div className="probability-track" aria-hidden="true">
              <span style={{ width: `${(probability ?? 0) * 100}%`, background: a.color }} />
              <span style={{ flex: 1, background: b.color }} />
            </div>
          </section>

          <p className="model-status">
            {gameDate ? `Scheduled ${dateLabel(gameDate)}.` : "Equal rest assumed."}
          </p>

          <details className="advanced-details">
            <summary>Model breakdown</summary>
            {official && (
              <section className="surface">
                <h3>Log-odds contributions</h3>
                <dl className="stat-list">
                  {official.contributions.map(
                    (value, i) =>
                      data.model?.coefficients[i] !== 0 && (
                        <div key={i}>
                          <dt>{data.model?.featureNames?.[i] ?? featureNames[i]}</dt>
                          <dd>{signed(value, 3)}</dd>
                        </div>
                      )
                  )}
                </dl>
              </section>
            )}
            <div className="two-col">
              <section className="surface">
                <h3>Scoring baseline</h3>
                <div className="contributions">
                  {[
                    ["Offense", r.offenseEdge],
                    ["Defense", r.defenseEdge],
                    ["Venue", r.homeEdge],
                    ["Baseline", r.margin],
                  ].map(([label, v]) => (
                    <div key={label}>
                      <span>{label}</span>
                      <div className="contribution-bar">
                        <i style={{ width: `${Math.min(100, (Math.abs(Number(v)) / 35) * 100)}%`, background: Number(v) >= 0 ? "var(--win)" : "var(--loss)" }} />
                      </div>
                      <strong>{signed(Number(v))}</strong>
                    </div>
                  ))}
                </div>
              </section>
              <section className="surface uncertainty">
                <h3>Historical error (80%)</h3>
                <p className="subcopy">2024–25 absolute margin error ≤ <strong>{report.residual80.toFixed(1)} pts</strong>.</p>
                <div className="error-range">
                  <span>{signed(projected.margin - report.residual80)}</span>
                  <div />
                  <strong>{signed(projected.margin)}</strong>
                  <div />
                  <span>{signed(projected.margin + report.residual80)}</span>
                </div>
              </section>
            </div>
          </details>

          <section className="surface compare-surface">
            <div className="panel-title">
              <h2>Head-to-head</h2>
              <span className="surface-chip">
                {a.wins}–{a.losses} vs. {b.wins}–{b.losses}
              </span>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Metric</TableHead>
                  <TableHead className="text-right">{a.abbr}</TableHead>
                  <TableHead className="compare-bar-cell text-center">Edge</TableHead>
                  <TableHead className="text-right">{b.abbr}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {comps.map((metric) => {
                  const av = metric.value(a);
                  const bv = metric.value(b);
                  const aWin = av != null && bv != null && (metric.higher ? av > bv : av < bv);
                  const bWin = av != null && bv != null && (metric.higher ? bv > av : bv < av);
                  const off = metric.offset ?? 0;
                  const va = Math.max(0, (av ?? 0) + off);
                  const vb = Math.max(0, (bv ?? 0) + off);
                  const sum = va + vb || 1;
                  const aPct = metric.higher ? (va / sum) * 100 : (vb / sum) * 100;
                  return (
                    <TableRow key={metric.label}>
                      <TableCell>
                        <strong>{metric.label}</strong>
                      </TableCell>
                      <TableCell className={`text-right compare-val${aWin ? " comparison-best" : ""}`}>{displayMetric(av, metric.format)}</TableCell>
                      <TableCell className="compare-bar-cell">
                        <div className="compare-track" aria-hidden="true">
                          <span style={{ width: `${aPct}%`, background: a.color }} />
                          <span style={{ flex: 1, background: b.color }} />
                        </div>
                      </TableCell>
                      <TableCell className={`text-right compare-val${bWin ? " comparison-best" : ""}`}>{displayMetric(bv, metric.format)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </section>

          {history.length > 0 && (
            <section className="surface">
              <h2>This season</h2>
              {history.map((g) => (
                <p className="meeting" key={g.id} style={{ padding: "10px 0", borderBottom: "1px solid var(--paper-line)", fontSize: 14 }}>
                  {dateLabel(g.date)} · <strong>{g.awayName} {g.as}</strong> at <strong>{g.homeName} {g.hs}</strong>
                  {g.neutral ? " (Neutral)" : ""}
                </p>
              ))}
            </section>
          )}
        </>
      )}
    </>
  );
}
