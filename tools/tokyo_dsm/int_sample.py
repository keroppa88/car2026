# 反射の強さの格子(las_intensity.py の出力)を、ゲームの座標で読む。0 = 点なし
import glob, os
import numpy as np
from dsm_sample import game_to_plane
class INT:
    def __init__(self, folder):
        self.t = []
        for f in sorted(glob.glob(os.path.join(folder, '*.npz'))):
            z = np.load(f); self.t.append((float(z['e0']), float(z['n0']), float(z['cell']), z['inten']))
    def sample(self, x, z):
        E, N = game_to_plane(np.asarray(x, float), np.asarray(z, float)); out = np.zeros(len(E), np.float32)
        for e0, n0, c, A in self.t:
            H, W = A.shape; ix = np.floor((E - e0) / c).astype(int); iy = np.floor((n0 - N) / c).astype(int)
            ok = (ix >= 0) & (ix < W) & (iy >= 0) & (iy < H); out[ok] = A[iy[ok], ix[ok]]
        return out
