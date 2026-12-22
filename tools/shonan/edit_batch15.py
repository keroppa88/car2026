"""湘南: 座標の指示(2026-12-22、57 か所)。白線の切れ・余分な白線・踏切・途切れた道路・短い橋。
赤=短い橋をふつうの道路に / 黒=道路をつなぐ / 白=踏切 / 水色=白線を消す / 黄緑=白線をつなぐ。同じ状態のほかの所も直す。
python3 tools/shonan/edit_batch15.py → build_surfaces.py
・外側線は build_surfaces.py が車道全体の輪郭に沿って引く(city の outlineEdges)。道路ごとに引いて交差点で切ることはしない
・踏切: enoden.pts の 4 つ目が 1 の点は道路の高さで、砂利を敷かない(railPads の所は車道と同じアスファルト)
注意: 地表は ab39b2d 時点の js/osm-city.js で生成する(edit_batch14.py と同じ)。
"""
import json, math, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from edit_batch2 import FILE
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
HERE = Path(__file__).parent
MARKS = json.loads((HERE / 'review/lines_20261222.json').read_text())   # [番号, 色, 点]
d = json.loads(FILE.read_text()); R = d['roads']
W = lambda r: 4.5 if r.get('lanes') == 1 and not r.get('oneway') else r.get('lanes', 2) * 3.25
SW = d.get('sidewalk', 4.5)
def find(pt, end=True):
    return next(r for r in R if any(math.dist(q, pt) < 0.02 for q in ((r['pts'][0], r['pts'][-1]) if end else r['pts'])))

# ---- 赤: 下に水のない短い橋 → 前後と同じ道路 ----
#  3093・4849 付近の上下線の橋は、前の指示(edit_gap3093.py など)で決めた形なのでそのまま
for a, b in (([9803.62, 808.23], [9810.7, 809.9]), ([9478.2, 776.99], [9489.65, 776.02]), ([6890.0, 256.1], [6909.57, 265.68]),
             ([6967.64, 193.36], [6979.63, 203.16]), ([-8490.4, -674.9], [-8478.54, -688.93])):
    r = next(r for r in R if math.dist(r['pts'][0], a) < 0.02 and math.dist(r['pts'][-1], b) < 0.02)
    if r['bridge']: r['bridge'] = False; print('橋→道路', r['name'], a)

#  1番の赤の中: 歩道の外側の舗装も橋の所で切れているので、前後をまっすぐつなぐ
from shapely.geometry import box
near = [Polygon(q['o'], q.get('h') or []).buffer(0).intersection(box(9794, 790, 9820, 808)) for q in d['parking']]
near = unary_union([g for g in near if not g.is_empty]); gap = near.convex_hull.difference(near)
gap = gap.intersection(Polygon(next(p for n, c, p in MARKS if n == 1)).buffer(1)).buffer(-0.02).buffer(0.05, join_style=2)
for g in getattr(gap, 'geoms', [gap]):
    if g.area > 2: d['parking'].append({'o': [[round(v, 2) for v in q] for q in g.exterior.coords[:-1]], 'h': []}); print('路肩の舗装', round(g.area), 'm²', [round(v) for v in g.bounds])
