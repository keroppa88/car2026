# ナナカマドを 16 種類に増やす: python3 tools/trees/rowans.py 実の絵.png 花の絵.png
# → picture/wakkanai/rowans.webp(4 × 4 ます、1 ます 512)。利用者の 2 枚の絵の葉のまとまりを、形の違う 16 の木に植え直す。幹と枝は描く。
import sys, os, cv2, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.argv, args = [sys.argv[0], sys.argv[1], sys.argv[2], '/tmp'], sys.argv[1:]
src = open(os.path.join(HERE, 'nanakamado.py')).read().split('\nA, B, out = ')[0]
def load(red, white):   # 実・花をどれだけ葉の色へ寄せるか
    s = src.replace('rgb * (1 - .55 * red[..., None]) + calm * .55 * red', f'rgb * (1 - {red} * red[..., None]) + calm * {red} * red').replace('rgb * (1 - .42 * white[..., None]) + dim * .42 * white', f'rgb * (1 - {white} * white[..., None]) + dim * {white} * white')
    if white > .9: s = s.replace("dim = np.array([.42, .56, .54])", "dim = leaf * 1.25")
    g = {}; exec(s, g); return g['cut'](args[0], 572, (298, 372, 455), 1), g['cut'](args[1], 590, (246, 296, 530), 2)
fruit, flower = load(.55, .42); few, _ = load(.86, .42); plainA, plainB = load(1., 1.)
def crown(im, low):   # 葉の部分だけ。候補の点(向き・ふちからの深さ)
    im = im.copy(); im[low:, :, 3] = 0; im = cv2.resize(im, None, fx=1.06, fy=1.06, interpolation=cv2.INTER_CUBIC); m = (cv2.morphologyEx((im[..., 3] > .5).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((15, 15))))
    k, lab, st, ce = cv2.connectedComponentsWithStats(m); b = 1 + st[1:, 4].argmax(); m = (lab == b).astype(np.uint8); d = cv2.distanceTransform(m, cv2.DIST_L2, 5); cx, cy = ce[b]
    y, x = np.mgrid[6:im.shape[0]:7, 6:im.shape[1]:7]; y, x = y.ravel(), x.ravel(); hsv = im[..., :3].max(2) - im[..., :3].min(2); wood = cv2.blur(((hsv < .09) & (im[..., 3] > .5) & (im[..., :3].mean(2) < .5)).astype(np.float32), (41, 41)); o = (d[y, x] > 5) & (wood[y, x] < .16); y, x = y[o], x[o]
    return im, x, y, np.arctan2(y - cy, x - cx), d[y, x]
S = {'fruit': crown(fruit, 455), 'few': crown(few, 455), 'leaf': crown(plainA, 455), 'flower': crown(flower, 505), 'green': crown(plainB, 505)}
N = 512
def patch(R, r):   # 葉のぎざぎざの切り口
    n = 2 * r + 1; y, x = np.mgrid[-r:r + 1, -r:r + 1] / r; a = np.arctan2(y, x); f = sum(R.uniform(-1, 1) * np.cos(k * a + R.uniform(0, 7)) / k ** .7 for k in range(2, 7)) * .09
    g = cv2.GaussianBlur(R.uniform(-1, 1, (n, n)).astype(np.float32), (0, 0), 2.2); g /= g.std(); return np.clip((.80 + f + g * .10 - np.hypot(x, y)) * r / 2.2, 0, 1).astype(np.float32)
def over(C, P, a, x, y):   # C に P を重ねる
    h, w = a.shape; x0, y0 = max(0, x), max(0, y); x1, y1 = min(N, x + w), min(N, y + h)
    if x1 <= x0 or y1 <= y0: return
    q = a[y0 - y:y1 - y, x0 - x:x1 - x, None]; p = P[y0 - y:y1 - y, x0 - x:x1 - x]; c = C[y0:y1, x0:x1]; al = q + c[..., 3:] * (1 - q)
    c[..., :3] = np.where(al > 1e-4, (p * q + c[..., :3] * c[..., 3:] * (1 - q)) / np.maximum(al, 1e-4), p); c[..., 3:] = al
