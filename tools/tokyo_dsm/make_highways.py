# TOKYO(nihonbashi): 首都高を DSM(東京都の点群)の実測の高さで作る。deck_profile.py → deck_clean.py の後に走らせる
# 使い方: python3 -I make_highways.py <deck_clean の出力.json> <tokyo-elevated.osm.gz>
#  - 高さ・幅: 実測(deck_clean の値)。つなぎ目: 同じ点でつながる線どうしは高さを平均、地面の道につながるはしは 0m(前後 30m でなじませる)
#  - 幅: 実測の幅(車線数から決めた範囲に収める)、中心のずれも実測(±1.0m まで、はしの 20m はずらさない)。幅とずれは前後 ±30m、高さは ±8m でならす
#  - map/nihonbashi-city.json: highways を入れ、古い首都高の板(elevated)を外す
#  - map/nihonbashi-bridges.json: PLATEAU の首都高(moto)と KK線(other のうち 5つ、下の KK_AT)を外す
# 地図データ © OpenStreetMap contributors (ODbL) / 東京都 区部点群データ(CC BY 4.0)
import gzip, json, os, sys
import xml.etree.ElementTree as ET
import numpy as np
from scipy.spatial import cKDTree
from shapely.geometry import Point, Polygon
from shapely.prepared import prep
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT

src, osm_path = sys.argv[1:3]
LANE = 3.25
CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json'); BRG = os.path.join(ROOT, 'map', 'nihonbashi-bridges.json')
D = json.load(open(CITY))
KEEP = prep(Polygon(D['area']).buffer(5))
W = json.load(open(src))['ways']

# 地面の道(首都高・歩道などを除く、layer 0、トンネルでない)の点
R = ET.parse(gzip.open(osm_path) if osm_path.endswith('.gz') else osm_path).getroot()
GROUND = set()
for w in R.iter('way'):
    t = {x.get('k'): x.get('v') for x in w.iter('tag')}
    hw = t.get('highway')
    if not hw or hw in ('motorway', 'motorway_link', 'footway', 'steps', 'path', 'cycleway', 'pedestrian', 'construction', 'proposed', 'corridor', 'elevator'): continue
    if t.get('tunnel') or t.get('bridge') or t.get('layer', '0') != '0': continue
    GROUND.update(nd.get('ref') for nd in w.iter('nd'))

for w in W:
    P = np.array([[np.nan if v is None else v for v in p] for p in w['pts']], float)
    w['xz'], w['h'], w['wl'], w['wr'] = P[:, :2], P[:, 2], P[:, 3], P[:, 4]
    hv = w['h']; ok = ~np.isnan(hv)   # 高さのならし: 前後 ±8m の平均(縦の小さな波をなくす。坂はそのまま)
    if ok.sum() >= 2:
        sm = np.array([np.nanmean(hv[max(0, i - 4):i + 5]) for i in range(len(hv))])
        w['h'] = np.where(ok, sm, np.nan)
    if w['kind'] != 'bridge':   # 地面・掘割の線: 地面すれすれの値は 0(地面の上に薄い板を浮かせない)
        w['h'] = np.where(np.abs(w['h']) < 0.8, 0.0, w['h'])

# つなぎ目の高さ
FADE = 15   # 2m おき → 30m
def end_h(w, k): return w['h'][0 if k == 0 else -1]
node_h = {}
for w in W:
    for k, nid in enumerate(w['ends']):
        node_h.setdefault(nid, []).append(end_h(w, k))
target = {}
for nid, hs in node_h.items():
    hs = [h for h in hs if not np.isnan(h)]
    if nid in GROUND: target[nid] = 0.0
    elif len(node_h[nid]) > 1 and hs: target[nid] = float(np.mean(hs))
# はしが別の線の途中につながる所(合流・分岐): その線の高さに合わせる
allp, own = [], []
for i, w in enumerate(W):
    for j in range(len(w['xz'])): allp.append(w['xz'][j]); own.append((i, j))
