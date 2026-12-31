"""
Writes Expert, and the hold notes of every level, on top of the charts that charts.py wrote. Run from the repo root:

    npx vitest run --config scripts/charts/dump.config.ts     # every chart as the game plays it -> $CHARTS_OUT
    python scripts/charts/holds.py write <dump.json>          # rewrites public/charts and src/songs/charts.ts
    python scripts/charts/holds.py audit <dump.json>

A hold sits where the music holds: on a note where a new tone starts and rings on. Chill, Normal and Hard keep every note
where it is, apart from a few that would fall under a hold and leave no free thumb. It starts from the charts in the dump, so to repeat this run, dump commit a091bed first.
"""
import glob,hashlib,json,os,re,sys
import numpy as np,librosa
import charts as C
LV=('chill','normal','hard','expert'); KEY=dict(zip(LV,('easy','normal','hard','expert')))
C.JACK['expert']=.24; C.GRID['expert']=1
RATE=(4.7,6.5)                                                   # notes a second on Expert, calm song to wild one
SHARE={'chill':.09,'normal':.085,'hard':.06,'expert':.055}        # how many notes are holds, at most
BEATS={'chill':(1.5,4),'normal':(1,4),'hard':(1,4),'expert':(1,4)} # shortest and longest, in beats
APART={'chill':3.0,'normal':2.2,'hard':1.8,'expert':1.4}          # seconds from the end of one hold to the next
UNDER={'chill':None,'normal':.36,'hard':.24,'expert':.17}         # seconds between notes under a hold; None: no notes there
REST=.2                                                          # seconds to lift the finger before the lane is used again

# ---- which tones ring on ----
def tones(id,t):
    """For each 16th step: how long the tone that starts there lasts, in steps, and how clearly it stands out."""
    p=f'{C.CACHE}/{id}.tones.npz'
    if os.path.exists(p): z=np.load(p); return z['length'],z['clear']
    y,sr=librosa.load(glob.glob(f'public/audio/tracks/{id}-*.mp3')[0],sr=22050)
    hop=256; h=hop/sr; st=60/t['bpm']/4
    Q=np.abs(librosa.cqt(librosa.effects.harmonic(y,margin=2),sr=sr,hop_length=hop,fmin=librosa.note_to_hz('G2'),n_bins=60)) # G2 to G7
    Q=Q/np.percentile(Q.max(0),90); n=int((t['dur']-t['off'])/st)-1
    length=np.zeros(n); clear=np.zeros(n)
    at=lambda s:int(round((t['off']+s*st)/h))
    for k in range(4,n-4):
        a=at(k); pre=Q[:,max(0,a-10):max(1,a-3)].mean(1); post=Q[:,a+4:a+16].mean(1); rise=post-pre
        best=(0,0)
        for b in np.argsort(-rise)[:4]:
            if rise[b]<.08: break
            band=Q[max(0,b-1):b+2].max(0); level=band[a+3:a+12].max(); m=1
            while m<20 and k+m<n and band[at(k+m)-3:at(k+m)+4].mean()>.42*level: m+=1
            s=rise[b]*min(m,12)
            if s>best[0]*best[1]: best=(rise[b],m)
        clear[k],length[k]=best
    np.savez(p,length=length,clear=clear); return length,clear

def pick(id,lv,t,g,steps,lane=None):
    """Chooses holds: {step: length in steps}, and the steps to leave out so that a thumb stays free."""
    st=g['st']; length,clear=tones(id,t); ks=sorted(steps); lo,hi=[int(b*4) for b in BEATS[lv]]
    v=g['v']; doubled=set() if lane is None else {k for k in ks if len(lane[k])>1}; out={}; gone=set(); cand=[]
    for k in ks:
        if k>=len(length) or k in doubled or not clear[k]: continue
        m=int(min(length[k],hi,int(2.4/st)))
        m-=m%2                                                    # ends on an 8th
        if m<lo or m*st<.42: continue
        cand.append((clear[k]*min(m,10)*(1+.35*(k%8==0)+.25*(k%16==0)),k,m))
    for s,k,m in sorted(cand,key=lambda c:(-c[0],c[1])):
        if len(out)>=max(3,round(SHARE[lv]*len(ks))): break
        while m>=lo and m*st>=.42:
            if any(k<=o+q+APART[lv]/st and o<=k+m+APART[lv]/st for o,q in out.items()): break
            inside=[q for q in ks if k<q<k+m+REST/st and q not in gone]; drop=set(); last=k
            if any(q in doubled and q<=k+m for q in inside): m-=2; continue
            for q in inside:
                same=lane is not None and lane[k][0] in lane[q]
                tight=q<=k+m and (UNDER[lv] is None or (q-last)*st<UNDER[lv]-1e-6)
                if same or tight: drop.add(q)
                else: last=q
            # Expert plans its lanes around the holds, so there only the spacing matters.
            if len(drop)<=(1 if lv in('chill','hard') else 2) if lane is not None else len(drop)<=.5*len(inside)+1:
                if not any(v[q]>1.6*v[k] for q in drop if q<len(v)): out[k]=m; gone|=drop; break
            m-=2
    return out,gone

