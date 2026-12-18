# 東京都の点群(LAS、1/500 図郭)→ 0.25m 格子にまとめる
#   dsm: 上面の高さ(一番高い点)  dem: 地面の高さ(地面の点の平均)
#   inten / rgb: 地面の点の反射の強さ・色(平均)。路面の白線・横断歩道を見るため(白いペンキは反射が強い)
# 使い方: python3 -I to_grid.py 図郭のLAS 出力.npz
# 図郭の範囲は東西 400m × 南北 300m(第9系)。格子は北が上(行 0 = 北のはし)、列 0 = 西のはし
import sys
import numpy as np
import laspy
f = laspy.read(sys.argv[1]); h = f.header
x0 = np.floor(h.mins[0] / 400 + 0.01) * 400; y1 = np.ceil(h.maxs[1] / 300 - 0.01) * 300
S = 0.25; W, H = int(400 / S), int(300 / S)
x, y, z, c = np.asarray(f.x), np.asarray(f.y), np.asarray(f.z, dtype=np.float32), np.asarray(f.classification)
ix = np.clip(((x - x0) / S).astype(np.int32), 0, W - 1); iy = np.clip(((y1 - y) / S).astype(np.int32), 0, H - 1); k = iy * W + ix
dsm = np.full(W * H, -999, np.float32); np.maximum.at(dsm, k, z)
g = c == 2; kg = k[g]; n = np.bincount(kg, minlength=W * H); nn = np.maximum(n, 1)
mean = lambda v: np.bincount(kg, v, W * H) / nn
dem = np.where(n > 0, mean(z[g]), np.nan).astype(np.float32)
inten = np.where(n > 0, mean(np.asarray(f.intensity, np.float64)[g]), 0)
rgb = np.stack([mean(np.asarray(f[ch], np.float64)[g] / 256) for ch in ('red', 'green', 'blue')], -1)
np.savez_compressed(sys.argv[2], dsm=dsm.reshape(H, W).astype(np.float16), dem=dem.reshape(H, W).astype(np.float16),
                    inten=np.clip(inten, 0, 65535).astype(np.uint16).reshape(H, W), rgb=np.clip(rgb, 0, 255).astype(np.uint8).reshape(H, W, 3), x0=x0, y1=y1, s=S)
print(sys.argv[1], x0, y1, 'DSM', np.percentile(dsm[dsm > -999], [1, 99]).round(1), '地面の点がある升', round(float((n > 0).mean()), 2), '反射', np.percentile(inten[n > 0], [5, 50, 95]).round())
