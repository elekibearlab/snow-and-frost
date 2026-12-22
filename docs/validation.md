# 検証記録と成果物

担当: Codex（GPT-6、このセッション）。実装・数値調整・画像確認・撮影を実施。別モデル・サブエージェントへの委譲なし。
作業日は 2026-12-23。アプリ自身のリポジトリだけに保存した。

## 確認したこと

- `npm run typecheck`、`npm test`（6件）、`npm run format:check`、`npm run build` が成功。
- `npm install` / `npm install --package-lock-only` が成功し、依存関係の監査は脆弱性0件。
- Node の `npm run headless` で全5種の PNG と冬用の結晶テクスチャデータを生成。
- 結晶の比較画像を目視し、六角板、角の育った板、広い枝、細い枝、横枝が出る樹枝の違いと六方向の対称性を確認した。氷の形を描いた画像や枝の線分を生成規則に入れていない。
- 霜1粒の6000ステップで6本の主枝と横枝、窓の1400ステップで四辺と傷の芽からの成長を画像確認。
- 冬の1200ステップで、霜越しに夜景・月・雪・針葉樹・小屋の灯りが見えることを画像確認。
- ブラウザでプリセット選択、再生/一時停止、窓への変更、レイヤートグル、日本語切替、390px幅の横はみ出しを検査した。
- 同じGPUでリセット後120ステップの数値場は完全一致した。Canvas2D合成の画素は一部に最大1/255の丸め差がある。画素のbit一致とは区別する。
- 各画面のMP4は1920×1080、30fps、300フレーム、10秒をffprobeで検査した。結果は [video-validation.json](video-validation.json)。

GPU: NVIDIA GeForce RTX 5070 / ANGLE D3D11。512×512で60ステップが約14ms（初回測定。描画・スクリーンショット時間を含まない）。
CPU/GPU比較は48×48・120ステップ、雑音ありの2モード。pの最大差は1粒0.00000808、窓0.00000635、Tの最大差は0.00000364以下。

数値記録:

- [結晶の停止条件とセル数](crystal-metrics.json)
- [霜1粒](frost-single-metrics.json) / [窓](frost-window-metrics.json)
- [GPU/CPU比較と速度](gpu-validation.json)
- [UIとリセット再現性](ui-validation.json)

## 修正したこと・制約

- 初版の樹枝と星が似ていたため、樹枝を原典Fig.12のμ=.04に変更。画像を育て直し、横枝を確認した。
- 板の角から枝が出る設定はρ=.4を選び、18000から30000ステップまで延長した。原典の図と同じ大きさ・終了時間ではない。
- 原典Fig.13のα/θとγには本文と付録の不一致がある。採用した値と理由を [spec.md](spec.md) に記載した。
- Kobayashiの出版社PDFは取得できなかったため、依頼の典型値と、MOOSE / deal.IIの対応式を照合した。原図の再現を検証したものではない。
- 窓の芽の配置・固定方位場・雑音量はこのアプリの設定。方位の発展と粒界エネルギーまでは計算しない。
- 霜を長く育てすぎると画面の大部分を覆う。冬の初版6000ステップは夜景が見えなくなったため1200に変更し、縁のハイライトと不透明度を抑えた。
- 冬では正方形の霜の画像を横長の窓へ合わせる。霜の単独画面は正方形を保つ。
- 撮影中に開発サーバーのHMRで読み込み直しが入ったため、最終の3本はビルド済みプレビュー（5200番）で最初から撮り直した。
- UIで大きくなっていた説明札はCSS Modulesの重複読み込みが原因だった。重複を削除し、日英・モバイルの画像を撮り直した。
- 動画はローカルの `docs/videos/` に保存し、Gitには入れない。ソース・PNG・検査記録・結晶データはGitに保存する。remoteは設定せず、pushしていない。

## 再撮影

```bash
npm run headless
npm run build
# 別ターミナル:
npm run preview -- --host 127.0.0.1 --port 5200
# 撮影側（PowerShell）:
$env:ORIGIN='http://127.0.0.1:5200'
npm run shots
npm run verify:ui
npm run capture -- --screen crystal --steps 24
npm run capture -- --screen frost --steps 20
npm run capture -- --screen winter --steps 4
node scripts/review.mjs
```

GPU比較の `npm run verify:gpu` は `/src/` の検証用importを使うため、開発サーバー5199番に接続する（上のORIGINを解除して使う）。

## 画像・動画の全パス

すべてアプリのルート `tools/samples/snow-and-frost/` からの相対パス。

| 内容                        | パス                                                                                                       |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 結晶5種の比較               | [docs/images/crystal-contact-sheet.png](images/crystal-contact-sheet.png)                                  |
| 樹枝                        | [docs/images/crystal-fern.png](images/crystal-fern.png)                                                    |
| 広い枝の星                  | [docs/images/crystal-stellar.png](images/crystal-stellar.png)                                              |
| 六角板                      | [docs/images/crystal-plate.png](images/crystal-plate.png)                                                  |
| 板の角から枝                | [docs/images/crystal-sectored.png](images/crystal-sectored.png)                                            |
| 細い枝                      | [docs/images/crystal-needles.png](images/crystal-needles.png)                                              |
| 格子の説明                  | [docs/images/crystal-lattice.png](images/crystal-lattice.png)                                              |
| 蒸気表示                    | [docs/images/crystal-vapor.png](images/crystal-vapor.png)                                                  |
| 霜1粒                       | [docs/images/frost-single.png](images/frost-single.png)                                                    |
| 霜1粒の温度                 | [docs/images/frost-single-temperature.png](images/frost-single-temperature.png)                            |
| 窓の霜                      | [docs/images/frost-window.png](images/frost-window.png)                                                    |
| 窓の温度                    | [docs/images/frost-window-temperature.png](images/frost-window-temperature.png)                            |
| 冬の合成                    | [docs/images/winter.png](images/winter.png)                                                                |
| 日本語UI                    | [docs/images/ui-ja.png](images/ui-ja.png)                                                                  |
| 英語UI                      | [docs/images/ui-en.png](images/ui-en.png)                                                                  |
| モバイル日本語              | [docs/images/ui-mobile-ja.png](images/ui-mobile-ja.png)                                                    |
| 動画の3時点比較             | [docs/images/video-contact-sheet.png](images/video-contact-sheet.png)                                      |
| 結晶動画の0/149/299フレーム | `docs/images/film-crystal-000.png`, `docs/images/film-crystal-149.png`, `docs/images/film-crystal-299.png` |
| 霜動画の0/149/299フレーム   | `docs/images/film-frost-000.png`, `docs/images/film-frost-149.png`, `docs/images/film-frost-299.png`       |
| 冬動画の0/149/299フレーム   | `docs/images/film-winter-000.png`, `docs/images/film-winter-149.png`, `docs/images/film-winter-299.png`    |
| 結晶10秒                    | [docs/videos/crystal.mp4](videos/crystal.mp4)                                                              |
| 霜10秒                      | [docs/videos/frost.mp4](videos/frost.mp4)                                                                  |
| 冬10秒                      | [docs/videos/winter.mp4](videos/winter.mp4)                                                                |

各動画の同じ場所に `<画面>.settings.json` があり、撮影のステップ数と初期モードを記録している。
