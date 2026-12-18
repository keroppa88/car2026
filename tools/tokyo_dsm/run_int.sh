#!/bin/bash
# 図郭を1枚ずつ: 落とす → 反射の強さの格子 → 消す。出力があるものは飛ばす
T=/home/claude/car2026/tools/tokyo_dsm; mkdir -p /home/claude/dsm_int
for s in "$@"; do
  out=/home/claude/dsm_int/$s.npz; [ -f "$out" ] && continue
  d=/home/claude/dl/i_$s; mkdir -p "$d"
  code=$(curl -sS --retry 3 -o "$d/$s.zip" -w "%{http_code}" "https://gic-tokyo.s3.ap-northeast-1.amazonaws.com/2024/dig/lp/$s.zip")
  if [ "$code" != 200 ]; then echo "$s なし($code)"; rm -rf "$d"; continue; fi
  unzip -o -q "$d/$s.zip" -d "$d" || { echo "$s 展開失敗"; rm -rf "$d"; continue; }
  las=$(ls "$d"/*.las | head -1)
  python3 -I $T/las_intensity.py "$las" /home/claude/dsm_full/$s.npz "$out" 2>&1 | tail -1
  rm -rf "$d"
done
