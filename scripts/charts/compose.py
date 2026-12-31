"""
Writes trial charts from the separate instruments, on the song's real bars. Research code: writes a dump, not the game.

    python scripts/charts/compose.py <dump.json> <out.json> [bars] [parts] [lead] [tune]

Each word switches one idea on, so its effect can be measured alone:
  bars   the writer's bar 1 is the song's bar 1 (bars.json), not the game grid's
  parts  listen to kick, snare, hat, bass, voice and lead apart instead of to the whole mix
  lead   every 4 bars, favour the part a listener would follow
  layer  every 4 bars, chart the rhythm of one part (or a pair) whose own busyness suits the level, not the loudest steps
  keep   keep today's notes and change only their lanes
  mix    hear the melody in the whole mix, as a phone would have to, without separate instruments
  tune   lanes move up and down with the melody
It keeps the planner, spacing rules and lane rules of charts.py.
"""
import copy,json,os,sys
import numpy as np
import charts as C,listen as L
LV=('chill','normal','hard'); WEIGHT=dict(kick=1.,snare=1.05,hat=.35,bass=.6,vocal=1.15,lead=.8)
BARS=json.load(open(os.path.join(os.path.dirname(__file__),'bars.json')))
def shifted(t,s0):
    """The same song with its grid starting on a real bar, at or after the start of the file."""
    st=15/t['bpm']; s=s0-16 if t['off']+(s0-16)*st>-.03 else s0; u=dict(t); u['off']=t['off']+s*st; return u,s
def hear(id,t,s,want):
    g=C.load(id,t); m=g['bars']; P,_=L.parts(id,t); st=g['st']
    P={k:np.pad(v,(0,16))[:m*16] for k,v in P.items()}
    X=np.array([P[k]*WEIGHT[k] for k in L.PARTS])                 # part x step
    if 'parts' in want:
        if 'lead' in want:
            last=None
            for b in range(0,m*16,64):
                e=X[:,b:b+64]; full=e.sum(1).copy(); full[2]*=.4
                # A voice wins if it sings for a good part of the block; stay with the last lead unless another is clearly ahead.
                if (P['vocal'][b:b+64]>.3).sum()>=8: full[4]*=1.5
                if last is not None: full[last]*=1.2
                last=int(full.argmax()); X[last,b:b+64]*=1.45
                if last not in (0,1): X[2,b:b+64]*=.7
        v=X.max(0)+.3*(X.sum(0)-X.max(0))
        B=v.reshape(m,16); D,_=C.denoise(B); g['v']=D.ravel()+1e-3; g['raw']=v
    if 'tune' in want:
        p=np.pad(L.pitch(id,t,'mix' in want),(0,16))[:m*16]; br=np.zeros(m*16); cur=0.
        for k in range(m*16):
            if p[k]>0: cur=p[k]
            br[k]=cur/5
        drum=(P['kick']>.5)&(X[3:].max(0)<.35); br[drum]-=1.2       # a bare kick sits low
        g['br']=br; g['pull']=3
    return g
SETS={'drums':('kick','snare'),'kit':('kick','snare','hat'),'voice':('vocal',),'voice+drums':('vocal','kick','snare'),
      'lead':('lead',),'lead+drums':('lead','kick','snare'),'bass':('bass',),'bass+snare':('bass','snare')}
