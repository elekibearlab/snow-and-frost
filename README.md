# Snow & Frost

雪の結晶と窓の霜を、２種類の局所ルールから育てるブラウザアプリです。
Vite + React + TypeScript。計算・描画には WebGPU が必要です。未対応環境には必要な旨を表示します。

[English](README.en.md)

```bash
npm install
npm run dev
```

`http://127.0.0.1:5199/` を開きます。Node.js 24 以上を使用してください。

- `#crystal`: Gravner–Griffeath の２次元六角格子。５プリセット、蒸気表示、格子拡大。
- `#crystal3`: 201×201×101の3次元六角格子。板・樹枝・中空の柱・面がくぼむ柱。マウスで回転、ホイールで拡大。
- `#frost`: Kobayashi のフェーズフィールド。１粒と窓の芽、温度表示。
- `#winter`: 手続き的な夜景、シミュレーションで育てた雪、成長する窓の霜。
- `?lang=en`: 英語 UI。既定は日本語。`?capture=1`: 絵だけを全画面表示。

数値を変えたあとリセットすると、その値から育て直せます。窓モードの選択時は異方性と揺らぎも窓用に戻します。
冬の画面は層を順番に表示でき、「リセット」で霜と雪の時刻を戻せます。
Space 再生／停止、→ 1コマ、R リセット、M 画面切替。窓と冬の初期速度は、4320×2430格子で2ステップ／フレームです。

![結晶の比較](docs/images/crystal-contact-sheet.png)

![冬の絵](docs/images/winter.png)

## 検証と撮影

```bash
npm run typecheck
npm test
npm run format:check
npm run headless
npm run build
```

`headless` は Node だけで５プリセットを育て、`docs/images/crystal-*.png` と比較画像、冬用の `public/crystals.json` を生成します。PNG のセルは正六角形です。アプリの描画で画像を撮るときは、その後 `npm run shots:crystal` を実行します。

開発サーバーを起動し、以下を実行します。Chrome / Edge / Chromium のパスが自動検出されないときは `CHROME_PATH` を指定してください。ffmpeg を PATH に置くか、`FFMPEG_PATH` を指定します。

```bash
npm run verify:gpu
npm run verify:gpu3
npm run shots:crystal
npm run shots
npm run shots:3d
npm run capture -- --screen crystal --seconds 10 --steps 24
npm run capture -- --screen frost --seconds 10 --steps 20
npm run capture -- --screen frost --mode window --seconds 10 --steps 90
npm run capture -- --screen winter --seconds 10 --steps 90
npm run capture -- --screen crystal3 --preset dendrite --steps 0 --warmup 15000
node scripts/review.mjs
```

撮影は 1920×1080 / 30fps。毎フレーム指定ステップを進め、実時間に依存せず PNG を ffmpeg に渡します。
`--out path.mp4`、`--mode single|window`、`--warmup 1000` が使えます。`ORIGIN` 環境変数でサーバー URL、`SOFTWARE_GL=1` でソフトウェア描画に変更できます。
`?manual=1` は通常 UI の自動進行も止める検証用です。

[式・プリセット・原典との差](docs/spec.md) / [検証結果と成果物](docs/validation.md) / [コードガイド](docs/code_guide.md)
