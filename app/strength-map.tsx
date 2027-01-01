"use client";
import { useMemo, useRef, useState } from "react";
import type { CSSProperties, Dispatch, PointerEvent, SetStateAction } from "react";
import { ArrowUpRight, Expand, RotateCcw, ScanLine, Search, X } from "lucide-react";
import type { Team } from "./types";
import { Logo, signed, pct, shortConf } from "./ui";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

type View = { x: number; y: number; w: number; h: number };
type MapState = {
  hoverId: string | null;
  pinnedId: string | null;
  confFilter: string;
  search: string;
  zoom: number;
  center: { x: number; y: number };
};

const CONF_ORDER = ["SEC", "Big Ten", "Big 12", "ACC", "American", "MWC", "Sun Belt", "MAC", "CUSA", "Indep."];

const clampCenter = (cx: number, cy: number, zoom: number) => {
  const half = 0.5 / zoom;
  return {
    x: Math.max(half, Math.min(1 - half, cx)),
    y: Math.max(half, Math.min(1 - half, cy)),
  };
};

function Field({
  teams,
  onSelect,
  state,
  setState,
  large = false,
}: {
  teams: Team[];
  onSelect: (id: string) => void;
  state: MapState;
  setState: Dispatch<SetStateAction<MapState>>;
  large?: boolean;
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const { hoverId, pinnedId, confFilter, search, zoom, center } = state;

  const width = large ? 960 : 660;
  const height = large ? 600 : 450;
  const wView = width / zoom;
  const hView = height / zoom;
  const clamped = clampCenter(center.x, center.y, zoom);
  const view: View = {
    x: (clamped.x - 0.5 / zoom) * width,
    y: (clamped.y - 0.5 / zoom) * height,
    w: wView,
    h: hView,
  };
  const drag = useRef<{ x: number; y: number; view: View } | null>(null);

  const setHoverId = (id: string | null) => setState((s) => (s.hoverId === id ? s : { ...s, hoverId: id }));
  const setPinnedId = (id: string | null) => setState((s) => (s.pinnedId === id ? s : { ...s, pinnedId: id }));
  const setConfFilter = (conf: string) => setState((s) => ({ ...s, confFilter: conf }));
  const setSearch = (val: string) => setState((s) => ({ ...s, search: val }));

  const left = 48;
  const right = width - 22;
  const top = 22;
  const bottom = height - 48;
  const x = (v: number) => Math.max(left, Math.min(right, (left + right) / 2 + (v / 38) * ((right - left) / 2)));
  const y = (v: number) => Math.max(top, Math.min(bottom, (top + bottom) / 2 - (v / 38) * ((bottom - top) / 2)));
  const normX = (v: number) => x(v) / width;
  const normY = (v: number) => y(v) / height;
  const midX = x(0);
  const midY = y(0);
  const ticks = [-30, -15, 0, 15, 30];

  const availableConfs = useMemo(() => {
    const present = new Set(teams.map((t) => shortConf(t.conference)));
    const ordered = CONF_ORDER.filter((c) => present.has(c));
    const extras = Array.from(present).filter((c) => !CONF_ORDER.includes(c)).sort();
    return [...ordered, ...extras];
  }, [teams]);

  const active =
    teams.find((t) => t.id === hoverId) ??
    teams.find((t) => t.id === pinnedId) ??
    (confFilter !== "all"
      ? teams
          .filter((t) => shortConf(t.conference) === confFilter)
          .sort((a, b) => (a.modelRank ?? a.rank) - (b.modelRank ?? b.rank))[0]
      : undefined) ??
    teams.find((t) => (t.modelRank ?? t.rank) === 1) ??
    teams[0];

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return teams
      .filter((t) => `${t.name} ${t.short} ${t.abbr} ${shortConf(t.conference)}`.toLowerCase().includes(q))
      .sort((a, b) => (a.modelRank ?? a.rank) - (b.modelRank ?? b.rank))
      .slice(0, 7);
  }, [teams, search]);

  const isHighlighted = (t: Team) => {
    if (t.id === pinnedId || t.id === hoverId) return true;
    if (confFilter !== "all") return shortConf(t.conference) === confFilter;
    return (t.modelRank ?? t.rank) <= 25;
  };

  // Label anti-collision checking both previous labels AND nearby dot centers
  const labelPositions = useMemo(() => {
    const candidates = teams
      .filter((t) => {
        if (t.id === active?.id || t.id === pinnedId) return true;
        if (confFilter !== "all") return shortConf(t.conference) === confFilter;
        return (t.modelRank ?? t.rank) <= (large ? 10 : 5);
      })
      .sort((a, b) => {
        if (a.id === pinnedId || a.id === active?.id) return -1;
        if (b.id === pinnedId || b.id === active?.id) return 1;
        return (a.modelRank ?? a.rank) - (b.modelRank ?? b.rank);
      })
      .slice(0, large ? 22 : 16);

    const boxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    const offsets: Array<[number, number, "start" | "end"]> = [
      [11, -9, "start"],
      [-11, -9, "end"],
      [11, 15, "start"],
      [-11, 15, "end"],
      [14, 3, "start"],
      [-14, 3, "end"],
      [0, -15, "start"],
      [0, 21, "start"],
    ];

    const dotCenters = teams
      .filter((t) => isHighlighted(t))
      .map((t) => ({ id: t.id, cx: x(t.offense), cy: y(t.defense) }));

    const placed = new Map<string, { lx: number; ly: number; anchor: "start" | "end" }>();
    for (const t of candidates) {
      const cx = x(t.offense);
      const cy = y(t.defense);
      const estW = Math.max(26, t.abbr.length * 8);
      let chosen: { lx: number; ly: number; anchor: "start" | "end" } | null = null;

      for (const [dx, dy, anchor] of offsets) {
        const lx = cx + dx;
        const ly = cy + dy;
        const x1 = anchor === "start" ? lx : lx - estW;
        const x2 = anchor === "start" ? lx + estW : lx;
        const y1 = ly - 11;
        const y2 = ly + 3;
        if (x1 < left + 2 || x2 > right - 2 || y1 < top + 2 || y2 > bottom - 2) continue;
        const hitBox = boxes.some((b) => !(x2 < b.x1 - 3 || x1 > b.x2 + 3 || y2 < b.y1 - 2 || y1 > b.y2 + 2));
        const hitDot = dotCenters.some((d) => d.id !== t.id && d.cx > x1 - 4 && d.cx < x2 + 4 && d.cy > y1 - 4 && d.cy < y2 + 4);
        if (!hitBox && !hitDot) {
          chosen = { lx, ly, anchor };
          boxes.push({ x1, y1, x2, y2 });
          break;
        }
      }
      if (!chosen && (t.id === active?.id || t.id === pinnedId || confFilter !== "all")) {
        const fallback = { lx: cx + 11, ly: cy - 9, anchor: "start" as const };
        chosen = fallback;
        boxes.push({ x1: fallback.lx, y1: fallback.ly - 11, x2: fallback.lx + estW, y2: fallback.ly + 3 });
      }
      if (chosen) placed.set(t.id, chosen);
    }
    return placed;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teams, active?.id, pinnedId, confFilter, large, width, height]);

  const setZoom = (nextZoom: number) =>
    setState((current) => {
      const z = Math.max(1, Math.min(5, nextZoom));
      return { ...current, zoom: z, center: clampCenter(current.center.x, current.center.y, z) };
    });

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.pointerType !== "mouse" || zoom <= 1 || (event.target as Element).closest(".plot-point")) return;
    drag.current = { x: event.clientX, y: event.clientY, view };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!drag.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = ((event.clientX - drag.current.x) / rect.width) * drag.current.view.w;
    const dy = ((event.clientY - drag.current.y) / rect.height) * drag.current.view.h;
    const nextCx = (drag.current.view.x - dx + drag.current.view.w / 2) / width;
    const nextCy = (drag.current.view.y - dy + drag.current.view.h / 2) / height;
    setState((current) => ({ ...current, center: clampCenter(nextCx, nextCy, current.zoom) }));
  };
  const onPointerUp = (event: PointerEvent<SVGSVGElement>) => {
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const focusConference = (conf: string) => {
    if (conf === "all") {
      setState((s) => ({ ...s, confFilter: "all", pinnedId: null, search: "", zoom: 1, center: { x: 0.5, y: 0.5 } }));
      return;
    }
    const group = teams.filter((t) => shortConf(t.conference) === conf);
    if (!group.length) {
      setConfFilter(conf);
      return;
    }
    const xs = group.map((t) => normX(t.offense));
    const ys = group.map((t) => normY(t.defense));
    const x0 = Math.max(0, Math.min(...xs) - 0.09);
    const x1 = Math.min(1, Math.max(...xs) + 0.09);
    const y0 = Math.max(0, Math.min(...ys) - 0.12);
    const y1 = Math.min(1, Math.max(...ys) + 0.12);
    const z = Math.max(1, Math.min(2.6, Math.min(1 / Math.max(0.01, x1 - x0), 1 / Math.max(0.01, y1 - y0))));
    setState((s) => ({
      ...s,
      confFilter: conf,
      pinnedId: null,
      search: "",
      zoom: z,
      center: clampCenter((x0 + x1) / 2, (y0 + y1) / 2, z),
    }));
  };

  const focusCluster = () => {
    const xs = teams.map((t) => normX(t.offense)).sort((a, b) => a - b);
    const ys = teams.map((t) => normY(t.defense)).sort((a, b) => a - b);
    const lo = Math.floor(teams.length * 0.06);
    const hi = Math.max(lo + 1, Math.ceil(teams.length * 0.94) - 1);
    const x0 = Math.max(0, xs[lo] - 0.07);
    const x1 = Math.min(1, xs[hi] + 0.07);
    const y0 = Math.max(0, ys[lo] - 0.09);
    const y1 = Math.min(1, ys[hi] + 0.09);
    const z = Math.max(1, Math.min(3.5, Math.min(1 / Math.max(0.01, x1 - x0), 1 / Math.max(0.01, y1 - y0))));
    setState((s) => ({
      ...s,
      pinnedId: null,
      confFilter: "all",
      search: "",
      zoom: z,
      center: clampCenter((x0 + x1) / 2, (y0 + y1) / 2, z),
    }));
  };

  const focusTeam = (team: Team) => {
    const z = 2.1;
    setSearchOpen(false);
    setState((s) => ({
      ...s,
      pinnedId: team.id,
      hoverId: null,
      search: team.short,
      zoom: z,
      center: clampCenter(normX(team.offense), normY(team.defense), z),
    }));
  };

  const resetAll = () => {
    setSearchOpen(false);
    setState({
      hoverId: null,
      pinnedId: null,
      confFilter: "all",
      search: "",
      zoom: 1,
      center: { x: 0.5, y: 0.5 },
    });
  };

  const searchBlock = (
    <div
      className="map-search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false);
      }}
    >
      <Search size={14} />
      <input
        type="search"
        aria-label="Find a team on the map"
        placeholder="Find your team…"
        value={search}
        onFocus={() => setSearchOpen(true)}
        onChange={(event) => {
          setSearch(event.target.value);
          setSearchOpen(true);
          if (!event.target.value.trim()) setPinnedId(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setSearchOpen(false);
          if (event.key === "Enter" && matches[0]) {
            event.preventDefault();
            focusTeam(matches[0]);
          }
        }}
      />
      {(search || pinnedId) && (
        <button type="button" className="map-clear-btn" aria-label="Clear team" onClick={resetAll}>
          <X size={13} />
        </button>
      )}
      {searchOpen && search.trim() && (
        <div className="map-search-results">
          {matches.length ? (
            matches.map((team) => (
              <button key={team.id} type="button" onClick={() => focusTeam(team)}>
                <Logo team={team} size={22} />
                <span>{team.name}</span>
                <small>#{team.modelRank ?? team.rank}</small>
              </button>
            ))
          ) : (
            <div style={{ padding: "8px 11px", fontSize: 12.5, color: "var(--ink-muted)" }}>No match</div>
          )}
        </div>
      )}
    </div>
  );

  const confChips = (
    <div className="map-conf-chips" role="group" aria-label="Filter map by conference">
      <button type="button" className={`map-conf-chip${confFilter === "all" ? " active" : ""}`} onClick={() => focusConference("all")}>
        All
      </button>
      {availableConfs.map((c) => (
        <button key={c} type="button" className={`map-conf-chip${confFilter === c ? " active" : ""}`} onClick={() => focusConference(c)}>
          {c}
        </button>
      ))}
    </div>
  );

  const tools = (
    <div className="map-tools">
      <button type="button" className="map-tool-btn" onClick={resetAll}>
        <RotateCcw size={12} /> Reset
      </button>
      <button type="button" className="map-tool-btn" onClick={focusCluster}>
        <ScanLine size={12} /> Cluster
      </button>
      <label className="map-zoom-ctl">
        <input aria-label="Map zoom" type="range" min="1" max="5" step="0.1" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
        <span>{zoom.toFixed(1)}×</span>
      </label>
    </div>
  );

  const svg = (
    <svg
      viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
      className={`strength-chart${zoom > 1 ? " is-zoomed" : ""}`}
      onMouseLeave={() => setHoverId(null)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        drag.current = null;
      }}
      role="img"
      aria-label="Offense versus defense efficiency map"
    >
      <rect x={left} y={top} width={right - left} height={bottom - top} fill="#f4efe4" rx="2" />
      <rect x={midX} y={top} width={right - midX} height={midY - top} fill="#e6f0e9" opacity="0.82" />
      <rect x={left} y={midY} width={midX - left} height={bottom - midY} fill="#efe5df" opacity="0.55" />
      <path d={`M${left} ${top}H${right}V${bottom}H${left}Z`} fill="none" stroke="#c3b8a2" />

      {ticks.map((n) => (
        <g key={n}>
          <line
            x1={x(n)}
            x2={x(n)}
            y1={top}
            y2={bottom}
            stroke={n === 0 ? "#6e7e77" : "#dcd3c1"}
            strokeWidth={n === 0 ? 1.25 : 1}
            strokeDasharray={n === 0 ? "0" : "3 6"}
          />
          <line
            x1={left}
            x2={right}
            y1={y(n)}
            y2={y(n)}
            stroke={n === 0 ? "#6e7e77" : "#dcd3c1"}
            strokeWidth={n === 0 ? 1.25 : 1}
            strokeDasharray={n === 0 ? "0" : "3 6"}
          />
          <text x={x(n)} y={bottom + 18} textAnchor="middle">
            {n > 0 ? `+${n}` : n}
          </text>
          <text x={left - 7} y={y(n) + 4} textAnchor="end">
            {n > 0 ? `+${n}` : n}
          </text>
        </g>
      ))}

      <text x={right - 8} y={top + 16} textAnchor="end" className="quadrant">
        ELITE
      </text>
      <text x={left + 8} y={bottom - 8} className="quadrant">
        REBUILDING
      </text>

      {/* Crosshair guide lines for pinned / active team */}
      {active && (pinnedId || hoverId) && (
        <g pointerEvents="none">
          <line x1={x(active.offense)} x2={x(active.offense)} y1={y(active.defense)} y2={bottom} stroke={active.color || "#e86526"} strokeWidth="1.2" strokeDasharray="3 4" opacity="0.7" />
          <line x1={left} x2={x(active.offense)} y1={y(active.defense)} y2={y(active.defense)} stroke={active.color || "#e86526"} strokeWidth="1.2" strokeDasharray="3 4" opacity="0.7" />
        </g>
      )}

      {/* Draw non-highlighted first, then highlighted on top */}
      {teams
        .slice()
        .sort((a, b) => Number(isHighlighted(a)) - Number(isHighlighted(b)) || (b.modelRank ?? b.rank) - (a.modelRank ?? a.rank))
        .map((t) => {
          const rank = t.modelRank ?? t.rank;
          const hl = isHighlighted(t);
          const isAct = t.id === active?.id;
          const isPin = t.id === pinnedId;
          const lp = labelPositions.get(t.id);
          const r = isAct ? 9.5 : isPin ? 9 : confFilter !== "all" && hl ? 6.5 : rank <= 10 && confFilter === "all" ? 6 : hl ? 5 : 3.2;

          return (
            <g
              key={t.id}
              role="button"
              tabIndex={0}
              aria-label={`${t.short}, #${rank}, offense ${signed(t.offense)}, defense ${signed(t.defense)}`}
              onMouseEnter={() => setHoverId(t.id)}
              onFocus={() => setHoverId(t.id)}
              onClick={() => setPinnedId(t.id === pinnedId ? null : t.id)}
              onDoubleClick={() => onSelect(t.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setPinnedId(t.id);
                }
              }}
              className="plot-point"
            >
              {(isPin || isAct) && (
                <>
                  <circle cx={x(t.offense)} cy={y(t.defense)} r={isPin ? 16 : 13} fill="none" stroke="#e86526" strokeWidth={isPin ? 2.4 : 1.5} opacity={isPin ? 1 : 0.65} />
                  {isPin && <circle cx={x(t.offense)} cy={y(t.defense)} r="21" fill="none" stroke="#d9b15c" strokeWidth="1.2" opacity="0.65" />}
                </>
              )}
              <circle
                cx={x(t.offense)}
                cy={y(t.defense)}
                r={r}
                fill={hl ? t.color : "#8c9690"}
                opacity={isAct || isPin ? 1 : hl ? 0.9 : 0.22}
                stroke="#ffffff"
                strokeWidth={isAct || isPin ? 2.4 : hl ? 1.3 : 0.6}
              />
              {lp && (
                <text x={lp.lx} y={lp.ly} textAnchor={lp.anchor} className="point-label">
                  {t.abbr}
                </text>
              )}
            </g>
          );
        })}

      <text x={(left + right) / 2} y={height - 10} textAnchor="middle" className="axis-label">
        OFFENSE →
      </text>
      <text transform={`translate(14 ${(top + bottom) / 2}) rotate(-90)`} textAnchor="middle" className="axis-label">
        DEFENSE →
      </text>
    </svg>
  );

  const readout = active && (
    <button
      type="button"
      className="map-readout"
      style={{ "--team-color": active.color || "var(--orange)" } as CSSProperties}
      onClick={() => onSelect(active.id)}
      aria-label={`Open ${active.name}`}
    >
      <Logo team={active} size={42} onDark />
      <span className="map-readout-mid">
        <small>
          #{active.modelRank ?? active.rank} · {active.wins}–{active.losses} · {shortConf(active.conference)}
        </small>
        <strong>{active.short}</strong>
        <em style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
          Team report <ArrowUpRight size={12} />
        </em>
      </span>
      <dl className="map-readout-stats">
        <div>
          <dt>STR</dt>
          <dd>{pct(active.winIndex)}</dd>
        </div>
        <div>
          <dt>OFF</dt>
          <dd>{signed(active.offense)}</dd>
        </div>
        <div>
          <dt>DEF</dt>
          <dd>{signed(active.defense)}</dd>
        </div>
      </dl>
    </button>
  );

  if (large) {
    return (
      <div className="map-body">
        <div className="map-canvas-col">
          {confChips}
          {tools}
          {svg}
        </div>
        <div className="map-side-col">
          {searchBlock}
          {readout}
          {confFilter !== "all" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 330, overflowY: "auto" }}>
              {teams
                .filter((t) => shortConf(t.conference) === confFilter)
                .sort((a, b) => (a.modelRank ?? a.rank) - (b.modelRank ?? b.rank))
                .map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => focusTeam(t)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "6px 9px",
                      border: "1px solid var(--paper-line)",
                      background: pinnedId === t.id ? "var(--paper-hover)" : "#fff",
                      borderRadius: "2px",
                      textAlign: "left",
                      fontSize: 13,
                      fontWeight: 700,
                    }}
                  >
                    <Logo team={t} size={20} />
                    <span style={{ flex: 1 }}>{t.short}</span>
                    <small style={{ fontFamily: "var(--f-mono)", color: "var(--ink-muted)" }}>#{t.modelRank ?? t.rank}</small>
                  </button>
                ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="map-body">
      {searchBlock}
      {confChips}
      {tools}
      {svg}
      {readout}
    </div>
  );
}