def limb(L, R, pts, w0, w1, tone):   # 先細りの幹・枝。左が明るい
    Z = 4; t = np.linspace(0, 1, 40)[:, None]; p = np.array(pts, float); k = len(p) - 1; from math import comb
    c = sum(comb(k, i) * (1 - t) ** (k - i) * t ** i * p[i] for i in range(k + 1)); m = np.zeros((N * 2, N * 2), np.uint8); hi = m.copy()
    for i in range(39):
        w = w0 + (w1 - w0) * i / 39; a, b = [(int(q[0] * 2 * 16), int(q[1] * 2 * 16)) for q in (c[i], c[i + 1])]; cv2.line(m, a, b, 255, max(1, round(w * 2)), cv2.LINE_AA, 4)
        if w > 3: o = int(w * .5 * 16); cv2.line(hi, (a[0] - o, a[1]), (b[0] - o, b[1]), 255, max(1, round(w * .7)), cv2.LINE_AA, 4)
    s = lambda q: cv2.resize(q, (N, N), interpolation=cv2.INTER_AREA).astype(np.float32) / 255; a, h = s(m), s(hi)[..., None]
    g = cv2.GaussianBlur(R.uniform(-1, 1, (N, N)).astype(np.float32), (0, 0), sigmaX=.8, sigmaY=3); g = (g / g.std())[..., None]; col = np.array(tone) * (1 + g * .13) * (1 + h * .55); over(L, col.astype(np.float32), a, 0, 0)
