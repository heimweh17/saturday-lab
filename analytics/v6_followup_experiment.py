"""Read-only retrospective v6 calibration study; never writes published data."""
import json
import math
from pathlib import Path
import numpy as np
from scipy.special import expit, logit
from scipy.optimize import minimize

ROOT = Path(__file__).resolve().parents[1]
games = [g for year in range(2023, 2027) for g in json.loads((ROOT / f"public/data/{year}.json").read_text())["predictions"] if g.get("fbs")]
games = [g for g in games if int(g["week"]) <= 13]
year = np.array([g["season"] for g in games]); week = np.array([g["week"] for g in games]); y = np.array([g["outcome"] for g in games]);
p = np.clip(np.array([g["prob"] for g in games]), 1e-6, 1-1e-6); z = logit(p)
home = np.array([not g["neutral"] for g in games], float)
score = np.array([g["margin"] for g in games]) / 8
total = np.array([g["homeScore"] + g["awayScore"] for g in games]); total = np.clip((total - 54) / 20, -2, 2)
late = (week >= 9).astype(float)
extreme = np.sign(z) * np.maximum(np.abs(z) - logit(.8), 0)

def met(q, mask):
    q=np.clip(q[mask],1e-8,1-1e-8); o=y[mask]
    return [round(float(np.mean((q>=.5)==o)),4),round(float(np.mean((q-o)**2)),6),round(float(np.mean(-o*np.log(q)-(1-o)*np.log1p(-q))),6)]

sel=(year<=2024); confirm=(year==2025); current=(year==2026)&(week>=4)
families={
  "v6": np.zeros((len(games),0)),
  "venue_residual": np.column_stack([home]),
  "score_residual": np.column_stack([score-z]),
  "late_response": np.column_stack([late*z]),
  "extreme_confidence": np.column_stack([extreme]),
  "pace_interaction": np.column_stack([z*total]),
  "venue_late": np.column_stack([home,late*z]),
  "score_venue": np.column_stack([score-z,home]),
  "score_pace": np.column_stack([score-z,z*total]),
}
print('n',len(games),'selection',sum(sel),'confirmation',sum(confirm),'current',sum(current))
print('family | selected coefficients | 2023-24 (acc,brier,loss) | 2025 | 2026 W4-13')
fitted = {}
for name,x in families.items():
    if x.shape[1]:
      def fn(b):
        v=z[sel]+x[sel]@b; return np.logaddexp(0,v).sum()-y[sel]@v+10*np.sum(b*b)/2
      fit=minimize(fn,np.zeros(x.shape[1]),method='BFGS'); b=fit.x
      q=expit(z+x@b)
    else: b=[];q=p
    fitted[name] = q
    print(name,'|',np.round(b,4),'|',met(q,sel),'|',met(q,confirm),'|',met(q,current))
for name, q in [
    ('temp_.9',expit(.9*z)),('temp_1.1',expit(1.1*z)),
    ('score_blend_10',.9*p+.1*expit(score)),
    ('score_blend_25',.75*p+.25*expit(score)),
    ('home_minus_.05',expit(z-.05*home)),
    ('late_temp_.9',expit(z*(1-.1*late))),
    ('late_temp_1.1',expit(z*(1+.1*late))),
]: print(name,'|','fixed','|',met(q,sel),'|',met(q,confirm),'|',met(q,current))

print('\n2026 slices: baseline, score residual, venue correction, temperature .9')
for label,mask in [('weeks4-8',current&(week<=8)),('weeks9-13',current&(week>=9)),('neutral',current&(home==0)),('home',current&(home==1)),('close',current&(np.abs(z)<logit(.6))),('favorite80-90',current&(np.maximum(p,1-p)>=.8)&(np.maximum(p,1-p)<.9))]:
  choices=[p,fitted['score_residual'],expit(z-.05*home),expit(.9*z)]
  print(label, sum(mask),[met(q,mask) for q in choices])

def block_boot(q, mask, reps=10000):
  groups={}
  for i in np.where(mask)[0]:
    key=(int(year[i]),int(week[i]))
    def loss(prob):
      a=np.clip(prob,1e-8,1-1e-8)
      return -y[i]*np.log(a)-(1-y[i])*np.log1p(-a)
    groups.setdefault(key,[]).append(loss(q[i])-loss(p[i]))
  keys=list(groups); sums=np.array([sum(groups[k]) for k in keys]);counts=np.array([len(groups[k]) for k in keys]);rng=np.random.default_rng(20261210); picks=rng.integers(0,len(keys),(reps,len(keys))); values=sums[picks].sum(1)/counts[picks].sum(1)
  return round(float(np.mean(values<0)),3),np.round(np.quantile(values,[.025,.5,.975]),6).tolist()

for label,q in [('score_residual',fitted['score_residual']),('home_minus_.05',expit(z-.05*home)),('temp_.9',expit(.9*z)),('late_temp_1.1',expit(z*(1+.1*late)))]:
  print('bootstrap',label,'2025',block_boot(q,confirm),'2026',block_boot(q,current))
