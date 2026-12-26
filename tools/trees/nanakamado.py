# 利用者の絵(方眼紙の上のナナカマド 2 枚)を切り抜く: python3 tools/trees/nanakamado.py 実の絵.png 花の絵.png 出力フォルダ
# → nanakamado_A〜D.png(A・C = 実、B・D = 花。C・D は形を少し変えた物)。実と花は目立ちすぎないように地味にする(利用者の指示)
import sys, cv2, numpy as np
def cut(path, foot, trunk, seed):   # foot: 根元の y、trunk: 根元ちかくで残す幹の範囲 [x0, x1] と、そこから下だけにする y
    im = cv2.imread(path)[..., :3].astype(np.float32) / 255; h, w = im.shape[:2]; im = im[:foot]; lum = im.mean(2); sat = im.max(2) - im.min(2)
    paper = np.median(im[:40].reshape(-1, 3), 0)
    far = np.abs(im - paper).max(2); al = np.clip((far - .16) / .16, 0, 1)
    al *= np.clip((sat + np.clip(.80 - lum, 0, 1) * 1.2 - .07) / .10, 0, 1)   # 方眼の薄い灰色の線を消す
    al = np.where((far > .5), 1, al)
    x0, x1, y0 = trunk; al[y0:, :x0] = 0; al[y0:, x1:] = 0
    low = np.arange(foot)[:, None] > foot - 85; g0 = im[..., 1] - np.maximum(im[..., 2], im[..., 0]); al[low & ((g0 > .015) | ((im[..., 1] - im[..., 0]) > .10))] = 0   # 根元の草
    k, lab, st, _ = cv2.connectedComponentsWithStats((al > .4).astype(np.uint8), connectivity=8); big = np.isin(lab, [i for i in range(1, k) if st[i, 4] > 60]); al *= cv2.dilate(big.astype(np.uint8), np.ones((3, 3)))
    solid = al > .95; rgb = im.copy()   # ふちの紙の色を、内側の色で置きかえる
    for _ in range(6):
        n = cv2.blur(solid.astype(np.float32), (3, 3)); c = cv2.blur(rgb * solid[..., None], (3, 3)) / np.maximum(n, 1e-4)[..., None]; new = (~solid) & (n > 0); rgb[new] = c[new]; solid |= new
    b, g, r = rgb[..., 0], rgb[..., 1], rgb[..., 2]; up = np.arange(foot)[:, None] < y0
    red = np.clip((r - g - .06) / .12, 0, 1) * up            # 赤い実: 色を 6 割ほど葉へ寄せる
    white = np.clip((np.minimum(np.minimum(r, g), b * 1.12) - .60) / .14, 0, 1) * up   # 白い花: 明るさを抑える
    leaf = np.median(rgb[(al > .9) & (g > r) & (g > b * 1.2)], 0)
    l = rgb.mean(2, keepdims=True); calm = leaf * (l / leaf.mean()) * .92
    rgb = rgb * (1 - .55 * red[..., None]) + calm * .55 * red[..., None]
    dim = np.array([.42, .56, .54]); rgb = rgb * (1 - .42 * white[..., None]) + dim * .42 * white[..., None]
    return np.dstack([np.clip(rgb * .88, 0, 1), cv2.erode(al.astype(np.float32), np.ones((2, 2)))])
def bend(im, seed):   # 形違い: 葉のまとまりを大きくゆらし、少し縦長に
    h, w = im.shape[:2]; R = np.random.default_rng(seed); f = lambda: cv2.resize(R.uniform(-1, 1, (3, 3)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
    y, x = np.mgrid[:h, :w].astype(np.float32); hold = np.clip((h * .80 - y) / (h * .3), 0, 1)
    out = cv2.remap(im.astype(np.float32), x[:, ::-1] + f() * w * .045 * hold, y + f() * h * .030 * hold, cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0)); return cv2.resize(out, (int(w * .90), h), interpolation=cv2.INTER_AREA)
A, B, out = cut(sys.argv[1], 572, (298, 372, 455), 1), cut(sys.argv[2], 590, (246, 296, 530), 2), sys.argv[3]
for n, im in (('A', A), ('B', B), ('C', bend(A, 5)), ('D', bend(B, 8))):
    ys, xs = np.where(im[..., 3] > .4); im = im[ys.min():ys.max() + 1, xs.min():xs.max() + 1]; im = (np.clip(im, 0, 1) * 255).round().astype(np.uint8)
    cv2.imwrite(f'{out}/nanakamado_{n}.png', im); print(n, im.shape)