# ---- 黒: 途切れた道路をつなぐ ----
def join(end, target_name=None):
    """端 end をまっすぐのばして、相手の道路の線に T 字でつなぐ"""
    r = find(end); last = math.dist(r['pts'][-1], end) < 0.02
    e, prev = (r['pts'][-1], r['pts'][-2]) if last else (r['pts'][0], r['pts'][1])
    l = math.dist(e, prev); ux, uz = (e[0] - prev[0]) / l, (e[1] - prev[1]) / l
    ray = LineString([e, [e[0] + ux * 14, e[1] + uz * 14]]); best = None
    for o in R:
        if o is r or (target_name and o['name'] != target_name): continue
        x = LineString(o['pts']).intersection(ray)
        for q in getattr(x, 'geoms', [x]):
            if q.is_empty or q.geom_type != 'Point': continue
            g = math.dist(q.coords[0], e)
            if best is None or g < best[0]: best = (g, o, q)
    g, o, q = best; L = LineString(o['pts']); s = L.project(q); p = [round(q.x, 2), round(q.y, 2)]
    k = min(range(len(o['pts'])), key=lambda i: math.dist(o['pts'][i], p))
    if math.dist(o['pts'][k], p) < 1.5: p = list(o['pts'][k])
    else:
        c = 0.0
        for k in range(1, len(o['pts'])):
            c += math.dist(o['pts'][k - 1], o['pts'][k])
            if c > s: break
        o['pts'].insert(k, p); o['junctions'] = [j + 1 if j >= k else j for j in o['junctions']]
    if k not in o['junctions']: o['junctions'] = sorted(o['junctions'] + [k])
    if last: r['pts'].append(p); r['junctions'] = sorted(set(r['junctions'] + [len(r['pts']) - 1]))
    else: r['pts'].insert(0, p); r['junctions'] = sorted({0, *[j + 1 for j in r['junctions']]})
    print('つなぐ', end, '→', o['name'] or o['kind'], p, round(g, 1), 'm')
if not d.get('outlineEdges'):
    join([7421.77, 270.39]); join([1684.69, -1278.76]); join([6967.64, 193.36])
    # 国道134号 -7780: 整理のとき(d1b746f)に消えた短い区間
    R.append({'pts': [[-7782.83, -434.81], [-7777.97, -430.33], [-7775.95, -428.3]], 'lanes': 2, 'oneway': False, 'kind': 'trunk', 'name': '国道134号', 'bridge': False, 'junctions': []})

# ---- 白: 踏切 ----
P = [q[:3] for q in d['enoden']['pts']]
rail = LineString([q[:2] for q in P])
S = [0.0]
for a, b in zip(P, P[1:]): S.append(S[-1] + math.dist(a[:2], b[:2]))
HALF = 2.0
def at(s):
    p = rail.interpolate(s); return p.x, p.y
def tangent(L, s):
    a, b = L.interpolate(max(0, s - 1.5)), L.interpolate(min(L.length, s + 1.5)); l = math.hypot(b.x - a.x, b.y - a.y); return (b.x - a.x) / l, (b.y - a.y) / l
carr = [LineString(r['pts']).buffer(W(r) / 2, cap_style=2, join_style=2) for r in R]
allcarr = unary_union(carr)
spans, crossings = [], []
builds = [Polygon(b['p']).buffer(0) for b in d['buildings']]
for i, r in enumerate(R):
    L = LineString(r['pts'])
    if not L.intersects(rail): continue
    outer = L.buffer(W(r) / 2 + SW + 0.1, cap_style=2, join_style=2)
    x = L.intersection(rail)
    for q in getattr(x, 'geoms', [x]):
        s0 = rail.project(q); hit = []
        # 路盤の幅(4m)のどこかが道路(歩道まで)にかかる、線路の区間
        s = s0
        def on(s):
            (x, z), (tx, tz) = at(s), tangent(rail, s)
            return outer.intersects(LineString([(x + tz * HALF, z - tx * HALF), (x - tz * HALF, z + tx * HALF)]))
        a = b = s0
        while a > 0 and on(a - 0.25): a -= 0.25
        while b < rail.length and on(b + 0.25): b += 0.25
        spans.append([round(a, 2), round(b, 2)])
        crossings.append((i, L, L.project(q), q, b - a))
spans.sort(); merged = []
for a, b in spans:
    if merged and a < merged[-1][1] + 5: merged[-1][1] = max(b, merged[-1][1])   # すぐ隣の踏切とのあいだに短い砂利の山を作らない
    else: merged.append([a, b])
stations = sorted({round(v, 3) for v in S} | {v for ab in merged for v in ab} | {v + k for ab in merged for v, k in ((ab[0], -3), (ab[1], 3)) if 0 < v + k < S[-1]})
def height(s):
    g = min(max(a - s, s - b, 0) for a, b in merged); return round(min(0.3, g * 0.1), 2)
