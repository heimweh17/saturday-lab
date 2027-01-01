"use client";
import { useMemo, useState } from "react";
import type { CSSProperties, MouseEvent, WheelEvent } from "react";
import { ArrowDownToLine, Expand, Plus, ScanLine, X } from "lucide-react";
import type { Season, Team } from "./types";
import { Logo, weekName, download, Picker } from "./ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

const colors = ["#e86526", "#145374", "#0f7657", "#7d4ea6", "#c48a1c", "#b42b2b", "#2a7f91", "#4b6b28", "#8f4c3f", "#4e5fa6", "#a85284", "#3b4e5a"];
type Point = { i: number; week: number; rank: number; through: string | null } | null;
type Series = { team: Team; color: string; points: Point[] };

function TrendChart({
  series,
  weeks,
  low,
  high,
  activeIndex,
  setHovered,
  onOpenTeam,
  onZoom,
  large = false,
}: {
  series: Series[];
  weeks: number[];
  low: number;
  high: number;
  activeIndex: number;
  setHovered: (v: number | null) => void;
  onOpenTeam: (id: string) => void;
  onZoom: (direction: number) => void;
  large?: boolean;
}) {
  const width = large ? 1420 : 1100;
  const height = large ? 640 : 480;
  const left = 60;
  const right = width - 48;
  const top = 30;
  const bottom = height - 62;
  const x = (i: number) => left + (i / Math.max(1, weeks.length - 1)) * (right - left);
  const y = (rank: number) => top + ((rank - low) / Math.max(1, high - low)) * (bottom - top);
  const ticks = Array.from(new Set(Array.from({ length: 6 }, (_, i) => Math.round(low + ((high - low) * i) / 5))));

  const move = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * width;
    const index = Math.round(((px - left) / (right - left)) * Math.max(1, weeks.length - 1));
    setHovered(Math.max(0, Math.min(weeks.length - 1, index)));
  };
  const wheel = (e: WheelEvent<SVGSVGElement>) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    onZoom(e.deltaY > 0 ? -1 : 1);
  };

  return (
    <>
      <div className="comparison-chart-scroll">
        <svg viewBox={`0 0 ${width} ${height}`} className="comparison-rank-chart" onMouseLeave={() => setHovered(null)} onMouseMove={move} onWheel={wheel} role="img" aria-label={`Rank trends for ${series.map((s) => s.team.name).join(", ")}`}>
          {ticks.map((n) => (
            <g key={n}>
              <line x1={left} x2={right} y1={y(n)} y2={y(n)} stroke="#dcd3c1" strokeDasharray={n === 1 ? "0" : "3 6"} />
              <text x={left - 10} y={y(n) + 4} textAnchor="end">
                #{n}
              </text>
            </g>
          ))}
          {weeks.map((w, i) => (
            <g key={w}>
              <line x1={x(i)} x2={x(i)} y1={top} y2={bottom} stroke={i === activeIndex ? "#bcae94" : "transparent"} strokeWidth="1.5" strokeDasharray="3 4" />
              <text x={x(i)} y={bottom + 24} textAnchor="middle">
                {w === 99 ? "Now" : w >= 30 ? `P${w - 30}` : `W${w}`}
              </text>
            </g>
          ))}
          {series.map((s) => {
            const points = s.points.filter(Boolean) as Exclude<Point, null>[];
            return (
              <g key={s.team.id}>
                <polyline points={points.map((p) => `${x(p.i)},${y(p.rank)}`).join(" ")} fill="none" stroke="#fbf8f1" strokeWidth="7" opacity="0.92" />
                <polyline points={points.map((p) => `${x(p.i)},${y(p.rank)}`).join(" ")} fill="none" stroke={s.color} strokeWidth="3.5" strokeLinejoin="round" />
                {points.map((p) => (
                  <circle key={p.i} cx={x(p.i)} cy={y(p.rank)} r={p.i === activeIndex ? 6.5 : 3.5} fill={s.color} stroke="#fbf8f1" strokeWidth="2" />
                ))}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="trend-scoreboard" aria-live="polite">
        {series
          .slice()
          .sort((a, b) => (a.points[activeIndex]?.rank ?? 999) - (b.points[activeIndex]?.rank ?? 999))
          .map((s) => {
            const p = s.points[activeIndex];
            const first = s.points.find(Boolean);
            const delta = p && first ? first.rank - p.rank : 0;
            return (
              p && (
                <button key={s.team.id} type="button" onClick={() => onOpenTeam(s.team.id)}>
                  <i style={{ background: s.color }} />
                  <Logo team={s.team} size={28} />
                  <span>
                    <strong>
                      #{p.rank} {s.team.short}
                    </strong>
                    <small>{delta === 0 ? "Even vs. W1" : `${delta > 0 ? "▲" : "▼"}${Math.abs(delta)} vs. W1`}</small>
                  </span>
                </button>
              )
            );
          })}
      </div>
    </>
  );
}

export function RankTrends({ data, onOpenTeam }: { data: Season; onOpenTeam: (id: string) => void }) {
  const latest = data.snapshots["99"] ?? data.snapshots[String(data.weeks.at(-1))];
  const ordered = latest.teams.slice().sort((a, b) => (a.modelRank ?? a.rank) - (b.modelRank ?? b.rank));
  const alphabetical = latest.teams.slice().sort((a, b) => a.name.localeCompare(b.name));
  const [selected, setSelected] = useState(() => ordered.slice(0, 4).map((t) => t.id));
  const [addId, setAddId] = useState(() => alphabetical.find((t) => !selected.includes(t.id))?.id ?? "");
  const [hovered, setHovered] = useState<number | null>(null);
  const weeks = data.weeks;
  const [scaleMode, setScaleMode] = useState<"auto" | "all">("auto");
  const [zoom, setZoom] = useState(1);

  const series = useMemo(
    () =>
      selected
        .map((id, index) => ({
          team: ordered.find((t) => t.id === id)!,
          color: colors[index % colors.length],
          points: weeks.map((week, i) => {
            const snap = data.snapshots[String(week)];
            const team = snap?.teams.find((t) => t.id === id);
            return team ? { i, week, rank: team.modelRank ?? team.rank, through: snap.through } : null;
          }),
        }))
        .filter((x) => x.team),
    [selected, ordered, weeks, data.snapshots]
  );

  const activeIndex = Math.min(hovered ?? weeks.length - 1, weeks.length - 1);
  const count = Math.max(1, latest.teams.length);
  const ranks = series.flatMap((s) => s.points.flatMap((p) => (p ? [p.rank] : [])));
  const minR = ranks.length ? Math.min(...ranks) : 1;
  const maxR = ranks.length ? Math.max(...ranks) : 10;
  const pad = Math.max(2, Math.round((maxR - minR) * 0.16));
  const fitLow = Math.max(1, minR - pad);
  const fitHigh = Math.min(count, maxR + pad);
  const baseLow = scaleMode === "all" ? 1 : fitLow;
  const baseHigh = scaleMode === "all" ? count : Math.max(fitHigh, fitLow + 10);
  const focusRanks = series.flatMap((s) => (s.points[activeIndex] ? [s.points[activeIndex]!.rank] : []));
  const focus = focusRanks.length ? focusRanks.reduce((sum, n) => sum + n, 0) / focusRanks.length : (baseLow + baseHigh) / 2;
  const span = Math.max(8, (baseHigh - baseLow) / zoom);
  let low = Math.max(1, focus - span / 2);
  let high = Math.min(count, focus + span / 2);
  if (high - low < span) {
    if (low === 1) high = Math.min(count, 1 + span);
    else low = Math.max(1, count - span);
  }
  const changeZoom = (direction: number) => setZoom((z) => Math.max(1, Math.min(4, Number((z + direction * 0.25).toFixed(2)))));
  const add = () => {
    if (addId && !selected.includes(addId)) {
      setSelected([...selected, addId]);
      setAddId(alphabetical.find((t) => !selected.includes(t.id) && t.id !== addId)?.id ?? "");
    }
  };
  const exportRows = weeks.flatMap((w, i) => series.map((s) => { const p = s.points[i]; return p ? { season: data.season, week: weekName(w), team: s.team.name, rank: p.rank, resultsThrough: p.through } : null; }).filter(Boolean)) as object[];
  const chartProps = { series, weeks, low, high, activeIndex, setHovered, onOpenTeam, onZoom: changeZoom };

  return (
    <div className="trend-workspace">
      <div className="trend-heading">
        <h1>Rank trends</h1>
        <Button variant="outline" size="sm" className="btn-on-dark" onClick={() => download(`rank-trends-${data.season}.csv`, exportRows)}>
          <ArrowDownToLine size={14} /> CSV
        </Button>
      </div>

      <section className="surface trend-controls">
        <div>
          <Picker label="Team" value={addId} onChange={setAddId} options={alphabetical.filter((t) => !selected.includes(t.id)).map((t) => ({ value: t.id, label: t.name }))} />
          <Button size="sm" onClick={add} disabled={!addId || selected.length >= 12}>
            <Plus size={14} /> Add
          </Button>
        </div>
        <p>{selected.length} / 12</p>
        <div className="team-chip-row">
          {series.map((s) => (
            <button key={s.team.id} type="button" className="team-chip" style={{ "--team-line": s.color } as CSSProperties} onClick={() => setSelected(selected.filter((id) => id !== s.team.id))} aria-label={`Remove ${s.team.name}`}>
              <Logo team={s.team} size={22} />
              <span>{s.team.short}</span>
              <X size={13} />
            </button>
          ))}
        </div>
      </section>

      <section className="surface comparison-chart-panel">
        <div className="panel-title">
          <h2>{data.season} rank</h2>
          <div className="trend-chart-actions">
            <span className="trend-week-pill">{weekName(weeks[activeIndex])}</span>
            <div className="segmented-toggle" role="group" aria-label="Scale">
              <button type="button" aria-pressed={scaleMode === "auto"} onClick={() => { setScaleMode("auto"); setZoom(1); }}>
                <ScanLine size={12} style={{ display: "inline", marginRight: 4 }} /> Fit
              </button>
              <button type="button" aria-pressed={scaleMode === "all"} onClick={() => { setScaleMode("all"); setZoom(1); }}>
                All {count}
              </button>
            </div>
            <label className="chart-zoom">
              <input aria-label="Zoom" type="range" min="1" max="4" step=".25" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
              <span>{zoom.toFixed(1)}×</span>
            </label>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                  <Expand size={13} /> Expand
                </Button>
              </DialogTrigger>
              <DialogContent className="trend-dialog" onOpenAutoFocus={(e) => e.preventDefault()}>
                <DialogHeader>
                  <DialogTitle style={{ fontFamily: "var(--f-display)", fontSize: 26, textTransform: "uppercase" }}>
                    {data.season} Rank Trends
                  </DialogTitle>
                </DialogHeader>
                <TrendChart {...chartProps} large />
              </DialogContent>
            </Dialog>
          </div>
        </div>
        <TrendChart {...chartProps} />
      </section>
    </div>
  );
}
