"""湘南 2026-12-23: 新しく作った白線のない道路(noLines)にかかる建物を、道路の端 + 0.3m で切り取る(小さく残る物は外す)"""
import json
from pathlib import Path
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union
FILE = Path(__file__).resolve().parents[2] / 'map/shonan-city.json'
d = json.loads(FILE.read_text())
road = unary_union([LineString(r['pts']).buffer(2.25 + 0.3, cap_style=2) for r in d['roads'] if r.get('noLines')])
out, cut, gone = [], 0, 0
for b in d['buildings']:
    P = Polygon(b['p'], b.get('holes') or [])
    if not P.is_valid: P = P.buffer(0)
    if P.intersection(road).area <= 0.5: out.append(b); continue
    q = P.difference(road)
    parts = [g for g in getattr(q, 'geoms', [q]) if g.geom_type == 'Polygon' and g.area >= 8]
    if not parts: gone += 1; continue
    g = max(parts, key=lambda g: g.area).simplify(0.05)
    nb = dict(b); nb['p'] = [[round(x, 2), round(z, 2)] for x, z in list(g.exterior.coords)[:-1]]
    nb['holes'] = [[[round(x, 2), round(z, 2)] for x, z in list(h.coords)[:-1]] for h in g.interiors]
    out.append(nb); cut += 1
d['buildings'] = out
print('切った', cut, '外した', gone)
FILE.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
