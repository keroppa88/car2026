#!/bin/bash
# 図郭を1枚ずつ: 落とす → 図郭全体を格子にする(--full)→ 消す。出力があるものは飛ばす
T=/home/claude/car2026/tools/tokyo_dsm
for s in "$@"; do
  out=/home/claude/dsm_full/$s.npz; [ -f "$out" ] && continue
  d=/home/claude/dl/$s; mkdir -p "$d"
  code=$(curl -sS --retry 3 -o "$d/$s.zip" -w "%{http_code}" "https://gic-tokyo.s3.ap-northeast-1.amazonaws.com/2024/dig/lp/$s.zip")
  if [ "$code" != 200 ]; then echo "$s なし($code)"; rm -rf "$d"; continue; fi
  unzip -o -q "$d/$s.zip" -d "$d" || { echo "$s 展開失敗"; rm -rf "$d"; continue; }
  las=$(ls "$d"/*.las | head -1)
  (cd "$T" && python3 -I las_grid.py "$las" tokyo-elevated.osm.gz "$out" --full 2>&1 | grep -v Warn | tail -1 | cut -c1-80)
  rm -rf "$d"
done
