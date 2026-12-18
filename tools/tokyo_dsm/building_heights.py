# TOKYO(nihonbashi): 建物の高さを東京都の点群(DSM)の実測にする。足元の形(OpenStreetMap)はそのまま
# 使い方: python3 -I building_heights.py <図郭全体の格子のフォルダ(las_grid.py --full の出力)> [--dry]
#  - 屋根: 足元を 0.75m 内側に縮めた中の、点群の上面(0.5m 格子)の 85% 点(屋上の設備・アンテナを拾いすぎないように)
#  - 地面: 足元の外側 1〜4m の地面(分類2)の中央値
#  - 足元 800m² 以上で中の高さが大きくばらつく建物(低層部の上に塔など)は、1m 格子の高さを 2〜3 段に分け、上の段の形を点群から切り出して
#    別の建物(part: 1)として重ねる。足元の建物は低い段の高さ
#  - 高さ = 屋根 − 地面(2m 未満は 2m)。中の格子が 4 マスより少ない・点群がない建物は今の高さのまま
#  - 点群の測量(2023年)より後に完成した建物は DONE_AFTER の高さ(上の段は外す)
#  - 道路の上にかかる建物(足元 200m² 以上・4割以上が車道の上)は下の端 y0 = 6m(下をくぐれる)
#  - map/nihonbashi-city.json の buildings[].h を書きかえる(PLATEAU の詳しい形の建物 = landmarks はさわらない)
# 地図データ © OpenStreetMap contributors (ODbL) / 東京都 区部点群データ(CC BY 4.0)
import glob, json, os, sys
import numpy as np
from shapely.geometry import Polygon, box, MultiPolygon
from shapely.ops import unary_union
from scipy import ndimage
from pyproj import Transformer
from shapely.strtree import STRtree
from shapely import contains_xy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT, game_to_plane, KX, KZ, LON0, LAT0
_INV = Transformer.from_crs('EPSG:6677', 'EPSG:4326', always_xy=True)
def plane_to_game(e, n):
    lon, lat = _INV.transform(np.asarray(e), np.asarray(n)); return (lon - LON0) * KX, -(lat - LAT0) * KZ

grid_dir = sys.argv[1]; DRY = '--dry' in sys.argv
CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json')
D = json.load(open(CITY))
SH = []
for f in sorted(glob.glob(os.path.join(grid_dir, '*.npz'))):
    d = np.load(f); H_, W_ = d['top'].shape; e0, n0, c = float(d['e0']), float(d['n0']), float(d['cell'])
    SH.append(dict(e0=e0, n0=n0, c=c, top=d['top'].astype(np.float32), ground=d['ground'].astype(np.float32), box=box(e0, n0 - H_ * c, e0 + W_ * c, n0)))
st = STRtree([s['box'] for s in SH])
print('図郭', len(SH))

def sample(e, n, key):
    out = np.full(e.shape, np.nan, np.float32)
    if not len(e): return out
    bb = box(e.min(), n.min(), e.max(), n.max())
    for i in st.query(bb):
        s = SH[i]; H_, W_ = s['top'].shape
        cc = np.floor((e - s['e0']) / s['c']).astype(np.int64); rr = np.floor((s['n0'] - n) / s['c']).astype(np.int64)
        m = (cc >= 0) & (cc < W_) & (rr >= 0) & (rr < H_) & np.isnan(out)
        out[m] = s[key][rr[m], cc[m]]
    return out

def plane_poly(ring):
    e, n = game_to_plane([p[0] for p in ring], [p[1] for p in ring])
    return Polygon(list(zip(e, n))).buffer(0)

def kmeans1(v, k):
    c = np.percentile(v, np.linspace(10, 90, k))
    for _ in range(30):
        lab = np.argmin(np.abs(v[:, None] - c[None, :]), 1)
        c2 = np.array([v[lab == i].mean() if (lab == i).any() else c[i] for i in range(k)])
        if np.allclose(c2, c): break
        c = c2
    return np.sort(c)
