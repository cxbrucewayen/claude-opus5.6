"""Original score and sound design, synthesised sample by sample. 128 BPM, 8 bars = 15.000 s. Every hit shares the picture's beat numbers."""
import sys, numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
from scipy.io import wavfile
SR = 48000; SPB = 60/128; N = int(15*SR); TAIL = SR; rng = np.random.default_rng(7)
buses = {k: np.zeros((N+TAIL, 2)) for k in ("drum", "bass", "mus", "fx", "vox")}; send = np.zeros((N+TAIL, 2)); dly = np.zeros((N+TAIL, 2))
f = lambda m: 440*2**((m-69)/12)
T = lambda d: np.arange(int(d*SR))/SR
def flt(x, kind, fc, o=2): return sosfilt(butter(o, np.clip(np.array(fc)/(SR/2), 1e-4, .99), kind, output='sos'), x, axis=0)
def add(bus, x, b, g=1., pan=0., rv=0., dl=0.):
    if x.ndim == 1: a = (pan+1)*np.pi/4; x = np.stack([x*np.cos(a), x*np.sin(a)], 1)*1.2
    i = int(b*SPB*SR); j = max(0, -i); i = max(i, 0); n = min(len(x)-j, N+TAIL-i)
    if n <= 0: return
    buses[bus][i:i+n] += x[j:j+n]*g; send[i:i+n] += x[j:j+n]*g*rv; dly[i:i+n] += x[j:j+n]*g*dl
def env(t, a, d, p=1.): return np.minimum(t/a, 1)*np.exp(-np.maximum(t-a, 0)/d)**p
def sweep(f0, f1, tau, d): t = T(d); fr = f1+(f0-f1)*np.exp(-t/tau); return np.sin(2*np.pi*np.cumsum(fr)/SR), t
def noise(d): return rng.standard_normal(int(d*SR))
def saw(fr, d, det=0.): # band-limited additive saw
    t = T(d); x = np.zeros_like(t); k = 1; ph = rng.random()*6.28
    while fr*k < 9000: x += np.sin(2*np.pi*fr*(1+det)*k*t+ph*k)/k; k += 1
    return x*.55
def svf(x, fc, q): # time-varying lowpass (Chamberlin, 2x oversampled)
    lo = bd = 0.; out = np.empty_like(x); fk = 2*np.sin(np.pi*np.minimum(fc, 9000)/(2*SR)); 
    for i in range(len(x)):
        for _ in (0, 1): lo += fk[i]*bd; hi = x[i]-lo-q*bd; bd += fk[i]*hi
        out[i] = lo
    return out

# ---- instruments
def kick(g=1.): s, t = sweep(190, 46, .028, .42); x = s*env(t, .001, .16)+flt(noise(.42), 'high', 3000)*np.exp(-t/.004)*.25; return np.tanh(x*2.1)*.8*g
def clap(): 
    t = T(.35); e = sum(np.where(t >= o, np.exp(-(t-o)/.009), 0) for o in (0, .011, .022))*.5+np.where(t >= .03, np.exp(-(t-.03)/.075), 0); return flt(noise(.35), 'band', [900, 5200])*e
def hat(d=.03): t = T(d*6); return flt(noise(d*6), 'high', 8200)*np.exp(-t/d)
def tick(p=1.): t = T(.05); return (np.sin(2*np.pi*2600*p*t)*np.exp(-t/.004)+flt(noise(.05), 'high', 5000)*np.exp(-t/.0025)*.6)
def wood(m): t = T(.22); return (np.sin(2*np.pi*f(m)*t)*np.exp(-t/.045)+.5*np.sin(2*np.pi*f(m)*2.76*t)*np.exp(-t/.016)+.2*np.sin(2*np.pi*f(m)*5.4*t)*np.exp(-t/.006))
def bell(m, d=1.4, br=1.): 
    t = T(d); fr = f(m); return np.sin(2*np.pi*fr*t+br*1.6*np.exp(-t/.12)*np.sin(2*np.pi*fr*3.01*t))*env(t, .002, d*.28)+.25*np.sin(2*np.pi*fr*2*t)*env(t, .002, d*.12)
