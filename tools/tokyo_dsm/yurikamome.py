# TOKYO(nihonbashi): ゆりかもめの高架を点群(DSM)の形に合わせる。make_rails.py の後に走らせる
#  - rails のうち OSM のゆりかもめ(light_rail)に沿う線を選ぶ
#  - 線の点ごとに横 ±15m の点群の「いちばん高い面」を読み、地面から 8m 以上の面がつながる帯(高架の板)を探す
#    帯の中心・幅・高さを前後 ±10m でならし、線は帯の中心から ±2.0m(2本の軌道)に置き直す。高さは帯の高さ(実測)
#    駅の屋根を拾った所(坂 5% より急に上がる所)は外して前後からつなぐ
#  - kind = 'agt'(案内軌条の新交通。砂利・レールではなくコンクリートの走る面)
#  - そのまわりのすき間の板(railFill)は外す(2本の板が重なって 1つの高架になるので)
# 使い方: python3 -I yurikamome.py <格子のフォルダ(dsm_full)>
# 地図データ © OpenStreetMap contributors (ODbL) / 東京都 区部点群データ(CC BY 4.0)
import gzip, json, os, sys
import xml.etree.ElementTree as ET
import numpy as np
from scipy.ndimage import median_filter
from shapely.geometry import LineString, Point
from shapely.ops import unary_union
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT, KX, KZ, LON0, LAT0, DSM

CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json')
D = json.load(open(CITY)); d = DSM(sys.argv[1])
R = ET.parse(gzip.open(os.path.join(ROOT, 'tools', 'tokyo_dsm', 'tokyo-elevated.osm.gz'))).getroot()
NODE = {n.get('id'): (float(n.get('lon')), float(n.get('lat'))) for n in R.iter('node')}
YW = []
for w in R.iter('way'):
    tg = {t.get('k'): t.get('v') for t in w.iter('tag')}
    if tg.get('railway') == 'light_rail' and 'ゆりかもめ' in tg.get('name', '') + tg.get('line', '') + tg.get('operator', ''):
        YW.append(LineString([((NODE[n.get('ref')][0] - LON0) * KX, -(NODE[n.get('ref')][1] - LAT0) * KZ) for n in w.iter('nd')]))
YU = unary_union(YW)
OFF = np.arange(-15, 15.01, 0.5); TRACK = 2.0
done = []
for r in D['rails']:
    P = np.array(r['pts'])
    if len(P) < 3 or np.mean([YU.distance(Point(*p)) for p in P]) > 3: continue
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); N = np.c_[-T[:, 1], T[:, 0]]
    Q = P[:, None, :] + N[:, None, :] * OFF[None, :, None]
    s = d.sample(Q[..., 0].ravel(), Q[..., 1].ravel()); top = s['top'].reshape(Q.shape[:2])
    c, w, h = np.full(len(P), np.nan), np.full(len(P), np.nan), np.full(len(P), np.nan)
    for k in range(len(P)):
        on = np.nan_to_num(top[k]) > 8
        if not on.any(): continue
        j0 = np.argmin(np.where(on, np.abs(OFF), np.inf)); a = b = j0   # 0 にいちばん近い所からつながる帯
        while a > 0 and on[a - 1] and abs(top[k, a - 1] - top[k, a]) < 1.5: a -= 1
        while b + 1 < len(OFF) and on[b + 1] and abs(top[k, b + 1] - top[k, b]) < 1.5: b += 1
        if (b - a + 1) * 0.5 < 5 or (b - a + 1) * 0.5 > 16: continue   # 高架の板らしい幅だけ
        c[k], w[k], h[k] = (OFF[a] + OFF[b]) / 2, (b - a + 1) * 0.5, float(np.median(top[k, a:b + 1]))
    ok = ~np.isnan(c)
    if ok.sum() < 3: continue
    S = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
    c = np.interp(S, S[ok], median_filter(c[ok], 11, mode='nearest')); h = np.interp(S, S[ok], median_filter(h[ok], 11, mode='nearest'))
    # 駅の屋根(汐留駅など)を拾った所: 坂は 5% までとして、低い点から急に上がる所は外して前後からつなぐ
    env = np.min(h[None, :] + 0.05 * np.abs(S[:, None] - S[None, :]), axis=1); good = h - env < 1.0
    h = np.interp(S, S[good], h[good])
    side = -np.sign(np.median(c[ok])) if abs(np.median(c[ok])) > 1 else 0.0   # 線は帯の中心のどちら側の軌道か
    sh = c + side * TRACK
    r['pts'] = [[round(float(x), 2), round(float(z), 2)] for x, z in P + N * sh[:, None]]
    r['hs'] = [round(float(v), 2) for v in h]; r['h'] = round(float(np.median(h)), 2); r['kind'] = 'agt'
    done.append((len(P), float(np.median(np.abs(sh))), float(np.median(w[ok])), float(h.min()), float(h.max()), ok.mean()))
YD = unary_union([LineString(r['pts']).buffer(8) for r in D['rails'] if r.get('kind') == 'agt'])
n0 = len(D.get('railFill', []))
D['railFill'] = [t for t in D.get('railFill', []) if not YD.contains(Point((t[0] + t[3] + t[6]) / 3, (t[2] + t[5] + t[8]) / 3))]
json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
for n, m, w_, a, b, f in done: print(f'  ゆりかもめ {n * 2}m: 動かした {m:.1f}m, 板の幅 {w_:.1f}m, 高さ {a:.1f}〜{b:.1f}m, 点群で見えた {f * 100:.0f}%')
print(f'ゆりかもめ {len(done)} 本を点群の高架の板に合わせた。すき間の板 {n0 - len(D["railFill"])} 枚を外した')
