# BS.1770 K-weighted loudness of each clip + peaks + dominant band; and beds
import wave,json,numpy as np
from math import *
S='sound/'
def rd(f):
    w=wave.open(f); a=np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,w.getnchannels())/32768; return a,w.getframerate()
def bq(b,a,x):
    n=len(x); F=np.fft.rfft(x,n*2); z=np.exp(-1j*2*pi*np.arange(len(F))/(2*n)); return np.fft.irfft(F*(b[0]+b[1]*z+b[2]*z*z)/(1+a[1]*z+a[2]*z*z),2*n)[:n]
def K(x,sr):
    f0,G,Q=1681.97,3.99984,.70718; k=tan(pi*f0/sr);Vh=10**(G/20);Vb=Vh**.49967;a0=1+k/Q+k*k
    x=bq([(Vh+Vb*k/Q+k*k)/a0,2*(k*k-Vh)/a0,(Vh-Vb*k/Q+k*k)/a0],[1,2*(k*k-1)/a0,(1-k/Q+k*k)/a0],x)
    f0,Q=38.135,.50033;k=tan(pi*f0/sr);a0=1+k/Q+k*k
    return bq([1,-2,1],[1,2*(k*k-1)/a0,(1-k/Q+k*k)/a0],x)
def lufs(x,sr,win=.4):  # loudest window (momentary max)
    y=K(x,sr); n=int(win*sr); c=np.concatenate([[0],np.cumsum(y*y)]); 
    m=(c[-1]/max(n,len(y))) if len(y)<=n else ((c[n:]-c[:-n])/n).max(); return -.691+10*log10(m+1e-12)
a,sr=rd(S+'sfx.wav'); a=a[:,0]; man=json.load(open(S+'sfx.json'))
for n,l in man.items():
    r=[]
    for o,d in l:
        x=a[int(o*sr):int((o+d)*sr)]; X=abs(np.fft.rfft(x))**2; f=np.fft.rfftfreq(len(x),1/sr); r.append(f"{lufs(x,sr):.1f}/pk{20*log10(abs(x).max()+1e-9):.0f}/c{(X*f).sum()/X.sum():.0f}")
    print(f"{n:12}",'  '.join(r))
for b in('amb','rain','chase','voices','peace'):
    x,sr=rd(S+b+'.wav'); print('BED',b,*(round(lufs(x[:,c],sr,3),1) for c in range(x.shape[1])))
