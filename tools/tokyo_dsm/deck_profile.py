# 手順3(首都高): OSM の中心線の上で DSM を読み、路面の高さと幅を出す(まだ「見えない所をつなぐ」前の生の値)
# 使い方: python3 -I deck_profile.py <tokyo-elevated.osm.gz> <格子のフォルダ> <出力.json>
# 対象: トンネル・KK線以外の首都高(motorway / motorway_link)すべて(連絡路の地面の部分も)
# 出力: ways = [{id, name, kind(bridge/cutting/other), layer, link, lanes, ends(両はしの OSM の点), pts: [[x, z, h, wl, wr], ...]}]
#   x, z = ゲームの座標(2m おき), h = 中心の、まわりの道路(横 20〜35m の地面)からの高さ(DSM の上面, m, 掘割はマイナス), wl / wr = 中心から左 / 右の路面のふちまで(m)
import gzip, json, math, os, sys
import xml.etree.ElementTree as ET
import numpy as np
from shapely.geometry import LineString, Polygon
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import DSM, KX, KZ, LON0, LAT0, ROOT

osm_path, grid_dir, out_path = sys.argv[1:4]
STEP, HALF, DO = 2.0, 15.0, 0.5
A = Polygon(json.load(open(os.path.join(ROOT, 'map', 'nihonbashi-city.json')))['area']).buffer(30)

R = ET.parse(gzip.open(osm_path) if osm_path.endswith('.gz') else osm_path).getroot()
NODE = {n.get('id'): (float(n.get('lon')), float(n.get('lat'))) for n in R.iter('node')}
ways = []
for w in R.iter('way'):
    t = {x.get('k'): x.get('v') for x in w.iter('tag')}
    if t.get('highway') not in ('motorway', 'motorway_link'): continue
    if t.get('tunnel') or t.get('covered') or t.get('name') == '東京高速道路KK線': continue
    lay = t.get('layer', '0')
    refs = [n.get('ref') for n in w.iter('nd') if n.get('ref') in NODE]
    ll = [NODE[r] for r in refs]
    if len(ll) < 2: continue
    L = LineString([((lo - LON0) * KX, -(la - LAT0) * KZ) for lo, la in ll])
    if not L.intersects(A): continue
    kind = 'bridge' if t.get('bridge') else 'cutting' if t.get('cutting') else 'other'
    lanes = int(t['lanes']) if t.get('lanes', '').isdigit() else (1 if t['highway'] == 'motorway_link' else 2)
    ways.append(dict(id=w.get('id'), name=t.get('name', ''), ref=t.get('ref', ''), kind=kind, layer=int(float(lay)),
                     link=t['highway'] == 'motorway_link', lanes=lanes, ends=[refs[0], refs[-1]], line=L))

d = DSM(grid_dir)
offs = np.arange(-HALF, HALF + 1e-6, DO)
c0 = len(offs) // 2
for W in ways:
    L = W.pop('line')
    n = max(2, int(L.length / STEP) + 1)
    s = np.linspace(0, L.length, n)
    P = np.array([L.interpolate(v).coords[0] for v in s])
    tg = np.gradient(P, axis=0); tg /= np.linalg.norm(tg, axis=1, keepdims=True) + 1e-9
    nv = np.stack([-tg[:, 1], tg[:, 0]], 1)          # 進む向きの左(z が下向きの画面で)
    Q = P[:, None, :] + offs[None, :, None] * nv[:, None, :]
    S = d.sample(Q[..., 0].ravel(), Q[..., 1].ravel())
    top = (S['top'] + S['ground']).reshape(Q.shape[:2])          # 標高
    # まわりの道路の地面: 中心から横に 20〜35m の地面の標高の中央値(掘割の底や川を「地面」にしない)
    so = np.concatenate([np.arange(-35, -19.9, 1.0), np.arange(20, 35.1, 1.0)])
    G = P[:, None, :] + so[None, :, None] * nv[:, None, :]
    street = np.nanmedian(d.sample(G[..., 0].ravel(), G[..., 1].ravel())['ground'].reshape(G.shape[:2]), 1)
    street = np.where(np.isnan(street), np.nanmedian(street) if np.any(~np.isnan(street)) else 0, street)
    top = top - street[:, None]                                   # まわりの道路からの高さ
    pts = []
    for i in range(n):
        row = top[i]
        mid = row[c0 - 2:c0 + 3]
        if np.all(np.isnan(mid)): pts.append([round(P[i, 0], 2), round(P[i, 1], 2), None, None, None]); continue
        hc = float(np.nanmedian(mid))
        def edge(dirn):
            k = c0
            while 0 <= k + dirn < len(offs):
                v = row[k + dirn]
                if np.isnan(v) or v < hc - 2.5 or v > hc + 2.5: break   # 路面から落ちる / 建物・上の高架にぶつかる(壁高欄 ~1.2m は越える)
                k += dirn
            return abs(offs[k])
        pts.append([round(P[i, 0], 2), round(P[i, 1], 2), round(hc, 2), round(edge(-1), 1), round(edge(1), 1)])
    W['pts'] = pts
json.dump(dict(source='東京都 区部点群データ(DSM, 2023) / OpenStreetMap contributors', ways=ways), open(out_path, 'w'), ensure_ascii=False)
print('首都高の線', len(ways), '本, 点', sum(len(W['pts']) for W in ways))
