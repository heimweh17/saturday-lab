"use client";
import {useRef,useState} from 'react';
import type {PointerEvent} from 'react';
import {Expand,ScanLine,RotateCcw,Search} from 'lucide-react';
import type {Team} from './types';
import {Logo,signed,pct} from './ui';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle,DialogTrigger} from '@/components/ui/dialog';

type View={x:number;y:number;w:number;h:number};

function Field({teams,onSelect,large=false}:{teams:Team[];onSelect:(id:string)=>void;large?:boolean}){
  const [hoverId,setHoverId]=useState<string|null>(null),[selectedId,setSelectedId]=useState<string|null>(null),[search,setSearch]=useState(''),[searchOpen,setSearchOpen]=useState(false);
  const active=teams.find(t=>t.id===selectedId)??teams.find(t=>t.id===hoverId)??teams.find(t=>(t.modelRank??t.rank)===1)??teams[0];
  const matches=search.trim()?teams.filter(t=>`${t.name} ${t.short} ${t.abbr}`.toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name)).slice(0,6):[];
  const width=large?960:720,height=large?610:480;
  const [view,setView]=useState<View>({x:0,y:0,w:width,h:height});
  const drag=useRef<{x:number;y:number;view:View}|null>(null);
  const left=56,right=width-28,top=28,bottom=height-62;
  const x=(v:number)=>Math.max(left,Math.min(right,(left+right)/2+v/40*(right-left)/2));
  const y=(v:number)=>Math.max(top,Math.min(bottom,(top+bottom)/2-v/40*(bottom-top)/2));
  const ticks=[-30,-15,0,15,30],zoom=width/view.w;
  const clampView=(next:View):View=>({...next,x:Math.max(0,Math.min(width-next.w,next.x)),y:Math.max(0,Math.min(height-next.h,next.y))});
  const setZoom=(nextZoom:number,anchorX=.5,anchorY=.5)=>setView(current=>{
    const z=Math.max(1,Math.min(5,nextZoom)),w=width/z,h=height/z;
    const anchorSvgX=current.x+current.w*anchorX,anchorSvgY=current.y+current.h*anchorY;
    return clampView({x:anchorSvgX-w*anchorX,y:anchorSvgY-h*anchorY,w,h});
  });
  const onPointerDown=(event:PointerEvent<SVGSVGElement>)=>{
    if(event.pointerType!=='mouse'||zoom<=1||(event.target as Element).closest('.plot-point'))return;
    drag.current={x:event.clientX,y:event.clientY,view};event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove=(event:PointerEvent<SVGSVGElement>)=>{if(!drag.current)return;const rect=event.currentTarget.getBoundingClientRect(),dx=(event.clientX-drag.current.x)/rect.width*drag.current.view.w,dy=(event.clientY-drag.current.y)/rect.height*drag.current.view.h;setView(clampView({...drag.current.view,x:drag.current.view.x-dx,y:drag.current.view.y-dy}))};
  const onPointerUp=(event:PointerEvent<SVGSVGElement>)=>{drag.current=null;if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId)};
  const focusCluster=()=>{
    setSelectedId(null);setSearch('');
    const xs=teams.map(t=>x(t.offense)).sort((a,b)=>a-b),ys=teams.map(t=>y(t.defense)).sort((a,b)=>a-b),lo=Math.floor(teams.length*.06),hi=Math.max(lo+1,Math.ceil(teams.length*.94)-1);
    const x0=Math.max(0,xs[lo]-55),x1=Math.min(width,xs[hi]+55),y0=Math.max(0,ys[lo]-55),y1=Math.min(height,ys[hi]+55),z=Math.max(1,Math.min(4,Math.min(width/(x1-x0),height/(y1-y0))));
    const w=width/z,h=height/z,cx=(x0+x1)/2,cy=(y0+y1)/2;setView(clampView({x:cx-w/2,y:cy-h/2,w,h}));
  };
  const focusTeam=(team:Team)=>{
    const z=2.2,w=width/z,h=height/z;
    setSelectedId(team.id);setHoverId(null);setSearch(team.name);setSearchOpen(false);
    setView(clampView({x:x(team.offense)-w/2,y:y(team.defense)-h/2,w,h}));
  };
  return <div className="strength-map-body">
    <div className="map-canvas"><div className="map-search" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setSearchOpen(false)}}><Search size={16}/><input type="search" aria-label="Find a team on the map" placeholder="Find a team on the map…" value={search} onFocus={()=>setSearchOpen(true)} onChange={event=>{setSearch(event.target.value);setSearchOpen(true)}} onKeyDown={event=>{if(event.key==='Escape')setSearchOpen(false);if(event.key==='Enter'&&matches[0]){event.preventDefault();focusTeam(matches[0])}}}/>{searchOpen&&search.trim()&&<div className="map-search-results">{matches.length?matches.map(team=><button key={team.id} type="button" onClick={()=>focusTeam(team)}><Logo team={team} size={24}/><span>{team.name}</span><small>#{team.modelRank??team.rank}</small></button>):<span>No team found</span>}</div>}</div><div className="map-chart-tools"><Button variant="outline" onClick={()=>{setView({x:0,y:0,w:width,h:height});setSelectedId(null);setSearch('')}}><RotateCcw size={14}/> Reset view</Button><Button variant="outline" onClick={focusCluster}><ScanLine size={14}/> Zoom to cluster</Button><label>Zoom <input aria-label="Offense defense map zoom" type="range" min="1" max="5" step=".1" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/><span>{zoom.toFixed(1)}×</span></label></div>
    <svg viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className={`strength-chart zoomable-chart${zoom>1?' is-zoomed':''}`} onMouseLeave={()=>setHoverId(null)} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={()=>{drag.current=null}} role="img" aria-label="Interactive offense and defense map. Better offense is to the right and better defense is higher. Search for a team or choose a dot for its report.">
      <rect x={left} y={top} width={right-left} height={bottom-top} fill="#eef4f7"/>
      <path d={`M${left} ${top}H${right}V${bottom}H${left}Z`} fill="none" stroke="#b9cad4"/>
      {ticks.map(n=><g key={n}><line x1={x(n)} x2={x(n)} y1={top} y2={bottom} stroke={n===0?'#8299a8':'#d2dfe5'} strokeDasharray={n===0?'0':'4 7'}/><line x1={left} x2={right} y1={y(n)} y2={y(n)} stroke={n===0?'#8299a8':'#d2dfe5'} strokeDasharray={n===0?'0':'4 7'}/><text x={x(n)} y={bottom+25} textAnchor="middle">{n>0?`+${n}`:n}</text><text x={left-10} y={y(n)+4} textAnchor="end">{n>0?`+${n}`:n}</text></g>)}
      <text x={right-10} y={top+22} textAnchor="end" className="quadrant">ELITE BOTH WAYS</text><text x={left+12} y={bottom-13} className="quadrant">BUILDING</text>
      {teams.slice().reverse().map(t=>{const rank=t.modelRank??t.rank,isActive=t.id===active?.id,isSelected=t.id===selectedId;return <g key={t.id} role="button" tabIndex={0} aria-label={`${t.short}, rank ${rank}, offense ${t.offense.toFixed(1)}, defense ${t.defense.toFixed(1)}. Open team report.`} onMouseEnter={()=>setHoverId(t.id)} onFocus={()=>setHoverId(t.id)} onClick={()=>onSelect(t.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(t.id)}}} className="plot-point">
        {isSelected&&<circle cx={x(t.offense)} cy={y(t.defense)} r="16" fill="none" stroke="#bf421c" strokeWidth="3"/>}
        <circle cx={x(t.offense)} cy={y(t.defense)} r={isActive?12:rank<=10?7:4.2} fill={rank<=25?t.color:'#7893a2'} opacity={isActive?1:rank<=25 ? .88 : .48} stroke="white" strokeWidth={isActive?3:1.4}/>
        {(isActive||rank<=5)&&<text x={x(t.offense)+11} y={y(t.defense)-9} className="point-label">{t.abbr}</text>}
      </g>})}
      <text x={(left+right)/2} y={height-13} textAnchor="middle" className="axis-label">Opponent-adjusted offense →</text>
      <text transform={`translate(16 ${(top+bottom)/2}) rotate(-90)`} textAnchor="middle" className="axis-label">Better defense →</text>
    </svg><p className="chart-instruction">Select a dot for its team · use the controls to zoom · drag empty space when zoomed</p></div>
    {active&&<button className="map-team-readout" onClick={()=>onSelect(active.id)} aria-label={`Open ${active.name} team report`}>
      <Logo team={active} size={48}/><span><small>#{active.modelRank??active.rank} nationally</small><strong>{active.name}</strong><em>{active.wins}–{active.losses} · {active.conference.replace(' Conference','')}</em></span><dl><div><dt>Strength</dt><dd>{pct(active.winIndex)}</dd></div><div><dt>Offense</dt><dd>{signed(active.offense)}</dd></div><div><dt>Defense</dt><dd>{signed(active.defense)}</dd></div></dl>
    </button>}
  </div>;
}

export function StrengthMap({teams,onSelect}:{teams:Team[];onSelect:(id:string)=>void}){
  return <section className="strength-map-panel">
    <div className="panel-title"><div><h2>Offense × defense map</h2><p>Opponent-adjusted points per game</p></div><Dialog><DialogTrigger asChild><Button variant="outline"><Expand size={16}/> Expand</Button></DialogTrigger><DialogContent className="strength-map-dialog" onOpenAutoFocus={e=>e.preventDefault()}><DialogHeader><DialogTitle>FBS offense × defense map</DialogTitle><DialogDescription>Opponent-adjusted points per game. Right and up are better. Use the controls to zoom; drag empty space with a mouse when zoomed.</DialogDescription></DialogHeader><Field teams={teams} onSelect={onSelect} large/></DialogContent></Dialog></div><p className="map-legend"><span><i className="map-ranked"/> Top 25 in team colors</span><span><i/> Other FBS teams</span></p>
    <Field teams={teams} onSelect={onSelect}/>
  </section>;
}
