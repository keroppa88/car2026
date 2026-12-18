# TOKYO(nihonbashi): 歩道の幅を道路の左右ごとに決める(車道のふちから建物の壁まで)。歩道と車道の色を分ける
# 使い方: python3 -I sidewalks.py
#  - 歩道を付ける道路: trunk / primary / secondary / tertiary(と各 _link)。それより細い道(住宅街の道・路地・敷地内の道)は付けない
#    (東京の細い道には縁石のある歩道がほとんどない。白い路側帯の線だけ)
#  - 幅: 5m おきに、車道のふちから外へ 0.5m ずつ進み、建物かほかの道路の車道に当たるまでの距離。交差点のまわりは測らない。
#    片側ごとの中央値を、道路の種類ごとの上限(trunk・primary 6m、secondary 4.5m、tertiary 3.5m。東京の歩道の幅に近く)で切る。1.5m 未満は歩道なし
#  - map/nihonbashi-city.json: roads[].sw = [左, 右](進む向きの左 = osm-city.js の offset の + 側)、sidewalkColor・curbColor
# 地図データ © OpenStreetMap contributors (ODbL)
import json, os, sys
import numpy as np
from shapely.geometry import LineString, Polygon, Point
from shapely.ops import unary_union
from shapely import contains_xy
from shapely.strtree import STRtree
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json')
D = json.load(open(CITY))
LANE = 3.25
rw = lambda r: 4.5 if r['lanes'] == 1 and not r['oneway'] else r['lanes'] * LANE
CAP = {'trunk': 6.0, 'primary': 6.0, 'secondary': 4.5, 'tertiary': 3.5}
def cap_of(kind): return CAP.get(kind.replace('_link', ''), 0.0)

B = [Polygon(b['p']).buffer(0) for b in D['buildings'] if not b.get('y0') and len(b['p']) >= 3]
B += [Polygon(r).buffer(0) for L in json.load(open(os.path.join(ROOT, 'map', 'nihonbashi-landmarks.json')))['landmarks'] for r in L['fp'] if len(r) >= 3]
BU = unary_union([b for b in B if b.is_valid and not b.is_empty])
RS = [LineString(r['pts']).buffer(rw(r) / 2, cap_style=2) if len(r['pts']) > 1 else None for r in D['roads']]
rtree = STRtree([g for g in RS if g is not None]); ridx = [i for i, g in enumerate(RS) if g is not None]
print('建物', len(B), '道路', len(D['roads']))

stat = {}
for i, r in enumerate(D['roads']):
    r.pop('sw', None)
    cap = cap_of(r['kind'])
    if cap <= 0 or r.get('bridge') or len(r['pts']) < 2: continue
    p = np.array(r['pts'], float); half = rw(r) / 2
    L_ = LineString(p); n = max(2, int(L_.length / 5))
    junc = [p[j] for j in r.get('junctions', [])]
    others = [RS[ridx[k]] for k in rtree.query(L_.buffer(cap + half + 2)) if ridx[k] != i]
    OU = unary_union(others) if others else None
    res = {1: [], -1: []}
    for s in np.linspace(2, L_.length - 2, n):
        if L_.length < 6: break
        q = np.array(L_.interpolate(s).coords[0]); a = np.array(L_.interpolate(max(0, s - 1)).coords[0]); b = np.array(L_.interpolate(min(L_.length, s + 1)).coords[0])
        t = b - a; t /= np.linalg.norm(t) + 1e-9; nv = np.array([t[1], -t[0]])   # offset の + 側(進む向きの左)
        if any(np.hypot(*(q - jp)) < half + cap + 4 for jp in junc): continue
        for sd in (1, -1):
            dd = np.arange(0.25, cap + 0.01, 0.5)
            pts = q[None, :] + nv[None, :] * (sd * (half + dd))[:, None]
            hit = contains_xy(BU, pts[:, 0], pts[:, 1])
            if OU is not None: hit |= contains_xy(OU, pts[:, 0], pts[:, 1])
            k = int(np.argmax(hit)) if hit.any() else len(dd)
            res[sd].append(dd[k - 1] + 0.25 if k > 0 else 0.0)
    sw = []
    for sd in (1, -1):
        v = np.median(res[sd]) if res[sd] else cap
        v = float(min(v, cap)); sw.append(round(v, 1) if v >= 1.5 else 0.0)
    r['sw'] = sw
    stat.setdefault(r['kind'], []).extend(sw)
D['sidewalksByRoad'] = True   # osm-city.js: sw のない道路は歩道なし
D['sidewalkColor'] = '#b4b0a6'   # 歩道(明るい灰色のタイル)。車道 0x3d3f42・地面 0x8d8c88 と見分けられるように
D['curbColor'] = '#dcdcd7'       # 縁石
json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
for k, v in sorted(stat.items()):
    v = np.array(v); print(f'{k}: 片側 {len(v)}, 歩道なし {np.mean(v == 0) * 100:.0f}%, 幅(歩道あり) 中央値 {np.median(v[v > 0]) if (v > 0).any() else 0:.1f}m')
