"""
Listens to the built-in songs one instrument at a time. Research code: the game does not use it yet.

    python scripts/charts/listen.py <dump.json> [id ...]

Reads $STEMS/<id>.{vocals,drums,bass,other}.wav (44.1 kHz, from Spleeter's 4-stem model) and caches, per 16th step of the
song's grid, how hard each part hits there. Parts: kick, snare, hat, bass, vocal, lead.
"""
import glob,json,os,sys
import numpy as np,librosa,scipy.ndimage as nd
CACHE=os.environ.get('CHARTS_CACHE','/tmp/fourbeat-charts'); STEMS=os.environ.get('STEMS','/tmp/fourbeat-stems')
PARTS=('kick','snare','hat','bass','vocal','lead')
SR=44100; HOP=220; H=HOP/SR
def _flux(y,n_fft,lo,hi,mels):
    """Rise in loudness per band, each frame against the loudest neighbouring band three frames back, so vibrato is not a hit."""
    S=librosa.feature.melspectrogram(y=y,sr=SR,n_fft=n_fft,hop_length=HOP,n_mels=mels,fmin=lo,fmax=hi,power=1)
    return S
def _hits(S,ref,lag=3):
    L=np.log1p(20*S/ref); M=nd.maximum_filter1d(L,3,axis=0); d=np.maximum(0,L[:,lag:]-M[:,:-lag])
    return np.pad(d.mean(0),(lag,0))
def envelopes(id):
    p=f'{CACHE}/{id}.parts.npz'; os.makedirs(CACHE,exist_ok=True)
    if os.path.exists(p): return dict(np.load(p))
    y={k:librosa.to_mono(librosa.load(f'{STEMS}/{id}.{k}.wav',sr=SR,mono=False)[0]) for k in('vocals','drums','bass','other')}
    out={}
    spec=dict(kick=('drums',2048,35,130,8),snare=('drums',1024,900,5000,24),hat=('drums',1024,7000,15000,16),
              bass=('bass',4096,35,400,24),vocal=('vocals',2048,150,6000,48),lead=('other',2048,150,8000,60))
    mix=np.sqrt(np.mean(sum(y.values())**2))
    for k,(s,n,lo,hi,m) in spec.items():
        S=_flux(y[s],n,lo,hi,m); ref=np.percentile(S,99.5)+1e-9
        out[k]=_hits(S,ref)
    for s in y: out['rms_'+s]=librosa.feature.rms(y=y[s],frame_length=2048,hop_length=HOP)[0]/mix
    np.savez(p,**out); return out
SRC=dict(kick='drums',snare='drums',hat='drums',bass='bass',vocal='vocals',lead='other')
def peaks(e,floor):
    """Attack times and strengths in one envelope."""
    pk=nd.maximum_filter1d(e,9)==e; avg=nd.uniform_filter1d(e,60); i=np.where(pk&(e>avg*1.5)&(e>floor))[0]
    return i*H,e[i]
def parts(id,t):
    """{part: strength per 16th step, 0 to about 1}, plus how far each attack sits from the grid."""
    E=envelopes(id); st=15/t['bpm']; n=int((t['dur']-t['off'])/st)-1; out={}; off={}
    for k in PARTS:
        e=E[k]; top=np.percentile(e,99.3)+1e-9; tm,v=peaks(e,.12*top); lv=E['rms_'+SRC[k]]
        # A silent stem holds only leaks from the others.
        loud=np.array([lv[max(0,int(a/H)):int(a/H)+20].max() if int(a/H)<len(lv) else 0 for a in tm]); ok=loud>(.05 if k=='hat' else .10)
        tm,v=tm[ok],np.minimum(1.2,v[ok]/top); a=np.zeros(n); q=(tm-t['off'])/st; s=np.round(q).astype(int); d=(q-s)*st
        for i,x,dd in zip(s,v,d):
            if 0<=i<n and abs(dd)<=min(.035,.4*st): a[i]=max(a[i],x)
        out[k]=a; off[k]=(tm,v,d)
    return out,off
def pitch(id,t,mix=False):
    """The melody's note (MIDI number) at each 16th step, from the voice where it sings, otherwise the lead. 0 where unclear."""
    p=f"{CACHE}/{id}.pitch{'.mix' if mix else ''}.{round(1000*t['off'])}.npy"
    if os.path.exists(p): return np.load(p)
    st=15/t['bpm']; n=int((t['dur']-t['off'])/st)-1; P=np.zeros(n); W=np.zeros(n); E=envelopes(id)
    for s,lo in((('mix','C3'),) if mix else (('other','C3'),('vocals','G2'))):
        if mix: y=librosa.effects.harmonic(librosa.load(glob.glob(f'public/audio/tracks/{id}-*.mp3')[0],sr=22050)[0],margin=2); E['rms_mix']=np.ones(10**6)
        else: y,_=librosa.load(f'{STEMS}/{id}.{s}.wav',sr=22050)
        C=np.abs(librosa.cqt(y,sr=22050,hop_length=256,fmin=librosa.note_to_hz(lo),n_bins=60))
        M=C.copy(); M[:48]+=.6*C[12:]; M[:41]+=.4*C[19:]                 # a real note has its octave and twelfth above it
        for k in range(n):
            a=int((t['off']+k*st)*22050/256); q=int((t['off']+k*st)/H); lv=E['rms_'+s][q:q+int(st/H)].mean(); m=M[:,a+2:a+max(5,int(st*22050/256))].mean(1); i=m.argmax()
            if lv>.12 and m[i]>4*np.median(m) and lv>=W[k]*.6: P[k]=i+librosa.note_to_midi(lo); W[k]=lv
    np.save(p,P); return P
if __name__=='__main__':
    D=json.load(open(sys.argv[1]))
    for id in sys.argv[2:] or D:
        P,off=parts(id,D[id]); print(id,int(D[id]['bpm']),' '.join(f"{k}:{len(off[k][0]):4d} hits med {1000*np.median(off[k][2]) if len(off[k][2]) else 0:+4.0f}ms offgrid {100*np.mean(np.abs(off[k][2])>.03) if len(off[k][2]) else 0:3.0f}% |" for k in PARTS))
