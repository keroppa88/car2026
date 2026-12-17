# ゲームの座標 (x, z) で、点群の格子(las_grid.py の出力)の高さを読む
#   ゲームの座標: x = (lon − lon0)·KX, z = −(lat − lat0)·KZ(sheets.py と同じ。原点は tools/tokyo-center-area.json の範囲の中心)
#   高さは地面からの高さ(ゲームの地面は 0)
# 使い方: from dsm_sample import DSM; d = DSM('/home/claude/dsm_out'); d.sample(xs, zs) → {'top','low','ground'}
import glob, json, math, os
import numpy as np
from pyproj import Transformer

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
_area = json.load(open(os.path.join(ROOT, 'tools', 'tokyo-center-area.json')))['lonlat']
if isinstance(_area, str): _area = json.loads(_area)
LAT0 = (min(p[1] for p in _area) + max(p[1] for p in _area)) / 2
LON0 = (min(p[0] for p in _area) + max(p[0] for p in _area)) / 2
KX, KZ = math.cos(math.radians(LAT0)) * 111320.0, 110574.0
_TR = Transformer.from_crs('EPSG:4326', 'EPSG:6677', always_xy=True)

def game_to_plane(x, z):
    x = np.asarray(x, float); z = np.asarray(z, float)
    return _TR.transform(x / KX + LON0, -z / KZ + LAT0)   # (東, 北) EPSG:6677

class DSM:
    def __init__(self, folder):
        self.sheets = []
        for f in sorted(glob.glob(os.path.join(folder, '*.npz'))):
            d = np.load(f)
            self.sheets.append(dict(e0=float(d['e0']), n0=float(d['n0']), cell=float(d['cell']),
                                    top=d['top'].astype(np.float32), low=d['low'].astype(np.float32),
                                    ground=d['ground'].astype(np.float32)))

    def sample(self, x, z):
        """ゲームの座標の点ごとに、地面からの高さ top / low と、地面の標高 ground を返す(格子の外は nan)"""
        e, n = game_to_plane(x, z)
        e = np.atleast_1d(e); n = np.atleast_1d(n)
        out = {k: np.full(e.shape, np.nan, np.float32) for k in ('top', 'low', 'ground')}
        for s in self.sheets:
            H, W = s['top'].shape
            c = np.floor((e - s['e0']) / s['cell']).astype(np.int64)
            r = np.floor((s['n0'] - n) / s['cell']).astype(np.int64)
            m = (c >= 0) & (c < W) & (r >= 0) & (r < H) & np.isnan(out['ground'])
            if not m.any(): continue
            g = s['ground'][r[m], c[m]]
            out['ground'][m] = g
            out['top'][m] = s['top'][r[m], c[m]] - g
            out['low'][m] = s['low'][r[m], c[m]] - g
        return out
