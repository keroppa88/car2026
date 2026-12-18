# 0.25m の点群の格子(las_grid25.py の出力、図郭ごと)を、ゲームの座標で読む。inten(反射の強さ、0 = 点なし)・dsm・dem
import glob, os
import numpy as np
from dsm_sample import game_to_plane
class G25:
    def __init__(self, folder, keys=('inten',)):
        self.t = {}
        for f in sorted(glob.glob(os.path.join(folder, '*.npz'))):
            d = np.load(f); x0, y1 = float(d['x0']), float(d['y1'])
            self.t[(int(round(x0 / 400)), int(round(y1 / 300)))] = (x0, y1, {k: d[k] for k in keys})
    def sample(self, x, z, key='inten'):
        E, N = game_to_plane(np.asarray(x, float).ravel(), np.asarray(z, float).ravel())
        out = np.zeros(len(E), np.float32)
        ke = np.floor(E / 400).astype(int); kn = np.ceil(N / 300).astype(int)
        for (a, b) in set(zip(ke.tolist(), kn.tolist())):
            s = self.t.get((a, b))
            if s is None: continue
            x0, y1, A = s; A = A[key]; m = (ke == a) & (kn == b)
            c = np.clip(((E[m] - x0) / 0.25).astype(int), 0, A.shape[1] - 1); r = np.clip(((y1 - N[m]) / 0.25).astype(int), 0, A.shape[0] - 1)
            out[m] = A[r, c]
        return np.nan_to_num(out)
