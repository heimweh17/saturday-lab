"""Read-only, time-ordered structural alternatives to v6.

Uses the ignored operational source cache and writes only ignored research cache.
Run: python analytics/v6_structural_study.py
"""
from __future__ import annotations

import json
import pickle
from pathlib import Path

import numpy as np
from scipy.optimize import minimize
from scipy.special import expit

from pipeline import ROOT, metrics


CACHE = ROOT / "analytics/production-cache/structural-study-matrix.pkl"
RESULT = ROOT / "analytics/production-cache/structural-study-results.json"
BASE = [0, 6, 8, 9, 10, 11, 12, 13, 15, 16]


def matrix():
    if CACHE.exists():
        with CACHE.open("rb") as f:
            return pickle.load(f)
    import weekly_refresh as refresh
    import ranking_review as rating

    teams, seasons, boxes, audit, coverage, passer_coverage, states, production = refresh.build_states()
    records = []
    for year in range(2019, 2027):
        for g in seasons[year]["games"]:
            if not g["fbs"]:
                continue
            a = states[f"{year}:{g['week']}"][g["home"]]
            b = states[f"{year}:{g['week']}"][g["away"]]
            x = np.asarray(rating.features(a, b, 0 if g["neutral"] else 1, "broad", g["date"]), float)
            sa, sb = a["sample"], b["sample"]
            # Signed under swapping the teams; all inputs are pregame team states.
            extra = [
                a["offense"] - b["offense"],
                a["defense"] - b["defense"],
                (a["offense"] * b["defense"] - b["offense"] * a["defense"]) / 10,
                a["q"][13] * a["q"][14] - b["q"][13] * b["q"][14],
                x[0] * (1 / (1 + sa) + 1 / (1 + sb)),
                a["q"][8] / (1 + sa) - b["q"][8] / (1 + sb),
                a["q"][10] / (1 + sa) - b["q"][10] / (1 + sb),
            ]
            rest = x[16]
            extra.extend([np.sign(rest) * (1 <= abs(rest) < 3), np.sign(rest) * (3 <= abs(rest) < 10), np.sign(rest) * (abs(rest) >= 10)])
            records.append((year, g["week"], g["id"], float(g["hs"] > g["as"]), np.r_[x, extra]))
    y = np.array([r[3] for r in records]); years = np.array([r[0] for r in records]); weeks = np.array([r[1] for r in records]); x = np.array([r[4] for r in records]); ids = [r[2] for r in records]
    payload = (years, weeks, ids, y, x, production)
    with CACHE.open("wb") as f:
        pickle.dump(payload, f)
    return payload


def fit(x, y, indices, ridge):
    z = x[:, indices]; scale = np.maximum(np.sqrt(np.mean(z*z, axis=0)), 1e-6); z = z / scale
    def objective(beta):
        logits = z @ beta
        return np.logaddexp(0, logits).sum() - y @ logits + ridge / 2 * (beta @ beta), z.T @ (expit(logits)-y) + ridge*beta
    # Existing v6 strength terms stay nonnegative. New interaction corrections are signed.
    bounds = [(None, None) if i == 16 or i >= 17 else (0, None) for i in indices]
    result = minimize(objective, np.zeros(len(indices)), jac=True, method="L-BFGS-B", bounds=bounds, options={"maxiter": 500, "ftol": 1e-11})
    if not result.success:
        raise RuntimeError(result.message)
    coef = np.zeros(x.shape[1]); coef[indices] = result.x / scale
    return coef


def main():
    years, weeks, ids, y, x, production = matrix()
    variants = {
        "v6_rebuild": BASE,
        "offense_defense_split": [i for i in BASE if i != 0] + [17, 18],
        "offense_defense_matchup": BASE + [19],
        "passer_experience_interaction": BASE + [20],
        "sample_uncertainty": BASE + [21],
        "efficiency_sample": BASE + [22, 23],
        "nonlinear_rest": [i for i in BASE if i != 16] + [24, 25, 26],
        "split_plus_passer": [i for i in BASE if i != 0] + [17, 18, 20],
    }
    probs = {name: np.full(len(y), np.nan) for name in variants}
    coefs = {name: {} for name in variants}
    for target in range(2023, 2027):
        train = (years >= 2019) & (years < target); test = years == target
        for name, indices in variants.items():
            coef = fit(x[train], y[train], indices, 1.)
            probs[name][test] = expit(x[test] @ coef)
            coefs[name][target] = coef
        print("fitted", target, flush=True)
    old = json.loads((ROOT / "public/data/2026.json").read_text())
    published = {g["id"]:g["prob"] for g in old["predictions"]}
    current = (years==2026)&(weeks>=4)&(weeks<=13)
    official = np.array([published[ids[i]] for i in np.where(current)[0]])
    report = {"coverage":{"selection":int(np.isin(years,[2023,2024]).sum()),"confirmation":int((years==2025).sum()),"current":int(current.sum())},"productionReconstructionMaxAbsDifference":float(np.max(np.abs(probs["v6_rebuild"][current]-official))),"variants":{}}
    for name, p in probs.items():
        report["variants"][name] = {label:metrics(p[mask],y[mask]) for label,mask in [("selection",np.isin(years,[2023,2024])),("confirmation",years==2025),("current",current)]}
        report["variants"][name]["coefficients2026"]={str(i):float(v) for i,v in enumerate(coefs[name][2026]) if abs(v)>1e-10}
    report["published2026"] = metrics(official,y[current])
    RESULT.write_text(json.dumps(report,indent=2))
    print(json.dumps({"coverage":report["coverage"],"reconstructionMax":report["productionReconstructionMaxAbsDifference"],"variants":{name:{k:v["logLoss"] for k,v in row.items() if k in ("selection","confirmation","current")} for name,row in report["variants"].items()},"published2026":report["published2026"]},indent=2),flush=True)


if __name__ == "__main__":
    main()
