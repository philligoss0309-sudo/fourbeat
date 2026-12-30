"""
Scores charts against the music. Higher is better, except `empty`. Research code.

    python scripts/charts/score.py <dump.json> [other.json]

  fit     share of the music's strongest moments the chart catches, with a detector no writer uses (same as charts.py audit)
  empty   % of notes where no instrument plays anything
  follow  how closely each 4 bars track one part you can pick out by ear (F1 against the best-matching part)
  sung    the same, against the singing alone, in blocks where somebody sings
  energy  how well busy and calm stretches of the chart match loud and quiet stretches of the song (correlation)
  one     how much likelier a note is on the real beat 1 than on beats 2 to 4 (1.0 = no difference)
  tune    % of steps between notes where the lane moves the way the melody moves (50 = chance)
"""
import json,os,sys
import numpy as np,librosa
import charts as C,listen as L
LV=('chill','normal','hard','expert')
def judge_parts(id,t,st,n):
    """Attacks per instrument from librosa's detector, which the writer never sees."""
    p=f'{L.CACHE}/{id}.judge.npz'
    if not os.path.exists(p):
        z={}
        for s in('vocals','drums','bass','other'):
            y,_=librosa.load(f'{L.STEMS}/{id}.{s}.wav',sr=22050); e=librosa.onset.onset_strength(y=y,sr=22050,hop_length=220,lag=2,max_size=3)
            if s=='drums':
                M=librosa.power_to_db(librosa.feature.melspectrogram(y=y,sr=22050,hop_length=220,n_mels=96)); a=librosa.onset.onset_strength(S=M[:10],sr=22050,lag=2); z['low']=a; z['crack']=librosa.onset.onset_strength(S=M[10:],sr=22050,lag=2,max_size=3)
            else: z[s]=e
            z['r_'+s]=librosa.feature.rms(y=y,frame_length=1024,hop_length=220)[0]
        np.savez(p,**z)
    z=np.load(p); h=220/22050; mix=np.sqrt(sum((z['r_'+s]**2).mean() for s in('vocals','drums','bass','other'))); out={}
    for k,s in(('low','drums'),('crack','drums'),('bass','bass'),('vocals','vocals'),('other','other')):
        e=z[k]; r=z['r_'+s]; pk=librosa.util.peak_pick(e/ (np.percentile(e,99)+1e-9),pre_max=3,post_max=3,pre_avg=10,post_avg=10,delta=.07,wait=4)
        a=np.zeros(n,bool)
        for i in pk:
            if r[i:i+6].max()<.1*mix: continue
            q=(i*h-t['off'])/st; j=int(round(q))
            if 0<=j<n and abs(q-j)*st<.04: a[j]=1
        out[k]=a
    return out
C.GRID['expert']=1
def score(id,t,lv,bars):
    st=15/t['bpm']; r=C.J(id,t); n=len(r); N=[x for x in C.ks_of(t,t['d'][lv]) if x[0]<n]; ks=sorted({k for k,_ in N}); A=judge_parts(id,t,st,n)
    anyhit=np.any(list(A.values()),0); empty=100*np.mean([not anyhit[k] for k in ks]); s0=bars[id]; on=np.zeros(n,bool); on[ks]=1
    fol=[]; sung=[]
    for b in range(ks[0]//64*64,ks[-1],64):
        c=on[b:b+64]; best=0
        if c.sum()<4: continue
        for a in list(A.values())+[A['low']|A['crack']]:
            x=a[b:b+64]; tp=(c&x).sum(); best=max(best,2*tp/max(1,c.sum()+x.sum()))
        fol.append(best); x=A['vocals'][b:b+64]
        if x.sum()>=12: sung.append(2*(c&x).sum()/(c.sum()+x.sum()))
    E=L.envelopes(id); mix=np.sqrt(sum(E['rms_'+k]**2 for k in('vocals','drums','bass','other'))); lo=[];de=[]
    for b in range((s0-16)%16+16,n-32,32):
        i=int((t['off']+b*st)/L.H); lo.append(np.log(mix[i:i+int(32*st/L.H)].mean()+.01)); de.append(on[b:b+32].sum())
    en=np.corrcoef(lo,de)[0,1]
    ph=np.array([on[(np.arange(n)-s0)%16==p].mean() for p in(0,4,8,12)]); one=(ph[0]+.05)/(ph[1:].mean()+.05)
    P=L.pitch(id,t)[:n]; lane={k:l for k,l in N}; ok=[]
    for a,b in zip(ks,ks[1:]):
        if b-a<=8 and P[a]>0 and P[b]>0 and abs(P[a]-P[b])>=2 and abs(P[a]-P[b])<=12 and lane[a]!=lane[b]: ok.append((P[b]>P[a])==(lane[b]>lane[a]))
    return dict(n=len(N),fit=C.fit(r,ks,lv),empty=empty,follow=np.mean(fol),sung=np.mean(sung) if len(sung)>2 else np.nan,energy=en,one=one,tune=100*np.mean(ok) if len(ok)>15 else np.nan)
if __name__=='__main__':
    from multiprocessing import Pool
    bars=json.load(open(os.path.join(os.path.dirname(__file__),'bars.json'))); R=[]
    for f in sys.argv[1:]:
        D=json.load(open(f)); J=[(id,D[id],lv,bars) for id in D for lv in LV]
        with Pool(4) as p: R.append({(a[0],a[2]):r for a,r in zip(J,p.starmap(score,J))})
    ids=[i for i in json.load(open(sys.argv[-1]))]; K=('n','fit','empty','follow','sung','energy','one','tune')
    print(' '*18+''.join(f'{k:>16}' for k in K))
    f=lambda k,v:'-' if v!=v else f'{v:.0f}' if k in('n','empty','tune') else f'{v:.2f}'
    for id in ids:
        for lv in LV: print(f'{id:11} {lv:6}'+''.join('%16s'%' > '.join(f(k,T[id,lv][k]) for T in R) for k in K))
    for lv in LV: print(f'{"MEAN":11} {lv:6}'+''.join('%16s'%' > '.join(f(k,np.nanmean([T[id,lv][k] for id in ids])) for T in R) for k in K))