def string(m, d, bright=.5): # Karplus-Strong
    p = int(round(SR/f(m))); b = flt(rng.uniform(-1, 1, p), 'low', 2500+7000*bright, 1); n = int(d*SR); y = np.zeros(n); y[:p] = b
    for i in range(p, n, p-1):
        e = min(i+p-1, n); y[i:e] = (.5*(y[i-p:e-p]+y[i-p+1:e-p+1]))*.9965
    return y
def pad(ms, d, a=.3, r=.6, cut=(600, 2400), q=.7):
    out = []
    for ch in (0, 1):
        x = sum(saw(f(m), d, det) for m in ms for det in rng.normal(0, .0035, 3)); n = len(x); t = np.arange(n)/n
        x = svf(x/len(ms)/2, cut[0]*(cut[1]/cut[0])**t, q); e = np.minimum(np.arange(n)/(a*SR), 1)*np.minimum((n-np.arange(n))/(r*SR), 1); out.append(x*e)
    return np.stack(out, 1)
def bass(m, d, cut=900): x = saw(f(m), d, .002)+saw(f(m), d, -.002)*.7+np.sin(2*np.pi*f(m-12)*T(d))*1.1; t = T(d); g = flt(np.tanh(svf(x*.9, 300+cut*2.4*np.exp(-t/.12), .35)*3.2), 'band', [380, 4200]); return (np.tanh(svf(x*.6, 120+cut*np.exp(-t/.09), .5)*1.4)*.85+g*.55)*env(t, .004, d*.9)*np.minimum((len(t)-np.arange(len(t)))/400, 1)
def whoosh(d, lo, hi, peak=.7, w=.28):
    n = int(d*SR); u = np.arange(n)/n; fc = lo*(hi/lo)**np.exp(-((u-peak)/w)**2); e = np.exp(-((u-peak)/(w*.8))**2); x = noise(d); y = svf(x, fc, .55)-svf(x, fc*.35, .8); p = np.linspace(-.7, .7, n); y = y*e
    return np.stack([y*np.cos((p+1)*np.pi/4), y*np.sin((p+1)*np.pi/4)], 1)*1.6
def riser(d, m): t = T(d); u = t/d; fr = f(m)*2**(u**2*2); x = np.sin(2*np.pi*np.cumsum(fr)/SR+1.5*np.sin(2*np.pi*np.cumsum(fr*1.5)/SR)); return (x*.35+svf(noise(d), 400*(22**u), .5)*.5)*u**2.2
def boom(d=1.6, f0=120, f1=31): s, t = sweep(f0, f1, .07, d); return np.tanh((s*env(t, .002, d*.3)+flt(noise(d), 'low', 500)*np.exp(-t/.09)*.7)*1.8)*.9
def pop(m, up=1.6, d=.09): t = T(d); fr = f(m)*(1+(up-1)*t/d); return np.sin(2*np.pi*np.cumsum(fr)/SR)*env(t, .003, .028)

# ---- harmony: F# minor / A major colours, one chord per bar
CH = [[54, 61, 66, 69, 73], [54, 61, 66, 69, 76], [50, 57, 62, 66, 69], [57, 61, 64, 69, 73], [47, 54, 59, 62, 66, 73], [52, 59, 64, 68, 71], [50, 57, 62, 66, 69, 76], [57, 64, 69, 73, 76, 83]]
ROOT = [30, 30, 26, 33, 35, 28, 26, 33]; PENT = [66, 69, 71, 73, 76, 78, 81, 83, 85, 88, 90, 93]

