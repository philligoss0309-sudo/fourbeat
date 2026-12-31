"""
Checks the built-in songs' note charts against the music, and writes new ones. Run from the repo root:

    npx vitest run --config scripts/charts/dump.config.ts     # every chart as the game plays it -> $CHARTS_OUT
    python scripts/charts/charts.py audit <dump.json>
    python scripts/charts/charts.py write <dump.json>          # rewrites public/charts, src/songs/charts.ts

Needs numpy and librosa. The result is the same every time. `write` starts from the charts in the dump, so to repeat
the 2026-12-30 rewrite, dump commit c151433 first. A second pass over its own output changes charts again.
Then run holds.py, which adds Expert and the hold notes.
"""
import glob,hashlib,json,os,re,sys,zlib
import numpy as np,librosa
CACHE=os.environ.get('CHARTS_CACHE','/tmp/fourbeat-charts'); os.makedirs(CACHE,exist_ok=True)
LV=('chill','normal','hard')

# ---- listening ----
def feats(id):
    p=f'{CACHE}/{id}.npz'
    if os.path.exists(p): return np.load(p)
    y,sr=librosa.load(glob.glob(f'public/audio/tracks/{id}-*.mp3')[0],sr=22050)
    hop=128
    S=np.abs(librosa.stft(y,n_fft=1024,hop_length=hop))
    f=librosa.fft_frequencies(sr=sr,n_fft=1024)
    L=np.log1p(50*S/ S.max())
    fl=np.maximum(0,L[:,2:]-L[:,:-2]); fl=np.pad(fl,((0,0),(2,0)))
    b=lambda a,c:fl[(f>=a)&(f<c)].mean(0)
    rms=librosa.feature.rms(y=y,frame_length=2048,hop_length=hop)[0][:fl.shape[1]]
    r=dict(low=b(30,160),mid=b(160,2000),pres=b(2000,5000),high=b(5000,11000),rms=rms,hop=hop/sr)
    np.savez(p,**r); return r
def steps(id,t):
    F=feats(id); h=float(F['hop']); st=60/t['bpm']/4; n=int((t['dur']-t['off'])/st)-1
    out={}
    for k in('low','mid','pres','high'):
        x=F[k]/(np.percentile(F[k],98)+1e-9)
        # attack in audio is ~2ms before grid; stft centered
        out[k]=np.array([x[max(0,int((t['off']+i*st)/h)-3):int((t['off']+i*st)/h)+4].max() for i in range(n)])
        ph=[np.mean([x[int((t['off']+i*st+d)/h)] for i in range(0,n,4)]) for d in np.arange(-.04,.041,.01)]
        out[k+'_ph']=ph
    out['rms']=np.array([F['rms'][int((t['off']+i*st)/h):int((t['off']+(i+1)*st)/h)].mean() for i in range(n)])
    out['n']=n; return out
def sal(s): return 1.2*s['low']+.8*s['mid']+1.*s['pres']+.7*s['high']
def rank(v,w=32):
    n=len(v); return np.array([(v[max(0,i-w):i+w+1]<v[i]).mean() for i in range(n)])
def denoise(B):
    """B: bars x feat. Mix each bar with the bars most like it, so a repeated groove reads the same each time."""
    X=B-B.mean(1,keepdims=True); X=X/(np.linalg.norm(X,axis=1,keepdims=True)+1e-9)
    S=X@X.T; out=np.empty_like(B)
    for i in range(len(B)):
        o=[j for j in np.argsort(-S[i]) if j!=i and S[i,j]>.6][:6]
        out[i]=.6*B[i]+.4*B[o].mean(0) if o else B[i]
    return out,S
def load(id,t):
    s=steps(id,t); m=s['n']//16
    F=np.concatenate([s[k][:m*16].reshape(m,16) for k in('low','mid','pres','high')],1)
    D,S=denoise(F); d={k:D[:,i*16:(i+1)*16].ravel() for i,k in enumerate(('low','mid','pres','high'))}
    v=sal(d); rms=s['rms'][:m*16].reshape(m,16).mean(1)
    return dict(v=v,d=d,rms=rms,bars=m,S=S,raw=sal(s)[:m*16],st=60/t['bpm']/4)
def ks_of(t,N): return [(int(round((a-t['off'])/(60/t['bpm']/4))),int(l)) for a,l,*_ in N]

