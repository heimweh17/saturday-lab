import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';

// Execute the same route and catalog functions Next uses, outside the RSC loader.
const require=createRequire(import.meta.url);
const modules=new Map();
function load(name){
  if(name==='server-only')return {};
  if(name.startsWith('node:'))return require(name);
  if(modules.has(name))return modules.get(name);
  const source=readFileSync('lib/'+name+'.ts','utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={};
  new Function('exports','require',code)(exports,load);
  modules.set(name,exports);
  return exports;
}
const {gameParams,gameBySlug,latestSeason,allGames}=load('./server-catalog');
const {gamePath,gameSlug}=load('./routes');
const params=gameParams();
const paths=new Set(params.map(p=>`/games/${p.season}/${p.game}/`));
assert.equal(paths.size,params.length,'Duplicate static game paths');
const live=JSON.parse(readFileSync(`public/data/live-${latestSeason}.json`,'utf8'));
const {scheduledAwayChance}=load('./scheduled-probability');
const season=JSON.parse(readFileSync(`public/data/${latestSeason}.json`,'utf8'));
const teams=new Map(season.snapshots['99'].teams.map(t=>[t.id,t]));
for(const g of live.games){
  const args=[teams.get(g.away),teams.get(g.home),season.model];
  if(g.status!=='STATUS_SCHEDULED'||g.completed){
    assert.equal(scheduledAwayChance(g,...args),null);
  }else if(g.pregame){
    assert.equal(scheduledAwayChance(g,...args),1-g.pregame.homeWinProbability);
    if(g.pregame.snapshotThrough===season.snapshots['99'].through && g.fbs){
      const fallback=scheduledAwayChance({...g,pregame:null},...args);
      assert(fallback!==null && Math.abs(fallback+g.pregame.homeWinProbability-1)<1e-7, 'Inconsistent preview '+g.id);
    }
  }
}
const missing=live.games.map(gamePath).filter(path=>!paths.has(path));
assert.deepEqual(missing,[],'Live links missing from static catalog');
for(const g of live.games){
  const slug=gamePath(g).split('/')[3];
  assert.equal(gameBySlug(g.season,slug)?.id,g.id,slug);
  if(g.season===2026 && g.week>=30){
    assert.equal(slug,g.id);
    for(const changed of [{awayName:'TBD'},{neutral:!g.neutral},{homeName:g.awayName,awayName:g.homeName}]){
      assert.equal(gamePath({...g,...changed}),gamePath(g));
    }
  }
}
assert.equal(gameBySlug(2026,'tbd-vs-utah-utes-401874299')?.id,'401874299');
assert.equal(gameBySlug(2026,'uconn-huskies-vs-florida-atlantic-owls-401874405')?.id,'401874405');
assert.equal(gameBySlug(2026,'000000000'),undefined);
for(const g of allGames()){
  assert(paths.has('/games/'+g.season+'/'+gameSlug(g)+'/'));
  if(g.season<2026 || (g.week<30 && g.awayName!=='TBD' && g.homeName!=='TBD')){
    assert.equal(gamePath(g),'/games/'+g.season+'/'+gameSlug(g)+'/');
  }
}
if(process.argv.includes('--exported')){
  for(const path of paths)assert(existsSync('out'+path+'index.html'),path);
}
console.log(`Validated ${live.games.length} live links and ${paths.size} static routes.`);
