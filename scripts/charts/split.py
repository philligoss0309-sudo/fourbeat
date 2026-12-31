"""Splits a song into vocals, drums, bass and other with Spleeter's 4-stem weights, rebuilt in torch.

    python scripts/charts/split.py public/audio/tracks/*.mp3        # writes $STEMS/<id>.<part>.wav

$SPLEETER is a .npz of the variables in Spleeter's 4stems checkpoint (github.com/deezer/spleeter, release v1.4.0), read
with tensorflow's load_checkpoint and saved without the Adam ones. Spleeter's paper says code and models are MIT.
Do not swap in Demucs weights: their author says they are for scientific purposes only.
"""
import sys,glob,os,numpy as np,torch,librosa,soundfile as sf
import torch.nn.functional as F
STEMS=os.environ.get('STEMS','/tmp/fourbeat-stems')
W=np.load(os.environ['SPLEETER']); NAMES=['vocals','drums','bass','other']
n=lambda b,i:b if i==0 else f'{b}_{i}'
def T(k): return torch.tensor(W[k])
def conv(x,i):
    return F.conv2d(F.pad(x,(1,2,1,2)),T(n('conv2d',i)+'/kernel').permute(3,2,0,1),T(n('conv2d',i)+'/bias'),stride=2)
def dec(x,i):
    y=F.conv_transpose2d(x,T(n('conv2d_transpose',i)+'/kernel').permute(3,2,0,1),T(n('conv2d_transpose',i)+'/bias'),stride=2); return y[...,1:-2,1:-2]
def bn(x,i):
    p=n('batch_normalization',i); s=lambda k:T(f'{p}/{k}')[None,:,None,None]
    return (x-s('moving_mean'))/torch.sqrt(s('moving_variance')+1e-3)*s('gamma')+s('beta')
def unet(x,m):
    c0,d0,b0=7*m,6*m,12*m; cs=[]; h=x
    for j in range(6):
        c=conv(h,c0+j); cs.append(c); h=F.elu(bn(c,b0+j))
    h=cs[5]
    for j in range(6):
        h=bn(F.elu(dec(h,d0+j)),b0+6+j)
        if j<5: h=torch.cat([cs[4-j],h],1)
    k=n('conv2d',c0+6); y=torch.sigmoid(F.conv2d(F.pad(h,(3,3,3,3)),T(k+'/kernel').permute(3,2,0,1),T(k+'/bias'),dilation=2))
    return y*x
@torch.no_grad()
def separate(y):
    win=torch.hann_window(4096); L=y.shape[1]; w=torch.tensor(y,dtype=torch.float32)
    S=torch.stft(w,4096,1024,window=win,center=True,return_complex=True)           # 2,2049,t
    A=S.abs()[:,:1024].permute(0,2,1); t=A.shape[1]; pad=(-t)%512; A=F.pad(A,(0,0,0,pad))
    B=A.reshape(2,-1,512,1024).permute(1,0,2,3)
    out=[torch.cat([unet(b[None],m) for b in B]) for m in range(4)]
    den=sum(o**2 for o in out)+1e-10; res={}
    for nm,o in zip(NAMES,out):
        M=((o**2+1e-10/4)/den).permute(1,0,2,3).reshape(2,-1,1024)[:,:t].permute(0,2,1)
        M=F.pad(M,(0,0,0,2049-1024)); res[nm]=torch.istft(S*M,4096,1024,window=win,length=L).numpy()
    return res
if __name__=='__main__':
    torch.set_num_threads(1); os.makedirs(STEMS,exist_ok=True)
    for p in sys.argv[1:]:
        id='-'.join(os.path.basename(p).split('-')[:2]); y,_=librosa.load(p,sr=44100,mono=False)
        if y.ndim==1: y=np.stack([y,y])
        r=separate(y); print(id,{k:round(float((v**2).mean()/(y**2).mean()),2) for k,v in r.items()},flush=True)
        for k,v in r.items(): sf.write(f'{STEMS}/{id}.{k}.wav',v.T,44100,subtype='PCM_16')
