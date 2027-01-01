"use client";
import { useEffect, useState } from "react";
import { asset } from "@/lib/paths";
import { pct, download, Picker, dateLabel } from "./ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from "@/components/ui/table";
import type { Season } from "./types";

type Scores = { n: number; accuracy: number; brier: number; logLoss: number };
type Rating = { talentMode: string; talentPrior: number; weight: string; method: string; carry: number; lam: number; memory: number; decay: number };
type Candidate = Scores & { passerTreatment: string; ratingConfig: Rating; bundle: string; ridge: number };
type FpiRow = { id: string; name: string; rank: number; fpi: number; previousRank: number; v5Rank?: number; modelRank: number; gap: number };
type CurrentAnnual = { selected: { bundle: string; ridge: number; indices: number[] }; validationYears: number[]; trainingThrough: number };
type Stability = {
  promotionGate: {
    pooledLogLossImprovement: number;
    pooledAccuracyDelta: number;
    completeSeasonGuard: boolean;
    passed: boolean;
    bootstrap: { blocks: number; repetitions: number; probabilityLowerLogLoss: number; meanDelta: number; p05: number; p95: number };
  };
  pooled2024To2025: { candidate: Scores; v5: Scores };
  scope: string;
};
type ModelReport = {
  cohortAblation: { targetSeason: number; mode: string; bestValidationLogLoss: number; candidates: number }[];
  passerCoverage: { season: number; validatedTeamGameGroups: number; rejectedTeamGameGroups: number }[];
  firstStageEvaluation: (Scores & { season: number })[];
  candidateCount: number;
  scope: string;
  protocolSha256: string;
  annual: Record<string, { selected: Candidate; validationYears: number[]; trainingThrough: number }>;
  currentAnnual?: Record<string, CurrentAnnual>;
  stabilityResearch: Stability;
  searches: { targetSeason: number; candidates: Candidate[] }[];
  evaluation: (Scores & { season: number; model: string })[];
  coverage: { year: number; games: number; epaPairedGames: number; talentTeams: number; teams: number }[];
  fpiComparison: {
    note: string;
    excludedFlaggedRows: number;
    matchedGames: { season: number; n: number; fpiPickAccuracy: number | null; newAccuracy: number | null; previousAccuracy: number | null; originalAccuracy: number | null; v3Accuracy: number | null }[];
    rankMetrics: Record<string, { meanAbsoluteRankGap: number; spearman: number }>;
    teams: FpiRow[];
  };
};

const percent = (n: number) => `${(n * 100).toFixed(2)}%`;

