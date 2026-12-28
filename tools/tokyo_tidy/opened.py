"""車の走る道(脇の私道をのぞく)の真ん中を、歩道の帯がふさいでいる所を開ける: 交差点を横切る歩道、道の上へはみ出した歩道 → map/nihonbashi-tidy.json・nihonbashi-people.json
順番: station.py のあと、lines.py の前(lines.py → leftover.py を必ずやり直す)。開けた所はもう当たらないので、何度実行しても同じ"""
from common import *
C, T, H = load('nihonbashi-city.json'), load('nihonbashi-tidy.json'), load('nihonbashi-people.json'); drop = set(T['drop']); area = Polygon(C['area']).buffer(40); shapely.prepare(area)
poly = lambda q: shape(q['o'], q.get('h')).buffer(0); walks = [poly(q) for q in T['pwalk']]; WS = STRtree(walks); road = [poly(q) for q in T['carriage']]; RS = STRtree(road)
near = lambda S, L, g: unary_union([L[k] for k in S.query(g)])
band = []; log = []
for i, r in enumerate(C['roads']):
    if i in drop or r['bridge'] or r['kind'] in ('service', 'footway', 'pedestrian', 'steps', 'path') or r.get('tunnel') or len(r['pts']) < 2: continue
    g = LineString(r['pts']); w = (r.get('w') or width(r)) / 2
    if not area.intersects(g) or g.length < 3: continue
    x = g.intersection(near(WS, walks, g.buffer(1))); parts = [p for p in getattr(x, 'geoms', [x]) if p.geom_type == 'LineString' and p.length > .8]
    for p in parts:
        s = sorted((g.project(Point(p.coords[0])), g.project(Point(p.coords[-1])))); a, b = max(0, s[0] - 1.5), min(g.length, s[1] + 1.5); q = shapely.ops.substring(g, a, b); vis = near(RS, road, q.buffer(4)).difference(near(WS, walks, q.buffer(4)))
        e = [Point(q.coords[0]), Point(q.coords[-1])]
        if min(vis.distance(e[0]), vis.distance(e[1])) > 2.5 or max(vis.distance(e[0]), vis.distance(e[1])) > 4: continue   # 両側とも車道につながる所だけ
        band.append(q.buffer(w - .05, cap_style='flat', join_style='mitre')); log.append((round(p.length, 1), r['kind'], r.get('name', ''), round(q.centroid.x), round(q.centroid.y)))
print('開けた所', len(band), sorted(log, reverse=True)[:30])
if band:
    B = unary_union(band); shapely.prepare(B); put = lambda g, m=.4: [{'o': [[round(v, 2) for v in a] for a in k.exterior.coords[:-1]], 'h': [[[round(v, 2) for v in a] for a in h.coords[:-1]] for h in k.interiors]} for k in polys(g) if k.area > m]
    def cut(L):
        o = []
        for w in L or []: p = poly(w); o += put(p.difference(B).buffer(-.45).buffer(.45), 5) if p.intersects(B) else [w]   # 細い切れはしは残さない
        return o
    hole = B.buffer(.9).intersection(near(WS, walks, B)).union(B).difference(near(RS, road, B).buffer(-.03))
    for k in ('pwalk', 'walkTop', 'beds', 'fill'): T[k] = cut(T.get(k))
    T['carriage'] += put(hole, .2); T.pop('leftWalk', None)
    n = {k: len(T[k]) for k in ('lamps', 'car', 'ped')}; out = lambda q: not B.contains(Point(q[:2]))
    T['lamps'] = [q for q in T['lamps'] if out(q)]
    A = np.array(T['trees'], float).reshape(-1, 4); keep = ~shapely.contains_xy(B, A[:, 0], A[:, 1]); T['trees'] = [v for i in np.flatnonzero(keep) for v in T['trees'][i * 4:i * 4 + 4]]
    R = []; bank = T.get('bankRails', 0); tail = 0
    for j, (t, l) in enumerate(T['rails']):
        g = LineString(l); P = [(t, l)] if not g.intersects(B) else [(t, [[round(v, 2) for v in p] for p in k.coords]) for k in getattr(g.difference(B), 'geoms', [g.difference(B)]) if k.length > 1]
        R += [list(p) for p in P]; tail += len(P) if j >= len(T['rails']) - bank else 0
    T['rails'] = R; T['bankRails'] = tail
    m = len(H); H = [h for h in H if out(h)]
    stay = B.buffer(.7); moved = 0
    for k in ('car', 'ped'):
        for q in T[k]:
            if not out(q): a = shapely.ops.nearest_points(stay.boundary, Point(q[:2]))[0]; q[0], q[1] = round(a.x, 2), round(a.y, 2); moved += 1
    T['fences'] = [f for f in T['fences'] if len(f) < 2 or LineString([p[:2] for p in f]).intersection(B).length < .5]
    print('動かした信号', moved, '木', int((~keep).sum()), '街灯', n['lamps'] - len(T['lamps']), '人', m - len(H), '足した車道', round(hole.area), '平方m')
    for name, d in (('tidy', T), ('people', H)): (ROOT / f'map/nihonbashi-{name}.json').write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