# bar 1 — two keys and a string
add("fx", pop(66, .7), 0, .5, 0, .2); add("fx", whoosh(.42, 300, 5200, .62), .12, .32, rv=.2)
for k, p in ((0, -.7), (1, .7)): add("fx", wood(78+k*5), 1.0+k*.02, .55, p, .35); add("mus", bell(66+k*7, 1.6), 1.0+k*.02, .22, p, .5)
for i in range(61): add("fx", tick(1.5 if i % 20 == 0 else 1.15 if i % 4 == 0 else .9), 1.0+.8*(i+7)/82, (.17 if i % 20 == 0 else .10 if i % 4 == 0 else .045), -.8+1.6*i/60, .1)
t = T(.24); add("fx", np.sin(2*np.pi*np.cumsum(180+260*(t/.24)**2)/SR)*(t/.24)**2*.5, 1.49, .28, 0, .1)                     # string being drawn
for m, g, p in ((42, .75, 0), (54, .5, -.25), (61, .35, .3)): add("mus", string(m, 2.6, .75), 2.0, g, p, .35, .15)
add("fx", pop(73, 1.8), 2.05, .4, -.2, .3); add("fx", pop(78, 1.8), 2.18, .4, .2, .3)
add("mus", string(49, 1.8, .6), 3.0, .5, -.2, .3); add("mus", string(57, 1.8, .6), 3.0, .42, .2, .3); add("fx", whoosh(.4, 250, 3000, .5), 2.9, .25)
add("fx", pop(62, 2.), 3.1, .25, -.5, .2); add("fx", pop(69, 2.), 3.1, .25, .5, .2); add("fx", pop(57, 2.4, .12), 3.72, .55, -.6, .2)
# bar 2 — lights on; the in-betweens climb the curve as a run of notes
add("mus", pad(CH[1], SPB*4.3, .05, .3, (350, 5200)), 3.95, .30, rv=.35); add("fx", boom(.9, 90, 42), 4, .45, rv=.15); add("fx", whoosh(.8, 200, 4000, .35, .35), 3.75, .28, rv=.2)
for i in range(26):
    u = (i+.5)/26; b = 3.98+2.47*u; y = .5-.5*np.cos(np.pi*u); m = PENT[min(int(y*11.99), 11)]; add("mus", wood(m), b, .20+.10*y, -.7+1.3*u, .3, .18); add("mus", bell(m, .55, .7), b, .09+.06*y, -.7+1.3*u, .35, .1)
for b in np.arange(4, 7, .5): add("drum", hat(.018), b+.25, .16, .3)
for b in (4, 5, 6): add("drum", kick(.55), b); add("bass", bass(ROOT[1]+12, .3, 500), b, .28)
for i in range(26): add("fx", pop(88-i*.9, .5, .05), 6.62+.36*(i+.5)/26, .10, -.5+i/26, .1)
add("fx", pop(45, .6, .16), 6.62, .35); add("fx", riser(SPB*1.35, 54), 6.6, .42, rv=.15); add("fx", whoosh(.42, 200, 9000, .78, .25), 6.95, .75, rv=.15)
# bar 3 — the drop: four landings
for k, b in enumerate((8, 9, 10, 11)):
    add("fx", boom(1.1, 150-k*8, 40), b, .40, rv=.12); add("drum", kick(), b, .85); t = T(.3); add("fx", flt(noise(.3), "band", [700, 5000])*np.exp(-t/.05), b, .34, 0, .2)
    n = 34                                                                                      # the ring of pins, clattering outwards
    for i in range(n): u = i/n; add("fx", wood(PENT[(i*5+k*2) % 7]-12+k*2), b+.05+u*.72+rng.random()*.02, .34*(1-u)**1.1, rng.uniform(-.9, .9), .25)
    add("mus", pad([m+(0, 0, 2, 4)[k]*0 for m in CH[2]], .55, .004, .25, (7500, 1100)), b, 1.05, rv=.25); add("fx", pop(50+k*2, 2.2, .14), b+.12, .22)