GREY, BROWN = (.24, .235, .23), (.27, .30, .33)
# (葉の絵, 樹冠のだ円 [中心x, 中心y, 横半径, 縦半径](0〜1、y は上から), 幹の本数, 根元からの傾き, 幹の太さ, 色合い [青, 緑, 赤])
T = [
  ('fruit',  [(.50, .36, .37, .30), (.50, .52, .43, .17)], 3, 0, 11, (1, 1, 1)),             # もとの絵に近い、株立ち
  ('flower', [(.50, .38, .40, .34), (.40, .56, .28, .16)], 1, 0, 17, (1, 1, 1)),             # もとの絵に近い、丸い一本立ち
  ('few',    [(.48, .24, .20, .20), (.52, .46, .27, .25)], 1, 14, 13, (.96, 1.0, .98)),      # 縦に細長い
  ('green',  [(.36, .44, .27, .25), (.66, .33, .25, .25)], 2, 0, 13, (1, .98, 1.04)),        # 二股で、こぶが 2 つ
  ('fruit',  [(.52, .50, .44, .21), (.45, .38, .26, .18)], 4, 0, 9, (1, .98, 1.06)),         # 低く横に広い
  ('flower', [(.50, .28, .24, .22), (.44, .47, .33, .20)], 2, -10, 12, (.98, 1.03, .97)),    # 三角形に近い
  ('leaf',   [(.55, .33, .30, .27), (.38, .52, .26, .16)], 1, 22, 14, (1.02, 1.02, .98)),    # 風で片側へ寄った形
  ('few',    [(.50, .40, .33, .33)], 3, 0, 10, (.95, .99, 1.04)),                            # 丸い。少し黄ばむ
  ('green',  [(.50, .20, .17, .16), (.40, .38, .24, .17), (.60, .50, .28, .18)], 1, -8, 13, (1, 1, 1)),   # 段になった枝ぶり
  ('fruit',  [(.36, .36, .25, .26), (.62, .46, .29, .24)], 2, 0, 12, (1.0, .96, 1.02)),      # 左が高い
  ('flower', [(.50, .48, .40, .24), (.60, .32, .24, .20)], 3, 0, 10, (1.02, .97, .98)),      # 右が高い株立ち
  ('leaf',   [(.50, .34, .22, .26), (.50, .52, .26, .18)], 1, 0, 11, (.97, 1.05, .98)),      # 若い木。ほっそり
  ('few',    [(.42, .30, .27, .22), (.60, .44, .32, .22), (.34, .52, .22, .14)], 2, 16, 13, (1, 1, 1.02)),  # くずれた形
  ('fruit',  [(.52, .30, .28, .25), (.52, .52, .32, .16)], 1, -16, 15, (.95, .95, .96)),     # 一本立ちの実
  ('green',  [(.50, .44, .44, .26)], 4, 0, 9, (.98, 1.0, 1.02)),                             # 平たい傘
  ('few',    [(.56, .26, .22, .20), (.40, .44, .26, .22), (.66, .50, .20, .16)], 3, -6, 10, (1.0, 1.0, 1.03)),  # すき間の多い形
]
def tree(k):
    kind, lobes, stems, lean, thick, tint = T[k]; R = np.random.default_rng(700 + k); im, sx, sy, sa, sd = S[kind]; C = np.zeros((N, N, 4), np.float32); M = np.zeros((N, N), np.uint8)
    y, x = np.mgrid[:N, :N] / N; wob = cv2.resize(R.uniform(-1, 1, (7, 7)).astype(np.float32), (N, N), interpolation=cv2.INTER_CUBIC) * .22
    for (a, b, u, v) in lobes: M |= (((x - a) / u) ** 2 + ((y - b) / v) ** 2 < 1 + wob).astype(np.uint8)
    M[:7] = 0; M[:, :7] = 0; M[:, -7:] = 0; d = cv2.distanceTransform(M, cv2.DIST_L2, 5); ys, xs = np.where(M); cx, cy = xs.mean(), ys.mean(); low = ys.max()
    pts = []; want = 230 if k != 15 else 120   # 葉のまとまりの置き場所
    for _ in range(9000):
        i = R.integers(len(xs)); px, py = xs[i], ys[i]; gap = 15 if k != 15 else 24
        if d[py, px] > 11 and all((px - a) ** 2 + (py - b) ** 2 > gap * gap for a, b in pts): pts.append((px, py))
        if len(pts) >= want: break
    pts = [pts[i] for i in R.permutation(len(pts))]
    def leaves(some, dark=1.):
        for px, py in some:
            a = np.arctan2(py - cy, px - cx); dep = min(d[py, px], sd.max() - 8); flip = R.random() < .35; want_a = (np.pi - a + np.pi) % (2 * np.pi) - np.pi if flip else a
            da = np.abs((sa - want_a + np.pi) % (2 * np.pi) - np.pi); sc = da / .45 + np.abs(sd - dep) / 7 + R.uniform(0, 1.1, len(sa)); j = sc.argmin(); r = int(R.integers(24, 38)); q = patch(R, r); X, Y = sx[j], sy[j]
            P = cv2.copyMakeBorder(im, r, r, r, r, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0))[Y:Y + 2 * r + 1, X:X + 2 * r + 1]
            if flip: P = P[:, ::-1]
            over(C, P[..., :3] * dark * R.uniform(.90, 1.08), P[..., 3] * q, px - r, py - r)
    n = len(pts); leaves(pts[:int(n * .45)], .74)
    bark = BROWN if kind in ('flower', 'green') else GREY; foot = N - 3; L = np.zeros((N, N, 4), np.float32); reach = low - 6
    for s in range(stems):
        o = (s - (stems - 1) / 2); bx = N / 2 + o * thick * .75; fork = (cx + o * 58 + lean, cy + (low - cy) * .15); mid = (bx + (fork[0] - bx) * .25 - lean * .6 + R.uniform(-5, 5), (foot + low) / 2)
        limb(L, R, [(bx, foot), mid, ((mid[0] + fork[0]) / 2 + R.uniform(-8, 8), low - 20), fork], thick * R.uniform(.85, 1.1), thick * .42, bark)
        for b in range(5 if stems > 2 else 9):   # 枝は葉のまとまりへ向かう
            tx, ty = pts[R.integers(n)]; u = R.uniform(.45, .95); st = (bx + (fork[0] - bx) * u ** 1.4, foot + (fork[1] - foot) * u)
            if ty < st[1] + 5: limb(L, R, [st, ((st[0] + tx) / 2, st[1] - (st[1] - ty) * .3), (tx, ty)], thick * .36, 1., bark)
    over(C, L[..., :3], L[..., 3], 0, 0); leaves(pts[int(n * .45):])
    if kind == 'flower':   # 花: くすんだ白の小さな房を、日の当たる側へまばらに(目立ちすぎないように)
        for px, py in pts[:34]:
            if d[py, px] < 14 or C[py, px, 3] < .9: continue
            for _ in range(int(R.integers(7, 13))):
                qx, qy = px + R.normal(0, 4.6), py + R.normal(0, 2.4); t = R.uniform(.82, 1.05); m = np.zeros((9, 9), np.float32); cv2.circle(m, (4, 4), int(R.integers(1, 4)), 1, -1, cv2.LINE_AA); over(C, np.ones((9, 9, 3), np.float32) * np.array([.64, .76, .77], np.float32) * t, m * .8, int(qx) - 4, int(qy) - 4)
    C[..., :3] *= np.array(tint)
    # ふちの色を外へのばす(縮めた時に黒がにじまない)
    al = C[..., 3]; al[al < .06] = 0; solid = al > .5; rgb = C[..., :3]
    lab = cv2.distanceTransformWithLabels((~solid).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]; pal = np.zeros((lab.max() + 1, 3), np.float32); pal[lab[solid]] = rgb[solid]; rgb = np.where(solid[..., None], rgb, pal[lab])
    return (np.clip(np.dstack([rgb, al]), 0, 1) * 255).round().astype(np.uint8)
A = np.vstack([np.hstack([tree(r * 4 + c) for c in range(4)]) for r in range(4)])
from PIL import Image
out = os.path.join(HERE, '../../picture/wakkanai/rowans.webp'); Image.fromarray(cv2.cvtColor(A, cv2.COLOR_BGRA2RGBA)).save(out, quality=86, alpha_quality=95, exact=True, method=6); print(os.path.getsize(out))
a = A[..., 3:] / 255.; cv2.imwrite('/tmp/rowans.jpg', (A[..., :3] * a + np.array([205, 190, 175]) * (1 - a)).astype(np.uint8)[::1, ::1])
