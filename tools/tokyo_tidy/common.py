"""TOKYO の道路・横断歩道・柱を整える道具(tools/tokyo_tidy/build.py)で使う小さな関数"""
import json, math
from pathlib import Path
import numpy as np, shapely, shapely.ops
from shapely.geometry import Polygon, LineString, Point, box, MultiPolygon
from shapely.ops import unary_union
from shapely import make_valid
from shapely.strtree import STRtree
ROOT = Path(__file__).resolve().parents[2]
LANE = 3.25
load = lambda n: json.loads((ROOT / 'map' / n).read_text())
def polys(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [q for p in getattr(g, 'geoms', []) for q in polys(p)]
def flat(g): return unary_union(polys(make_valid(g))) if not g.is_empty else Polygon()
def shape(o, h=None):
    if len(o) < 3: return Polygon()
    return flat(Polygon(o, [r for r in (h or []) if len(r) > 2]))
width = lambda r: r.get('w') or (4.5 if r['lanes'] == 1 and not r['oneway'] else r['lanes'] * LANE)
def cum(p):
    p = np.asarray(p, float); return np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))])
def resample(p, step):
    """折れ線を step ごとの点に(もとの折れ目も残す)。戻り値: 点, 道のり"""
    p = np.asarray(p, float); s = cum(p); keep = np.concatenate([[True], np.diff(s) > 1e-6]); p, s = p[keep], s[keep]
    if len(s) < 2: return p, s
    t = np.unique(np.concatenate([np.linspace(0, s[-1], max(2, int(math.ceil(s[-1] / step)) + 1)), s])); t = t[np.concatenate([[True], np.diff(t) > .05])]
    return np.stack([np.interp(t, s, p[:, k]) for k in range(p.shape[1])], 1), t
def normals(p):
    d = np.gradient(p[:, :2], axis=0); d /= np.maximum(np.hypot(*d.T), 1e-9)[:, None]; return np.stack([d[:, 1], -d[:, 0]], 1)   # osm-city.js の offset と同じ向き(n = (tz, -tx))
def strip(p, lo, hi):
    """中心線 p の、横 lo〜hi(点ごと)の帯。折れ目で裏返らないように、1 区間ずつ凸の形にして合わせる"""
    n = normals(p); a, b = p[:, :2] + n * np.asarray(lo)[:, None], p[:, :2] + n * np.asarray(hi)[:, None]
    return [q for i in range(len(p) - 1) if (q := shapely.MultiPoint([a[i], a[i + 1], b[i + 1], b[i]]).convex_hull).geom_type == 'Polygon']
def dump(g, small=1.0, nd=2):
    return [{'o': [[round(x, nd), round(z, nd)] for x, z in p.exterior.coords[:-1]], 'h': [[[round(x, nd), round(z, nd)] for x, z in r.coords[:-1]] for r in p.interiors if Polygon(r).area > .3]} for p in polys(g) if p.area > small]