for b in np.arange(8, 12, .25): add("drum", hat(.016 if (b*4) % 2 == 0 else .03), b, .16 if (b*4) % 4 else .08, .25*(-1)**int(b*4))
for b in (8.5, 9.5, 10.5, 11.5): add("drum", hat(.09), b, .17, -.2)
for b in (9, 11): add("drum", clap(), b, 1.0, 0, .2)
for i, b in enumerate((8, 8.75, 9.5, 10.25, 11, 11.5)): add("mus", string([78, 81, 85, 83, 88, 90][i]-12, .5, .9), b, .55, (-1)**i*.35, .25, .25)
for i, b in enumerate((8, 8.5, 8.75, 9.25, 9.5, 10, 10.5, 10.75, 11.25, 11.5)): add("bass", bass(ROOT[2]+12+(12 if i % 4 == 2 else 0), .2, 1500), b, .50)
add("fx", whoosh(.6, 300, 6000, .4), 11.1, .3)
# bar 4 — LIGHT (all air) ... HEAVY (all weight)
t = T(.5); add("fx", flt(noise(.5), 'band', [500, 3000])*np.sin(np.pi*t/.5)**2*.6, 11.92, .35, rv=.2)
t = T(.42); sq = np.sin(2*np.pi*np.cumsum(520+420*(t/.42)+45*np.sin(2*np.pi*23*t))/SR); add("fx", sq*np.sin(np.pi*t/.42)*.4, 12.05, .30, .1, .3)     # rubber squeak
add("mus", pad([m+12 for m in CH[3]], SPB*1.95, .12, .12, (900, 3800)), 12, .20, rv=.6)
for i, (b, m) in enumerate(((12, 81), (12.25, 85), (12.5, 88), (12.75, 90), (13, 88), (13.25, 85), (13.5, 93))): add("mus", bell(m, 1.0, .5), b, .17, (-1)**i*.4, .55, .3)
t = T(SPB*.42); add("fx", np.sin(2*np.pi*np.cumsum(1700*np.exp(-t/.11)+160)/SR)*np.linspace(.15, 1, len(t))*.5, 13.56, .34, rv=.1)                 # it is coming
for g, d in ((1.0, 0), (.5, .004)): add("fx", boom(2.4, 170, 27), 14+d, g*.85, rv=.22)
add("drum", kick(1.1), 14, 1.); t = T(.8); add("fx", flt(noise(.8), "band", [250, 3800])*(np.exp(-t/.05)+.3*np.exp(-t/.25)), 14, .85, 0, .3); t = T(1.6); add("fx", sum(np.sin(2*np.pi*x*t+i)*np.exp(-t/(.5-.05*i)) for i, x in enumerate((73, 121, 187, 263, 341, 467)))*.13, 14, 1.8, rv=.3)     # iron
t = T(.55); add("fx", np.sin(2*np.pi*np.cumsum(900*np.exp(-t/.10)+70+40*np.sin(2*np.pi*31*t)*np.exp(-t/.2))/SR)*env(t, .002, .13)*.6, 14.0, .5, .1, .15)       # poor balloon
for i in range(26): u = i/26; add("fx", wood(38+rng.integers(0, 14)), 14.06+u*.9, .12*(1-u), rng.uniform(-.9, .9), .25)
add("fx", boom(.6, 70, 38), 14.62, .22); add("fx", riser(SPB*1.05, 42), 14.95, .30, rv=.2); add("fx", whoosh(.5, 120, 1600, .85, .3), 15.0, .55)
# bar 5 — LIGHT, the other kind: half time, glass, air
add("fx", boom(1.8, 100, 35), 16, .6, rv=.3)
for b in (16, 16.1, 16.2, 16.3): t = T(.05); add("fx", (np.sin(2*np.pi*100*t)+.6*np.sign(np.sin(2*np.pi*200*t)))*np.exp(-t/.02), b, .13, rv=.3)      # tube flicker
add("mus", pad([m+12 for m in CH[4]], SPB*4.1, .15, .5, (500, 5200)), 16, .36, rv=.55)
for i, b in enumerate(np.arange(16, 20, .25)): m = [78, 85, 90, 83, 88, 93, 85, 90][i % 8]; add("mus", bell(m, 1.3, .9), b, .12, np.sin(i*1.9)*.7, .6, .35)
for b, m in ((17, 47), (18, 54), (19, 59)): add("fx", bell(m+24, 2., 2.2), b, .24, 0, .7); add("fx", whoosh(.5, 700, 9000, .55), b-.55, .16, rv=.3)
add("drum", kick(.9), 16, .8); add("drum", kick(.8), 17.5, .6); add("drum", clap(), 18, .5, 0, .4); add("drum", kick(.8), 19, .6)
for b in np.arange(16.5, 20, .5): add("drum", hat(.02), b, .10, .4)
add("bass", bass(ROOT[4], SPB*3.6, 260), 16, .42); add("fx", riser(SPB*1.0, 59), 19.0, .36, rv=.2)
# bar 6 — FAST: the bar keeps subdividing
for b in (20, 21, 22, 23): add("drum", kick(), b, .85); add("fx", whoosh(.4, 400, 8000, .45, .25), b-.1, .26)
for b in (20.5, 21.5, 22.5, 22.75, 23.25, 23.5): add("drum", kick(.8), b, .6)
for b in (21, 23): add("drum", clap(), b, 1.0, 0, .15)
b = 20.; i = 0
while b < 23.68:
    st = .25 if b < 22 else .125 if b < 23 else .0625; m = PENT[min(11, int((b-20)*2.2)+[0, 3, 1, 4, 2, 5][i % 6])]; add("mus", string(m-12, .35, .9), b, .70, np.sin(i*2.1)*.6, .15, .12); add("drum", hat(.014), b, .16, -np.sin(i*1.3)*.5); b += st; i += 1