out = []
for s in stations:
    if out and s - last_s < 0.02: continue
    last_s = s; x, z = at(s); f = any(a - 0.01 <= s <= b + 0.01 for a, b in merged)
    out.append([round(x, 2), round(z, 2), 0 if f else height(s)] + ([1] if f else []))
d['enoden']['pts'] = out
pads = []
for a, b in merged:
    c = [at(s) for s in stations if a - 0.01 <= s <= b + 0.01]
    g = LineString(c).buffer(HALF + 0.1, cap_style=2, join_style=2)
    pads.append([[round(v, 2) for v in q] for q in g.exterior.coords[:-1]])
d['railPads'] = pads
# 警報機と遮断機: 来る車の左。線路から 1.2m 以上あけ、ほかの道路の車道と建物を避ける
#  車 1 台分の細い道(service)は置かない
stops, cr = [], []
for i, L, s, q, ln in crossings:
    r = R[i]; hx, hz = tangent(L, s); hw = W(r) / 2
    if r['lanes'] < 2: continue
    others = unary_union([c for j, c in enumerate(carr) if j != i and c.distance(q) < 40])
    def gate(sg, dist, side):
        x, z = hx * sg, hz * sg; return Point(q.x - x * dist + z * (hw + side), q.y - z * dist - x * (hw + side))
    ok = lambda g: rail.distance(g) >= HALF + 1.1 and not allcarr.buffer(0.3).contains(g) and all(b.distance(g) > 0.6 for b in builds if b.distance(q) < 30)
    ds = [next(([k / 4, sd] for k in range(12, 29) for sd in (0.8, 0.55, 1.2, 1.8) if ok(gate(sg, k / 4, sd))), None) for sg in (1, -1)]   # [線路から道路に沿った距離, 車道の端からの距離]。7m より離れるなら置かない
    sin = abs(hx * tangent(rail, rail.project(q))[1] - hz * tangent(rail, rail.project(q))[0])
    print('踏切', [round(q.x, 1), round(q.y, 1)], r['name'] or r['kind'], '角度', round(math.degrees(math.asin(min(1, sin)))), '遮断機までの距離', ds)
    if sin < 0.5: continue      # 線路とほとんど並ぶ道は道路の高さをそろえるだけ
    cr.append({'c': [round(q.x, 2), round(q.y, 2)], 'h': [round(hx, 4), round(hz, 4)], 'hw': hw, 'd': ds})
    # 停止線: 左の車線の幅、遮断機の 1m 手前。ほかの道路の車道(交差点の中)には引かない
    for sg, dd in zip((1, -1), ds):
        if dd is None and sin < 0.9: continue   # 斜めで遮断機も置けない側
        dd = dd[0] if dd else next((k / 4 for k in range(12, 29) if rail.distance(Point(q.x - hx * sg * k / 4, q.y - hz * sg * k / 4)) >= HALF + 1.1), 5)
        x, z = hx * sg, hz * sg
        for extra in (1.0, 0.4):
            m = Point(q.x - x * (dd + extra) + z * hw / 2, q.y - z * (dd + extra) - x * hw / 2)
            bar = LineString([(m.x - z * hw / 2, m.y + x * hw / 2), (m.x + z * (hw / 2 - 0.35), m.y - x * (hw / 2 - 0.35))])
            if bar.distance(others) > 0.4 and carr[i].buffer(0.05).contains(bar): stops.append([[round(v, 2) for v in c] for c in bar.coords]); break
        else: print('   停止線なし(交差点が近い)', sg)
d['railCrossings'] = cr; d['railStops'] = stops

# ---- 白線の手直し ----
d['outlineEdges'] = 1
d['lineFix'] = {'del': [p for n, c, p in MARKS if c == '水色' and n in (3, 4, 5, 10, 38)] + [[[8990.5, 678.75], [8990.42, 679.6]]]}   # 34・37・39・40・47 は輪郭に沿わせると消える。16・17 は歩道のすき間に立っていた柵。15・26 は js の centerDashes がのばす
print('踏切', len(merged), '遮断機', len(cr), '停止線', len(stops))
FILE.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
