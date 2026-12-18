# 0.25m の点群の格子(反射の強さ)を、ゲームの座標の四角で切り出して絵にする。道路データ(PLATEAU)の縁も重ねる
# 使い方: python3 -I grid25_view.py 格子のフォルダ 道路.json x0 z0 x1 z1 出力.png
import sys, json, math, glob, os
import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer
ROOT = __file__.rsplit('/tools/', 1)[0]
gdir, roads, x0, z0, x1, z1, outp = sys.argv[1], sys.argv[2], *map(float, sys.argv[3:7]), sys.argv[7]
area = json.load(open(f'{ROOT}/tools/tokyo-center-area.json'))['lonlat']
lat0 = (min(p[1] for p in area) + max(p[1] for p in area)) / 2; lon0 = (min(p[0] for p in area) + max(p[0] for p in area)) / 2
KX, KZ = math.cos(math.radians(lat0)) * 111320.0, 110574.0
tr = Transformer.from_crs('EPSG:4326', 'EPSG:6677', always_xy=True)
S = 0.25; W, H = int((x1 - x0) / S), int((z1 - z0) / S)
gx, gz = np.meshgrid(x0 + (np.arange(W) + 0.5) * S, z0 + (np.arange(H) + 0.5) * S)
E, N = tr.transform(gx / KX + lon0, -gz / KZ + lat0)
img = np.zeros((H, W), np.float32); have = np.zeros((H, W), bool)
cache = {}
for f in glob.glob(gdir + '/*.npz'):
    d = np.load(f); sx0, sy1 = float(d['x0']), float(d['y1'])
    m = (E >= sx0) & (E < sx0 + 400) & (N <= sy1) & (N > sy1 - 300)
    if not m.any(): continue
    c = ((E[m] - sx0) / S).astype(int).clip(0, 1599); r = ((sy1 - N[m]) / S).astype(int).clip(0, 1199)
    img[m] = d['inten'][r, c]; have[m] = True
v = img[have & (img > 0)]; lo, hi = np.percentile(v, 2), np.percentile(v, 99.5)
g = (np.clip((img - lo) / (hi - lo), 0, 1) * 255).astype(np.uint8)
im = Image.fromarray(g).convert('RGB'); d = ImageDraw.Draw(im)
col = {'T1000': (255, 60, 60), 'T1020': (255, 160, 0), 'T2000': (60, 200, 255), 'A3000': (60, 255, 60)}
for o in json.load(open(roads)):
    p = o['p']
    if not any(x0 < q[0] < x1 and z0 < q[2] < z1 for q in p): continue
    d.polygon([((q[0] - x0) / S, (q[2] - z0) / S) for q in p], outline=col.get(o['k'], (255, 0, 255)))
im.save(outp); print(im.size)
