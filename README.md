# ちいかわタウン

ちいかわ・ハチワレ・うさぎ・モモンガを操作し、草原の町を歩いたり車で走ったりするブラウザゲームの試作。

- 遊ぶ: `prototype/dist/index.html` をブラウザで開く（先に下の手順でビルドする）
- 今後の予定: [`docs/roadmap.md`](docs/roadmap.md)
- 目指す状態: [`docs/product/product-1.0.md`](docs/product/product-1.0.md)（草案）

## はじめかた

Node.js 22以上が必要。

```sh
cd prototype
npm install
npm run build          # dist/index.html を作る
npm test               # 計算のテスト（1秒ほど）
npm run test:browser   # ブラウザでの操作確認（数分。先にビルドする）
```

ブラウザでの操作確認には、Playwrightの `chrome-headless-shell` を使う。
別のChromeを使うときは、環境変数 `CHROME` に実行ファイルの場所を指定する。

## フォルダー

| 場所 | 内容 |
| --- | --- |
| `prototype/` | ゲーム本体。くわしくは [`prototype/README.md`](prototype/README.md) |
| `assets/models/` | 3Dモデル（`.glb` と編集用の `.blend`、テクスチャの `.png`） |
| `scripts/modeling/` | 3Dモデルを作るスクリプト |
| `scripts/` | 参考画像を集める道具。使い方は各ファイルの先頭にある |
| `docs/` | 目標、ロードマップ、開発の進め方 |
| `tickets/` | 作業チケット |

`a.zip`〜`c.zip` は参考画像で、Gitでは管理していない。

## 権利について

キャラクターの権利は原作者側にある。
公開や配布の前に、許諾やガイドラインの確認が必要。
