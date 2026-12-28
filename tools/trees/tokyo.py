"""TOKYO の街路樹の絵(4×4 ます)。利用者の絵(赤城山・榛名湖の trees.webp)を、描き足さずに使う。
イチョウは同じ絵の枝葉を円すい形に整え、葉の色だけを黄色にしたもの。松は色を深くしたもの。
動かし方: python3 tools/trees/tokyo.py → picture/tokyo/trees.webp"""
import cv2, numpy as np
A, H = (cv2.imread(f'picture/{n}/trees.webp', -1).astype(np.float32) for n in ('akagi', 'harunako')); N = 512
cell = lambda im, k: im[(k // 4) * N:(k // 4 + 1) * N, (k % 4) * N:(k % 4 + 1) * N].copy()
def leafy(c):   # 葉の画素(0〜1)。幹・枝の茶色は残す
    h = cv2.cvtColor(np.clip(c[:, :, :3], 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV).astype(np.float32); return np.clip((h[:, :, 0] - 22) / 8, 0, 1) * np.clip((h[:, :, 1] - 40) / 40, 0, 1)
def tint(c, lo, hi, pw=1.0, keep=.15, foot=1.0):   # 葉を、暗い所 lo → 明るい所 hi(RGB)の色へ
    m = leafy(c)[:, :, None]; m[int(N * foot):] = 0; v = c[:, :, :3].max(2); a = c[:, :, 3] > 60; q = np.percentile(v[a & (m[:, :, 0] > .5)], [4, 97]); t = (np.clip((v - q[0]) / (q[1] - q[0]), 0, 1) ** pw)[:, :, None]
    new = np.array(lo[::-1], np.float32) * (1 - t) + np.array(hi[::-1], np.float32) * t; c[:, :, :3] = c[:, :, :3] * (1 - m) + (new * (1 - keep) + c[:, :, :3] * keep) * m; return c
def cone(c, wide, base=.30, top=.10, squash=1.0):
    """行ごとに横の大きさだけを変えて、円すい形に(てっぺんは細く、下から 3 割ほどがいちばん広い)"""
    a = c[:, :, 3] > 60; ys = np.flatnonzero(a.any(1)); y0, y1 = ys[0], ys[-1]; mid = np.mean(np.flatnonzero(a[y1 - 30])); L = np.zeros(N); R = np.zeros(N)
    for y in ys: x = np.flatnonzero(a[y]); L[y], R[y] = max(4, mid - x[0]), max(4, x[-1] - mid)
    k = 41; g = lambda v: np.convolve(np.pad(np.maximum.reduce([np.roll(v, s) for s in range(-14, 15)]), k // 2, mode='edge'), np.ones(k) / k, 'valid'); L, R = g(L), g(R); u = (np.arange(N) - y0) / (y1 - y0)
    prof = np.where(u < 1 - base, top + (1 - top) * np.clip(u / (1 - base), 0, 1) ** .72, 1 - .42 * np.clip((u - (1 - base)) / .14, 0, 1)); prof *= 1 + .05 * np.sin(u * 31) + .04 * np.sin(u * 17 + 1)
    mx, my = np.meshgrid(np.arange(N, dtype=np.float32), np.arange(N, dtype=np.float32)); d = mx - N / 2; t = wide * N / 2 * prof; w = np.clip((u - .80) / .06, 0, 1)   # 幹の所は変えない
    sl, sr = L / t * (1 - w) + w, R / t * (1 - w) + w; sx = np.where(d < 0, mid + d * sl[:, None], mid + d * sr[:, None]); p = c.copy(); p[:, :, :3] *= c[:, :, 3:] / 255
    o = cv2.remap(p, sx.astype(np.float32), my, cv2.INTER_LINEAR, borderValue=0); al = np.maximum(o[:, :, 3:], 1); o[:, :, :3] = np.clip(o[:, :, :3] * 255 / al, 0, 255); return o
def slim(c, k):   # 横だけ縮める(幹の根元を真ん中に)
    M = np.float32([[k, 0, N / 2 * (1 - k)], [0, 1, 0]]); p = c.copy(); p[:, :, :3] *= c[:, :, 3:] / 255; o = cv2.warpAffine(p, M, (N, N), flags=cv2.INTER_AREA); al = np.maximum(o[:, :, 3:], 1); o[:, :, :3] = np.clip(o[:, :, :3] * 255 / al, 0, 255); return o
GOLD = dict(lo=(120, 78, 12), hi=(246, 205, 62), pw=.8, keep=.10, foot=.82); PINE = dict(lo=(18, 30, 16), hi=(92, 112, 58), pw=1.1)
S = [cell(H, 8), cell(H, 9), cell(H, 2), cell(H, 4), cell(A, 0), slim(cell(H, 7), .84), slim(cell(H, 6), .86), cell(H, 5),
     tint(cone(cell(H, 5), .62), **GOLD), tint(cone(cell(A, 10), .56), **GOLD), tint(cone(cell(H, 3), .60), **GOLD), tint(cell(H, 11), **PINE), cell(A, 3), cell(A, 12), cell(A, 13), cell(A, 7)]
out = np.zeros((N * 4, N * 4, 4), np.float32)
for k, c in enumerate(S): out[(k // 4) * N:(k // 4 + 1) * N, (k % 4) * N:(k % 4 + 1) * N] = c
cv2.imwrite('picture/tokyo/trees.webp', np.clip(out, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88])   # このあと 1160 × 1160 に縮めて使う(木を 0.8 倍にした分も)
k = out[:, :, 3:] / 255; cv2.imwrite('/tmp/tk/trees.png', cv2.resize((out[:, :, :3] * k + np.array([235, 215, 190]) * (1 - k)).astype(np.uint8), (1000, 1000), interpolation=cv2.INTER_AREA))
