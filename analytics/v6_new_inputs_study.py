"""Read-only test of additional opponent-adjusted advanced game statistics."""
import csv
import json

import numpy as np
from scipy.optimize import minimize
from scipy.special import expit

import cohort_review as cohort
import qb_review as qb
import ranking_review as rating
from durability_review import preseason_inputs
from pipeline import ROOT, load_data, metrics
from weekly_refresh import number

CACHE = ROOT / "analytics/production-cache"
RESULT = CACHE / "new-inputs-results.json"
BASE = [0, 6, 8, 9, 10, 11, 12, 13, 15, 16]
NEW = [
    ("line_yards_per_carry",1),
    ("rushing_stuff_rate",-1),
    ("EPA_non_explosive_passing_per_play",1),
    ("EPA_non_explosive_rushing_per_play",1),
    ("rushing_power_success_rate",1),
]

def fit(x,y,idx,ridge=1.):
    a=x[:,idx];scale=np.maximum(np.sqrt(np.mean(a*a,axis=0)),1e-6);z=a/scale
    def objective(b):
        v=z@b
        return np.logaddexp(0,v).sum()-y@v+ridge*(b@b)/2, z.T@(expit(v)-y)+ridge*b
    result=minimize(objective,np.zeros(len(idx)),jac=True,method="L-BFGS-B",bounds=[(None,None) if i==16 else (0,None) for i in idx],options={"maxiter":500,"ftol":1e-11})
    if not result.success:raise RuntimeError(result.message)
    coef=np.zeros(x.shape[1]);coef[idx]=result.x/scale
    return coef


