# 反射の強さの格子(図郭ごと)を、ゲームの座標の 1枚の格子(0.5m)にまとめる。出力 npz: inten(uint16, 0 = 点なし), x0, z0, cell
# 使い方: python3 -I int_raster.py <dsm_int のフォルダ> <出力 npz>
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT
from int_sample import INT
I = INT(sys.argv[1]); D = json.load(open(os.path.join(ROOT, 'map', 'nihonbashi-city.json')))
x0, z0, x1, z1 = D['bounds']; c = 0.5
W, H = int((x1 - x0) / c), int((z1 - z0) / c); out = np.zeros((H, W), np.uint16)
T = 1000
for r0 in range(0, H, T):
    zs = z0 + (np.arange(r0, min(H, r0 + T)) + 0.5) * c
    for c0 in range(0, W, T):
        xs = x0 + (np.arange(c0, min(W, c0 + T)) + 0.5) * c
        X, Z = np.meshgrid(xs, zs)
        out[r0:r0 + len(zs), c0:c0 + len(xs)] = I.sample(X.ravel(), Z.ravel()).reshape(X.shape)
    print(f'  {min(H, r0 + T)}/{H}', flush=True)
np.savez_compressed(sys.argv[2], inten=out, x0=x0, z0=z0, cell=c)
print(f'{W}x{H} 点のあるマス {np.mean(out > 0) * 100:.0f}%')
