"""Glyph assets: pulls the few glyphs we need from Google Fonts, bakes signed distance fields,
and solves a Poisson equation per glyph so letters can be inflated like foil balloons."""
import sys, os, re, urllib.request, urllib.parse, numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
out = sys.argv[1]; os.makedirs(out, exist_ok=True)

def font(fam, wght, text):
    fn = f"{out}/{fam.replace(' ','')}-{wght}.ttf"
    if not os.path.exists(fn):
        u = f"https://fonts.googleapis.com/css2?family={fam.replace(' ','+')}:wght@{wght}&text={urllib.parse.quote(text)}"
        css = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'curl/8'}), timeout=30).read().decode()
        open(fn, 'wb').write(urllib.request.urlopen(re.search(r'url\((.*?)\)', css)[1], timeout=30).read())
    return fn

ALL = "关键帧之间，都是我。轻重光快动态设计 AB0123456789秒帧"
F9 = font("Noto Sans SC", 900, ALL); F5 = font("Noto Sans SC", 500, ALL)
LA = font("Instrument Sans", 600, "Claude AB")

def raster(runs, px, pad):
    """runs: [(text, fontfile, scale, dy)] -> tight coverage image, supersampled"""
    fs = [ImageFont.truetype(f, int(px*s)) for _, f, s, _ in runs]
    w = int(sum(f.getlength(r[0]) for f, r in zip(fs, runs))) + 2*pad
    im = Image.new('L', (w + px, px*2 + 2*pad), 0); d = ImageDraw.Draw(im); x = pad
    for f, r in zip(fs, runs):
        d.text((x, pad + px*1.3 + r[3]*px), r[0], font=f, fill=255, anchor='ls'); x += f.getlength(r[0])
    a = np.asarray(im).astype(np.float32)/255
    ys, xs = np.where(a > .5)
    return a[max(ys.min()-pad,0):ys.max()+pad+1, max(xs.min()-pad,0):xs.max()+pad+1]

def sdf(a):
    ins = a > .5
    return (ndi.distance_transform_edt(~ins) - ndi.distance_transform_edt(ins)).astype(np.float32)

meta = open(f"{out}/meta.txt", "w")
def save(name, d):
    d.astype('<f4').tofile(f"{out}/{name}.bin"); meta.write(f"{name} {d.shape[1]} {d.shape[0]}\n")

def text(name, runs, px=360, down=2):
    s = sdf(raster(runs, px, 24)); h, w = (s.shape[0]//down)*down, (s.shape[1]//down)*down
    s = s[:h, :w].reshape(h//down, down, w//down, down).mean((1, 3))/down
    save(name, s); print(name, s.shape)

text("ka", [("关键帧 ", F5, 1, 0), ("A", LA, 1.05, 0)]); text("kb", [("关键帧 ", F5, 1, 0), ("B", LA, 1.05, 0)])
text("zhi", [("之", F9, 1, 0)], 700); text("jian", [("间", F9, 1, 0)], 700)
text("end", [("关键帧之间，都是我。", F9, 1, 0)], 420)
for i, ch in enumerate("关键帧之间，都是我。"):     # one em box per character so the title can move letter by letter
    im = Image.new('L', (840, 960), 0); ImageDraw.Draw(im).text((420, 760), ch, font=ImageFont.truetype(F9, 800), fill=255, anchor='ms')
    s = sdf(np.asarray(im).astype(np.float32)/255).reshape(480, 2, 420, 2).mean((1, 3))/2; save(f"c{i}", s)
text("sig", [("Claude", LA, 1.08, 0), ("  动态设计", F5, .96, 0)], 360)
text("kuai", [("快", F9, 1, 0)], 700)

R = 640
def glyph(name, ch, roundr=0, grow=0):
    """square glyph, centred, local box [-1,1]^2, distances in local units"""
    a = raster([(ch, F9, 1, 0)], 1500, 4); h, w = a.shape; S = max(h, w)*1.12
    big = np.zeros((int(S), int(S)), np.float32); oy, ox = (int(S)-h)//2, (int(S)-w)//2; big[oy:oy+h, ox:ox+w] = a
    big = np.asarray(Image.fromarray((big*255).astype(np.uint8)).resize((R*2, R*2), Image.LANCZOS)).astype(np.float32)/255
    s = sdf(big)
    if roundr:   # opening/closing with a disc -> soft, pillow-like corners
        s = sdf((s < -roundr).astype(np.float32)) - roundr; s = sdf((s < roundr*.6).astype(np.float32)) + roundr*.6
        s = s - grow
        s = ndi.gaussian_filter(s, 2)
    s = s.reshape(R, 2, R, 2).mean((1, 3))/R     # px(2R) -> local units (2R px == 2 units)
    save(name, s); print(name, s.min(), s.max()); return s

glyph("zhong", "重"); glyph("guang", "光")
q = glyph("qing", "轻", 9, 5)
n = 320; m = q[::2, ::2] < 0; idx = -np.ones((n, n), int); idx[m] = np.arange(m.sum()); N = m.sum(); hx = 2/n
r, c, v = [np.arange(N)], [np.arange(N)], [np.full(N, 4.)]
for sh, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
    nb = np.roll(idx, sh, ax)[m]; k = nb >= 0; r.append(np.arange(N)[k]); c.append(nb[k]); v.append(np.full(k.sum(), -1.))
u = spsolve(coo_matrix((np.concatenate(v), (np.concatenate(r), np.concatenate(c))), (N, N)).tocsc(), np.full(N, hx*hx))
U = np.zeros((n, n), np.float32); U[m] = u
U = ndi.zoom(U, 2, order=1); g = .055
U = np.where(q < 0, np.maximum(U, 1e-5), -q*g); U = ndi.gaussian_filter(U, 2.0)
save("qing_u", U); print("U", U.min(), U.max(), "sqrt", np.sqrt(U.max()))