export function ModelAudit({ data }: { data: Season }) {
  const [report, setReport] = useState<ModelReport | null>(null);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [fpiSearch, setFpiSearch] = useState("");

  useEffect(() => {
    let active = true;
    fetch(asset("/data/model.json"))
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((d) => {
        if (active) setReport(d as ModelReport);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!report) {
    return (
      <section className="surface">
        <h2>Model audit</h2>
        <p className="subcopy">{error ? "Research data could not load." : "Loading…"}</p>
      </section>
    );
  }

  const annual = report.currentAnnual?.[String(data.season)];
  const evaluation = report.evaluation.filter((r) => r.season === data.season);
  const currentEvaluation = evaluation.find((r) => r.model === "Saturday model v6");
  const gate = report.stabilityResearch.promotionGate;
  const rows = data.predictions.filter(
    (p) =>
      `${p.homeName} ${p.awayName}`.toLowerCase().includes(search.toLowerCase()) &&
      (filter === "all" || (filter === "miss" && (p.prob >= 0.5) !== Boolean(p.outcome)) || (filter === "upset" && (p.outcome ? p.prob : 1 - p.prob) < 0.35))
  );
  const maxPage = Math.max(0, Math.ceil(rows.length / 30) - 1);
  const current = Math.min(page, maxPage);
  const bins = Array.from({ length: 10 }, (_, i) => {
    const rr = data.predictions.filter((p) => Math.min(9, Math.floor(p.prob * 10)) === i);
    return { i, n: rr.length, p: rr.length ? rr.reduce((s, r) => s + r.prob, 0) / rr.length : 0, y: rr.length ? rr.reduce((s, r) => s + r.outcome, 0) / rr.length : 0 };
  });
  const fpi = report.fpiComparison;
  const fp = fpi.matchedGames.find((r) => r.season === data.season);
  const gapRows = [...fpi.teams].filter((t) => t.name.toLowerCase().includes(fpiSearch.toLowerCase())).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));

  // Calibration curve SVG coordinates
  const cw = 640, ch = 260, cl = 48, cr = 616, ct = 18, cb = 224;
  const cx = (v: number) => cl + v * (cr - cl);
  const cy = (v: number) => cb - v * (cb - ct);

  return (
    <>
      <section className="surface" style={{ borderTop: "3px solid var(--orange)" }}>
        <div className="panel-title">
          <div>
            <p className="eyebrow">Production model · v6</p>
            <h2>Validation summary</h2>
          </div>
          <Button variant="outline" size="sm" onClick={() => download(`model-predictions-${data.season}.csv`, data.predictions)}>
            Export CSV
          </Button>
        </div>
        <p className="subcopy">
          Causal time-ordered logistic model using opponent-adjusted scoring, first-down creation, rushing EPA, yards per play, observed passer history, home field and rest difference.
        </p>
        {annual ? (
          <div className="timeline">
            <div>
              <strong>{annual.validationYears.join(" / ")}</strong>
              <span>Inner validation</span>
            </div>
            <div>
              <strong>Through {annual.trainingThrough}</strong>
              <span>Coefficient fit</span>
            </div>
            <div>
              <strong>{data.season}</strong>
              <span>Outer evaluation</span>
            </div>
          </div>
        ) : (
          <p className="subcopy">2018–2022 retain exploratory archive forecasts.</p>
        )}
        {currentEvaluation && (
          <div className="forecast-summary">
            <div>
              <strong>{percent(currentEvaluation.accuracy)}</strong>
              <span>Winner accuracy</span>
              <small>{currentEvaluation.n} FBS games</small>
            </div>
            <div>
              <strong>{currentEvaluation.brier.toFixed(3)}</strong>
              <span>Brier score</span>
              <small>Lower is better</small>
            </div>
            <div>
              <strong>{currentEvaluation.logLoss.toFixed(3)}</strong>
              <span>Log loss</span>
              <small>{data.season === 2026 ? "Partial season" : "Complete season"}</small>
            </div>
          </div>
        )}
        <p className="callout">
          <strong>Decision:</strong> Retain v6. Compact bundles, stronger ridge, confidence shrinkage and nonlinear rest all trailed released v6 in time-ordered validation.
        </p>
        <details className="research-archive">
          <summary>Validation history &amp; archived comparisons</summary>
          <p className="subcopy">Nine documented stages tested recruiting placement, prior strength, roster cohorts, passer history, play features, opponent adjustment, durability, home field, overlap, confidence and rest.</p>
          <Table>
            <TableHeader>
              <TableRow>
                {["Model", "Games", "Accuracy", "Brier", "Log loss"].map((x) => (
                  <TableHead key={x}>{x}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {evaluation.map((r) => (
                <TableRow key={r.model}>
                  <TableCell>{r.model}</TableCell>
                  <TableCell>{r.n}</TableCell>
                  <TableCell>{percent(r.accuracy)}</TableCell>
                  <TableCell>{r.brier.toFixed(4)}</TableCell>
                  <TableCell>{r.logLoss.toFixed(4)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Table>
            <TableHeader>
              <TableRow>
                {["2024–2025 pooled", "V6", "V5", "Change"].map((x) => (
                  <TableHead key={x}>{x}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>Log loss</TableCell>
                <TableCell>{report.stabilityResearch.pooled2024To2025.candidate.logLoss.toFixed(5)}</TableCell>
                <TableCell>{report.stabilityResearch.pooled2024To2025.v5.logLoss.toFixed(5)}</TableCell>
                <TableCell>{(-gate.pooledLogLossImprovement).toFixed(5)}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Accuracy</TableCell>
                <TableCell>{percent(report.stabilityResearch.pooled2024To2025.candidate.accuracy)}</TableCell>
                <TableCell>{percent(report.stabilityResearch.pooled2024To2025.v5.accuracy)}</TableCell>
                <TableCell>
                  {gate.pooledAccuracyDelta >= 0 ? "+" : ""}
                  {(gate.pooledAccuracyDelta * 100).toFixed(2)} pp
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
          <p className="fine-print">
            Week-block bootstrap: {(gate.bootstrap.probabilityLowerLogLoss * 100).toFixed(1)}% favored v6 (90% threshold). Files:{" "}
            <a href={asset("/data/research-stage1.json")} download>S1</a> / <a href={asset("/data/research-stage2.json")} download>S2</a> / <a href={asset("/data/research-stage3.json")} download>S3</a> /{" "}
            <a href={asset("/data/research-stage5.json")} download>S5</a> / <a href={asset("/data/research-stage6.json")} download>S6</a> / <a href={asset("/data/research-stage7.json")} download>S7</a> /{" "}
            <a href={asset("/data/research-stage8-home-field.json")} download>S8</a> / <a href={asset("/data/research-stage9-feature-overlap.json")} download>S9</a>.
          </p>
        </details>
      </section>

      <section className="surface">
        <h2>Calibration</h2>
        <svg viewBox={`0 0 ${cw} ${ch}`} className="calibration-chart" role="img" aria-label="Probability calibration curve">
          <rect x={cl} y={ct} width={cr - cl} height={cb - ct} fill="#f4efe4" />
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <g key={v}>
              <line x1={cl} x2={cr} y1={cy(v)} y2={cy(v)} stroke="#dcd3c1" strokeDasharray="3 5" />
              <line x1={cx(v)} x2={cx(v)} y1={ct} y2={cb} stroke="#dcd3c1" strokeDasharray="3 5" />
              <text x={cl - 8} y={cy(v) + 4} textAnchor="end">{Math.round(v * 100)}%</text>
              <text x={cx(v)} y={cb + 18} textAnchor="middle">{Math.round(v * 100)}%</text>
            </g>
          ))}
          <line x1={cx(0)} y1={cy(0)} x2={cx(1)} y2={cy(1)} stroke="#6e7e77" strokeWidth="1.5" strokeDasharray="5 5" />
          {bins.filter((b) => b.n > 0).map((b) => (
            <rect key={`bar-${b.i}`} x={cx(b.i / 10) + 4} y={cy(b.y)} width={(cr - cl) / 10 - 8} height={cb - cy(b.y)} fill="#142b22" opacity="0.22" />
          ))}
          <polyline points={bins.filter((b) => b.n > 0).map((b) => `${cx(b.p)},${cy(b.y)}`).join(" ")} fill="none" stroke="#e86526" strokeWidth="3" />
          {bins.filter((b) => b.n > 0).map((b) => (
            <circle key={`dot-${b.i}`} cx={cx(b.p)} cy={cy(b.y)} r="5" fill="#e86526" stroke="#fbf8f1" strokeWidth="2">
              <title>{b.i * 10}–{(b.i + 1) * 10}%: pred {pct(b.p)}, actual {pct(b.y)} (n={b.n})</title>
            </circle>
          ))}
        </svg>
        <Table>
          <TableHeader>
            <TableRow>
              {["Bin", "Games", "Forecast", "Observed"].map((x) => (
                <TableHead key={x}>{x}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {bins.map((b) => (
              <TableRow key={b.i}>
                <TableCell>{b.i * 10}–{(b.i + 1) * 10}%</TableCell>
                <TableCell>{b.n}</TableCell>
                <TableCell>{b.n ? pct(b.p) : "—"}</TableCell>
                <TableCell>{b.n ? pct(b.y) : "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <section className="surface">
        <h2>ESPN FPI reference</h2>
        <div className="selection-summary">
          <div>
            <strong>{fpi.rankMetrics.current.meanAbsoluteRankGap.toFixed(2)}</strong>
            <span>Mean abs. rank gap</span>
          </div>
          <div>
            <strong>{fpi.rankMetrics.current.spearman.toFixed(3)}</strong>
            <span>Spearman</span>
          </div>
        </div>
        <details>
          <summary>Historical FPI checks</summary>
          {fp && fp.n > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  {["Matched", "FPI-based", "Archived v5", "Archived v4"].map((x) => (
                    <TableHead key={x}>{x}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>{fp.n}</TableCell>
                  <TableCell>{percent(fp.fpiPickAccuracy!)}</TableCell>
                  <TableCell>{percent(fp.newAccuracy!)}</TableCell>
                  <TableCell>{percent(fp.previousAccuracy!)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          ) : (
            <p className="subcopy">No matched FPI comparison for this season.</p>
          )}
        </details>
        <details>
          <summary>All {fpi.teams.length} matched teams</summary>
          <Input aria-label="Search FPI comparison" placeholder="Search…" value={fpiSearch} onChange={(e) => setFpiSearch(e.target.value)} style={{ marginTop: 10, maxWidth: 260 }} />
          <Table>
            <TableHeader>
              <TableRow>
                {["Team", "FPI", "v6", "Gap"].map((x) => (
                  <TableHead key={x}>{x}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {gapRows.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>{t.name}</TableCell>
                  <TableCell>{t.rank}</TableCell>
                  <TableCell>{t.modelRank}</TableCell>
                  <TableCell>{t.gap}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </details>
      </section>

      <section className="surface">
        <h2>Source coverage</h2>
        <p className="fine-print">{report.scope}</p>
        <details>
          <summary>Coverage tables &amp; archive downloads</summary>
          <Table>
            <TableHeader>
              <TableRow>
                {["Season", "FBS games", "Paired EPA", "Talent / FBS"].map((x) => (
                  <TableHead key={x}>{x}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.coverage.map((c) => (
                <TableRow key={c.year}>
                  <TableCell>{c.year}</TableCell>
                  <TableCell>{c.games}</TableCell>
                  <TableCell>{c.epaPairedGames}</TableCell>
                  <TableCell>{c.talentTeams} / {c.teams}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="fine-print">
            <a href={asset("/data/model.json")} download>model.json</a> · <a href={asset("/data/model-v5.json")} download>v5</a> · <a href={asset("/data/model-v4.json")} download>v4</a> · <a href={asset("/data/model-v3.json")} download>v3</a>
          </p>
        </details>
      </section>

      <section className="surface ledger">
        <div className="panel-title">
          <h2>Prediction ledger</h2>
          <Button variant="outline" size="sm" onClick={() => download(`filtered-predictions-${data.season}.csv`, rows)}>
            Export filtered
          </Button>
        </div>
        <div className="ledger-filters">
          <Input aria-label="Search prediction teams" placeholder="Search team…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} />
          <Picker
            label="Filter"
            value={filter}
            onChange={(v) => { setFilter(v); setPage(0); }}
            options={[
              { value: "all", label: "All" },
              { value: "miss", label: "Misses" },
              { value: "upset", label: "Upsets <35%" },
            ]}
          />
          <span>{rows.length}</span>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              {["Date", "Matchup", "Score", "Home win%", "Result"].map((x) => (
                <TableHead key={x}>{x}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(current * 30, (current + 1) * 30).map((p) => {
              const hit = (p.prob >= 0.5) === Boolean(p.outcome);
              return (
                <TableRow key={p.id}>
                  <TableCell>{dateLabel(p.date)}</TableCell>
                  <TableCell>
                    <strong>{p.awayName}</strong>
                    <small className="muted block">{p.neutral ? "vs." : "at"} {p.homeName}</small>
                  </TableCell>
                  <TableCell>{p.as}–{p.hs}</TableCell>
                  <TableCell>{pct(p.prob)}</TableCell>
                  <TableCell>
                    <span className={hit ? "result-win" : "result-loss"}>{hit ? "HIT" : "MISS"}</span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {!rows.length && <p className="empty">No matching predictions.</p>}
        <div className="ledger-filters">
          <Button variant="outline" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>Prev</Button>
          <span>{current + 1} / {maxPage + 1}</span>
          <Button variant="outline" size="sm" disabled={current === maxPage} onClick={() => setPage(current + 1)}>Next</Button>
        </div>
      </section>
    </>
  );
}
