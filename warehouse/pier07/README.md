# 夜の倉庫街（PIER 07）

雨と水しぶき、波紋を追加した最終版（e0db3f4e2bd2dc431e1331b541f39ff4e3336167）。通常のゲームからは読み込まない。

復元する場合はリポジトリのルートで以下を実行する。

```sh
cp warehouse/pier07/pier.js js/pier.js
cp warehouse/pier07/pier07.png picture/pier07.png
git apply warehouse/pier07/restore.patch
```

メニューが変更されてパッチが適用できない場合は、差分を参照して index.html の OTHERS 登録と起動分岐を戻す。
