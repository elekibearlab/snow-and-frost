# 検証記録と成果物（第2段階）

担当: Codex（GPT-6、このセッション）。2026-12-23。サブエージェントへの委譲なし。
変更は `tools/samples/snow-and-frost/` 内のみ。remoteなし、pushなし。第1段階の画像と動画は同名で更新した。

## 修正と画像確認

- 結晶5種の数値は変更していない。停止ステップ・半径・凍結セル数も第1段階と一致。比較画像で六方向の対称と5種の形の違いを確認。氷の量cの色の飽和を抑え、筋と板の模様を残した。
- 水蒸気は六角セルを一つずつ塗る背景をやめ、表示画素から逆変換・補間した連続の色面に変更。ρと未付着セルの最小値で色域を取り直した。樹枝4000ステップの画像で横縞がなく、枝の間が低濃度、外へ突き出た先端の外側が高濃度であることを確認。
- 拡大は六角形の範囲に変更。成長に合わせて範囲を広げて先端を追い、凍ったマス・黄色のふち・水蒸気の濃淡を見せる。撮影は樹枝4000ステップ。
- 窓は4320×2430の16:9計算を1920×1080へ縮小表示。四辺144個の芽と6本の曲がった線状の傷に限定し、中央の孤立した芽を削除。向きθ0の乱数と雑音は残した。
- 窓の初期温度は縁で約0、角で少し低く、中央で1.15。中央では駆動力が弱くなり、負にもなる。27000ステップの中央領域（幅・高さとも中央40%）の凍結率は0%、角の10%×10%の検査領域は約57%。画像で縁から伸びる主軸と密な横枝、空いた中央を確認。
- ε̄=.003、Δx=.009。1920×1080の計算だけでは枝幅がまだ約半分だったため、高解像度化して表示幅を詰めた。表示画素の距離変換による枝幅の中央値は旧22.97px→新6.83px、約29.7%。これは完成画像の見かけの太さの目安で、同じ物理条件の同じ枝を対応させた測定ではない。
- 6000 / 12000 / 18000ステップの窓を並べ、縁から育つ過程を確認。中央に6本枝の星は出さない。1粒の6本の主枝と横枝は維持。
- 霜の色を白〜ごく薄い水色、pによる透明度と小さな界面のハイライトに統一。大きなglowなし。
- 冬は同じ横長の霜を重ね、正方形の引き伸ばしを廃止。木の斜線を削除し、小さな雪の面を持つシルエットに変更。手前6個の結晶を大きく鮮明にし、中景も鮮明、遠景の一部だけぼかす。下側の窓枠に薄い暖色を追加。

## 検査

- `npm run typecheck`、`npm test`（7件）、`npm run format:check`、`npm run build` 成功。
- `npm run headless` で全5種を育て直し、PNGと比較画像を更新。計算パラメータと質量の更新規則は変更なし。
- CPU/GPUは96×64、120ステップ、雑音ありの2モードで比較。pの最大差は1粒0.00000799、窓0.00001938以下。Tの最大差は0.00000507以下。
- GPU: NVIDIA GeForce RTX 5070 / ANGLE D3D11。速度記録22.5ms/60ステップは1粒512×512の計算であり、高解像度の窓の速度ではない。窓は計算負荷が大きく、実時間再生の速さはGPUに依存する。
- UIのプリセット、再生/一時停止、窓への切替、冬のレイヤー、言語切替、390px幅を検査。リセット後の数値場は完全一致。Canvas2D合成の画素は最大1/255の丸め差。
- 最終撮影はビルド済みプレビュー（5200番）で実施。4本とも1920×1080、30fps、300フレーム、10秒、H.264をffprobeで検査。
- MP4から0 / 149 / 299フレームを抽出して保存・比較（圧縮後の映像を確認）。フレーム0はステップ0。窓と冬は90ステップ/フレームで最終26910ステップ、1粒は20、結晶は24。

数値・検査記録:

- [結晶の停止条件とセル数](crystal-metrics.json)
- [霜1粒](frost-single-metrics.json) / [窓](frost-window-metrics.json)
- [表示上の枝幅の比較](branch-width-validation.json)
- [CPU/GPU比較](gpu-validation.json)
- [UIとリセット再現性](ui-validation.json)
- [動画の形式・尺](video-validation.json)

## 数値を探したところ・制約

- 窓のj=4、強い冷却、狭い冷たい帯では太い塊や横枝の乏しい指になった。外部冷却は削除し、初期温度のなだらかな場とδ=.05、j=6を採用。ε̄だけをさらに小さくすると格子の段差が目立ったため、最終は高解像度を使う。
- 原典の典型値から調整した窓の表現であり、現実の窓の温度を推定したものではない。固定Voronoi方位場を使い、粒界の発展は計算しない。詳細と式は [spec.md](spec.md)。
- Kobayashiの出版社PDFが取得できなかった点、原図の再現を検証していない点は第1段階から同じ。原典と照合できた範囲はspec.mdに記載。
- MP4は `docs/videos/` にローカル保存し、Git対象外。ソース、PNG、数値記録はこのアプリのGitに保存する。