# ---- the check: a second onset detector that the writer never sees ----
def env(id):
    p=f'{CACHE}/{id}.j.npy'
    if os.path.exists(p): return np.load(p)
    y,sr=librosa.load(glob.glob(f'public/audio/tracks/{id}-*.mp3')[0],sr=22050)
    o=librosa.onset.onset_strength(y=y,sr=sr,hop_length=220,n_mels=138,lag=2,max_size=3); np.save(p,o); return o
def J(id,t):
    o=env(id); h=220/22050; st=60/t['bpm']/4; n=int((t['dur']-t['off'])/st)-1
    v=np.array([o[max(0,int((t['off']+k*st)/h)-2):int((t['off']+k*st)/h)+5].max() for k in range(n)]); return rank(v)

# ---- writing ----
import zlib
TARGET={'chill':(1.25,1.75),'normal':(2.1,3.0),'hard':(3.5,4.9)}
GAP={'chill':.42,'normal':.16,'hard':.083}       # seconds between any two notes
JACK={'chill':.6,'normal':.38,'hard':.26}       # seconds before a lane may repeat
# Songs where a full chart would be more than the music asks for, or would pass their Expert chart.
CALM={('ginger-03','hard'):.76,('cherry-03','hard'):.84,('drifa-01','hard'):.8}
def u(*a): return zlib.crc32('|'.join(map(str,a)).encode())/2**32

