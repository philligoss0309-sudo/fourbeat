"""
Moves the lanes of every built-in chart with the melody. No note changes its time, and holds stay as they are.

    npx vitest run --config scripts/charts/dump.config.ts     # every chart as the game plays it -> $CHARTS_OUT
    python scripts/charts/tune.py write <dump.json>           # needs the parts from split.py; then raise CHART_VERSION
    python scripts/charts/tune.py try <dump.json> <out.json>  # the same into a dump, for score.py
"""
import copy,json,sys
from multiprocessing import Pool
import numpy as np
import charts as C,compose as M,holds as H
REPEAT={'chill':.6,'normal':.34,'hard':.2,'expert':.2}          # seconds before a lane may come again
def relane(id,t,lv):
    u,s=M.shifted(t,M.BARS[id]); g=M.hear(id,u,s,{'tune'}); st=g['st']; N=C.ks_of(t,t['d'][lv]); n={}
    for k,_ in N: n[k-s]=n.get(k-s,0)+1
    hold={k-s:int(round(x[2]/st)) for (k,_),x in zip(N,t['d'][lv]) if len(x)>2 and x[2]}
    g['br']=np.pad(g['br'],(0,64),mode='edge'); g['v']=np.pad(g['v'],(0,64)); g['even']=EVEN
    off=min(0,min(n)); assert off==0,(id,lv)
    L=C.lanes(id,lv,n,g,holds=hold); ks=sorted(L)
    def clash(k,l):
        # Notes too close in one lane, and notes in the lane of a hold that has not ended.
        return sum(L[q]==l and (abs(q-k)*st<REPEAT[lv] or q<k<=q+hold.get(q,-9)+.2/st or k<q<=k+hold.get(k,-9)+.2/st) for q in ks if q!=k and abs(q-k)*st<3)
    for k in ks:
        if clash(k,L[k]) and k not in hold: L[k]=min(range(4),key=lambda l:(clash(k,l),abs(l-L[k])))
    take={}                      # every (step, lane) in use
    for k,l in L.items(): take.setdefault(l,set()).add(k)
    N=[(k,l) for k,l in L.items()]
    for k in sorted(k for k in n if n[k]>1):
        def cost(l):
            near=min([abs(q-k) for q in take.get(l,()) if q!=k] or [99])*st
            held=any(h<=k+.25/st and k<=h+m+.25/st and L[h]==l for h,m in hold.items())
            return (50 if near<REPEAT[lv] else 0)+(99 if held else 0)+(2 if (l<2)==(L[k]<2) else 0)-min(near,1)+.1*C.u(id,lv,k,l)
        l=min((l for l in range(4) if l!=L[k]),key=cost)
        if cost(l)>40: print('  crowded double',id,lv,k)
        take.setdefault(l,set()).add(k); N.append((k,l))
    return sorted((k+s,int(l)) for k,l in N),{k+s:(int(L[k]),m) for k,m in hold.items()}
EVEN=.10
def job(a): return a[0],{lv:relane(*a,lv) for lv in H.LV}
if __name__=='__main__':
    D=json.load(open(sys.argv[2]))
    with Pool(4) as p: R=dict(p.map(job,list(D.items()),1))
    for id,t in D.items():
        for lv in H.LV: assert sorted(k for k,_ in C.ks_of(t,t['d'][lv]))==sorted(k for k,_ in R[id][lv][0]),(id,lv)
    if sys.argv[1]=='write': H.save(D,R)
    else:
        for id,t in D.items():
            st=15/t['bpm']; t['d']={lv:[[t['off']+k*st,l]+([h[k][1]*st] if h.get(k,(None,))[0]==l else []) for k,l in N] for lv,(N,h) in R[id].items()}
        json.dump(D,open(sys.argv[3],'w'))