tree = cKDTree(np.array(allp))
for i, w in enumerate(W):
    for k, nid in enumerate(w['ends']):
        if nid in target: continue
        j0 = 0 if k == 0 else len(w['xz']) - 1
        best = None
        for q in tree.query_ball_point(w['xz'][j0], 1.5):
            o, j = own[q]
            if o == i or j in (0, len(W[o]['xz']) - 1): continue
            hv = W[o]['h'][j]
            if np.isnan(hv) or (not np.isnan(end_h(w, k)) and abs(hv - end_h(w, k)) > 5): continue
            best = hv
        if best is not None: target[(i, k)] = float(best)
for i, w in enumerate(W):
    h = w['h']; n = len(h)
    if np.all(np.isnan(h)): continue
    for k, nid in enumerate(w['ends']):
        tv = target.get(nid, target.get((i, k)))
        if tv is None: continue
        j0 = 0 if k == 0 else n - 1
        if np.isnan(h[j0]): h[j0] = tv
        d = tv - h[j0]
        for m in range(min(FADE, n)):
            j = j0 + m if k == 0 else j0 - m
            if not np.isnan(h[j]): h[j] += d * (1 - m / FADE)

# 幅と中心のずれ
def smooth(a, k=5):
    o = a.copy()
    for i in range(len(a)): o[i] = np.nanmean(a[max(0, i - k):i + k + 1])
    return o
out = []
for w in W:
    h = w['h']
    if np.all(np.isnan(h)): continue
    n = len(h); xz = w['xz'].copy()
    base = w['lanes'] * LANE
    ws = np.clip(np.nan_to_num(w['wl'] + w['wr'], nan=base + 2.0), base + 1.0, base + 4.5)
    c = np.clip(np.nan_to_num((w['wr'] - w['wl']) / 2, nan=0.0), -1.0, 1.0)
    ws, c = smooth(ws, 15), smooth(c, 15)   # 前後 ±30m(ふちが横に波打たないように)
    s = np.arange(n) * 2.0
    c *= np.clip(np.minimum(s, s[-1] - s) / 20.0, 0, 1)
    tg = np.gradient(xz, axis=0); tg /= np.linalg.norm(tg, axis=1, keepdims=True) + 1e-9
    nv = np.stack([-tg[:, 1], tg[:, 0]], 1)
    xz = xz + nv * c[:, None]
    # 地図の範囲の中だけ(区切れたら別の帯)
    run = []
    for j in range(n + 1):
        if j < n and not np.isnan(h[j]) and KEEP.contains(Point(*xz[j])):
            run.append(j); continue
        if len(run) >= 2:
            out.append({'p': [[round(float(xz[q, 0]), 2), round(float(h[q]), 2), round(float(xz[q, 1]), 2)] for q in run],
                        'ws': [round(float(ws[q]), 1) for q in run], 'ln': w['lanes'], 'link': bool(w['link'])})
        run = []
D['highways'] = out
n_el = len(D.get('elevated', [])); D['elevated'] = []
json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
B = json.load(open(BRG)); n0 = len(B['bridges'])
# KK線: PLATEAU の other のうち、土橋から北(有楽町→京橋)と東(銀座8丁目→汐留)へ一続きにつながる 5つ。足元の中心の位置で選ぶ
#   (同じく大きい other でも、新橋の南の JR の高架(東海道新幹線など)と、汐留の南の 1つは KK線と決めきれないので残す)
KK_AT = [(-965, 679), (-678, 1070), (-639, 1383), (-471, 155), (-42, 121)]
def is_kk(b):
    r = b['fp'][0] if not isinstance(b['fp'][0][0][0], list) else b['fp'][0][0]
    c = Polygon(r).buffer(0).centroid
    return b['kind'] == 'other' and any(abs(c.x - x) < 30 and abs(c.y - z) < 30 for x, z in KK_AT)
B['bridges'] = [b for b in B['bridges'] if b['kind'] != 'moto' and not is_kk(b)]
json.dump(B, open(BRG, 'w'), ensure_ascii=False, separators=(',', ':'))
ys = np.concatenate([np.array(o['p'])[:, 1] for o in out])
print(f'首都高の帯 {len(out)} 本, 点 {len(ys)}, 高さ {ys.min():.1f}〜{ys.max():.1f}m, 古い板 {n_el} 本と PLATEAU {n0 - len(B["bridges"])} 個を外した')
