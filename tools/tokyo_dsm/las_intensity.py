# 東京都の点群(LAS)の「反射の強さ」(intensity)を 0.5m の格子にする。地面(分類2)の点の平均
#  白いペンキ(横断歩道・停止線・車線)は強く、アスファルトは弱く返る。格子は las_grid.py(--full)と同じ並び
# 使い方: python3 -I las_intensity.py <LAS> <同じ図郭の dsm_full の npz> <出力 npz>
# 東京都 区部点群データ(CC BY 4.0)
import sys
import numpy as np, laspy
las_path, ref_path, out_path = sys.argv[1:4]
ref = np.load(ref_path); e0, n0, c = float(ref['e0']), float(ref['n0']), float(ref['cell']); H, W = ref['top'].shape
las = laspy.read(las_path)
X = np.asarray(las.x); Y = np.asarray(las.y); I = np.asarray(las.intensity).astype(np.float32); C = np.asarray(las.classification)
m = C == 2
ix = ((X[m] - e0) / c).astype(int); iy = ((n0 - Y[m]) / c).astype(int)
ok = (ix >= 0) & (ix < W) & (iy >= 0) & (iy < H); idx = iy[ok] * W + ix[ok]
S = np.zeros(H * W, np.float32); K = np.zeros(H * W, np.uint16)
np.add.at(S, idx, I[m][ok]); np.add.at(K, idx, 1)
inten = np.where(K > 0, S / np.maximum(K, 1), 0).astype(np.uint16).reshape(H, W)   # 0 = 点なし
np.savez_compressed(out_path, inten=inten, e0=e0, n0=n0, cell=c)
print(f'{out_path}: 点のあるマス {np.mean(K > 0) * 100:.0f}%')
