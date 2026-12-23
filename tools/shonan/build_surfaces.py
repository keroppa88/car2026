"""現在の表示形状を、重ならない Three.js 地表へ固定する。

python tools/shonan/build_surfaces.py
必要: Python 3, numpy, shapely>=2.1, Node.js。元の GLB/OSM は不要。
道路・白線は表示用 JS の生成関数を共有し、最終の面を色ごとに切り分ける。
"""
from pathlib import Path
import colorsys
import hashlib
import gzip
import json
import math
import subprocess
import pickle
import tempfile
import os
import faulthandler
import numpy as np
import shapely as sg
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[2]
CITY = ROOT / 'map/shonan-city.json'
TERRAIN = ROOT / 'map/shonan-terrain.json'
KINDS = {'land': 0, 'road': 1, 'sand': 2, 'water': 3}
DROP = 2.0   # 砂浜・海・川は道路より 2m 下。境目はグレーの垂直な護岸(map/shonan-walls.json)
LOW = ('sand', 'water')
RAISE = 0.2   # 歩道は車道より 20cm 高い
RAISED = ('sidewalk', 'strips', 'curb')
CURB_COLOR = 0x76787a   # 縁石: 前より濃いグレー(アスファルトよりは薄い)
GRID = 0.0001  # 0.1mm。座標は最終メッシュでもタイル原点からの相対値で保持。

def cross(a, b):                    # まれに buffer の結果が乱れて失敗するので、その時だけ形を整えてやり直す
    try: return sg.intersection(a, b)
    except sg.errors.GEOSException: return sg.intersection(sg.make_valid(a), sg.make_valid(b), grid_size=0.001)
def clean(g):
    g = sg.set_precision(sg.make_valid(g), GRID)
    if isinstance(g, np.ndarray): return np.array([clean(q) for q in g], dtype=object) if any(q.geom_type == 'GeometryCollection' for q in g) else g
    if g.geom_type == 'GeometryCollection':   # 線・点のくずが混じったら面だけ残す
        g = sg.set_precision(sg.union_all([p for p in g.geoms if p.geom_type in ('Polygon', 'MultiPolygon')]), GRID)
    return g

def polys(g):
    if g.geom_type == 'Polygon':
        if g.area > 1e-9:
            yield g
    elif hasattr(g, 'geoms'):
        for p in g.geoms:
            yield from polys(p)

def geometry(layer):
    if 'rings' in layer:
        gs = [clean(Polygon(p['o'], p.get('h', []))) for p in layer['rings'] if len(p['o']) >= 3]
    else:
        arr = np.asarray(layer.get('positions', []), dtype=float).reshape(-1, 3, 3)[:, :, [0, 2]]
        gs = sg.polygons(arr)
        gs = clean(gs[sg.area(gs) > 1e-8])
    return clean(sg.union_all(gs))

def triangles(g):
    out = []
    for p in polys(g):
        for tri in sg.get_parts(sg.constrained_delaunay_triangles(p)):
            out.append(np.asarray(tri.exterior.coords)[:3])
    return np.asarray(out).reshape(-1, 3, 2)