export function StrengthMap({ teams, onSelect }: { teams: Team[]; onSelect: (id: string) => void }) {
  const [mapState, setMapState] = useState<MapState>({
    hoverId: null,
    pinnedId: null,
    confFilter: "all",
    search: "",
    zoom: 1,
    center: { x: 0.5, y: 0.5 },
  });

  return (
    <section className="strength-map-panel" aria-label="Offense and defense map">
      <div className="map-head">
        <h2>Offense × Defense</h2>
        <Dialog>
          <DialogTrigger asChild>
            <button type="button" className="map-expand-btn" aria-label="Expand map">
              <Expand size={12} /> Expand
            </button>
          </DialogTrigger>
          <DialogContent className="strength-map-dialog" onOpenAutoFocus={(e) => e.preventDefault()}>
            <DialogHeader>
              <DialogTitle style={{ fontFamily: "var(--f-display)", fontSize: 26, textTransform: "uppercase", letterSpacing: "0.02em" }}>
                Offense × Defense
              </DialogTitle>
            </DialogHeader>
            <Field teams={teams} onSelect={onSelect} state={mapState} setState={setMapState} large />
          </DialogContent>
        </Dialog>
      </div>
      <Field teams={teams} onSelect={onSelect} state={mapState} setState={setMapState} />
    </section>
  );
}
