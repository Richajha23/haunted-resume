import wave,numpy as np,json,glob,os,sys
D=json.load(open('catalog.json'))
for f in sorted(glob.glob('wav/*.wav'),key=lambda x:int(os.path.basename(x)[:-4])):
    w=wave.open(f); a=np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,w.getnchannels()).astype(float).mean(1)/32768; sr=44100
    k=os.path.basename(f)[:-4]; n=len(a); bins=min(40,max(8,int(n/sr*8))); e=[np.sqrt((x**2).mean()+1e-9) for x in np.array_split(a,bins)]
    s=np.abs(np.fft.rfft(a[:sr*20]))**2; fr=np.fft.rfftfreq(min(n,sr*20),1/sr); c=(s*fr).sum()/s.sum(); flat=np.exp(np.log(s+1e-9).mean())/s.mean()
    m=max(e); print(k,D[k][0][:34],f'{n/sr:.1f}s pk{abs(a).max():.2f} cent{c:.0f}',''.join(' .:-=+*#%@'[min(9,int(9.99*x/m))] for x in e))
