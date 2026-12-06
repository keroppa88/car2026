"""高架の真下の川の上にある地面の道(PLATEAU の道路の形に高速道路の下まで入っている)を消して、川が見えるようにする(利用者の指示)。
消すのは「川」かつ「高架(高さ 3m より上)の路面の下(幅 + 3m)」かつ「橋(BRIDGES)ではない」所だけ。
make_osaka.py から cut(d) を呼ぶ。直接動かすと map/osaka-course.json を書きかえる。"""
import json, sys
from pathlib import Path
from shapely.geometry import Polygon, LineString
from shapely.ops import unary_union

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
    out, n = [], 0
    for s in d['streets']:
        g = Polygon(s['o'], s.get('h') or []).buffer(0)
        if not g.intersects(hole): out.append(s); continue
        r = g.difference(hole); n += 1
        for q in getattr(r, 'geoms', [r]):
            if q.geom_type != 'Polygon' or q.area < 2: continue
            out.append({'o': [[round(a, 1), round(b, 1)] for a, b in list(q.exterior.coords)[:-1]], 'h': [[[round(a, 1), round(b, 1)] for a, b in list(i.coords)[:-1]] for i in q.interiors]})
    d['streets'] = out
    return n, round(hole.area)

if __name__ == '__main__':
    OUT = Path(__file__).resolve().parents[2] / 'map/osaka-course.json'
    d = json.loads(OUT.read_text()); print('切った道', *cut(d))
    OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
