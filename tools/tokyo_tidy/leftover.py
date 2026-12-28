"""歩道で切られて、車が通れない所に残ったアスファルトの切れ端を歩道にし、車道の外へ出た線を切る。建物の中の街灯もなくす → map/nihonbashi-tidy.json
順番: lines.py・banks.py・station.py のあと、bake.py の前。何度実行しても同じ(前に足した分を外してからやり直す)"""
from common import *
C, T = load('nihonbashi-city.json'), load('nihonbashi-tidy.json')
if T.get('leftWalk'): T['pwalk'] = T['pwalk'][:-T['leftWalk']]
poly = lambda q: shape(q['o'], q.get('h')).buffer(0); drop = set(T['drop'])
road = unary_union([poly(q) for q in T['carriage'] if len(q['o']) > 2]); walk = unary_union([poly(q) for q in T['pwalk'] if len(q['o']) > 2])
deck = unary_union([LineString(r['pts']).buffer((r.get('w') or width(r)) / 2 + 4, cap_style='flat') for i, r in enumerate(C['roads']) if (r['bridge'] or 'pair' in r) and i not in drop])
seen = road.difference(walk.buffer(.05)); mid = [LineString(r['pts']) for i, r in enumerate(C['roads']) if i not in drop and len(r['pts']) > 1]; S = STRtree(mid)
area = Polygon(C['area']).buffer(40); left = []
for g in seen.geoms:
    if g.area < .5 or not area.intersects(g) or g.intersection(deck).area > .3 * g.area: continue
    n = sum(mid[k].intersection(g).length for k in S.query(g))
    if n < min(6, .5 * math.sqrt(g.area)): left.append(g)   # 道の真ん中の線が通っていない = 車が来ない切れ端
print('切れ端', len(left), round(sum(g.area for g in left)), '平方m', sorted([(round(g.area), *[round(v) for v in g.representative_point().coords[0]]) for g in left], reverse=True)[:40])
if __name__ == '__main__' and '--dry' not in __import__('sys').argv:
    ring = lambda r: [[round(x, 2), round(z, 2)] for x, z in list(r.coords)[:-1]]
    add = [{'o': ring(q.exterior), 'h': [ring(h) for h in q.interiors]} for g in left for q in polys(g.buffer(.06, join_style='mitre')) if q.area > .3]; T['pwalk'] += add; T['leftWalk'] = len(add)
    # 建物の足元がいきなり車道になっている所: 車の通る幅の外なら、幅 1.8m の歩道を付ける。車の通る幅に立つ小さい物(45 平方m まで)はなくす
    way = STRtree([LineString(r['pts']).buffer((r.get('w') or width(r)) / 2 + .3) for i, r in enumerate(C['roads']) if i not in drop and len(r['pts']) > 1]); seenT = []; sx0, sz0, sx1, sz1 = seen.bounds; 
    for x in np.arange(sx0, sx1, 60):   # 60m の升に分けておく(速さのため)
        col = shapely.clip_by_rect(seen, x, sz0, x + 60, sz1)
        for z in np.arange(sz0, sz1, 60): seenT += polys(shapely.clip_by_rect(col, x, z, x + 60, z + 60).buffer(0))
    ST = STRtree(seenT); apron = []; gone = 0
    for b in C['buildings']:
        if len(b['p']) < 3 or b.get('y0') or b.get('own'): continue
        g = Polygon(b['p']).buffer(0); near = ST.query(g.buffer(1.8), predicate='intersects')
        if not len(near) or not area.contains(g.centroid): continue
        lane = unary_union([way.geometries[k] for k in way.query(g.buffer(1.8))])
        if g.area < 45 and (b.get('h') or 9) < 16 and lane.intersection(g).area > .3 * g.area: b['own'] = 1; b['y0'] = 999; gone += 1; continue
        f = unary_union([seenT[k] for k in near]).intersection(g.buffer(1.8, join_style='mitre')).difference(lane).buffer(-.4).buffer(.4)
        apron += [q for q in polys(f) if q.area > 3]
    apron = polys(unary_union(apron)); add2 = [{'o': ring(q.exterior), 'h': [ring(h) for h in q.interiors]} for q in apron]; T['pwalk'] += add2; T['leftWalk'] += len(add2); left += apron
    print('建物の足元の歩道', len(add2), round(sum(q.area for q in apron)), '平方m  なくした小さい物', gone); (ROOT / 'map/nihonbashi-city.json').write_text(json.dumps(C, ensure_ascii=False, separators=(',', ':')))
    ok = seen.difference(unary_union(left).buffer(.02)).union(deck).buffer(.12); shapely.prepare(ok); out = []; cut = 0
    for t, l in T['lines']:
        g = LineString(np.reshape(l, (-1, 2)))
        if ok.contains(g): out.append([t, l]); continue
        for q in polys_line(g.intersection(ok)) if False else getattr(g.intersection(ok), 'geoms', [g.intersection(ok)]):
            if q.geom_type == 'LineString' and q.length > (1.2 if t == 0 else 2.5): out.append([t, [round(v, 2) for p in q.coords for v in p]])
        cut += 1
    print('切った線', cut, len(T['lines']), '→', len(out)); T['lines'] = out
    H = STRtree([Polygon(b['p']).buffer(0) for b in C['buildings'] if len(b['p']) > 2 and not b.get('y0')]); n = len(T['lamps']); T['lamps'] = [q for q in T['lamps'] if not len(H.query(Point(q[:2]), predicate='within'))]; print('なくした街灯', n - len(T['lamps']))
    (ROOT / 'map/nihonbashi-tidy.json').write_text(json.dumps(T, ensure_ascii=False, separators=(',', ':')))