def road_lines(city, layers):
    """外側線を、車道を全部つないだ輪郭の 25cm 内側に引く(T 字路の向かい側・角で切れない。交差点の中に飛び出さない)。
    橋の上と、行き止まりの端(道路を横切る向き)には引かない。lineFix = 指示で消す線。railStops = 踏切の停止線。
    railPads = 踏切の所: 歩道も線路の下も、車道と同じ高さのアスファルトにする"""
    by = {l['name']: l for l in layers}
    width = lambda r: 4.5 if r.get('lanes') == 1 and not r.get('oneway') else r.get('lanes', 2) * 3.25
    # 車道の形(js の車道と同じ幅)。曲がりの外側は細かい円弧にして、線に段が出ないようにする
    cnt, parts = {}, []
    for r in city['roads']:
        parts.append(sg.LineString(r['pts']).buffer(width(r) / 2, cap_style=2, join_style=1, quad_segs=6))
        for q in r['pts']: cnt.setdefault(tuple(q), []).append(width(r) / 2)
    for r in city['roads']:
        for q in (r['pts'][0], r['pts'][-1]):
            if len(cnt[tuple(q)]) == 2: parts.append(sg.Point(q).buffer(min(cnt[tuple(q)]), quad_segs=12))   # 2本の継ぎ目
    parts += [Polygon(q['o']).buffer(0) for q in city.get('roadPatches', [])]   # 道路の段を埋める面(指示の黒)
    carr = unary_union(parts)
    smooth = clean(carr.buffer(0.12, join_style=2).buffer(-0.24, join_style=2).buffer(0.12, join_style=2))   # 継ぎ目の数 cm の段・すき間をならす
    smooth = unary_union([Polygon(p.exterior, [h for h in p.interiors if Polygon(h).area > 6]) for p in polys(smooth)])   # 道路どうしの間の小さなすき間は囲まない
    smooth = smooth.simplify(0.015)
    band = smooth.buffer(-0.175, join_style=2, mitre_limit=2.6).difference(smooth.buffer(-0.325, join_style=2, mitre_limit=2.6))
    skip, ends = [], {}
    for r in city['roads']:
        L, half = sg.LineString(r['pts']), width(r) / 2
        if r.get('bridge'):
            skip.append(L.buffer(half + (r['pair']['gap'] / 2 + 0.6 if r.get('pair') else 0.1), cap_style=2))
        for q in r['pts']: ends[tuple(q)] = ends.get(tuple(q), 0) + 1
    lines = [sg.LineString(r['pts']) for r in city['roads']]
    tree = sg.STRtree(lines)
    for i, r in enumerate(city['roads']):
        half = width(r) / 2
        for e, n in ((r['pts'][0], r['pts'][1]), (r['pts'][-1], r['pts'][-2])):
            if ends[tuple(e)] > 1: continue
            p = sg.Point(e)
            if any(j != i and lines[j].distance(p) < width(city['roads'][j]) / 2 for j in tree.query(p.buffer(12))): continue
            js = [lines[i].project(sg.Point(r['pts'][j])) for j in r['junctions'] if ends[tuple(r['pts'][j])] > 1]; at_e = lines[i].project(p)
            if any(abs(v - at_e) < half + 2 for v in js): continue   # 端のすぐ手前で曲がる L 字の角: 端の辺も外側線になる
            l = math.dist(e, n); ux, uz = (e[0] - n[0]) / l, (e[1] - n[1]) / l; w = half - 0.34
            skip.append(Polygon([(e[0] + ux * a - uz * b, e[1] + uz * a + ux * b) for a, b in ((-0.5, -w), (0.3, -w), (0.3, w), (-0.5, w))]))
    # noLines(白線のない細い道): その道の上には外側線を引かない。ほかの道の車道の上(交差点の向こう側の線)は残す
    quiet = [sg.LineString(r['pts']).buffer(width(r) / 2 + 0.6, cap_style=2) for r in city['roads'] if r.get('noLines')]
    if quiet:
        loud = unary_union([sg.LineString(r['pts']).buffer(width(r) / 2 - 0.05, cap_style=2) for r in city['roads'] if not r.get('noLines')])
        skip.append(unary_union(quiet).difference(loud))
        # 白線のある道の行き止まりの端に noLines の道をつないだ所: その端の線(幅の段の線)を消す
        lined_ends = {}
        for r in city['roads']:
            if not r.get('noLines'):
                for q in (r['pts'][0], r['pts'][-1]): lined_ends[tuple(q)] = max(lined_ends.get(tuple(q), 0), width(r) / 2)
        for r in city['roads']:
            if r.get('noLines'):
                for q in (r['pts'][0], r['pts'][-1]):
                    if tuple(q) in lined_ends: skip.append(sg.Point(q).buffer(lined_ends[tuple(q)] + 1.0))
    band = clean(band.difference(unary_union(skip)))
    fix = city.get('lineFix', {})
    keep = [q for q in polys(band) if q.area > 0.15 * 1.0]   # 1m 未満の切れ端は引かない
    # 上下線がすき間なく並ぶ所の境目の線(輪郭の内側になるので別に引く): 一方通行の道の端の線のうち、ほかの車道に入らず、上の線の近くでもない所
    near = unary_union(keep).buffer(0.6); mids = []
    halves = [width(r) / 2 for r in city['roads']]
    for i, r in enumerate(city['roads']):
        if not r.get('oneway') or r.get('bridge'): continue
        others = unary_union([lines[j].buffer(halves[j] - 0.1, cap_style=2) for j in tree.query(lines[i].buffer(halves[i] + 1)) if j != i])
        for sd in (1, -1):
            e = lines[i].offset_curve(sd * (halves[i] - 0.25)).difference(others).difference(near)
            for q in getattr(e, 'geoms', [e]):
                if q.length >= 8 and q.geom_type == 'LineString': mids.append(q); print('上下線の境目の線', round(q.length), 'm', [round(v) for v in q.centroid.coords[0]], flush=True)
    keep += [q.buffer(0.075, cap_style=2) for q in mids]
    white = clean(sg.union_all([by['white']['geometry'], *keep]))
    if fix.get('del'): white = clean(white.difference(unary_union([sg.LineString(p).buffer(0.8, cap_style=2) for p in fix['del']])))
    if fix.get('delArea'): white = clean(white.difference(unary_union([Polygon(p) for p in fix['delArea']])))
    extra = [sg.LineString(p).buffer(0.225, cap_style=2) for p in city.get('railStops', [])]
    by['white']['geometry'] = clean(sg.union_all([white, *extra]))
    print('外側線', round(sum(q.area for q in keep) / 0.15), 'm', flush=True)
    if city.get('railPads'):
        pads = clean(unary_union([Polygon(p).buffer(0) for p in city['railPads']]))
        layers.insert(layers.index(by['road']), {**{k: by['road'][k] for k in ('color', 'kind')}, 'name': 'railpad', 'y': by['road'].get('y', 0), 'geometry': pads})