def main():
    rating.SOURCE_DATA = CACHE / "core"; rating.DIR = CACHE / "advanced"; cohort.DATA = CACHE / "roster"
    rating.verify_files = lambda *_: None; cohort.r.verify_files = lambda *_: None
    cohort.configure(); rating.NAMES = json.loads((ROOT / "lib/production-config.json").read_text())["featureNames"]
    rating.UNIT_INDICES = list(range(14))
    teams,seasons,talents,coverage = cohort.read_inputs()
    for year in rating.YEARS:
        with (rating.DIR / f"adv_team_gamelog_{year}.csv").open(encoding="utf-8-sig") as f:
            lookup={(row["game_id"],row["team_id"]):row for row in csv.DictReader(f)}
        for g in seasons[year]["games"]:
            for i,t in enumerate((g["home"],g["away"])):
                row=lookup.get((g["id"],t),{})
                existing=[number(row,k) for k in ("first_downs_created_rate","EPA_passing_per_play","EPA_rushing_per_play","yards_per_play","EPA_explosive_rate")]
                extra=[None if number(row,k) is None else sign*number(row,k) for k,sign in NEW]
                g["units"][i].extend(existing+extra)
    cfg=json.loads((ROOT / "lib/production-config.json").read_text())["selected"]["ratingConfig"]
    states=cohort.build(teams,seasons,talents,cfg)
    preseason,_=preseason_inputs(teams)
    _,_,boxes,_=load_data(CACHE / "core");passers,_=qb.passer_states(teams,seasons,boxes)
    for key,snap in states.items():
        for t,s in snap.items():s["q"].extend(passers[key][t]["values"])
    games=[g for year in range(2019,2027) for g in seasons[year]["games"] if g["fbs"]]
    years=np.array([g["season"] for g in games]);weeks=np.array([g["week"] for g in games]);y=np.array([g["hs"]>g["as"] for g in games],float)
    x=[]
    for g in games:
        a=states[f'{g["season"]}:{g["week"]}'][g["home"]];b=states[f'{g["season"]}:{g["week"]}'][g["away"]]
        values=rating.features(a,b,0 if g["neutral"] else 1,"broad",g["date"])
        # Keep the published 17-column layout, append 5 new net ratings.
        season=preseason[g['season']]['returning'];fade=np.exp(-a['calendar']/8)
        rp=(season[g['home']]-season[g['away']])*fade
        line_confidence=values[13]*min(a['sample'],b['sample'])/(min(a['sample'],b['sample'])+3)
        x.append([*values[:13],*values[18:20],*values[20:22],*values[13:18],rp,line_confidence])
    x=np.asarray(x);assert x.shape[1]==24
    variants={"v6_rebuild":(BASE,1.)}
    for i,(name,_) in enumerate(NEW):variants[name]=(BASE+[17+i],1.)
    variants["trench_pair"]=(BASE+[17,18,21],1.)
    variants["non_explosive_pair"]=(BASE+[19,20],1.)
    variants["line_ridge_10"]=(BASE+[17],10.)
    variants["line_ridge_50"]=(BASE+[17],50.)
    variants["line_replaces_rush_epa"]=([i for i in BASE if i!=10]+[17],1.)
    variants["line_and_stuff"]=(BASE+[17,18],1.)
    variants["line_and_returning"]=(BASE+[17,22],1.)
    variants["line_sample_response"]=(BASE+[17,23],1.)
    variants["returning_only"]=(BASE+[22],1.)
    masks={"selection":np.isin(years,[2023,2024]),"confirmation":years==2025,"current":(years==2026)&(weeks>=4)&(weeks<=13)}
    result={"coverage":{k:int(v.sum()) for k,v in masks.items()},"games":[{"id":g["id"],"season":int(g["season"]),"week":int(g["week"]),"outcome":int(g["hs"]>g["as"])} for g in games],"variants":{}}
    for name,(idx,ridge) in variants.items():
        pred=np.full(len(games),np.nan);coeff={}
        for target in (2023,2024,2025,2026):
            tr=(years>=2019)&(years<target);te=years==target
            coef=fit(x[tr],y[tr],idx,ridge)
            pred[te]=expit(x[te]@coef);coeff[str(target)]=[float(coef[i]) for i in idx if i>=17]
        result["variants"][name]={**{k:metrics(pred[mask],y[mask]) for k,mask in masks.items()},"newCoefficients":coeff,"probabilities":[None if not np.isfinite(p) else float(p) for p in pred]}
        print(name,{k:round(result["variants"][name][k]["logLoss"],6) for k in masks},coeff["2026"],flush=True)
    # Supplemental 10-game conference-title check: all ratings stop after Week 13.
    live=json.loads((ROOT/'public/data/live-2026.json').read_text())
    titles=[g for g in live['games'] if g.get('fbs') and g.get('completed') and g.get('week')==14 and g['home'] in states['2026:99'] and g['away'] in states['2026:99']]
    title_x=[]
    for g in titles:
        a=states['2026:99'][g['home']];b=states['2026:99'][g['away']]
        values=rating.features(a,b,0 if g['neutral'] else 1,'broad',g['date'])
        season=preseason[2026]['returning'];fade=np.exp(-a['calendar']/8)
        rp=(season[g['home']]-season[g['away']])*fade
        confidence=values[13]*min(a['sample'],b['sample'])/(min(a['sample'],b['sample'])+3)
        title_x.append([*values[:13],*values[18:20],*values[20:22],*values[13:18],rp,confidence])
    if titles:
        title_x=np.asarray(title_x);outcome=np.array([g['hs']>g['as'] for g in titles],float);tr=(years>=2019)&(years<2026)
        result['conferenceTitles']={'games':[g['id'] for g in titles]}
        for name in ('v6_rebuild','line_yards_per_carry','rushing_stuff_rate','line_ridge_10','line_replaces_rush_epa','line_and_stuff','line_and_returning','line_sample_response'):
            idx,ridge=variants[name];coef=fit(x[tr],y[tr],idx,ridge);q=expit(title_x@coef)
            result['conferenceTitles'][name]={**metrics(q,outcome),'probabilities':[float(v) for v in q]}
        print('conference titles',{k:v['logLoss'] for k,v in result['conferenceTitles'].items() if isinstance(v,dict)},flush=True)
    RESULT.write_text(json.dumps(result,indent=2))

if __name__=="__main__":main()
