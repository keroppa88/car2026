# 線路の高架: OSM の線路の中心線の上で DSM を読み、線路の面の高さを出す(生の値と、ならした値)
# 使い方: python3 -I rail_profile.py <tokyo-elevated.osm.gz> <格子のフォルダ> <出力.json>
#  - 高さ: 中心から左右 ±1.25m の「低い方」(地面から 1.5m 以上の点のうちいちばん低い点)の中央値。架線・電車の屋根を拾わないように
#    基準はまわりの道路(横 20〜35m の地面の中央値)。首都高と同じ
#  - 見えない所: 東京駅・有楽町駅のホームの屋根の下 / 上を通る線路・首都高の下(中心線どうしが 4m 以内) / 点がない所
#  - ならし: 見えた所のうち前後 ±20m の中央値から 1m 離れた点を外し、外した所は前後をつなぎ、前後 ±8m で平均
# 出力: rails = [{id, name, kind(brick/conc), layer, ends, pts: [[x, z, h(ならした値), raw(生の値), seen]]}](2m おき)
import gzip, json, os, sys
import xml.etree.ElementTree as ET
import numpy as np
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Polygon, Point
from shapely.prepared import prep
from shapely.ops import unary_union
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import DSM, KX, KZ, LON0, LAT0, ROOT

osm_path, grid_dir, out_path = sys.argv[1:4]
STEP = 2.0
D = json.load(open(os.path.join(ROOT, 'map', 'nihonbashi-city.json')))
A = Polygon(D['area']).buffer(30)
ROOFS = prep(unary_union([Polygon(r['o']).buffer(1.5) for r in D.get('stationRoofs', [])]))

R = ET.parse(gzip.open(osm_path) if osm_path.endswith('.gz') else osm_path).getroot()
NODE = {n.get('id'): (float(n.get('lon')), float(n.get('lat'))) for n in R.iter('node')}
gx = lambda ll: LineString([((lo - LON0) * KX, -(la - LAT0) * KZ) for lo, la in ll])
rails, over = [], []   # over: 線路の上を通りうる線(線路・首都高)と layer
for w in R.iter('way'):
    t = {x.get('k'): x.get('v') for x in w.iter('tag')}
    rw, hw = t.get('railway'), t.get('highway')
    refs = [n.get('ref') for n in w.iter('nd') if n.get('ref') in NODE]
    if len(refs) < 2 or t.get('tunnel'): continue
    try: lay = int(float(t.get('layer', '0')))
    except ValueError: lay = 0
    L = gx([NODE[r] for r in refs])
    if not L.intersects(A): continue
    if hw in ('motorway', 'motorway_link') and t.get('bridge'): over.append((L, lay + 10))   # 首都高の高架は線路より上として扱う(交わる所だけ効く)
    if rw not in ('rail', 'light_rail', 'narrow_gauge') or lay < 0: continue
    kind = 'brick' if t.get('embankment') == 'yes' else 'conc'
    rails.append(dict(id=w.get('id'), name=t.get('name', ''), kind=kind, layer=lay, ends=[refs[0], refs[-1]], line=L))
    over.append((L, lay))

d = DSM(grid_dir)
OV = [(np.array(L.coords), lay) for L, lay in over]
ovp = np.concatenate([np.array([L.interpolate(s).coords[0] for s in np.arange(0, L.length + 1e-6, 1.0)]) for L, _ in over])
ovl = np.concatenate([np.full(int(np.floor(L.length / 1.0)) + 1, lay) for L, lay in over])
ovid = np.concatenate([np.full(int(np.floor(L.length / 1.0)) + 1, i) for i, (L, _) in enumerate(over)])
tree = cKDTree(ovp)
me = {id(r['line']): i for i, (L, _) in enumerate(over) for r in rails if r['line'] is L}

def runmed(v, k):
    o = np.full(len(v), np.nan)
    for i in range(len(v)):
        s = v[max(0, i - k):i + k + 1]; s = s[~np.isnan(s)]
        if len(s): o[i] = np.median(s)
    return o

out = []
for r in rails:
    L = r.pop('line'); my = me[id(L)]
    n = max(2, int(L.length / STEP) + 1)
    P = np.array([L.interpolate(v).coords[0] for v in np.linspace(0, L.length, n)])
    tg = np.gradient(P, axis=0); tg /= np.linalg.norm(tg, axis=1, keepdims=True) + 1e-9
    nv = np.stack([-tg[:, 1], tg[:, 0]], 1)
    offs = np.arange(-1.25, 1.26, 0.5)
    Q = P[:, None, :] + offs[None, :, None] * nv[:, None, :]
    S = d.sample(Q[..., 0].ravel(), Q[..., 1].ravel())
    low = (S['low'] + S['ground']).reshape(Q.shape[:2])
    so = np.concatenate([np.arange(-35, -19.9, 1.0), np.arange(20, 35.1, 1.0)])
    G = P[:, None, :] + so[None, :, None] * nv[:, None, :]
    with np.errstate(all='ignore'):
        street = np.nanmedian(d.sample(G[..., 0].ravel(), G[..., 1].ravel())['ground'].reshape(G.shape[:2]), 1)
        street = np.where(np.isnan(street), np.nanmedian(street) if np.any(~np.isnan(street)) else 0, street)
        raw = np.nanmedian(low, 1) - street
    h = raw.copy()
    # 見えない所
    for j in range(n):
        if ROOFS.contains(Point(*P[j])): h[j] = np.nan; continue
        for q in tree.query_ball_point(P[j], 4.0):
            if ovid[q] != my and ovl[q] > r['layer']: h[j] = np.nan; break
    with np.errstate(all='ignore'):
        m = runmed(h, 10)
        h[np.abs(h - m) > 1.0] = np.nan
    seen = ~np.isnan(h)
    s = np.arange(n, dtype=float)
    if seen.any():
        h = np.interp(s, s[seen], h[seen])
        h = np.array([h[max(0, i - 4):i + 5].mean() for i in range(n)])
    r['pts'] = [[round(float(x), 2), round(float(z), 2), None if np.isnan(hh) else round(float(hh), 2), None if np.isnan(rv) else round(float(rv), 2), int(sv)]
                for (x, z), hh, rv, sv in zip(P, h, raw, seen)]
    out.append(r)
json.dump(dict(source='東京都 区部点群データ(DSM, 2023) / OpenStreetMap contributors', rails=out), open(out_path, 'w'), ensure_ascii=False)
allp = [p for r in out for p in r['pts']]
print(f'線路 {len(out)} 本, 点 {len(allp)}, 見えた所 {sum(p[4] for p in allp) / len(allp) * 100:.0f}%, 高さのない線 {sum(all(p[2] is None for p in r["pts"]) for r in out)} 本')