def main():
    if os.environ.get('SHONAN_SURFACE_TRACE'):
        faulthandler.dump_traceback_later(45, repeat=True)
    layers = json.loads(subprocess.check_output(['node', 'tools/shonan/export_surfaces.mjs'], cwd=ROOT))
    city = json.loads(CITY.read_text())
    terrain = json.loads(TERRAIN.read_text())
    ground_areas = clean(unary_union([Polygon(q).buffer(0.5) for q in city.get('groundAreas', [])])) if city.get('groundAreas') else Polygon()
    tx, tz, c, w, h = [terrain[k] for k in ['x0', 'z0', 'c', 'w', 'h']]
    dem = np.asarray(terrain['d']).reshape(h, w) / 10
    active = np.maximum.reduce([dem[:-1, :-1], dem[1:, :-1], dem[:-1, 1:], dem[1:, 1:]]) >= 0.05
    # 元の表示で使われている島のセルだけ。海を陸へ広げない。
    cell_triangles = []
    runs = []
    for j, row in enumerate(active):
        starts = np.flatnonzero(np.diff(np.r_[False, row, False].astype(int)) == 1)
        ends = np.flatnonzero(np.diff(np.r_[False, row, False].astype(int)) == -1)
        runs.extend(box(tx + a*c, tz + j*c, tx + b*c, tz + (j+1)*c) for a, b in zip(starts, ends))
        for i in np.flatnonzero(row):
            x, z = tx + i*c, tz + j*c
            cell_triangles.extend([Polygon([(x,z), (x+c,z), (x,z+c)]), Polygon([(x+c,z+c), (x,z+c), (x+c,z)])])
    terrain_shape = clean(unary_union(runs))
    cells = np.asarray(cell_triangles, dtype=object)
    cell_tree = sg.STRtree(cells)

    def height(points):
        fx = np.clip((points[..., 0] - tx) / c, 0, w-1-1e-7)
        fz = np.clip((points[..., 1] - tz) / c, 0, h-1-1e-7)
        i, j = np.floor(fx).astype(int), np.floor(fz).astype(int)
        u, v = fx-i, fz-j
        a, b, cc, d = dem[j,i], dem[j,i+1], dem[j+1,i], dem[j+1,i+1]
        return np.where(u+v <= 1, a+(b-a)*u+(cc-a)*v, d+(cc-d)*(1-u)+(b-d)*(1-v))

    regions = []
    cache_key = hashlib.sha256(json.dumps(layers).encode() + TERRAIN.read_bytes()).hexdigest()
    cache = Path(tempfile.gettempdir()) / ('car2026-surface-' + cache_key + '.pickle')
    if cache.exists():
        layers = pickle.loads(cache.read_bytes())
    else:
        for layer in layers:
            layer['geometry'] = terrain_shape if layer['name'] == 'terrain' else geometry(layer)
            print('source', layer['name'], round(layer['geometry'].area), flush=True)
        cache.write_bytes(pickle.dumps(layers))
    if city.get('outlineEdges'): road_lines(city, layers)
    expected = clean(sg.union_all([layer['geometry'] for layer in layers]))
    covered = Polygon()
    for layer in reversed(layers):
        g = clean(layer['geometry'].difference(covered))
        if not g.is_empty:
            regions.append({**layer, 'geometry': g})
        print('region', layer['name'], round(g.area), flush=True)
        covered = clean(covered.union(layer['geometry']))
    # 下地を含めた地表が覆い尽くされ、同じ場所に2面ないことを確認。
    area_sum = sum(r['geometry'].area for r in regions)
    # 優先順の差分で区分済み。穴の多い道路を再 union せず、元の被覆と面積で検証。
    union = covered
    assert abs(area_sum-union.area) < 1, ('overlap', area_sum-union.area)
    assert expected.symmetric_difference(union).area < 1, '地表に欠落あり'

    # 歩道の細いかけら(幅 1.2m 未満で、まわりのほとんどが車道か中央分離帯の緑地)は、まわりと同じものにする(車道の上の細い線・緑地の中の四角を消す)
    byname = {r['name']: r for r in regions}
    carr0 = clean(sg.union_all([r['geometry'] for r in regions if r['kind'] == 'road' and r['name'] not in RAISED]))
    med0 = byname['medians']['geometry'] if 'medians' in byname else Polygon()
    # 速さのため、車道・緑地を小さな板に分けて木で引く
    def tiles(g, c=50.0):
        if g.is_empty: return np.array([], dtype=object)
        x0, z0, x1, z1 = g.bounds
        bx = [box(x, z, x + c, z + c) for x in np.arange(x0, x1, c) for z in np.arange(z0, z1, c)]
        parts = sg.intersection(g, np.array(bx, dtype=object))
        return np.array([q for q in parts if not q.is_empty], dtype=object)
    carrT, medT = tiles(carr0), tiles(med0)
    carrTree, medTree = sg.STRtree(carrT), (sg.STRtree(medT) if len(medT) else None)
    def local(T, tree, q):
        if tree is None: return Polygon()
        idx = tree.query(q.buffer(0.2))
        return clean(sg.union_all(T[idx])) if len(idx) else Polygon()
    # 歩道の中に残った、幅 40cm 未満の砂浜・水のすき間は歩道にする(そのままだと護岸と柵が立って、歩道の上の白い線に見える)
    swT = tiles(byname['sidewalk']['geometry']); swTree = sg.STRtree(swT)
    lowT = tiles(clean(sg.union_all([r['geometry'] for r in regions if r['kind'] in LOW]))); lowTree = sg.STRtree(lowT)
    for r in regions:
        if r['kind'] not in LOW: continue
        g = r['geometry']; thin = clean(g.difference(g.buffer(-0.2, join_style=2).buffer(0.21, join_style=2)))
        qs, qg = [], []             # 歩道の中 / それ以外の陸(中央分離帯の地面など)の中
        for q in polys(thin):
            sl = local(swT, swTree, q)
            if not sl.is_empty and sg.length(cross(q.exterior, sl.buffer(0.02))) > 0.8 * q.exterior.length: qs.append(q)
            elif q.area > 1e-4 and sg.length(cross(q.exterior, local(lowT, lowTree, q).difference(q.buffer(0.005)).buffer(0.02))) < 0.1 * q.exterior.length: qg.append(q)
        if qg:
            u = clean(sg.union_all(qg)); r['geometry'] = clean(r['geometry'].difference(u)); byname['ground']['geometry'] = clean(byname['ground']['geometry'].union(u))
            print('陸の中のすき間 →', r['name'], len(qg), [[round(v) for v in q.centroid.coords[0]] for q in qg][:20], flush=True)
        g = r['geometry']
        if not qs: continue
        u = clean(sg.union_all(qs)); r['geometry'] = clean(g.difference(u)); byname['sidewalk']['geometry'] = clean(byname['sidewalk']['geometry'].union(u))
        print('歩道の中のすき間 →', r['name'], len(qs), [[round(v) for v in q.centroid.coords[0]] for q in qs][:12], flush=True)
    moved = {'road': [], 'medians': []}
    for r in regions:
        if r['name'] not in ('sidewalk', 'strips'): continue
        g = r['geometry']
        core = clean(sg.intersection(g.buffer(-0.6, join_style=2).buffer(0.6, join_style=2), g))
        for q in sg.get_parts(clean(g.difference(core))):
            if q.geom_type != 'Polygon' or q.area < 1e-4: continue
            ring = q.exterior; L = ring.length
            if L < 1e-6: continue
            cl, ml = local(carrT, carrTree, q), local(medT, medTree, q)
            fr = sg.length(cross(ring, cl.buffer(0.05))) / L if not cl.is_empty else 0
            fm = sg.length(cross(ring, ml.buffer(0.05))) / L if not ml.is_empty else 0
            if fr > 0.6: moved['road'].append(q)
            elif fm > 0.6 or fr + fm > 0.85: moved['medians' if fm >= fr else 'road'].append(q)
    for k, qs in moved.items():
        if not qs or k not in byname: continue
        u = clean(sg.union_all(qs))
        for r in regions:
            if r['name'] in ('sidewalk', 'strips'): r['geometry'] = clean(r['geometry'].difference(u))
        byname[k]['geometry'] = clean(byname[k]['geometry'].union(u))
        print('歩道のかけら →', k, len(qs), round(u.area, 1), 'm²', flush=True)
    # 縁石: 歩道が車道に接している所は全部、幅 25cm の縁石の帯にする(線の切れ目・交差点で途切れないように)。色は濃いめのグレー
    walk = [r for r in regions if r['name'] in ('sidewalk', 'strips')]
    carr = clean(sg.union_all([r['geometry'] for r in regions if r['kind'] == 'road' and r['name'] not in RAISED]))
    band = clean(sg.intersection(sg.union_all([r['geometry'] for r in walk]), carr.buffer(0.25, join_style=2)))
    if not band.is_empty:
        for r in walk: r['geometry'] = clean(r['geometry'].difference(band))
        curb_tpl = next(r for r in regions if r['name'] == 'curb') if any(r['name'] == 'curb' for r in regions) else {**walk[0], 'name': 'curb'}
        regions.append({**curb_tpl, 'geometry': band})
        print('縁石の帯', round(band.area), 'm²', flush=True)
    for r in regions:
        if r['name'] == 'curb': r['color'] = CURB_COLOR
    regions = [r for r in regions if not r['geometry'].is_empty]
    # 砂浜・水に接する幅 2m 未満の細い陸(道路以外)は、形・色はそのままで一緒に下げる(壁が板のように立たないように)
    low0 = clean(sg.union_all([r['geometry'] for r in regions if r['kind'] in LOW]))
    sg.prepare(low0)
    extra = []
    for r in regions:
        if r['kind'] != 'land' or r['name'] == 'terrain': continue
        g = r['geometry']
        core = clean(sg.intersection(g.buffer(-1.0, join_style=2).buffer(1.0, join_style=2), g))
        thin = clean(g.difference(core))
        parts = [q for q in sg.get_parts(thin) if q.geom_type == 'Polygon' and q.area > 1e-6 and sg.intersects(low0, q.buffer(0.1))]
        if not parts: continue
        t = clean(sg.union_all(parts))
        r['geometry'] = clean(g.difference(t))
        extra.append({**r, 'geometry': t, 'lowered': True})
        print('thin lowered', r['name'], round(t.area), flush=True)
    regions = [r for r in regions if not r['geometry'].is_empty] + extra
    isLow = lambda r: r['kind'] in LOW or r.get('lowered')
    # 歩道(と縁石・歩道の帯)は車道より 20cm 高い
    isRaised = lambda r: r['name'] in RAISED and not isLow(r)
    raised = clean(sg.union_all([r['geometry'] for r in regions if isRaised(r)]))
    sg.prepare(raised)
    def edges(lowg, highg, simp=0.0):   # highg の縁のうち lowg に接する所を 4m 以下の区間に。法線は lowg 側へ
        shared = sg.intersection(sg.boundary(highg), lowg.buffer(0.05))
        segs = []
        parts = [q for q in sg.get_parts(shared) if q.geom_type in ('LineString', 'MultiLineString')]
        for line in sg.get_parts(sg.line_merge(sg.union_all(parts))) if parts else []:
            if line.geom_type != 'LineString' or line.length < 0.3: continue
            if simp: line = line.simplify(simp)
            cs = np.asarray(line.coords)
            for (ax, az), (bx, bz) in zip(cs[:-1], cs[1:]):
                L = math.hypot(bx - ax, bz - az)
                n = max(1, math.ceil(L / 4))
                for k in range(n):
                    segs.append((ax + (bx - ax) * k / n, az + (bz - az) * k / n, ax + (bx - ax) * (k + 1) / n, az + (bz - az) * (k + 1) / n))
        segs = np.asarray(segs) if segs else np.empty((0, 4))
        mx, mz = (segs[:, 0] + segs[:, 2]) / 2, (segs[:, 1] + segs[:, 3]) / 2
        SL = np.hypot(segs[:, 2] - segs[:, 0], segs[:, 3] - segs[:, 1]) + 1e-9
        nx, nz = (segs[:, 3] - segs[:, 1]) / SL, -(segs[:, 2] - segs[:, 0]) / SL
        sg.prepare(lowg)
        flip = ~sg.contains_xy(lowg, mx + nx * 0.3, mz + nz * 0.3)
        nx[flip] *= -1; nz[flip] *= -1
        return segs, nx, nz, mx, mz, SL
    top = lambda x, z: np.where(sg.contains_xy(terrain_shape, x, z), height(np.stack([x, z], -1)), 0.0)
    # 護岸: 低い面(砂浜・水)と高い面(道路・陸)の境目に沿った垂直の壁。上が歩道なら 20cm 高い
    low = clean(sg.union_all([r['geometry'] for r in regions if isLow(r)]))
    high = clean(sg.union_all([r['geometry'] for r in regions if not isLow(r)]))
    sg.prepare(low); sg.prepare(terrain_shape)
    segs, nx, nz, mx, mz, SL = edges(low, high)
    up = np.where(sg.contains_xy(raised, mx - nx * 0.3, mz - nz * 0.3), RAISE, 0.0)
    y0, y1 = top(segs[:, 0], segs[:, 1]) + up, top(segs[:, 2], segs[:, 3]) + up
    walls = np.round(np.column_stack([segs[:, 0], segs[:, 1], y0, segs[:, 2], segs[:, 3], y1, nx, nz, DROP + up]), 2)
    # 歩道の縁(車道・地面との 20cm の段)
    flat = clean(high.difference(raised))
    cs_, cnx, cnz, cmx, cmz, cSL = edges(flat, raised, 0.02)   # カーブで縁石から離れてすき間が見えないように
    curbs = np.round(np.column_stack([cs_[:, 0], cs_[:, 1], top(cs_[:, 0], cs_[:, 1]) + RAISE, cs_[:, 2], cs_[:, 3], top(cs_[:, 2], cs_[:, 3]) + RAISE, cnx, cnz, np.full(len(cs_), RAISE)]), 2)
    (ROOT / 'map/shonan-walls.json').write_text(json.dumps({'drop': DROP, 'stride': 9, 'w': walls.ravel().tolist(), 'c': curbs.ravel().tolist()}, separators=(',', ':')))
    print('curbs', len(curbs), round(float(cSL.sum())), 'm', flush=True)
    print('walls', len(walls), 'segments', round(float(SL.sum())), 'm', flush=True)

    batches = {}
    for layer in regions:
        g = layer['geometry']
        water = layer['kind'] == 'water'
        pieces = [(g, False)] if water else [(clean(g.difference(terrain_shape)), False), (clean(g.intersection(terrain_shape)), True)]
        for geom, on_terrain in pieces:
            if geom.is_empty:
                continue
            step = 1024 if water else 64 if on_terrain else 256
            x0,z0,x1,z1 = geom.bounds
            for ix in range(math.floor(x0/step), math.floor(x1/step)+1):
                for iz in range(math.floor(z0/step), math.floor(z1/step)+1):
                    if os.environ.get('SHONAN_SURFACE_TRACE'): print('tile', layer['name'],on_terrain,ix,iz,flush=True)
                    part = clean(sg.clip_by_rect(geom, ix*step, iz*step, (ix+1)*step, (iz+1)*step))
                    if part.is_empty or part.area < 1e-9:
                        continue
                    if on_terrain:
                        ids = cell_tree.query(part, predicate='intersects')
                        # 島は元の2mセルの三角形の境界でも分け、長い道路が斜面を貫通するのを防ぐ。
                        cut = sg.intersection(cells[ids], part, grid_size=GRID)
                        parts = [triangles(q) for q in cut if not q.is_empty and q.area > 1e-9]
                        pts = np.concatenate(parts) if parts else np.empty((0,3,2))
                    else:
                        pts = triangles(part)
                    if not len(pts):
                        continue
                    ys = height(pts) if on_terrain else np.full(pts.shape[:2], layer.get('y', 0))
                    if layer['kind'] in LOW or layer.get('lowered'): ys = ys - DROP
                    elif layer['name'] in RAISED: ys = ys + RAISE
                    xyz = np.stack([pts[:,:,0]-ix*step, ys, pts[:,:,1]-iz*step], axis=-1)
                    # Three.js の表面は上向き。
                    signed = (xyz[:,1,2]-xyz[:,0,2])*(xyz[:,2,0]-xyz[:,0,0])-(xyz[:,1,0]-xyz[:,0,0])*(xyz[:,2,2]-xyz[:,0,2])
                    xyz[signed<0] = xyz[signed<0][:,[0,2,1]]
                    if layer['name'] == 'terrain':
                        rgb = []
                        # 指示で「地面で統一」した所(city の groundAreas)は、高さはそのままで地面と同じ色
                        flat = sg.contains_xy(ground_areas, pts[:,:,0].ravel(), pts[:,:,1].ravel()) if not ground_areas.is_empty else np.zeros(pts.shape[0]*3, bool)
                        gcol = [srgb(v/255) for v in (0x8d,0x8c,0x88)]
                        for y, fl in zip(xyz[:,:,1].ravel(), flat):
                            if fl:
                                rgb.append(gcol)
                            elif y < 1.2:
                                rgb.append([srgb(v/255) for v in (0xd8,0xc9,0xa3)])
                            else:
                                rgb.append(colorsys.hls_to_rgb(.24+min(.06,y/900), .36-min(.08,y/600), .32))
                        rgb = np.rint(np.asarray(rgb)*255).astype('u1')
                    else:
                        col = layer['color']
                        rgb = np.tile([round(srgb((col>>s & 255)/255)*255) for s in (16,8,0)], (len(xyz)*3,1)).astype('u1')
                    key = (ix*step, iz*step, water, step)
                    batch = batches.setdefault(key, {'p': [], 'c': [], 'k': []})
                    batch['p'].append(xyz.astype('<f4').reshape(-1,3))
                    batch['c'].append(rgb)
                    batch['k'].append(np.full(len(xyz), KINDS[layer['kind']], dtype='u1'))
        print('partitioned',layer['name'],flush=True)

    blob = bytearray()
    chunks = []
    area_mesh = 0.
    def put(arr):
        while len(blob)%4: blob.append(0)
        offset=len(blob); blob.extend(arr.tobytes()); return offset
    for (x,z,water,step), b in sorted(batches.items()):
        p=np.concatenate(b['p']); colors=np.concatenate(b['c']); kinds=np.concatenate(b['k'])
        xyz=p.reshape(-1,3,3).astype(float)
        area_mesh += np.sum(np.abs((xyz[:,1,0]-xyz[:,0,0])*(xyz[:,2,2]-xyz[:,0,2])-(xyz[:,1,2]-xyz[:,0,2])*(xyz[:,2,0]-xyz[:,0,0]))/2)
        chunks.append({'x':x,'z':z,'water':water,'count':len(p),'positions':put(p),'colors':put(colors),'kinds':put(kinds)})
    # Float32 にしても面積を維持(タイル相対座標なので沿岸の細い境界も保持)。
    assert abs(area_mesh-union.area) < max(1, union.area*1e-7), ('mesh area',area_mesh,union.area)
    compressed = gzip.compress(blob, compresslevel=9, mtime=0)
    digest=hashlib.sha256(compressed).hexdigest()
    stats={'triangles':sum(q['count']//3 for q in chunks),'chunks':len(chunks),'overlapArea':round(max(0,area_sum-union.area),6),'missingArea':round(expected.symmetric_difference(union).area,6),'surfaceArea':round(union.area,3)}
    info={'version':1,'binary':'shonan-surfaces.bin.gz?v='+digest[:16],'compression':'gzip','byteLength':len(blob),'bounds':city['bounds'],'citySha256':hashlib.sha256(CITY.read_bytes()).hexdigest(),'terrainSha256':hashlib.sha256(TERRAIN.read_bytes()).hexdigest(),'binarySha256':digest,'stats':stats,'chunks':chunks}
    output = Path(os.environ.get('SHONAN_SURFACE_OUTPUT', ROOT/'map'))
    output.mkdir(parents=True,exist_ok=True)
    (output/'shonan-surfaces.bin.gz').write_bytes(compressed)
    (output/'shonan-surfaces.json').write_text(json.dumps(info,separators=(',',':'))+'\n')
    print(stats, 'bytes',len(blob),flush=True)

def srgb(x):
    return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4

if __name__=='__main__':
    main()
