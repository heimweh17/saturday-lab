"use client";
import {useEffect,useMemo,useState} from 'react';
import {ChevronRight,TriangleAlert} from 'lucide-react';
import type {Season,Team} from './types';
import {asset} from '@/lib/paths';
import {modelPredict} from '@/lib/model';
import {Logo} from './ui';
import {gameWeekLabel} from '@/lib/game-week';
import {fetchLiveFeed,type LiveFeed} from '@/lib/live-feed';

type Fixture={id:string;date:string;week:number;home:string;away:string;homeName:string;awayName:string;neutral:boolean;completed:boolean;status:string;fbs:boolean};
type Fixtures={games:Fixture[]};
export type MatchupSeed={a:string;b:string;venue:'a'|'b'|'neutral';fixtureId:string;week:number;date?:string;awayName?:string;homeName?:string;neutral?:boolean};
type BoardGame=Fixture&{awayTeam:Team;homeTeam:Team;awayProbability:number|null;marqueeScore:number;close:boolean};

const kickoff=(date:string)=>new Date(date).toLocaleString('en-US',{weekday:'short',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'}).replace(',',' ·');

export function GameStrip({data,onOpenTeam,onOpenMatchup}:{data:Season;onOpenTeam:(id:string)=>void;onOpenMatchup:(seed:MatchupSeed)=>void}){
  const [fixtures,setFixtures]=useState<Fixtures|null>(null);
  const [live,setLive]=useState<LiveFeed|null>(null);
  useEffect(()=>{const c=new AbortController();fetch(asset('/data/fixtures.json'),{signal:c.signal}).then(r=>r.json()).then(d=>setFixtures(d as Fixtures)).catch(()=>{});return()=>c.abort()},[]);
  useEffect(()=>{const c=new AbortController();const refresh=()=>fetchLiveFeed(2026,c.signal).then(setLive).catch(()=>{});refresh();const timer=window.setInterval(()=>{if(document.visibilityState==='visible')refresh()},60_000);return()=>{c.abort();clearInterval(timer)}},[]);
  const board=useMemo(()=>{
    if((!fixtures&&!live)||data.season!==2026)return {week:null,games:[] as BoardGame[]};
    const latest=data.snapshots['99'],byId=new Map(latest.teams.map(t=>[t.id,t]));
    const future=(live?.games??fixtures?.games??[]).filter(g=>!g.completed&&g.fbs&&g.status==='STATUS_SCHEDULED'&&g.date>String(latest.through)&&byId.has(g.home)&&byId.has(g.away));
    const next=future.slice().sort((a,b)=>a.date.localeCompare(b.date))[0];
    if(!next)return {week:null,games:[] as BoardGame[]};
    const week=next.week;
    const candidates=future.filter(g=>g.week===week&&(week<30||Date.parse(g.date)<Date.parse(next.date)+7*86400000)).map(g=>{
      const awayTeam=byId.get(g.away)!,homeTeam=byId.get(g.home)!;
      const awayProbability=data.model&&awayTeam.modelState&&homeTeam.modelState?modelPredict(awayTeam.modelState,homeTeam.modelState,g.neutral?0:-1,data.model,g.date).probability:null;
      const awayRank=awayTeam.modelRank??awayTeam.rank,homeRank=homeTeam.modelRank??homeTeam.rank;
      const quality=100-(awayRank+homeRank-2)/Math.max(2,2*(latest.teams.length-1))*100;
      const closeness=awayProbability==null?0:100-Math.abs(awayProbability-.5)*200;
      return {...g,awayTeam,homeTeam,awayProbability,marqueeScore:.6*quality+.4*closeness,close:awayProbability!=null&&awayProbability>=.4&&awayProbability<=.6};
    });
    const eligible=candidates.filter(g=>{const ranks=[g.awayTeam.modelRank??g.awayTeam.rank,g.homeTeam.modelRank??g.homeTeam.rank].sort((a,b)=>a-b);return ranks[0]<=25||ranks[1]<=50});
    const games=(eligible.length>=8?eligible:candidates).sort((a,b)=>b.marqueeScore-a.marqueeScore).slice(0,10);
    return {week,games};
  },[fixtures,live,data]);
  if(!board.games.length)return null;
  return <section className="game-strip" aria-label={`Featured ${gameWeekLabel(board.week!)} games`}><div className="game-strip-label"><strong>{gameWeekLabel(board.week!)}</strong><small>Featured games</small></div><div className="game-strip-scroll">{board.games.map(g=>{
    const awayPct=g.awayProbability==null?null:Math.round(g.awayProbability*100),homePct=awayPct==null?null:100-awayPct;
    return <article className={`ticker-game${g.close?' ticker-close':''}`} key={g.id}><div className="ticker-time"><span>{kickoff(g.date)} ET</span><button onClick={()=>onOpenMatchup({a:g.awayTeam.id,b:g.homeTeam.id,venue:g.neutral?'neutral':'b',fixtureId:g.id,week:g.week,date:g.date,awayName:g.awayName,homeName:g.homeName,neutral:g.neutral})}>Game page <ChevronRight size={13}/></button></div>{g.close&&<span className="close-alert"><TriangleAlert size={11}/> Close</span>}<button className="ticker-team" onClick={()=>onOpenTeam(g.awayTeam.id)}><Logo team={g.awayTeam} size={25}/><strong><i>#{g.awayTeam.modelRank??g.awayTeam.rank}</i>{g.awayTeam.abbr}</strong><b>{awayPct??'—'}{awayPct!=null&&'%'}</b></button><button className="ticker-team" onClick={()=>onOpenTeam(g.homeTeam.id)}><Logo team={g.homeTeam} size={25}/><strong><i>#{g.homeTeam.modelRank??g.homeTeam.rank}</i>{g.homeTeam.abbr}</strong><b>{homePct??'—'}{homePct!=null&&'%'}</b></button>{awayPct!=null&&<div className="ticker-prob"><i style={{width:`${awayPct}%`,background:g.awayTeam.color}}/><i style={{width:`${homePct}%`,background:g.homeTeam.color}}/></div>}</article>})}</div><p className="ticker-method">Marquee score: 60% team quality · 40% projected closeness. Eligible games include a Top 25 team or two Top 50 teams.</p></section>;
}
