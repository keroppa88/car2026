"""高架の真下の川の上にある地面の道(PLATEAU の道路の形に高速道路の下まで入っている)を消して、川が見えるようにする(利用者の指示)。
消すのは「川」かつ「高架(高さ 3m より上)の路面の下(幅 + 3m)」かつ「橋(BRIDGES)ではない」所だけ。
make_osaka.py から cut(d) を呼ぶ。直接動かすと map/osaka-course.json を書きかえる。"""
import json, sys, math
from pathlib import Path
from shapely.geometry import Polygon, LineString
from shapely.ops import unary_union
sys.path.insert(0, str(Path(__file__).resolve().parent)); import edits

def bridge_keep(seg, hole, water, L=150):
    """赤線(橋のはし)から、川の上へ(赤線に直角に、消した所の側へ)まっすぐのばした帯。この中の道は消さない(橋を対岸までつなぐ)"""
    (ax, az), (bx, bz) = seg; l = math.hypot(bx - ax, bz - az); nx, nz = -(bz - az) / l, (bx - ax) / l
    mx, mz = (ax + bx) / 2, (az + bz) / 2
    from shapely.geometry import Point
    sd = 1 if hole.distance(Point(mx + nx * 5, mz + nz * 5)) < hole.distance(Point(mx - nx * 5, mz - nz * 5)) else -1
    nx, nz = nx * sd, nz * sd
    band = Polygon([(ax - nx * 2, az - nz * 2), (bx - nx * 2, bz - nz * 2), (bx + nx * L, bz + nz * L), (ax + nx * L, az + nz * L)])
    return band.intersection(water.buffer(1))

def cut(d):
    water = unary_union([Polygon(w['o'], w.get('h') or []).buffer(0) for w in d['water']])
    foot = []
    bands = [(d['route'], d['lanes'], True)] + [(s['p'], s['ln'], False) for s in d['spurs']]
    for P, ln, closed in bands:
        pts = P + ([P[0]] if closed else [])
        run = []
        for k, p in enumerate(pts):
            if p[1] > 3: run.append((p[0], p[2], ln[min(k % len(P), len(ln) - 1)]))
            else:
                if len(run) > 1: foot.append(LineString([(a, b) for a, b, _ in run]).buffer(max(r for *_, r in run) * 3.5 / 2 + 3, cap_style=2))
                run = []
        if len(run) > 1: foot.append(LineString([(a, b) for a, b, _ in run]).buffer(max(r for *_, r in run) * 3.5 / 2 + 3, cap_style=2))
    bridges = unary_union([Polygon(b['o']).buffer(1) for b in d.get('bridges', []) if 'o' in b] or [Polygon()])
    hole = water.intersection(unary_union(foot)).difference(bridges)
    # 川の上に残った細い道のふち(水色の線: 縁取りに見える)も消す(利用者の指示)
    hole = unary_union([hole] + [water.intersection(LineString(l).buffer(4)) for l in getattr(edits, 'STREET_EDGE_REMOVE', [])])
    # 赤線(橋のはし)から対岸まで、橋の道は消さない(利用者の指示)
    keep = unary_union([bridge_keep(sg, hole, water) for sg in getattr(edits, 'STREET_BRIDGE_ENDS', [])] or [Polygon()])
    hole = hole.difference(keep)
    out, n = [], 0
    for s in d['streets']:
        g = Polygon(s['o'], s.get('h') or []).buffer(0)
        if not g.intersects(hole): out.append(s); continue
        r = g.difference(hole); n += 1
        for q in getattr(r, 'geoms', [r]):
            if q.geom_type != 'Polygon' or q.area < 2: continue
            out.append({'o': [[round(a, 1), round(b, 1)] for a, b in list(q.exterior.coords)[:-1]], 'h': [[[round(a, 1), round(b, 1)] for a, b in list(i.coords)[:-1]] for i in q.interiors]})
    # 元の道の形(PLATEAU)でも対岸まで届いていない橋: 赤線から、道のない側へ、川を渡りきるまで道をのばす(利用者の指示)
    S = unary_union([Polygon(s['o'], s.get('h') or []).buffer(0) for s in out])
    from shapely.geometry import Point
    for (ax, az), (bx, bz) in getattr(edits, 'STREET_BRIDGE_ENDS', []):
        l = math.hypot(bx - ax, bz - az); nx, nz = -(bz - az) / l, (bx - ax) / l; mx, mz = (ax + bx) / 2, (az + bz) / 2
        for sd in (1, -1):
            wet = [Point(mx + nx * sd * k, mz + nz * sd * k) for k in range(1, 120)]
            wet = [q for q in wet if water.contains(q)]
            if not wet or sum(S.contains(q) for q in wet) > 0.8 * len(wet): continue   # 川がない・もう道がある
            band = Polygon([(ax, az), (bx, bz), (bx + nx * sd * 150, bz + nz * sd * 150), (ax + nx * sd * 150, az + nz * sd * 150)]).intersection(water.buffer(0.5))
            seg = LineString([(ax, az), (bx, bz)]).buffer(1.5)
            for q in getattr(band, 'geoms', [band]):
                if q.geom_type == 'Polygon' and q.intersects(seg) and q.area > 2:
                    out.append({'o': [[round(a, 1), round(b, 1)] for a, b in list(q.exterior.coords)[:-1]], 'h': []}); n += 1
    d['streets'] = out
    return n, round(hole.area)

if __name__ == '__main__':
    OUT = Path(__file__).resolve().parents[2] / 'map/osaka-course.json'
    d = json.loads(OUT.read_text()); print('切った道', *cut(d))
    OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
