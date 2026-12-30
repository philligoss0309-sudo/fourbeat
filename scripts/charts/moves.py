"""
Listens to a song and writes, for each 16th step, how well a Slam and a Swipe would sit there and which way the melody is going.
src/moves.ts reads these to place the moves. Run from the repo root, after dumping the charts (see holds.py):

    python scripts/charts/moves.py <dump.json> neon-01 ginger-02 ...    # rewrites src/move-cues.ts
"""
import glob,json,sys
import numpy as np,librosa

SR,HOP=22050,256; H=HOP/SR
A='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'

# Beats from the grid's first beat to the first real bar line. Found by "Improve how charts follow music" with a beat tracker, and the
# biggest rises in loudness agree, except drifa-02, where both land on beat 1 and the tracker said 3.
BAR={'neon-01':3,'ginger-02':0,'cherry-01':3,'sage-01':3,'cadence-01':3,'drifa-02':1}

def rank(v,w=32): return np.array([(v[max(0,i-w):i+w+1]<v[i]).mean() for i in range(len(v))])

def cues(id,t):
    y,_=librosa.load(glob.glob(f'public/audio/tracks/{id}-*.mp3')[0],sr=SR)
    S=np.abs(librosa.stft(y,n_fft=1024,hop_length=HOP)); f=librosa.fft_frequencies(sr=SR,n_fft=1024)
    L=np.log1p(50*S/S.max()); up=np.pad(np.maximum(0,L[:,2:]-L[:,:-2]),((0,0),(2,0)))
    st=60/t['bpm']/4; n=int((t['dur']-t['off'])/st)-1; T=t['off']+np.arange(n)*st
    peak=lambda x:np.array([x[max(0,int(s/H)-2):int(s/H)+4].max() for s in T])
    band=lambda a,b:up[(f>=a)&(f<b)].mean(0)
    hit={k:peak(band(*r)) for k,r in dict(low=(30,160),mid=(160,1200),snap=(1200,5000),air=(5000,11000)).items()}
    hit={k:v/(np.percentile(v,98)+1e-9) for k,v in hit.items()}
    # A slam wants everything at once: the weakest band counts as much as the average.
    b=np.stack(list(hit.values())); whole=rank(.6*b.mean(0)+.4*b[:3].min(0))
    # A drop: the song gets much bigger here than it was, in any part of its range, and stays there.
    level=lambda lo,hi:20*np.log10(np.sqrt((S[(f>=lo)&(f<hi)]**2).mean(0))/np.sqrt((S[(f>=lo)&(f<hi)]**2).mean())+1e-3)
    parts=[level(20,11000),level(30,160),level(4000,11000)]; weight=(1,.45,.45); bar=16*st; drop=np.zeros(n)
    for k in range(16+4*BAR[id],n-36,16):
        a=int(T[k]/H); w=int(bar/H); v=0
        for p,q in zip(parts,weight): v=max(v,q*(max(min(p[a:a+w].mean(),p[a+w:a+2*w].mean()),-20)-max(p[a-w:a].mean(),-20)))
        drop[k]=np.clip((v-1.5)/5,0,1)
    drop[drop<.15]=0
    slam=np.where(drop>0,.55+.45*drop,.5*whole)
    # A swipe wants a crack: a snare, a clap, a stab or a shout.
    swipe=rank(.35*hit['mid']+.65*hit['snap'])*np.clip(.4+hit['snap'],0,1)
    # The melody: the strongest tone that is new at this step.
    Q=np.abs(librosa.cqt(librosa.effects.harmonic(y,margin=2),sr=SR,hop_length=HOP,fmin=librosa.note_to_hz('C3'),n_bins=60)); Q/=np.percentile(Q.max(0),90)
    tune=[]
    for s in T:
        a=int(round(s/H)); now=Q[:,a+2:a+8].mean(1); new=now-.5*Q[:,max(0,a-6):max(1,a-1)].mean(1); i=int(np.argmax(new)); tune.append(A[i] if now[i]>.15 else '.')
    d=lambda v:''.join(A[int(min(9,max(0,x)*9.99))] for x in v)
    return dict(bar=4*BAR[id],slam=d(slam),swipe=d(swipe),tune=''.join(tune)),[(int(k//16),round(float(drop[k]),2)) for k in np.where(drop>0)[0]]

if __name__=='__main__':
    D=json.load(open(sys.argv[1])); out=[]
    for id in sys.argv[2:]:
        c,drops=cues(id,D[id]); print(id,'drops (bar, size)',drops)
        out.append(f"  '{id}': {{\n"+''.join(f"    {k}: {v!r},\n" for k,v in c.items())+'  },')
    open('src/move-cues.ts','w').write("""/** Written by scripts/charts/moves.py from the audio. One character per 16th step, counted from the first beat. */
import type { TrackId } from './types';

export interface MoveCues {
  /** The step of the first real bar line. The game's grid often starts partway into a bar. */
  bar: number;
  /** 0 to 9: how much the song lands here as a whole. 5 and up is a drop. */
  slam: string;
  /** 0 to 9: how sharp the snare, clap, stab or shout is. */
  swipe: string;
  /** Pitch of the tone that starts here, in semitones as one character, or a dot. */
  tune: string;
}

export const MOVE_CUES: Partial<Record<TrackId, MoveCues>> = {
"""+'\n'.join(out)+'\n};\n')