def layered(id,t,g,P,rate,e):
    """Steps per level. Each 4-bar block follows one set of parts; harder levels keep the easier level's steps."""
    st=g['st']; m=g['bars']; v=g['v']; out={}; story={}; prev=set(); first=int(np.ceil((1.5-t['off'])/st)); med=np.median(g['rms'])
    shape=np.stack([P[k] for k in L.PARTS]).reshape(6,m,16).transpose(1,0,2).reshape(m,96); N=shape/(np.linalg.norm(shape,axis=1,keepdims=True)+1e-9); same=N@N.T
    E=L.envelopes(id); at=lambda b:int((t['off']+b*16*st)/L.H); sing=[E['rms_vocals'][max(0,at(b)):at(b+4)].mean() for b in range(m)]
    met=np.array([.25,0,.08,0,.16,0,.08,0,.2,0,.08,0,.16,0,.08,0])
    for lv in LV:
        gap=max(1,int(np.ceil(C.GAP[lv]/st-1e-6))); grid=1 if lv=='hard' or (lv=='normal' and st>=.14) else 2; on=set(prev); last=None; stay=0; chosen={}
        for b0 in range(0,m,4):
            bs=range(b0,min(m,b0+4)); quiet=np.mean([g['rms'][b] for b in bs])<.12*med
            if quiet: last=None; continue
            goal=rate[lv]*16*st*sum(e[b] for b in bs); best=None
            for nm,ks in SETS.items():
                if 'vocal' in ks and ((P['vocal'][b0*16:b0*16+64]>.3).sum()<10 or sing[b0]<.25): continue       # nobody is singing
                x=np.max([P[k][b0*16:b0*16+64]*WEIGHT[k]**.5 for k in ks],0); x=np.pad(x,(0,64-len(x)))
                on8=np.arange(64)%grid==0; c=[q for q in np.argsort(-(x+.35*met[np.arange(64)%16]),kind='stable') if on8[q] and x[q]>.22]; keep=[]
                for q in c:
                    if all(abs(q-o)>=gap for o in keep): keep.append(q)
                if len(keep)<4: continue
                # Being heard matters, and so does having about as many hits as the level wants: then nothing has to be cut.
                val=x[keep].mean()*(1.25 if 'vocal' in ks else .92 if nm in('drums','kit') else 1.)-.55*abs(np.log(len(keep)/goal))+((.12 if stay<2 else -.1) if nm==last else 0)
                if best is None or val>best[0]: best=(val,nm,keep,x)
            if best is None: continue
            _,nm,keep,x=best; stay=stay+1 if nm==last else 1; last=nm; story[lv,b0]=nm; own={}
            for bi,b in enumerate(bs):
                bar=[q for q in keep if q//16==bi]; k=int(round(rate[lv]*16*st*e[b]))+(1 if b%4==3 and lv!='chill' else 0)
                twin=next((a for a in range(b-1,b0-1,-1) if a in chosen and same[a,b]>.9 and b%4!=3),None)
                sc=lambda q:x[q]+.35*met[q%16]+(.25 if twin is not None and q%16 in chosen[twin] else 0)
                bar=sorted(bar,key=lambda q:-sc(q))[:max(k,1)]
                have=[o for o in on if o//16==b]; got=set(have)
                clear=lambda a:all(a==o or abs(a-o)>=gap for o in range(a-gap+1,a+gap) if o in on or o in got)
                for q in bar:
                    a=b0*16+q
                    if len(got)>=k: break
                    if a>=first and a not in got and clear(a): got.add(a)
                if len(got)<.75*k:                                # the part rests: let the rest of the band answer
                    for q in np.argsort(-(v[b*16:b*16+16]+.35*met),kind='stable'):
                        a=b*16+int(q)
                        if len(got)>=.75*k or v[a]<.3: break
                        if q%grid==0 and a>=first and a not in got and clear(a): got.add(a)
                on|=got; chosen[b]={a%16 for a in got}
        # breath: no endless 16th runs on Hard
        if lv=='hard' and st<.13:
            ks=sorted(on); run=1
            for i in range(1,len(ks)):
                run=run+1 if ks[i]-ks[i-1]==1 else 1
                if run>(5 if st>.12 else 3) and ks[i] not in prev: on.discard(ks[i]); run=0
        out[lv]=on; prev=set(on)
    return out,story
def pair(id,lv,t,s,ln,g):
    """Today's two-lane hits, moved with their notes: the second lane goes to the other hand."""
    n={}; out={}
    for k,_ in C.ks_of(t,t['d'][lv]): n[k-s]=n.get(k-s,0)+1
    for k in [k for k in ln if n[k]>1]:
        near=[l for q,l in ln.items() if q!=k and abs(q-k)*g['st']<.3]
        out[k]=min((2,3) if ln[k]<2 else (0,1),key=lambda p:(p in near,C.u(id,k,p)))
    return out
def compose(id,t,want):
    u,s=shifted(t,BARS[id]) if 'bars' in want else (t,0); u=copy.deepcopy(u); g=hear(id,u,s,want); old={}
    st=g['st']
    for lv in LV:
        N=C.ks_of(t,t['d'][lv]); ks=[k for k,_ in N]; old[lv]=len(set(ks))/((ks[-1]-ks[0])*st)     # same density as today
    P,e=C.plan(id,u,g,old)
    if 'layer' in want:
        Q,_=L.parts(id,u); Q={k:np.pad(x,(0,16))[:g['bars']*16] for k,x in Q.items()}; P,u['story']=layered(id,u,g,Q,old,e); u['story']=[[lv,b,n] for (lv,b),n in u['story'].items()]
    if 'keep' in want:
        for lv in LV: P[lv]={k-s for k,_ in C.ks_of(t,t['d'][lv]) if 0<=k-s<len(g['v'])}
    for lv in LV:
        ln=C.lanes(id,lv,P[lv],g); db=C.doubles(id,lv,ln,g,e) if 'keep' not in want else pair(id,lv,t,s,ln,g); u['d'][lv]=[[u['off']+k*st,int(l)] for k,l in sorted(list(ln.items())+list(db.items()))]
    u['off']=t['off']; return u
def job(a): return a[0],compose(*a)
if __name__=='__main__':
    from multiprocessing import Pool
    D=json.load(open(sys.argv[1])); want=set(sys.argv[3:])
    with Pool(4) as p: json.dump(dict(p.map(job,[(id,t,want) for id,t in D.items()],1)),open(sys.argv[2],'w'))
