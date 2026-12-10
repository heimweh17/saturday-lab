"""Read-only v6 rating construction sensitivity, using pregame states only."""
import csv
import json
from copy import deepcopy

import numpy as np
from scipy.special import expit

import cohort_review as cohort
import qb_review as qb
import ranking_review as rating
from pipeline import ROOT, load_data, metrics
from weekly_refresh import number

CACHE = ROOT / "analytics/production-cache"
RESULT = CACHE / "rating-sensitivity-results.json"
INDICES = [0, 6, 8, 9, 10, 11, 12, 13, 15, 16]


def main():
    rating.SOURCE_DATA = CACHE / "core"
    rating.DIR = CACHE / "advanced"
    cohort.DATA = CACHE / "roster"
    rating.verify_files = lambda *_: None
    cohort.r.verify_files = lambda *_: None
    cohort.configure()
    production = json.loads((ROOT / "lib/production-config.json").read_text())
    rating.NAMES = production["featureNames"]
    rating.UNIT_INDICES = list(range(9))
    teams, seasons, talents, coverage = cohort.read_inputs()
    for year in rating.YEARS:
        with (rating.DIR / f"adv_team_gamelog_{year}.csv").open(encoding="utf-8-sig") as f:
            lookup = {(row["game_id"], row["team_id"]):row for row in csv.DictReader(f)}
        for game in seasons[year]["games"]:
            for i, team in enumerate((game["home"],game["away"])):
                row = lookup.get((game["id"],team),{})
                game["units"][i].extend([number(row,k) for k in ("first_downs_created_rate","EPA_passing_per_play","EPA_rushing_per_play","yards_per_play","EPA_explosive_rate")])
    _, _, boxes, _ = load_data(CACHE / "core")
    passers, _ = qb.passer_states(teams,seasons,boxes)
    games = [g for year in range(2019,2027) for g in seasons[year]["games"] if g["fbs"]]
    years = np.array([g["season"] for g in games]); weeks = np.array([g["week"] for g in games]); y = np.array([g["hs"]>g["as"] for g in games],float)
    base = production["selected"]["ratingConfig"]
    changes = {"v6_rebuild":{},"carry_45":{"carry":.45},"carry_85":{"carry":.85},"score_ridge_1":{"lam":1.},"score_ridge_4":{"lam":4.},"cap_28":{"method":"cap28"},"residual_28":{"method":"residual28"},"mismatch_weight":{"weight":"mismatch"},"no_recruit_prior":{"talentPrior":0.},"recruit_prior_8":{"talentPrior":8.}}
    masks = {"selection":np.isin(years,[2023,2024]),"confirmation":years==2025,"current":(years==2026)&(weeks>=4)&(weeks<=13)}
    result={"coverage":{k:int(m.sum()) for k,m in masks.items()},"variants":{}}
    for name,delta in changes.items():
        cfg=deepcopy(base);cfg.update(delta)
        states=cohort.build(teams,seasons,talents,cfg)
        for key,snap in states.items():
            for team,state in snap.items():state["q"].extend(passers[key][team]["values"])
        x=np.asarray([rating.features(states[f'{g["season"]}:{g["week"]}'][g["home"]],states[f'{g["season"]}:{g["week"]}'][g["away"]],0 if g["neutral"] else 1,"broad",g["date"]) for g in games])
        predictions=np.full(len(games),np.nan)
        for target in (2023,2024,2025,2026):
            tr=(years>=2019)&(years<target);te=years==target
            coef=rating.fit(x[tr],y[tr],INDICES,1.)
            predictions[te]=expit(x[te]@coef)
        result["variants"][name]={k:metrics(predictions[m],y[m]) for k,m in masks.items()}
        print(name,{k:round(v["logLoss"],6) for k,v in result["variants"][name].items()},flush=True)
        RESULT.write_text(json.dumps(result,indent=2))

if __name__=="__main__":main()
