"""Symmetric nonlinear benchmark; not a deployable scalar-ranking model."""
import json
import pickle
import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
from pipeline import ROOT, metrics

CACHE=ROOT/'analytics/production-cache'
years,weeks,ids,y,x,_=pickle.load((CACHE/'structural-study-matrix.pkl').open('rb'))
columns=[0,6,8,9,10,11,12,13,15,16]
x=x[:,columns]
configs=[(depth,leaf,steps) for depth in (2,3) for leaf in (30,80) for steps in (120,240)]
pred={}
for depth,leaf,steps in configs:
    name=f'd{depth}_leaf{leaf}_steps{steps}';p=np.full(len(y),np.nan)
    for target in (2023,2024,2025,2026):
        train=(years>=2019)&(years<target);test=years==target
        xx=np.vstack([x[train],-x[train]]);yy=np.r_[y[train],1-y[train]]
        clf=HistGradientBoostingClassifier(max_depth=depth,min_samples_leaf=leaf,max_iter=steps,learning_rate=.04,l2_regularization=10,random_state=20261210)
        clf.fit(xx,yy)
        p[test]=.5*(clf.predict_proba(x[test])[:,1]+1-clf.predict_proba(-x[test])[:,1])
    pred[name]=p
    print('tested',name,flush=True)
selection=np.isin(years,[2023,2024]);confirmation=years==2025;current=(years==2026)&(weeks>=4)&(weeks<=13)
ranking=sorted(configs,key=lambda c:metrics(pred[f'd{c[0]}_leaf{c[1]}_steps{c[2]}'][selection],y[selection])['logLoss'])
result={'selectionOrder':[f'd{a}_leaf{b}_steps{c}' for a,b,c in ranking], 'variants':{name:{'selection':metrics(p[selection],y[selection]),'confirmation':metrics(p[confirmation],y[confirmation]),'current':metrics(p[current],y[current])} for name,p in pred.items()}}
(CACHE/'nonlinear-benchmark-results.json').write_text(json.dumps(result,indent=2))
for name in result['selectionOrder']:
    print(name,{label:round(result['variants'][name][label]['logLoss'],6) for label in ('selection','confirmation','current')},flush=True)