def tiers(P, ground):
    # 足元の中の点群の高さ(1m 格子)を、高さのまとまり 2〜3 段に分ける。段の差 10m 以上、上の段は 100m² 以上・足元の 5% 以上、幅 4〜5m より細いものは除く
    x0, y0, x1, y1 = P.bounds
    xs, ys = np.arange(x0 + 0.5, x1, 1.0), np.arange(y0 + 0.5, y1, 1.0)
    gx, gy = np.meshgrid(xs, ys); inside = contains_xy(P.buffer(-0.5), gx, gy)
    if inside.sum() < 100: return None
    v = np.full(gx.shape, np.nan, np.float32); v[inside] = sample(gx[inside], gy[inside], 'top') - ground
    vv = np.where(np.isnan(v), 0, v); vv = ndimage.median_filter(vv, 3); v = np.where(inside, vv, np.nan)
    hv = v[inside & ~np.isnan(v)]
    if len(hv) < 100 or np.percentile(hv, 95) - np.percentile(hv, 30) < 12: return None
    best = None
    for k in (2, 3):
        c = kmeans1(hv, k)
        if np.min(np.diff(c)) < 10: continue
        best = c
    if best is None: return None
    th = (best[:-1] + best[1:]) / 2; parts = []
    lab = np.digitize(np.nan_to_num(v, nan=-1e9), th)
    for t in range(1, len(best)):
        m = inside & (lab >= t)
        if m.sum() < max(60, 0.05 * inside.sum()): continue
        m = ndimage.binary_opening(m, iterations=2)   # 幅 4〜5m より細いもの(クレーン・足場・アンテナ)は段にしない
        lbl, nl = ndimage.label(m)
        for q in range(1, nl + 1):
            cells = np.argwhere(lbl == q)
            if len(cells) < 100: continue
            poly = unary_union([box(xs[c] - 0.5, ys[r] - 0.5, xs[c] + 0.5, ys[r] + 0.5) for r, c in cells]).buffer(0.6).buffer(-0.6).simplify(0.7).intersection(P)
            for g in getattr(poly, 'geoms', [poly]):
                if g.geom_type != "Polygon" or g.area < 100: continue
                hh = float(np.percentile(v[lbl == q], 85))
                parts.append((g, round(hh, 1)))
    if not parts: return None
    base = float(np.percentile(hv[hv < th[0]], 85)) if (hv < th[0]).sum() > 20 else float(best[0])
    return round(base, 1), parts

D['buildings'] = [b for b in D['buildings'] if not b.get('part')]   # 前に足した上の段は外してから
old, new, kept, extra = [], [], 0, []
for b in D['buildings']:
    try:
        P = plane_poly(b['p'])
        for hr in b.get('holes') or []: P = P.difference(plane_poly(hr))
    except Exception: kept += 1; continue
    if P.is_empty: kept += 1; continue
    inner = P.buffer(-0.75)
    if inner.is_empty: inner = P
    x0, y0, x1, y1 = inner.bounds
    gx, gy = np.meshgrid(np.arange(x0 + 0.25, x1, 0.5), np.arange(y0 + 0.25, y1, 0.5))
    m = contains_xy(inner, gx, gy); e, n = gx[m], gy[m]
    if len(e) < 4: kept += 1; continue
    top = sample(e, n, 'top'); top = top[~np.isnan(top)]
    if len(top) < 4: kept += 1; continue
    ring = P.buffer(4.0).difference(P.buffer(1.0))
    x0, y0, x1, y1 = ring.bounds
    gx, gy = np.meshgrid(np.arange(x0 + 0.25, x1, 0.5), np.arange(y0 + 0.25, y1, 0.5))
    m = contains_xy(ring, gx, gy); g = sample(gx[m], gy[m], 'ground'); g = g[~np.isnan(g)]
    if not len(g): kept += 1; continue
    hh = float(np.percentile(top, 85) - np.median(g))
    hh = max(2.0, round(hh, 1))
    if P.area >= 800:   # 低層部の上に塔などがある建物: 段に分ける
        tt = tiers(P, float(np.median(g)))
        if tt:
            hh = max(2.0, tt[0])
            for g_, h_ in tt[1]:
                ex_, ez_ = plane_to_game(*np.array(g_.exterior.coords).T)
                extra.append({'p': [[round(float(a), 2), round(float(c), 2)] for a, c in zip(ex_, ez_)][:-1], 'h': max(hh + 1, h_), 'holes': [], 'part': 1})
    old.append(b.get('h')); new.append(hh); b['h'] = hh
