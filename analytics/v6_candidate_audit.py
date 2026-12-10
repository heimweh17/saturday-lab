"""Paired diagnostics of the exploratory trench metrics; read-only."""
import json
import numpy as np
from pipeline import ROOT, metrics

data=json.loads((ROOT/'analytics/production-cache/new-inputs-results.json').read_text())
games=data['games'];years=np.array([g['season'] for g in games]);weeks=np.array([g['week'] for g in games]);y=np.array([g['outcome'] for g in games])
def losses(p):
    q=np.clip(p,1e-8,1-1e-8)
    return -y*np.log(q)-(1-y)*np.log1p(-q)
base=np.array(data['variants']['v6_rebuild']['probabilities'],float)
for name in ('line_yards_per_carry','rushing_stuff_rate','EPA_non_explosive_rushing_per_play','trench_pair'):
    p=np.array(data['variants'][name]['probabilities'],float)
    print('\n',name)
    for label,mask in [('2023',years==2023),('2024',years==2024),('2025',years==2025),('2026 W4-13',(years==2026)&(weeks>=4)&(weeks<=13)),('2023-25',np.isin(years,[2023,2024,2025]))]:
        print(label,'n',int(mask.sum()),'baseline',metrics(base[mask],y[mask]),'candidate',metrics(p[mask],y[mask]))
    for label,mask in [('2023-25',np.isin(years,[2023,2024,2025])),('2026 W4-13',(years==2026)&(weeks>=4)&(weeks<=13))]:
        d=losses(p)-losses(base); blocks={}
        for i in np.flatnonzero(mask):blocks.setdefault((years[i],weeks[i]),[]).append(d[i])
        sums=np.array([sum(v) for v in blocks.values()]);counts=np.array([len(v) for v in blocks.values()]);rng=np.random.default_rng(20261210);ix=rng.integers(0,len(blocks),(10000,len(blocks)));draws=sums[ix].sum(1)/counts[ix].sum(1)
        print(label,'bootstrap P(candidate lower)',round(float(np.mean(draws<0)),3),'95% interval',np.round(np.quantile(draws,[.025,.975]),6).tolist())
        if label=='2026 W4-13':
            for lo,hi in [(.5,.6),(.6,.7),(.7,.8),(.8,.9),(.9,1.01)]:
                f=np.maximum(p,1-p);band=mask&(f>=lo)&(f<hi);actual=np.where(p[band]>=.5,y[band],1-y[band])
                print('favorite band',lo,hi,'n',int(band.sum()),'forecast',round(float(np.mean(f[band])),3) if band.any() else None,'actual',round(float(np.mean(actual)),3) if band.any() else None)