## 再撮影

```bash
npm run headless
npm run build
# 別ターミナル
npm run preview -- --host 127.0.0.1 --port 5200
# 撮影側（PowerShell）
$env:ORIGIN='http://127.0.0.1:5200'
npm run shots
npm run verify:ui
npm run capture -- --screen crystal --steps 24
npm run capture -- --screen frost --steps 20
npm run capture -- --screen frost --mode window --steps 90
npm run capture -- --screen winter --steps 90
node scripts/review.mjs
node scripts/measure-branches.mjs
```

`npm run verify:gpu` は `/src/` をimportするため、ORIGINを開発サーバー5199番にして実行する。
`measure-branches.mjs` は第1段階のコミット `6ba71b5` の画像と比較する。

## 画像・動画の全パス

すべてアプリのルート `tools/samples/snow-and-frost/` からの相対パス。

| 内容                     | パス                                                                            |
| ------------------------ | ------------------------------------------------------------------------------- |
| 結晶5種の比較            | [docs/images/crystal-contact-sheet.png](images/crystal-contact-sheet.png)       |
| crystal-fern             | [docs/images/crystal-fern.png](images/crystal-fern.png)                         |
| 成長中の枝先の格子       | [docs/images/crystal-lattice.png](images/crystal-lattice.png)                   |
| crystal-needles          | [docs/images/crystal-needles.png](images/crystal-needles.png)                   |
| crystal-plate            | [docs/images/crystal-plate.png](images/crystal-plate.png)                       |
| crystal-sectored         | [docs/images/crystal-sectored.png](images/crystal-sectored.png)                 |
| crystal-stellar          | [docs/images/crystal-stellar.png](images/crystal-stellar.png)                   |
| 成長中の樹枝と水蒸気     | [docs/images/crystal-vapor.png](images/crystal-vapor.png)                       |
| film-crystal-000         | [docs/images/film-crystal-000.png](images/film-crystal-000.png)                 |
| film-crystal-149         | [docs/images/film-crystal-149.png](images/film-crystal-149.png)                 |
| film-crystal-299         | [docs/images/film-crystal-299.png](images/film-crystal-299.png)                 |
| film-frost-000           | [docs/images/film-frost-000.png](images/film-frost-000.png)                     |
| film-frost-149           | [docs/images/film-frost-149.png](images/film-frost-149.png)                     |
| film-frost-299           | [docs/images/film-frost-299.png](images/film-frost-299.png)                     |
| film-frost-window-000    | [docs/images/film-frost-window-000.png](images/film-frost-window-000.png)       |
| film-frost-window-149    | [docs/images/film-frost-window-149.png](images/film-frost-window-149.png)       |
| film-frost-window-299    | [docs/images/film-frost-window-299.png](images/film-frost-window-299.png)       |
| film-winter-000          | [docs/images/film-winter-000.png](images/film-winter-000.png)                   |
| film-winter-149          | [docs/images/film-winter-149.png](images/film-winter-149.png)                   |
| film-winter-299          | [docs/images/film-winter-299.png](images/film-winter-299.png)                   |
| frost-single-temperature | [docs/images/frost-single-temperature.png](images/frost-single-temperature.png) |
| 霜1粒                    | [docs/images/frost-single.png](images/frost-single.png)                         |
| frost-window-12000       | [docs/images/frost-window-12000.png](images/frost-window-12000.png)             |
| frost-window-18000       | [docs/images/frost-window-18000.png](images/frost-window-18000.png)             |
| frost-window-6000        | [docs/images/frost-window-6000.png](images/frost-window-6000.png)               |
| 窓の霜・途中3枚          | [docs/images/frost-window-growth.png](images/frost-window-growth.png)           |
| frost-window-temperature | [docs/images/frost-window-temperature.png](images/frost-window-temperature.png) |
| 窓の霜（完成）           | [docs/images/frost-window.png](images/frost-window.png)                         |
| ui-en                    | [docs/images/ui-en.png](images/ui-en.png)                                       |
| ui-ja                    | [docs/images/ui-ja.png](images/ui-ja.png)                                       |
| ui-mobile-ja             | [docs/images/ui-mobile-ja.png](images/ui-mobile-ja.png)                         |
| 動画4本の3時点比較       | [docs/images/video-contact-sheet.png](images/video-contact-sheet.png)           |
| 冬の合成                 | [docs/images/winter.png](images/winter.png)                                     |
| crystal・10秒            | [docs/videos/crystal.mp4](videos/crystal.mp4)                                   |
| frost・10秒              | [docs/videos/frost.mp4](videos/frost.mp4)                                       |
| frost-window・10秒       | [docs/videos/frost-window.mp4](videos/frost-window.mp4)                         |
| winter・10秒             | [docs/videos/winter.mp4](videos/winter.mp4)                                     |

各動画の同じ場所に `<画面>.settings.json` を保存。最終設定は結晶24、1粒20、窓・冬90ステップ/フレーム、ウォームアップ0。