# 点群の測量(2023年)より後に完成した建物: 完成後の高さにして、そこに点群から作った上の段(工事中のクレーンなど)は外す
#   (緯度, 経度, 高さ m, 名前と出どころ)。足元の中心から 15m 以内の建物
DONE_AFTER = [
    (35.680888, 139.770536, 250.0, 'TOFROM YAESU TOWER(2026年2月竣工、高さ約250m)'),
    (35.680412, 139.769833, 45.0, 'TOFROM YAESU THE FRONT(2026年7月竣工、高さ約45m)'),
    (35.678274, 139.771693, 165.0, 'TODA BUILDING(2024年9月竣工、OSM の高さ 165m)'),
]
for la, lo, hh_, nm in DONE_AFTER:
    cx, cz = (lo - LON0) * KX, -(la - LAT0) * KZ
    for b in D['buildings']:
        P_ = Polygon(b['p']).buffer(0)
        if P_.centroid.distance(Polygon([(cx - 15, cz - 15), (cx + 15, cz - 15), (cx + 15, cz + 15), (cx - 15, cz + 15)]).centroid) < 15:
            b['h'] = hh_
            extra = [e for e in extra if Polygon(e['p']).buffer(0).intersection(P_).area < 0.5 * Polygon(e['p']).buffer(0).area]
            print('完成後の高さ:', nm); break
D['buildings'] += extra
# 道路の上にかかる建物(駅舎・通路など): 足元 200m² 以上で、その 4割以上が車道の上(橋を除く)。地面から立てると道路をふさぐので、
#   下の端 y0 = 6m(車がくぐれる高さ。点群は真上からしか測れず、下の面は見えないので決めた値)から上だけにする。当たり判定もなし
from shapely.geometry import LineString as _LS
_rw = lambda r: 4.5 if r['lanes'] == 1 and not r['oneway'] else r['lanes'] * 3.25
RP = [_LS(r['pts']).buffer(_rw(r) / 2) for r in D['roads'] if len(r['pts']) > 1 and not r.get('bridge')]
rtr = STRtree(RP); n_over = 0
for b in D['buildings']:
    b.pop('y0', None)
    P_ = Polygon(b['p']).buffer(0)
    if P_.area < 200: continue
    near = [RP[k] for k in rtr.query(P_)]
    if near and P_.intersection(unary_union(near)).area > 0.4 * P_.area and (b.get('h') or 0) > 8:
        b['y0'] = 6.0; n_over += 1
print('道路の上にかかる建物(下を 6m あけた)', n_over)
print('段に分けた上の段', len(extra))
new = np.array(new)
print(f'建物 {len(D["buildings"])} 棟のうち、点群で高さを入れた {len(new)} 棟、今の高さのまま {kept} 棟')
print('実測の高さ 分位(5/25/50/75/95%)', np.percentile(new, [5, 25, 50, 75, 95]).round(1).tolist(), '最大', new.max())
o = np.array([v for v in old if v]); nn = np.array([n_ for v, n_ in zip(old, new) if v])
if len(o): print(f'もとから高さがあった {len(o)} 棟: 差(実測 − もと) 中央値 {np.median(nn - o):.1f}m, |差| 90% {np.percentile(np.abs(nn - o), 90):.1f}m')
if not DRY: json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