# ---- Expert ----
def expert_steps(id,t,g,hard):
    st=g['st']; nb=g['bars']; V=g['v'].reshape(nb,16); bar=16*st; med=np.median(g['rms']); top=np.sort(V,1)[:,-6:].mean(1)
    ref=np.array([np.median(top[max(0,b-4):b+5]) for b in range(nb)]); lr=C.rank(g['v'],24).reshape(nb,16)
    loud=np.where(g['rms']>.2*med)[0]; first,last=loud[0],loud[-1]
    x=.5*g['rms']/med+.5*top/np.median(top); e=np.clip(.3+.7*x,.5,1.2)
    dens=len(hard)/((max(hard)-min(hard))*st)
    want=max(np.clip(RATE[0]+(RATE[1]-RATE[0])*(dens-3.2)/1.7,*RATE),1.27*dens)
    gap=max(1,int(np.ceil(.075/st-1e-6))); longest=9 if st>.12 else 6 if st>.095 else 4
    on=set(hard); met=np.array([.14,0,.07,.02,.12,0,.07,.02]*2)
    for b in range(first,last+1):
        if g['rms'][b]<.1*med: continue
        k=int(want*bar*e[b]+.5)+(1 if b%4==3 else 0); s=.45*V[b]/ref[b]+.6*lr[b]+met; have=sum(1 for q in on if q//16==b)
        for q in np.argsort(-s,kind='stable'):
            if have>=k or s[q]<.3: break
            a=b*16+int(q)
            if a in on or a*st+t['off']<1.5 or any((a+d) in on for d in range(-gap+1,gap)): continue
            if st<.16:
                run=1; i=a-1
                while i in on: run+=1; i-=1
                i=a+1
                while i in on: run+=1; i+=1
                if run>longest: continue
            on.add(a); have+=1
    return on

def expert(id,t,g):
    hard={k for k,_ in C.ks_of(t,[n[:2] for n in t['d']['hard']])}
    on=expert_steps(id,t,g,hard); holds,gone=pick(id,'expert',t,g,on); on-=gone
    # Lanes come from the same search as the other levels; a note under a hold must stay out of its lane.
    L=C.lanes(id,'expert',on,g); under={q:k for k,m in holds.items() for q in on if k<q<k+m+REST/g['st']}
    ks=sorted(on)
    for i,q in enumerate(ks):
        k=under.get(q)
        if k is None: continue
        near=[p for p in ks[max(0,i-3):i] if (q-p)*g['st']<C.JACK['expert'] and p!=k]+[p for p in ks[i+1:i+4] if (p-q)*g['st']<C.JACK['expert'] and p not in under]
        bad={L[k]}|{L[p] for p in near}
        if L[q] in bad:
            other=[l for l in range(4) if l not in bad]
            other.sort(key=lambda l:((l<2)==(L[k]<2),C.u(id,'x',q,l)))    # the free hand first
            if other: L[q]=other[0]
            else: del L[q]; holds.pop(q,None)
    e=np.full(g['bars']+8,1.)
    C.JACK['hard'],keep=C.JACK['expert'],C.JACK['hard']
    busy=set(under)|{q for k,m in holds.items() for q in range(k,k+m+3)}
    dbl={k:l for k,l in C.doubles(id,'expert',L,g,e,skip=busy).items() if not any(h<k+4 and k<=h+m+3 and L[h]==l for h,m in holds.items())}; C.JACK['hard']=keep
    N=sorted(list(L.items())+list(dbl.items()))
    return N,{k:(L[k],m) for k,m in holds.items() if k in L}

def write(D):
    out={}
    for id,t in D.items():
        g=C.load(id,t); st=g['st']; R={}
        for lv in LV[:3]:
            N=C.ks_of(t,[n[:2] for n in t['d'][lv]]); by={}
            for k,l in N: by.setdefault(k,[]).append(l)
            H,gone=pick(id,lv,t,g,by,by)
            R[lv]=([n for n in N if n[0] not in gone],{k:(by[k][0],m) for k,m in H.items()})
        R['expert']=expert(id,t,g)
        print(id,' '.join(f"{lv} {len(R[lv][0])}/{len(R[lv][1])}h" for lv in LV)); out[id]=R
    save(D,out)

def save(D,charts):
    """Writes {song: {level: (notes as (step, lane), {step: (lane, length)})}} into the game's files."""
    src=open('src/songs/tracks.ts').read(); rows=[]
    for id,t in D.items():
        R=charts[id]; st=15/t['bpm']
        if t['src']=='gen':
            body=[]; hb=[]
            for lv in LV:
                N,H=R[lv]; m=[0]*((max(k for k,_ in N)//16+1)*16)
                for k,l in N: m[k]|=1<<l
                h=''.join('%x'%x for x in m); body.append(f"    {lv}: '{' '.join(h[i:i+16] for i in range(0,len(h),16))}',")
                hb.append(f"    {lv}: '{' '.join(f'{k}:{m}' for k,(l,m) in sorted(H.items()))}',")
            rows.append((id,'\n'.join(body),'\n'.join(hb))); continue
        path=f'public/charts/{id}.json'; c=json.load(open(path)); lines={}
        for lv in LV:
            N,H=R[lv]; out=[]
            for k,l in N:
                n={'beat':k/4,'timeSec':round(t['off']+k*15/t['bpm'],3),'lane':l,'type':'tap'}
                if H.get(k,(None,))[0]==l: n['type']='hold'; n['durationSec']=round(H[k][1]*st,3)
                out.append(n)
            nps=round(len(out)/(out[-1]['timeSec']-out[0]['timeSec']),2); key=KEY[lv]
            c['difficulties'][key].update(noteCount=len(out),holdCount=len(H),nps=nps,notes=out)
            at=src.index(f"  '{id}': {{"); m=re.compile(rf"      {key}: \{{[^}}]*\}}").search(src,at)
            src=src[:m.start()]+f"      {key}: {{ noteCount: {len(out)}, holdCount: {len(H)}, nps: {nps} }}"+src[m.end():]
        open(path,'w').write(json.dumps(c,indent=2,ensure_ascii=False))
        if id.startswith('drifa'):
            f=open('src/dancers/drifa.ts').read(); at=f.index('chartMd5',f.index(f"id: '{id}',\n"))
            f=f[:at]+re.sub(r"'[0-9a-f]{32}'","'"+hashlib.md5(open(path,'rb').read()).hexdigest()+"'",f[at:],count=1); open('src/dancers/drifa.ts','w').write(f)
    open('src/songs/tracks.ts','w').write(src)
    head=open('scripts/charts/charts.ts.head').read()
    head=head.replace('/*CHARTS*/','\n'.join(f"  '{i}': {{\n{b}\n  }}," for i,b,_ in rows)).replace('/*HOLDS*/','\n'.join(f"  '{i}': {{\n{h}\n  }}," for i,_,h in rows))
    open('src/songs/charts.ts','w').write(head)

def audit(D):
    for id,t in D.items():
        g=C.load(id,t); r=C.J(id,t); length,clear=tones(id,t); print(id)
        for lv in LV:
            N=t['d'][lv]; K=C.ks_of(t,[n[:2] for n in N]); ks=sorted({k for k,_ in K}); H=[(k,n[2]/g['st']) for (k,_),n in zip(K,N) if len(n)>2 and n[2]]
            ln=np.bincount([l for _,l in K],minlength=4)/len(K); jack=min(np.diff([k for k,x in K if x==l]).min() for l in range(4))*g['st']
            ring=np.mean([length[k]>=m-.5 for k,m in H]) if H else 0
            print(f"  {lv:6} {len(K):3} notes {len(K)/((ks[-1]-ks[0])*g['st']):.1f}/s  fit {C.fit(r,ks,lv):.2f}  lanes {ln.min():.2f}  repeat {jack:.2f}s  holds {len(H)} ({ring:.0%} ring on), mean {np.mean([m/4 for _,m in H]) if H else 0:.1f} beats")
if __name__=='__main__':
    D=json.load(open(sys.argv[2])); {'audit':audit,'write':write}[sys.argv[1]](D)
