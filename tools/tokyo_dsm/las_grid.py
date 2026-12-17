# 図郭 1枚の LAS(東京都の点群 DSM/DEM)から、高架・掘割の線のまわりだけを 0.5m 格子の高さにする
# 使い方: python3 -I las_grid.py <図郭.las> <tokyo-elevated.osm.gz> <出力.npz> [--full]
# 出力: top = 上面の高さ(マスの中のいちばん高い点, m), ground = 地面の高さ(分類2, 抜けは近くの値で埋める, m),
#       low = 地面から 1.5m 以上の点のうちいちばん低い点(屋根の下の高架の上面など, m),
#       near = 線から 15m 以内のマス, e0/n0 = 格子の左上(EPSG:6677, x=東, y=北), cell = 0.5
import gzip, sys
import xml.etree.ElementTree as ET
import numpy as np, laspy
from pyproj import Transformer
from scipy import ndimage
from shapely.geometry import LineString, box
from shapely import contains_xy
from shapely.ops import unary_union

las_path, osm_path, out_path = sys.argv[1:4]
FULL = '--full' in sys.argv   # 図郭全体を残す(線から 15m の外も。点群で路面の続きをたどるため)
CELL, BUF = 0.5, 15.0

f = laspy.read(las_path)
h = f.header
e0, n0 = float(np.floor(h.mins[0])), float(np.ceil(h.maxs[1]))     # 左上
W = int(round((np.ceil(h.maxs[0]) - e0) / CELL)); H = int(round((n0 - np.floor(h.mins[1])) / CELL))

# 高架・掘割の線(sheets.py と同じ選び方, KK線は除く)
R = ET.parse(gzip.open(osm_path) if osm_path.endswith('.gz') else osm_path).getroot()
NODE = {n.get('id'): (float(n.get('lon')), float(n.get('lat'))) for n in R.iter('node')}
tr = Transformer.from_crs('EPSG:4326', 'EPSG:6677', always_xy=True)
sheet = box(e0, n0 - H * CELL, e0 + W * CELL, n0).buffer(BUF + 1)
lines = []
for w in R.iter('way'):
    t = {x.get('k'): x.get('v') for x in w.iter('tag')}
    hw, rw = t.get('highway'), t.get('railway')
    if t.get('tunnel') or t.get('name') == '東京高速道路KK線': continue
    lay = t.get('layer', '0')
    if hw in ('motorway', 'motorway_link', 'construction'):
        if not (t.get('bridge') or t.get('cutting') or lay != '0'): continue
    elif rw in ('rail', 'light_rail'):
        if not (t.get('bridge') or t.get('embankment') or lay != '0'): continue
    else: continue
    ll = [NODE[n.get('ref')] for n in w.iter('nd') if n.get('ref') in NODE]
    if len(ll) < 2: continue
    L = LineString([tr.transform(*p) for p in ll])
    if L.intersects(sheet): lines.append(L)
zone = unary_union([L.buffer(BUF) for L in lines]) if lines else None

# 各マスの中心が線から 15m 以内か
ce = e0 + (np.arange(W) + 0.5) * CELL; cn = n0 - (np.arange(H) + 0.5) * CELL
EE, NN = np.meshgrid(ce, cn)
near = contains_xy(zone, EE, NN) if zone is not None else np.zeros((H, W), bool)
if FULL: near = np.ones((H, W), bool)

x, y, z = np.asarray(f.x), np.asarray(f.y), np.asarray(f.z, dtype=np.float32)
cls = np.asarray(f.classification)
ci = np.clip(((x - e0) / CELL).astype(np.int64), 0, W - 1)
ri = np.clip(((n0 - y) / CELL).astype(np.int64), 0, H - 1)
idx = ri * W + ci

top = np.full(H * W, np.nan, np.float32)
np.fmax.at(top, idx, z)                       # DSM: 分類 1〜3 すべて
g = cls == 2
gs = np.bincount(idx[g], weights=z[g], minlength=H * W); gc = np.bincount(idx[g], minlength=H * W)
ground = np.where(gc > 0, gs / np.maximum(gc, 1), np.nan).astype(np.float32).reshape(H, W)
miss = np.isnan(ground)
if miss.any() and (~miss).any():               # 地面の点がないマス(高架の真下など)は近くの地面で埋める
    _, (ir, ic) = ndimage.distance_transform_edt(miss, return_indices=True)
    ground = ground[ir, ic]
top = top.reshape(H, W)
top[~near] = np.nan
# 屋根の下の高架の上面のため: 地面から 1.5m 以上の点のうち、いちばん低い点
gf = ground.reshape(-1)
up = (cls != 2) & (z > gf[idx] + 1.5)
low = np.full(H * W, np.nan, np.float32)
np.fmin.at(low, idx[up], z[up])
low = low.reshape(H, W)
low[~near] = np.nan

np.savez_compressed(out_path, top=top.astype(np.float16), low=low.astype(np.float16),
                    ground=ground.astype(np.float16), near=near,
                    e0=e0, n0=n0, cell=CELL)
print(f'{las_path}: {W}x{H} マス, 線 {len(lines)} 本, 線のまわり {near.mean()*100:.1f}%, 点のないマス(線のまわり) {np.isnan(top[near]).mean()*100:.1f}%')
