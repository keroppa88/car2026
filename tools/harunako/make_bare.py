"""榛名湖: 下草(ササ)を生やさない所の絵 map/harunako-bare.png を作りなおす。舗装(濃いアスファルト・古いアスファルト)と土の道・砂地に、葉がかぶらない幅 1m を足す。
もとの絵(1.6m ます)の白い所もそのまま残す。何度動かしても同じ結果になる(もとの絵は git の 7885662 の版)。 動かし方: python3 tools/harunako/make_bare.py"""
import cv2, numpy as np, subprocess
old = cv2.imdecode(np.frombuffer(subprocess.run(['git', 'show', '7885662:map/harunako-bare.png'], capture_output=True, check=True).stdout, np.uint8), 0)
P, M = cv2.imread('map/harunako-paint.png', -1), cv2.imread('map/harunako-mark.png', -1); H, W = M.shape[:2]
pave = ((P > 60).any(2) | (M[..., 1] > 60)).astype(np.uint8) * 255   # 塗り 4 種と、目印の G(古いアスファルト)
out = cv2.dilate(pave, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))) | cv2.resize(old, (W, H), interpolation=cv2.INTER_NEAREST)
cv2.imwrite('map/harunako-bare.png', out); print(out.shape, '草なし', round((out > 90).mean() * 100, 2), '% もと', round((old > 90).mean() * 100, 2), '%')