def plan(id,t,g,want_of={},beatlove=1.6):
    """Which steps carry a note, per level. Easier levels are subsets of harder ones."""
    st=g['st']; v=g['v']; nb=g['bars']; bar=16*st; V=v.reshape(nb,16)
    med=np.median(g['rms']); top=np.sort(V,1)[:,-6:].mean(1)
    x=.5*g['rms']/med+.5*top/np.median(top)
    x=np.array([x[b//4*4:b//4*4+4].mean()*.6+x[b]*.4 for b in range(nb)])
    e=np.clip(.2+.8*x,.4,1.2)
    loud=np.where(g['rms']>.2*med)[0]; first,last=loud[0],loud[-1]
    busy=(np.sort(V,1)[:,::-1][:,:10].mean(1)/top)[first:last+1].mean()     # how filled-in the groove is
    heat=np.clip(.55*(t['bpm']-88)/(178-88)+.9*(busy-.72)/.2*.45,0,1)
    met=np.array([.20,0,.09,0,.17,0,.09,0]*2); met[0]+=.05
    ref=np.array([np.median(top[max(0,b-4):b+5]) for b in range(nb)])
    lr=rank(v,24).reshape(nb,16)
    out={}; prev=set()
    for lv in LV:
        lo,hi=TARGET[lv]; want=want_of.get(lv,(lo+(hi-lo)*heat)*CALM.get((id,lv),1)); gap=max(1,int(np.ceil(GAP[lv]/st-1e-6)))
        if lv=='normal' and st<.17: gap=max(gap,2)
        top_run={'chill':99,'normal':4,'hard':10}[lv]
        on=set(prev)
        for b in range(first,last+1):
            if g['rms'][b]<.1*med: continue
            k=want*bar*e[b]; k=int(np.floor(k+.5))
            if b%4==3 and lv!='hard': k+=1
            if b%4==3 and lv=='hard': k+=2
            m=met*(beatlove if lv=='chill' else 1.0 if lv=='normal' else .7)
            s=.45*V[b]/ref[b]+.6*lr[b]+m
            if b%8>=4 and b-4>=first:                  # the second half of a phrase answers the first
                strongest=set(np.argsort(-s,kind='stable')[:3])
                for q in range(16):
                    if (b-4)*16+q in on and q not in strongest: s[q]-=.14
            if lv=='chill': s[1::2]=-9
            if lv=='normal' and st<.14: s[1::2]-=.35
            if lv=='hard' and st<.1: s[1::2]-=.12
            have=sum(1 for q in on if q//16==b)
            for q in np.argsort(-s,kind='stable'):
                if have>=k: break
                if s[q]<(.5 if lv!='hard' else .36) and have: break
                a=b*16+int(q)
                if a*st+t['off']<1.5 or a in on: continue
                if any((a+d) in on for d in range(-gap+1,gap)): continue
                if lv=='hard' and gap==1 and st<.13:       # no 16th run longer than 5 notes
                    run=1; i=a-1
                    while i in on: run+=1;i-=1
                    i=a+1
                    while i in on: run+=1;i+=1
                    if run>(5 if st>.12 else 3): continue
                if lv!='chill':                            # a stream of 8ths stops for breath
                    run=1; i=a-2
                    while i in on: run+=1;i-=2
                    i=a+2
                    while i in on: run+=1;i+=2
                    if run>top_run and st<(.14 if lv=='hard' else .11): continue
                on.add(a); have+=1
        out[lv]=on; prev=on
    return out,e

def lanes(id,lv,steps,g,fixed={},keep=(),holds={}):
    """Beam search for lanes: alternate hands, follow the brightness of the sound, reuse a figure when the music repeats.
    `holds` is {step: length}: notes under one stay out of its lane, and lean to the other hand."""
    st=g['st']; d=g['d']; S=g['S']; ks=sorted(steps); jack=JACK[lv]
    br=g['br'] if 'br' in g else np.log((d['pres']+d['high']+.05)/(d['low']+d['mid']+.05)); br=np.pad(br,(0,64),mode='edge')
    rh={}
    for k in ks: rh.setdefault(k//16,[]).append(k%16)
    model={}; seen=[]
    for b in sorted(rh):
        c=[a for a in seen if rh[a]==rh[b] and max(a,b)<len(S) and S[a,b]>.55]
        if c:
            root=model.get(c[-1],(c[-1],0,0))[0]; n=1+sum(1 for a in seen if model.get(a,(None,))[0]==root)
            if n<8: model[b]=(root,(0,1,0,2,1,3,0,2)[n],n)     # after eight bars, a new figure
        seen.append(b)
    paths=[(0.,[])]; cover={}
    for h,m in holds.items():
        for q in ks:
            if h<q<h+m+.25/st: cover[q]=ks.index(h)
    for i,k in enumerate(ks):
        nxt=[]; c0=cover.get(k)
        for c,p in paths:
            cnt=np.bincount(p[-24:],minlength=4) if p else np.zeros(4)
            for l in range(4):
                if k in fixed and l not in fixed[k]: continue
                x=c+.12*u(id,lv,k,l)
                x+=g.get('even',.10)*max(0,cnt[l]-len(p[-24:])/4)
                if c0 is not None: x+=50 if l==p[c0] else .8 if (l<2)==(p[c0]<2) else 0
                if p:
                    q=p[-1]; dt=(k-ks[i-1])*st
                    if l==q:
                        if dt<jack-1e-6: x+=50
                        else: x+=.55
                        if len(p)>1 and p[-2]==l: x+=3
                    elif (l<2)==(q<2):
                        x+=.9 if dt<.15 else .25 if dt<.3 else .05
                        if len(p)>1 and (p[-2]<2)==(l<2) and dt<.2: x+=1.2
                    d2=(k-ks[i-2])*st if len(p)>1 else 9
                    if len(p)>1 and p[-2]==l and l!=q and d2<jack: x+=.35
                    if len(p)>3 and p[-2]==l and p[-1]==p[-3] and p[-4]==l: x+=.9 if dt<.3 else .5
                    if abs(br[k]-br[ks[i-1]])>.35: x+=g.get('pull',1)*(-.25 if (br[k]>br[ks[i-1]])==(l>q) and l!=q else .1)
                m=model.get(k//16)
                if m:
                    try: j=ks.index(m[0]*16+k%16)
                    except ValueError: j=-1
                    if 0<=j<len(p):
                        want=(p[j],3-p[j],p[j]^1,p[j]^2)[m[1]]
                        x+= -.8 if l==want else .3
                nxt.append((x,p,l))
        nxt.sort(key=lambda z:(z[0],))
        paths=[]; seenk=set()
        for x,p,l in nxt:
            key=(tuple(p[-3:]),l,p[c0] if c0 is not None else -1)
            if key in seenk: continue
            seenk.add(key); paths.append((x,p+[l]))
            if len(paths)>=48: break
    return dict(zip(ks,paths[0][1]))

def doubles(id,lv,L,g,e,skip=()):
    if lv=='chill': return {}
    st=g['st']; ks=sorted(L); v=g['v']; beat=4*st; out={}; last=-99
    share=.03 if lv=='normal' else .085
    clear=.34 if lv=='normal' else .19; space=1.9 if lv=='normal' else .6
    cand=[k for k in ks if k%2==0]
    def w(k): return v[k]*(1+.5*(k%64==0)+.25*(k%16==0)+.2*(k%8==4))*e[k//16]
    for k in sorted(cand,key=lambda k:(-w(k),k)):
        if len(out)>=share*len(ks): break
        if k in skip or any(abs(k-o)*st<space for o in out): continue
        i=ks.index(k)
        near=[q for q in ks[max(0,i-6):i+7] if q!=k]
        if near and min(abs(q-k) for q in near)*st<clear: continue
        for p in sorted((2,3) if L[k]<2 else (0,1),key=lambda p:u(id,k,p)):
            if all(abs(q-k)*st>=max(JACK[lv],.3) for q in near if L[q]==p or out.get(q)==p): out[k]=p; break
    return out
# ---- judging ----
GRID={'chill':2,'normal':2,'hard':1}
def fit(r,ks,lv,b0=0,b1=None):
    """How much of what the music offers these steps catch: 1 is the best possible with this many notes, 0 is chance."""
    got=top=0
    for b in range(b0*16,(b1*16 if b1 else len(r)),64):
        kk=[k for k in ks if b<=k<b+64 and k<len(r)]; c=np.sort(r[b:b+64][::GRID[lv]])[::-1][:len(kk)]; kk=kk[:len(c)]
        got+=(r[kk]-.5).sum() if kk else 0; top+=(c-.5).sum()
    return got/top if top else 1
def flags(N,g,lv):
    """Weak 4-bar blocks: D same rhythm for 8 bars, A strong hits without notes, S sudden wall of notes, J awkward repeats."""
    v=g['v']; st=g['st']; n=len(v); N=[x for x in N if x[0]<n]; ks=sorted({k for k,_ in N}); by={}
    for k,l in N: by.setdefault(k,set()).add(l)
    strong=v>=np.percentile(v[g['rms'].repeat(16)>.2*g['rms'].max()],88)
    rh={b:tuple(k%16 for k in ks if k//16==b) for b in range(g['bars'])}
    nps=len(N)/((ks[-1]-ks[0])*st); out={}
    for b0 in range(ks[0]//64*4,ks[-1]//16+1,4):
        f=''; bk=[k for k in ks if b0*16<=k<(b0+4)*16]
        if not bk: continue
        sk=[k for k in range(b0*16,min(n,(b0+4)*16)) if strong[k]]
        if lv!='chill' and len(sk)>4 and np.mean([k in by for k in sk])<.6: f+='A'
        if b0+4<=g['bars'] and b0>=4 and len({rh[b] for b in range(b0-4,b0+4)})==1: f+='D'
        if sum(1 for x in N if b0*16<=x[0]<(b0+4)*16)/(64*st)>1.45*nps: f+='S'
        for i in range(1,len(bk)):
            b,c=bk[i-1],bk[i]
            if by[b]&by[c] and (c-b)*st<{'chill':.56,'normal':.31,'hard':.17}[lv]: f+='J'; break
            if i>1 and by[bk[i-2]]&by[c] and (c-bk[i-2])*st<{'chill':.56,'normal':.31,'hard':.17}[lv]: f+='J'; break
            if i>1 and by[bk[i-2]]&by[b]&by[c] and (c-bk[i-2])*st<(.62 if lv=='hard' else .8): f+='J'; break
        if f: out[b0]=f
    return out
def audit(D):
    tot={}
    for id,t in D.items():
        g=load(id,t); r=J(id,t); print(id)
        for lv in LV:
            N=ks_of(t,t['d'][lv]); ks=sorted({k for k,_ in N}); ln=np.bincount([l for _,l in N],minlength=4)/len(N)
            fl=flags(N,g,lv); nb=(ks[-1]//64)-(ks[0]//64)+1; tot.setdefault(lv,[]).append((fit(r,ks,lv),len(fl)/nb))
            print(f"  {lv:6} {len(N):3} notes {len(N)/((ks[-1]-ks[0])*g['st']):.1f}/s  fit {fit(r,ks,lv):.2f}  weak {len(fl)}/{nb} {' '.join(f'{b}:{x}' for b,x in fl.items())}{'  UNUSED LANE' if ln.min()<.03 else ''}")
    for lv in LV: print(lv,'mean fit %.2f, weak blocks %.0f%%'%(np.mean([a for a,_ in tot[lv]]),100*np.mean([b for _,b in tot[lv]])))

def write(D):
    report={}
    for id,t in D.items():
        g=load(id,t); r=J(id,t); gen=t['src']=='gen'
        P,e=plan(id,t,g,beatlove=6 if id=='sage-02' else 1.6)
        for lv in LV:
            old=ks_of(t,t['d'][lv]); ok=sorted({k for k,_ in old}); gain=fit(r,P[lv],lv)-fit(r,ok,lv)
            if gen or gain>=.05:
                L=lanes(id,lv,P[lv],g); dbl=doubles(id,lv,L,g,e)
                N=sorted(list(L.items())+list(dbl.items())); why='rewritten'
            else:
                fl=flags(old,g,lv); nps=len(old)/((ok[-1]-ok[0])*g['st'])
                Q,_=plan(id,t,g,{l:nps for l in (lv,)})
                keep={k for k in ok}; redo=[]
                for b,f in fl.items():
                    span=range(b*16,(b+4)*16); new={k for k in Q[lv] if k in span}; was={k for k in ok if k in span}
                    if f=='J': new=was
                    # A new bar must not crowd the kept notes on either side.
                    gap=max(1,int(np.ceil(GAP[lv]/g['st']-1e-6))); rest=keep-was
                    new={k for k in new if not any(k+d in rest for d in range(-gap+1,gap))}
                    trial=sorted(rest|new)
                    if f!='J' and (len(new)<.75*len(was) or fit(r,new,lv,b,b+4)<fit(r,was,lv,b,b+4)-.03): continue
                    keep=set(trial); redo.append(b)
                byk={}
                for k,l in old: byk.setdefault(k,[]).append(l)
                fixed={k:byk[k][:1] for k in keep if k in byk and k//64*4 not in redo}
                L=lanes(id,lv,keep,g,fixed); N=[(k,L[k]) for k in keep]
                near=lambda k,l:any(b==l and a!=k and abs(a-k)*g['st']<JACK[lv] for a,b in L.items())
                N+=[(k,l) for k in fixed for l in byk[k][1:] if not (redo and near(k,l))]; N=sorted(set(N)); why=f'patched {redo}' if redo else 'kept'
                if not redo: N=sorted(old)
            report[id,lv]=why; print(id,lv,why,f'{gain:+.2f}',len(old),'->',len(N))
            t['d'][lv]=[[t['off']+k*g['st'],int(l)] for k,l in N]; t.setdefault('k',{})[lv]=N
    save(D,report)

def save(D,report):
    src=open('src/songs/tracks.ts').read(); rows=[]
    for id,t in D.items():
        if t['src']=='gen':
            body=[]
            for lv in LV:
                N=t['k'][lv]; m=[0]*((max(k for k,_ in N)//16+1)*16)
                for k,l in N: m[k]|=1<<l
                h=''.join('%x'%x for x in m); body.append(f"    {lv}: '{' '.join(h[i:i+16] for i in range(0,len(h),16))}',")
            rows.append(f"  '{id}': {{\n"+'\n'.join(body)+'\n  },'); continue
        path=f'public/charts/{id}.json'; c=json.load(open(path))
        for lv,key in zip(LV,('easy','normal','hard')):
            if report[id,lv]=='kept': continue
            d=c['difficulties'][key]; was={round(n['beat']*4):n for n in d['notes'] if n['type']=='hold'}; N=t['k'][lv]; out=[]
            for i,(k,l) in enumerate(N):
                n={'beat':k/4,'timeSec':round(t['off']+k*15/t['bpm'],3),'lane':l,'type':'tap'}
                if k in was:
                    end=n['timeSec']+was[k]['durationSec']+.15
                    if not any(b==l and a>k and t['off']+a*15/t['bpm']<end for a,b in N[i+1:]):
                        n['type']='hold'; n['durationSec']=was[k]['durationSec']; was.pop(k)
                out.append(n)
            holds=sum(n['type']=='hold' for n in out); nps=round(len(out)/(out[-1]['timeSec']-out[0]['timeSec']),2)
            d.update(noteCount=len(out),holdCount=holds,nps=nps,notes=out)
            at=src.index(f"  '{id}': {{"); pat=re.compile(rf"      {key}: \{{[^}}]*\}}")
            m=pat.search(src,at); src=src[:m.start()]+f"      {key}: {{ noteCount: {len(out)}, holdCount: {holds}, nps: {nps} }}"+src[m.end():]
        open(path,'w').write(json.dumps(c,indent=2,ensure_ascii=False))
        if id.startswith('drifa'):
            f=open('src/dancers/drifa.ts').read(); at=f.index('chartMd5',f.index(f"id: '{id}',\n")); 
            f=f[:at]+re.sub(r"'[0-9a-f]{32}'","'"+hashlib.md5(open(path,'rb').read()).hexdigest()+"'",f[at:],count=1); open('src/dancers/drifa.ts','w').write(f)
    open('src/songs/tracks.ts','w').write(src)
    open('src/songs/charts.ts','w').write(open('scripts/charts/charts.ts.head').read().replace('/*CHARTS*/','\n'.join(rows)))
if __name__=='__main__':
    D=json.load(open(sys.argv[2])); {'audit':audit,'write':write}[sys.argv[1]](D)