b = 22.; 
while b < 23.68: u = (b-22)/1.68; x = flt(noise(.09), 'band', [260+900*u, 6500])*np.exp(-T(.09)/.03); add("drum", x, b, .12+.3*u); b += .125 if b < 23 else .0625
for i, b in enumerate(np.arange(20, 23.6, .5)): add("bass", bass(ROOT[5]+12+(12 if i % 2 else 0), .17, 1300+i*200), b, .48)
add("mus", pad([m+(0 if m < 60 else 0) for m in CH[5]]+[76], SPB*3.7, .02, .05, (700, 8500)), 20, .80, rv=.15); add("fx", riser(SPB*1.75, 52), 21.95, .50, rv=.1)
add("fx", tick(.6), 23.86, .5, 0, .4)                                                         # one breath: frame zero
# bar 7 — pull back: nine hundred frames
add("fx", whoosh(.85, 120, 7000, .38, .3), 24.05, .85, rv=.3); add("fx", boom(1.6, 110, 34), 24.45, .55, rv=.2); add("mus", pad([m for m in CH[6]]+[78, 81], SPB*3.6, .22, .25, (500, 9000)), 24.2, .95, rv=.4)
for k in range(3): b = 25+k*.5; add("drum", kick(), b, .8); add("fx", boom(.8, 130, 42), b, .35); [add("fx", wood(PENT[(i*3+k) % 9]), b+.03+i/40*.5, .24*(1-i/24), rng.uniform(-1, 1), .3) for i in range(24)]
add("drum", clap(), 26, .5, 0, .2); add("drum", kick(), 26.5, .7); add("bass", bass(ROOT[6]+12, SPB*2.5, 700), 24.5, .46)
for i in range(150):                                                                            # 900 frames file into the timeline, left to right
    u = i/150; b = 26.95+.95*u**.9; m = PENT[int(u*11.9)]+12*(rng.random() < .3); add("mus", bell(m, .25, .4), b, .035+.03*u, -.9+1.8*u, .3); add("fx", tick(.8+u), b, .05, -.9+1.8*u, .1)
