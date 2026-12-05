"use client";
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {CalendarDays,ChevronRight,Search} from 'lucide-react';
import type {CatalogGame} from '@/lib/server-catalog';
import type {Season,Team} from '@/app/types';
import {asset} from '@/lib/paths';
import {gamePathFrom,rememberGameOrigin} from '@/lib/game-navigation';
import {modelPredict} from '@/lib/model';
import {fetchLiveFeed,type LiveFeed} from '@/lib/live-feed';
import {Logo,Picker,dateLabel,pct} from '@/app/ui';
import {gameWeekLabel} from '@/lib/game-week';

type FixtureFeed={games:CatalogGame[];fetchedAt:string};
type HubGame=CatalogGame&{awayProbability?:number|null;state?:'pre'|'in'|'post';statusDetail?:string};
const kickoff=(date:string,timeValid:boolean)=>timeValid?new Date(date).toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'}).replace(',',' ·'):`${dateLabel(date)} · time TBD`;
const dayLabel=(date:string)=>new Date(date).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',year:'numeric',timeZone:'America/New_York'});

function TeamLine({team,name,value,winner}:{team?:Team;name:string;value:string;winner?:boolean}){return <div className={`scores-team-line${winner?' winner':''}`}>{team?<Logo team={team} size={34}/>:<span className="score-logo-fallback">{name.slice(0,2).toUpperCase()}</span>}<span><strong>{team?.short??name}</strong>{team&&<small>#{team.modelRank??team.rank} · {team.wins}–{team.losses}</small>}</span><b>{value}</b></div>}

function ScoreCard({game,away,home,origin}:{game:HubGame;away?:Team;home?:Team;origin:{path:string;label:string}}){
  const isLive=game.status==='STATUS_IN_PROGRESS'||game.state==='in';
  const hasScore=game.as!=null&&game.hs!=null;
  const awayWon=game.completed&&hasScore&&game.as!>game.hs!,homeWon=game.completed&&hasScore&&game.hs!>game.as!;
  const awayValue=game.completed||isLive?game.as==null?'—':String(game.as):game.awayProbability==null?'—':pct(game.awayProbability);
  const homeValue=game.completed||isLive?game.hs==null?'—':String(game.hs):game.awayProbability==null?'—':pct(1-game.awayProbability);
  const href=gamePathFrom(game,origin);
  return <Link href={href} onClick={()=>rememberGameOrigin(href,origin)} className={`score-card${isLive?' score-card-live':''}`}>
    <div className="score-card-top"><span>{game.completed?'Final':isLive?`LIVE · ${game.statusDetail??'In progress'}`:kickoff(game.date,game.timeValid)}</span>{!game.completed&&!isLive&&game.awayProbability!=null&&Math.abs(game.awayProbability-.5)<=.1&&<em>Close game</em>}</div>
    <TeamLine team={away} name={game.awayName} value={awayValue} winner={awayWon}/>
    <TeamLine team={home} name={game.homeName} value={homeValue} winner={homeWon}/>
    <div className="score-card-bottom"><span>{game.neutral?'Neutral site':`${home?.abbr??game.homeName} home`}</span><strong>{game.completed?'Box score':isLive?'Live game':'Game forecast'} <ChevronRight size={15}/></strong></div>
  </Link>;
}

export function GamesPageClient(){
  const [data,setData]=useState<Season|null>(null),[fixtures,setFixtures]=useState<FixtureFeed|null>(null),[live,setLive]=useState<LiveFeed|null>(null),[view,setView]=useState('recent'),[query,setQuery]=useState(''),[ready,setReady]=useState(false),[error,setError]=useState('');
  const [lastRefresh,setLastRefresh]=useState<string|null>(null);
  useEffect(()=>{const c=new AbortController();Promise.all([fetch(asset('/data/2026.json'),{signal:c.signal}).then(r=>r.json()),fetch(asset('/data/fixtures.json'),{signal:c.signal}).then(r=>r.json()),fetchLiveFeed(2026,c.signal).catch(()=>null)]).then(([season,schedule,current])=>{setData(season as Season);setFixtures(schedule as FixtureFeed);setLive(current);const source=current?.games??(schedule as FixtureFeed).games,future=source.filter(g=>!g.completed&&g.status==='STATUS_SCHEDULED').sort((a,b)=>a.date.localeCompare(b.date)),active=source.filter(g=>g.status==='STATUS_IN_PROGRESS'||'state' in g&&g.state==='in').sort((a,b)=>a.date.localeCompare(b.date)),weeks=[...new Set(source.map(g=>g.week))],params=new URLSearchParams(window.location.search),requested=params.get('view');setView(requested==='recent'||requested?.startsWith('week-')&&weeks.includes(Number(requested.slice(5)))?requested:active.length?`week-${active[0].week}`:future.length?`week-${future[0].week}`:'recent');setQuery(params.get('q')??'');setReady(true)}).catch(e=>{if(e.name!=='AbortError')setError('Scores and schedule could not load. Refresh the page to try again.')});const ticker=window.setInterval(()=>{if(document.visibilityState==='visible')fetchLiveFeed(2026,c.signal).then(setLive).catch(()=>{})},60_000);return()=>{c.abort();clearInterval(ticker)}},[]);
  useEffect(()=>{const c=new AbortController();fetch('https://api.github.com/repos/heimweh17/saturday-lab/actions/workflows/live-game-refresh.yml/runs?status=success&per_page=1',{signal:c.signal,cache:'no-store',headers:{Accept:'application/vnd.github+json'}}).then(async r=>{if(!r.ok)throw Error();return await r.json() as {workflow_runs?:Array<{updated_at?:string}>}}).then(payload=>setLastRefresh(payload.workflow_runs?.[0]?.updated_at??null)).catch(()=>{});return()=>c.abort()},[]);
  useEffect(()=>{if(!ready)return;const url=new URL(window.location.href);if(view==='recent')url.searchParams.delete('view');else url.searchParams.set('view',view);if(query.trim())url.searchParams.set('q',query.trim());else url.searchParams.delete('q');window.history.replaceState(window.history.state,'',url)},[view,query,ready]);
  const model=useMemo(()=>{
    if(!data||!fixtures)return {teams:new Map<string,Team>(),games:[] as HubGame[],weeks:[] as number[]};
    const snapshot=data.snapshots['99'],teams=new Map(snapshot.teams.map(team=>[team.id,team])),schedule=live?.games??fixtures.games;
    const scheduledState=(team:Team,date:string)=>{const prior=schedule.filter(f=>f.date<date&&(f.completed||f.status==='STATUS_SCHEDULED')&&(f.home===team.id||f.away===team.id)).map(f=>f.date).sort().at(-1);return {...team.modelState!,lastDate:prior??team.modelState!.lastDate}};
    const future=schedule.filter(g=>!g.completed&&g.status==='STATUS_SCHEDULED').map(game=>{const away=teams.get(game.away),home=teams.get(game.home);const awayProbability=data.model&&away?.modelState&&home?.modelState?modelPredict(scheduledState(away,game.date),scheduledState(home,game.date),game.neutral?0:-1,data.model,game.date).probability:null;return {...game,season:2026,awayProbability}});
    const active=schedule.filter(g=>g.status==='STATUS_IN_PROGRESS'||'state' in g&&g.state==='in').map(game=>({...game,season:2026} as HubGame));
    const completed=new Map(data.games.map(game=>[game.id,{...game,completed:true,status:'STATUS_FINAL',timeValid:true} as HubGame]));for(const game of schedule)if(game.completed)completed.set(game.id,{...game,season:2026} as HubGame);
    return {teams,games:[...completed.values(),...active,...future],weeks:[...new Set(schedule.map(g=>g.week).filter(Boolean))].sort((a,b)=>a-b)};
  },[data,fixtures,live]);
  const games=useMemo(()=>{const q=query.trim().toLowerCase();let selected=view==='recent'?model.games.filter(g=>g.completed).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,24):model.games.filter(g=>g.week===Number(view.replace('week-',''))).sort((a,b)=>a.date.localeCompare(b.date));if(q)selected=selected.filter(g=>`${g.awayName} ${g.homeName}`.toLowerCase().includes(q));return selected},[model.games,query,view]);
  const groups=useMemo(()=>Object.entries(games.reduce<Record<string,HubGame[]>>((acc,game)=>{const key=dayLabel(game.date);(acc[key]??=[]).push(game);return acc},{})),[games]);
  const returnParams=new URLSearchParams();if(view!=='recent')returnParams.set('view',view);if(query.trim())returnParams.set('q',query.trim());const gameReturn={path:`/games/${returnParams.size?`?${returnParams}`:''}`,label:'Scores & schedule'};
  const refreshTime=lastRefresh??live?.updatedAt??null;
  return <main className="scores-page"><header className="route-intro scores-intro"><span className="scoreline">2026 college football</span><h1>Scores &amp; schedule</h1><p>{refreshTime?`Live game data updated ${new Date(refreshTime).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})} ET.`:'Live game data updates throughout the week.'}</p></header><section className="scores-toolbar"><Picker label="Show" value={view} onChange={setView} options={[{value:'recent',label:'Latest results'},...model.weeks.map(week=>({value:`week-${week}`,label:gameWeekLabel(week)}))]}/><label className="scores-search"><Search size={17}/><input aria-label="Find games by team" placeholder="Find a team…" value={query} onChange={event=>setQuery(event.target.value)}/></label><span>{games.length} {games.length===1?'game':'games'}</span></section>{error?<div className="notice" role="alert">{error}</div>:!data||!fixtures?<div className="loading" role="status">Loading scores and schedule…</div>:groups.length?<div className="scores-groups">{groups.map(([date,dateGames])=><section className="score-day" key={date}><div className="score-day-heading"><CalendarDays size={17}/><h2>{date}</h2><span>{dateGames.length} {dateGames.length===1?'game':'games'}</span></div><div className="score-card-grid">{dateGames.map(game=><ScoreCard key={game.id} game={game} away={model.teams.get(game.away)} home={model.teams.get(game.home)} origin={gameReturn}/>)}</div></section>)}</div>:<section className="surface empty-state"><h2>No games found</h2><p>Try another team name or schedule window.</p></section>}<p className="scores-note">Scores and game status refresh independently. Rankings and probabilities remain on the latest published weekly v6 snapshot.</p></main>
}