add("fx", whoosh(.5, 500, 11000, .85, .3), 26.95, .5, rv=.1)
# bar 8 — signature
add("fx", boom(2.2, 140, 33), 28, .75, rv=.25); add("drum", kick(1.1), 28, .9); add("drum", clap(), 28, .8, 0, .4)
add("mus", pad(CH[7], SPB*4+.9, .01, 1.1, (7500, 900)), 28, .85, rv=.5)
for i in range(10): add("mus", wood([69, 71, 73, 76, 78, 81, 83, 85, 88, 93][i]), 28.04+i*.075, .22, -.5+i/9, .4, .1)
for m, g, p in ((45, .55, 0), (57, .4, -.3), (64, .34, .3), (73, .25, 0)): add("mus", string(m, 2.4, .8), 28, g, p, .3)
add("fx", tick(.9), 29, .3, 0, .4); add("mus", bell(88, 1.2), 29, .12, .2, .5); add("fx", whoosh(.36, 300, 6500, .8, .28), 29.3, .5)
add("fx", wood(66), 30, .8, 0, .4); add("fx", boom(.9, 120, 45), 30, .5, rv=.2); add("fx", pop(69, 1.7, .1), 30.02, .4, 0, .3)
for m, g, p in ((81, .30, 0), (88, .2, .35), (93, .16, -.35)): add("mus", bell(m, 2.6, 1.1), 30, g, p, .7, .2)
add("mus", string(33, 2., .5), 30, .55, 0, .2)

add("fx", wood(81), 31.0, .45, 0, .5); add("fx", tick(1.2), 31.0, .35, 0, .3); add("mus", bell(93, 1.6, .6), 31.0, .14, 0, .7)      # the last key blinks

# ---- space and glue
def ir(d, br): n = int(d*SR); t = np.arange(n)/SR; x = rng.standard_normal((n, 2))*np.exp(-t/(d*.19))[:, None]; x[:int(.012*SR)] *= .1; return flt(flt(x, 'low', br, 1), 'high', 180)/np.sqrt(n)*3.2
wet = np.stack([fftconvolve(send[:, c], ir(2.4, 6500)[:, c])[:N+TAIL] for c in (0, 1)], 1)
e = np.zeros_like(dly); s = int(.75*SPB*SR)
for k in range(1, 5): e[s*k:] += (dly[:-s*k] if k % 2 else dly[:-s*k, ::-1])*.5**k
duck = np.ones(N+TAIL)
for b, a in [(x, .4) for x in (4, 5, 6)]+[(x, .5) for x in (8, 9, 10, 11, 16, 17.5, 19, 20, 20.5, 21, 21.5, 22, 22.5, 23, 25, 25.5, 26, 26.5, 28)]+[(14, .97), (30, .4)]:
    i = int(b*SPB*SR); n = int((.9 if b == 14 else .26)*SR); duck[i:i+n] = np.minimum(duck[i:i+n], 1-a*(1-np.linspace(0, 1, n))**1.6)
mix = buses["drum"]*1.0+buses["bass"]*duck[:, None]*.95+buses["mus"]*duck[:, None]*1.0+buses["fx"]*.95+(wet*.9+flt(e, 'high', 400)*.8)*(duck[:, None]*.6+.4)
i0, i1 = int(15.93*SPB*SR), int(16*SPB*SR); mix[i0:i1] *= np.linspace(1, .05, i1-i0)[:, None]**1.5; i0, i1 = int(23.72*SPB*SR), int(24.0*SPB*SR); mix[i0:i1] *= (np.linspace(1, .22, i1-i0)[:, None])
lo = flt(mix, 'low', 140, 2); mono = lo.mean(1, keepdims=True); mix = mix-lo+mono*.74                                        # mono sub
mix = flt(mix, 'high', 24); mix += .10*flt(mix, 'high', 7000, 1)
mix = mix/np.percentile(np.abs(mix), 99.7)*.80; mix = np.tanh(mix*1.15)/np.tanh(1.35)                                       # soft clip
from scipy.ndimage import maximum_filter1d, uniform_filter1d
pk = maximum_filter1d(np.abs(mix).max(1), 240); g = np.minimum(1, .80/np.maximum(pk, 1e-6)); mix *= uniform_filter1d(g, 240)[:, None]
out = mix[:N]; out[-int(.10*SR):] *= np.linspace(1, 0, int(.10*SR))[:, None]**1.2; out[:48] *= np.linspace(0, 1, 48)[:, None]
wavfile.write(sys.argv[1], SR, (np.clip(out, -1, 1)*32767).astype(np.int16)); print("peak", np.abs(out).max(), "rms", np.sqrt((out**2).mean()))
